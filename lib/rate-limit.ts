import { sql } from "drizzle-orm";
import type { ResultSetHeader } from "mysql2";
import { db } from "@/lib/db";

/**
 * Fixed-window limiter backed by MySQL so it holds across serverless
 * instances (an in-memory Map would reset per cold start / per instance).
 *
 * Each endpoint gets its own table so their counters stay independent — a
 * burst of stats pings must not lock an operator out of filing a diagnostics
 * report, and the two have very different cost profiles.
 */
async function hitFixedWindow(
  table: "stats_rate_limits" | "diagnostics_rate_limits",
  ip: string,
  windowSeconds: number,
  maxRequests: number,
): Promise<boolean> {
  // Both interpolations are internal constants, never request data.
  const t = sql.raw(table);
  const window = sql.raw(String(windowSeconds));

  // MySQL has no RETURNING, so LAST_INSERT_ID(expr) hands the new count back
  // on this same statement (0 when the row was freshly inserted). `count` must
  // be assigned before `window_start`: assignments run left to right and see
  // the values already changed.
  const [result] = await db.execute<ResultSetHeader>(sql`
    INSERT INTO ${t} (ip, window_start, count)
    VALUES (${ip}, utc_timestamp(3), 1)
    ON DUPLICATE KEY UPDATE
      count = LAST_INSERT_ID(
        IF(window_start < utc_timestamp(3) - INTERVAL ${window} SECOND, 1, count + 1)
      ),
      window_start = IF(
        window_start < utc_timestamp(3) - INTERVAL ${window} SECOND,
        utc_timestamp(3),
        window_start
      )
  `);

  const count = result.insertId || 1;
  return count > maxRequests;
}

/** Telemetry pings: small, frequent, one per install per interval. */
export async function isRateLimited(ip: string): Promise<boolean> {
  return hitFixedWindow("stats_rate_limits", ip, 60, 10);
}

/**
 * Diagnostics bundles: multi-megabyte and stored, so the ceiling is far
 * lower. The sender self-limits to one report per minute and retries once,
 * but that's client-side and trivially bypassable — this is the real limit.
 * Five per hour still leaves room for a genuine back-and-forth with support.
 */
export async function isDiagnosticsRateLimited(ip: string): Promise<boolean> {
  return hitFixedWindow("diagnostics_rate_limits", ip, 3600, 5);
}

/** Matches the `ip` column width; the header is client-controlled. */
const MAX_IP_LENGTH = 64;

export function getClientIp(headers: Headers): string {
  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    return forwardedFor.split(",")[0].trim().slice(0, MAX_IP_LENGTH);
  }
  return (headers.get("x-real-ip") ?? "unknown").slice(0, MAX_IP_LENGTH);
}
