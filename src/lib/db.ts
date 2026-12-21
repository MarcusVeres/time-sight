// DATABASE ACCESS: one tiny interface, so the domain code runs the same SQL in the app (through the Rust shell,
// tauri-db.ts) and in tests (node:sqlite, tests/node-db.ts).
// Rows are plain objects: column name -> value (INTEGER -> number, TEXT -> string, NULL -> null).
// WRITES go in batches: write(steps) runs them all in one transaction (all saved, or none) and says, per step, how
// many rows changed and the last inserted id. A later step can use last_insert_rowid().

export type Row = Record<string, any>;

export interface Step {
  sql: string;
  params?: unknown[];
}

export interface Done {
  changes: number;
  lastId: number;
}

export interface Db {
  all<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  write(steps: Step[]): Promise<Done[]>;
}

export async function one<T = Row>(db: Db, sql: string, params: unknown[] = []): Promise<T | null> {
  return (await db.all<T>(sql, params))[0] ?? null;
}
