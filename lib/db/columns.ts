import { customType, datetime } from "drizzle-orm/mysql-core";

/**
 * UTC instant with millisecond precision. DATETIME rather than TIMESTAMP on
 * purpose: TIMESTAMP is converted through the connection's time zone and ends
 * in 2038, while Drizzle reads and writes DATETIME as plain UTC.
 *
 * Defaults are filled in by the app (`$defaultFn`) for the same reason —
 * MySQL's now() is in the session time zone.
 */
export const utcDatetime = (name: string) => datetime(name, { mode: "date", fsp: 3 });

/**
 * JSON column that reads back the same on MySQL and MariaDB. MariaDB's JSON is
 * an alias for LONGTEXT, so its driver result can be an unparsed string. Only
 * use this for objects and arrays, never a bare top-level string.
 */
export const jsonDocument = customType<{ data: unknown; driverData: unknown }>({
  dataType: () => "json",
  toDriver: (value) => JSON.stringify(value),
  fromDriver: (value) => (typeof value === "string" ? JSON.parse(value) : value),
});
