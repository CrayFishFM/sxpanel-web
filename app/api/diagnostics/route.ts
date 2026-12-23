import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { gunzip as gunzipCallback } from "node:zlib";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import type { ExecuteValues } from "mysql2";

import { db, pool } from "@/lib/db";
import { diagnosticReports } from "@/lib/db/reports-schema";
import {
  diagnosticsEnvelopeSchema,
  extractReportMetadata,
  mayContainNullBytes,
  stripNullBytes,
} from "@/lib/diagnostics-schema";
import { isDiagnosticsRateLimited, getClientIp } from "@/lib/rate-limit";
import { generateReportId } from "@/lib/report-id";
import { deleteExpiredReports, reportExpiryFrom } from "@/lib/reports-queries";

// zlib and the mysql2 driver both need Node built-ins — this must never be
// bundled for the edge runtime.
export const runtime = "nodejs";

const gunzip = promisify(gunzipCallback);

/**
 * Compressed ceiling. Real bundles are a few MB of gzip; well past that is
 * either abuse or a client bug.
 */
const MAX_COMPRESSED_BYTES = 10 * 1024 * 1024;

/**
 * Decompressed ceiling, and the important one. This endpoint is
 * unauthenticated and gunzips attacker-controlled bytes, so a small upload
 * can otherwise inflate to gigabytes and take the process out. Logs and
 * config dumps compress hard (~15-20x), so a 10MB upload legitimately
 * reaching ~64MB of JSON is plausible; beyond that we refuse rather than
 * allocate.
 */
const MAX_DECOMPRESSED_BYTES = 64 * 1024 * 1024;

/** gzip magic number — see the sniff in `decodeBody`. */
const GZIP_MAGIC = [0x1f, 0x8b];

/** Fraction of submissions that also sweep expired rows. */
const SWEEP_PROBABILITY = 0.05;

export async function POST(request: Request) {
  // Any unhandled throw would otherwise surface as a bare HTML 500, which
  // the sender can only render as a raw status line. Funnelling everything
  // through `fail` keeps the documented `{ message }` shape on every path.
  try {
    return await handleReport(request);
  } catch (error) {
    // Drizzle's wrapper error embeds every query parameter, so log the driver
    // error underneath it to keep addresses and bundle contents out of the logs.
    const cause = error instanceof Error && error.cause ? error.cause : error;
    console.error("[diagnostics] unhandled failure while receiving a report", cause);
    return fail("Could not store the report. Try again later.", 500);
  }
}

