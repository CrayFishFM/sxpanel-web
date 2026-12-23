import { createPool } from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import * as authSchema from "./auth-schema";
import * as statsSchema from "./stats-schema";
import * as reportsSchema from "./reports-schema";

export const pool = createPool({ uri: process.env.DATABASE_URL });

export const db = drizzle(pool, {
  schema: { ...authSchema, ...statsSchema, ...reportsSchema },
  mode: "default",
});
