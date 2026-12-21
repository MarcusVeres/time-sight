// A Db for tests: Node's built-in SQLite, in memory. Same SQL as the app, no Rust needed.
import { DatabaseSync } from "node:sqlite";
import type { Db } from "../src/lib/db";
import { migrate } from "../src/lib/domain/schema";
import { startChapters } from "../src/lib/domain/chapters";

/** An empty database, with `setup` SQL run on it. */
export function emptyDb(setup = ""): Db {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;" + setup);
  return {
    all: async (sql, params = []) => db.prepare(sql).all(...(params as any[])).map((r: object) => ({ ...r })) as any,
    write: async (steps) => {
      db.exec("BEGIN");
      try {
        const done = steps.map((s) => {
          const r = db.prepare(s.sql).run(...((s.params ?? []) as any[]));
          return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
        });
        db.exec("COMMIT");
        return done;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

/** A new core's database: the app's own schema (domain/schema.ts). */
export async function coreDb(): Promise<Db> {
  const db = emptyDb();
  await migrate(db);
  await startChapters(db, "2027-03-01");
  return db;
}