async function handleReport(request: Request) {
  const ip = getClientIp(request.headers);
  if (await isDiagnosticsRateLimited(ip)) {
    return fail("Too many diagnostics reports from this address. Try again later.", 429);
  }

  // Advisory only — content-length can be absent or a lie, so `readBody`
  // enforces the real cap. Checking it first avoids streaming a body we
  // already know we'll reject.
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > MAX_COMPRESSED_BYTES) {
    return fail("Report too large.", 413);
  }

  const body = await readBody(request);
  if (!body) {
    return fail("Report too large.", 413);
  }
  if (body.byteLength === 0) {
    console.warn("[diagnostics] rejected: empty request body", { ip });
    return fail("Empty request body.", 400);
  }

  let json: string;
  try {
    json = await decodeBody(body);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return fail("Report too large once decompressed.", 413);
    }
    console.warn("[diagnostics] rejected: could not decompress body", {
      ip,
      compressedBytes: body.byteLength,
      firstBytes: `${body[0]?.toString(16)} ${body[1]?.toString(16)}`,
      error: error instanceof Error ? error.message : String(error),
    });
    return fail("Could not decompress request body — expected gzip.", 400);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    console.warn("[diagnostics] rejected: decoded body was not valid JSON", {
      ip,
      decodedBytes: json.length,
      preview: json.slice(0, 200),
    });
    return fail("Request body was not valid JSON.", 400);
  }

  const envelope = diagnosticsEnvelopeSchema.safeParse(parsed);
  if (!envelope.success) {
    console.warn("[diagnostics] rejected: payload failed envelope validation", {
      ip,
      issues: envelope.error.issues,
    });
    return fail("Report did not match the expected diagnostics format.", 400);
  }

  // The sender retries once, so the identical bundle can arrive twice.
  // Hashing the decompressed JSON (rather than the gzip bytes, whose header
  // carries a timestamp) makes the second delivery resolve to the first
  // report instead of minting a new id.
  const payloadHash = createHash("sha256").update(json).digest("hex");

  const existing = await db
    .select({ reportId: diagnosticReports.reportId })
    .from(diagnosticReports)
    .where(eq(diagnosticReports.payloadHash, payloadHash))
    .limit(1);

  if (existing[0]) {
    return NextResponse.json({ reportId: existing[0].reportId });
  }

  const metadata = extractReportMetadata(envelope.data);
  const receivedAt = new Date();

  // Log and config dumps can contain U+0000, which is noise to every reader of
  // a report — strip it before the insert. Hashing above deliberately uses
  // the unsanitised text, so it still identifies the submission as sent.
  const payload = mayContainNullBytes(json) ? stripNullBytes(parsed) : parsed;

  const row = {
    payloadHash,
    schemaVersion: metadata.schemaVersion,
    txVersion: metadata.txVersion,
    fxVersion: metadata.fxVersion,
    provider: metadata.provider,
    generatedAt: metadata.generatedAt,
    jsonBytes: metadata.jsonBytes,
    gzipBytes: metadata.gzipBytes,
    failedSections: metadata.failedSections,
    payload,
    submitterIp: ip,
    receivedAt,
    expiresAt: reportExpiryFrom(receivedAt),
  };

  let reportId: string | null = null;

  for (let attempt = 0; attempt < 3 && reportId === null; attempt++) {
    const candidateId = generateReportId();
    try {
      // Run as a prepared statement: Drizzle's own execution inlines and
      // escapes parameters, which can double the bundle's size and push it
      // past the server's max_allowed_packet.
      const insert = db
        .insert(diagnosticReports)
        .values({ ...row, reportId: candidateId })
        .toSQL();
      await pool.execute(insert.sql, insert.params as ExecuteValues);
      reportId = candidateId;
      break;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }

    // Usually a concurrent retry of the same bundle won the race between our
    // select above and this insert, so its id is the answer. If no row has
    // this hash it was a report_id collision instead — astronomically unlikely
    // at 30^8 over a 7-day window — and the next attempt draws a fresh id.
    const raced = await db
      .select({ reportId: diagnosticReports.reportId })
      .from(diagnosticReports)
      .where(eq(diagnosticReports.payloadHash, payloadHash))
      .limit(1);

    if (raced[0]) {
      reportId = raced[0].reportId;
    }
  }

  if (reportId === null) {
    return fail("Could not store the report. Try again.", 500);
  }

  if (Math.random() < SWEEP_PROBABILITY) {
    // Retention housekeeping must never fail a submission that already
    // succeeded — the next sweep picks up whatever this one missed.
    await deleteExpiredReports().catch((error) => {
      console.error("[diagnostics] expired-report sweep failed", error);
    });
  }

  // The sender's success check is literally `'reportId' in response`, so a
  // 2xx without this key reads as a failure on the client.
  return NextResponse.json({ reportId });
}

/**
 * The sender's error extraction reads `.message` first, then `.error`, then
 * falls back to raw body text. A clean `message` is what renders in
 * sxPanel's error UI.
 */
function fail(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

class PayloadTooLargeError extends Error {}

/** MySQL's duplicate-key error, as raised by the driver. */
function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ER_DUP_ENTRY";
}

/**
 * Streams the body with a hard byte cap, so a request that omits or
 * understates `content-length` still can't make us buffer without bound.
 * Returns null once the cap is passed.
 */
async function readBody(request: Request): Promise<Buffer | null> {
  if (!request.body) return Buffer.alloc(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    total += value.byteLength;
    if (total > MAX_COMPRESSED_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  return Buffer.concat(chunks);
}

/**
 * The sender always gzips, but a proxy or platform that honours
 * `content-encoding: gzip` may have already decompressed the body by the
 * time it reaches us — in which case gunzipping again would throw on a
 * perfectly good report. Sniffing the magic bytes handles both deployments.
 */
async function decodeBody(body: Buffer): Promise<string> {
  const isGzip = body[0] === GZIP_MAGIC[0] && body[1] === GZIP_MAGIC[1];
  if (!isGzip) {
    if (body.byteLength > MAX_DECOMPRESSED_BYTES) {
      throw new PayloadTooLargeError();
    }
    return body.toString("utf8");
  }

  try {
    const inflated = await gunzip(body, {
      maxOutputLength: MAX_DECOMPRESSED_BYTES,
    });
    return inflated.toString("utf8");
  } catch (error) {
    // zlib signals the cap with ERR_BUFFER_TOO_LARGE; anything else is a
    // genuinely corrupt stream.
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "ERR_BUFFER_TOO_LARGE"
    ) {
      throw new PayloadTooLargeError();
    }
    throw error;
  }
}
