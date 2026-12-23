import {
  bigint,
  boolean,
  index,
  int,
  mysqlTable,
  text,
  varchar,
} from "drizzle-orm/mysql-core";
import { jsonDocument, utcDatetime } from "./columns";

export const installs = mysqlTable(
  "installs",
  {
    installId: varchar("install_id", { length: 64 }).primaryKey(),
    version: text("version").notNull(),
    clientTimestamp: bigint("client_timestamp", { mode: "number" }).notNull(),

    os: text("os").notNull(),
    serverName: text("server_name"),
    playerSlots: int("player_slots").notNull(),
    currentPlayers: int("current_players").notNull(),
    projectName: text("project_name"),
    gameName: text("game_name"),
    cfxId: text("cfx_id"),

    totalUniquePlayers: int("total_unique_players").notNull(),
    totalPlayTimeSeconds: bigint("total_play_time_seconds", {
      mode: "number",
    }).notNull(),

    inventoryTotal: int("inventory_total"),
    inventoryStarted: int("inventory_started"),
    inventoryStopped: int("inventory_stopped"),
    inventoryLabels: jsonDocument("inventory_labels").$type<string[]>(),
    inventoryEntries:
      jsonDocument("inventory_entries").$type<{ name: string; status: "started" | "stopped" }[]>(),

    fxsVersion: int("fxs_version"),
    locale: text("locale"),
    panelUptimeSeconds: int("panel_uptime_seconds"),
    panelUrl: text("panel_url"),
    adminCount: int("admin_count"),

    featureDiscordBot: boolean("feature_discord_bot"),
    featureBanlist: boolean("feature_banlist"),
    featureWhitelist: boolean("feature_whitelist"),
    featureMenuEnabled: boolean("feature_menu_enabled"),

    moderationBans: int("moderation_bans"),
    moderationWarns: int("moderation_warns"),
    moderationKicks: int("moderation_kicks"),
    moderationWhitelists: int("moderation_whitelists"),

    firstSeenAt: utcDatetime("first_seen_at")
      .notNull()
      .$defaultFn(() => new Date()),
    lastSeenAt: utcDatetime("last_seen_at")
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("installs_last_seen_at_idx").on(table.lastSeenAt)],
);

export const statsRateLimits = mysqlTable("stats_rate_limits", {
  ip: varchar("ip", { length: 64 }).primaryKey(),
  windowStart: utcDatetime("window_start").notNull(),
  count: int("count").notNull().default(0),
});
