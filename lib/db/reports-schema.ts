import {
  index,
  int,
  mysqlTable,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core"
import { jsonDocument, utcDatetime } from "./columns"

/**
 * Diagnostics bundles posted by sxPanel clients to POST /api/diagnostics.
 *
 * The bundle itself lives verbatim in `payload` — the sender ships
 * best-effort partial reports and every section is optional, so we don't
 * shred it into columns. Only the handful of fields the dashboard lists on
 * are extracted, and all of them are nullable by design.
 *
 * Contents are sensitive (admin names, full config dumps, resource
 * listings). Access is gated on an admin session and rows self-expire — see
 * `expiresAt` and `deleteExpiredReports()`.
 */
export const diagnosticReports = mysqlTable(
  "diagnostic_reports",
  {
    // Short, unambiguous, human-readable — the end user reads this out loud
    // into a support channel. See lib/report-id.ts.
    reportId: varchar("report_id", { length: 8 }).primaryKey(),

    // sha256 of the decompressed JSON. The sender retries once on failure,
    // so an identical bundle can arrive twice; the second one resolves to
    // the first report's id instead of creating a duplicate.
    payloadHash: varchar("payload_hash", { length: 64 }).notNull(),

    schemaVersion: int("schema_version"),
    txVersion: text("tx_version"),
    fxVersion: text("fx_version"),
    provider: text("provider"),

    // From reportMeta.generatedAt — client clock, so it can disagree with
    // receivedAt. Kept for correlating against the client's own logs.
    generatedAt: utcDatetime("generated_at"),

    jsonBytes: int("json_bytes"),
    gzipBytes: int("gzip_bytes"),

    // Names of the `diagnostics.*` sections that came back as
    // `{ error: "..." }` — surfaced in the list so a half-collected report
    // is obvious before you open it.
    failedSections: jsonDocument("failed_sections").$type<string[]>(),

    payload: jsonDocument("payload").notNull(),

    submitterIp: text("submitter_ip"),
    receivedAt: utcDatetime("received_at")
      .notNull()
      .$defaultFn(() => new Date()),
    expiresAt: utcDatetime("expires_at").notNull(),
  },
  (table) => [
    uniqueIndex("diagnostic_reports_payload_hash_idx").on(table.payloadHash),
    index("diagnostic_reports_received_at_idx").on(table.receivedAt),
    index("diagnostic_reports_expires_at_idx").on(table.expiresAt),
  ]
)

/**
 * Separate from `stats_rate_limits` on purpose: a diagnostics bundle is
 * orders of magnitude more expensive to accept than a stats ping, so the two
 * endpoints get independent counters and independent limits.
 */
export const diagnosticsRateLimits = mysqlTable("diagnostics_rate_limits", {
  ip: varchar("ip", { length: 64 }).primaryKey(),
  windowStart: utcDatetime("window_start").notNull(),
  count: int("count").notNull().default(0),
})
