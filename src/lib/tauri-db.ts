// The app's database, through the Rust shell (src-tauri/src/database.rs): queries read; write() saves a batch in one
// transaction, after a daily backup. Which database is open is the open core's (lib/cores.ts).

import { invoke } from "@tauri-apps/api/core";
import type { Db } from "./db";

export const tauriDb: Db = {
  all: (sql, params = []) => invoke("query", { sql, params }),
  write: (steps) => invoke("write", { steps: steps.map((s) => ({ sql: s.sql, params: s.params ?? [] })) }),
};
