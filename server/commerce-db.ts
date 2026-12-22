import type { D1Database } from "@cloudflare/workers-types";
import { database } from "./db";
import migration from "../migrations/0003_shopping_assistant.sql?raw";

const ready = new WeakMap<D1Database, Promise<unknown>>();

export async function commerceDatabase(db: D1Database) {
  await database(db);
  if (!import.meta.env.DEV) return db;
  let initial = ready.get(db);
  if (!initial) {
    // Keep first-run compatibility for local sandboxes and existing visitors.
    initial = db
      .batch(
        migration.split("-- statement").map((part) => db.prepare(part.trim())),
      )
      .catch((error) => {
        ready.delete(db);
        throw error;
      });
    ready.set(db, initial);
  }
  await initial;
  return db;
}
