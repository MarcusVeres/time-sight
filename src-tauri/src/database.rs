// THE OPEN CORE'S DATABASE (SQLite, through rusqlite). Commands, called from src/lib/tauri-db.ts:
//   query(sql, params)  -> rows as JSON objects (column name -> value). READ-ONLY statements only.
//   write(steps)        -> per step: rows changed and the last inserted id. All steps run in ONE transaction:
//                          all saved, or none. Before the first write of each day the database is copied to
//                          backups/ next to it, inside its core. The copy is read back and checked before any older
//                          one goes (the newest 14 daily copies are kept; other files there, made by hand, are left
//                          alone). The demo (memory(), no file) has no copies.
// The default journal mode stays (no WAL): WAL keeps -wal/-shm files next to the database, and a synced folder
// (Dropbox) could carry a mismatched set to another computer.

use rusqlite::{types::ValueRef, Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::State;

const KEEP_BACKUPS: usize = 14;
/// "AlSg", written in the database's header (PRAGMA application_id): how a file says it's the app's (both brands', the
/// lab came first).
const APPLICATION_ID: i64 = 0x416C_5367;

pub struct Open {
    pub conn: Connection,
    pub path: PathBuf,
    pub backed_up_on: Option<String>, // the day this database was last backed up by this app run
}

pub struct Database(pub Mutex<Option<Open>>);

pub fn connect(database: &Path, create: bool) -> Result<Connection, String> {
    let mut flags = OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NO_MUTEX;
    if create {
        flags |= OpenFlags::SQLITE_OPEN_CREATE;
    } else if !database.is_file() {
        return Err(format!("There's no {} database at {}.", crate::brand::brand().name, database.display()));
    }
    let conn = Connection::open_with_flags(database, flags).map_err(|e| format!("Couldn't open {}: {e}", database.display()))?;
    conn.busy_timeout(Duration::from_secs(5)).map_err(|e| e.to_string())?;
    if create {
        conn.execute_batch(&format!("PRAGMA application_id = {APPLICATION_ID};")).map_err(|e| e.to_string())?;
    }
    let id: i64 = conn
        .query_row("PRAGMA application_id", [], |row| row.get(0))
        .map_err(|e| format!("{} doesn't look like a {} database ({e}).", database.display(), crate::brand::brand().name))?;
    if id != APPLICATION_ID {
        return Err(format!("{} doesn't look like a {} database.", database.display(), crate::brand::brand().name));
    }
    conn.execute_batch("PRAGMA foreign_keys = ON;").map_err(|e| e.to_string())?;
    Ok(conn)
}

/// A database that's only in memory: the demo's. It's gone when it's closed, and never touches the disk.
pub fn memory() -> Result<Open, String> {
    let conn = Connection::open_in_memory().map_err(|e| e.to_string())?;
    conn.execute_batch(&format!("PRAGMA application_id = {APPLICATION_ID}; PRAGMA foreign_keys = ON;")).map_err(|e| e.to_string())?;
    Ok(Open { conn, path: PathBuf::new(), backed_up_on: None })
}

/// Every table and how many rows it has: what an export says it holds, and how a copy is checked.
pub fn count_rows(conn: &Connection) -> Result<BTreeMap<String, i64>, String> {
    let mut statement = conn
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\'")
        .map_err(|e| e.to_string())?;
    let names: Vec<String> =
        statement.query_map([], |r| r.get(0)).map_err(|e| e.to_string())?.collect::<Result<_, _>>().map_err(|e| e.to_string())?;
    names
        .into_iter()
        .map(|name| {
            let sql = format!("SELECT COUNT(*) FROM \"{}\"", name.replace('"', "\"\""));
            conn.query_row(&sql, [], |r| r.get(0)).map(|n| (name, n)).map_err(|e| e.to_string())
        })
        .collect()
}

fn to_sql(value: Value) -> rusqlite::types::Value {
    use rusqlite::types::Value as Sql;
    match value {
        Value::Null => Sql::Null,
        Value::Bool(b) => Sql::Integer(b as i64),
        Value::Number(n) => n.as_i64().map(Sql::Integer).unwrap_or_else(|| Sql::Real(n.as_f64().unwrap_or(0.0))),
        Value::String(s) => Sql::Text(s),
        other => Sql::Text(other.to_string()),
    }
}

fn to_json(value: ValueRef) -> Value {
    match value {
        ValueRef::Null | ValueRef::Blob(_) => Value::Null,
        ValueRef::Integer(n) => Value::from(n),
        ValueRef::Real(f) => Value::from(f),
        ValueRef::Text(t) => Value::from(String::from_utf8_lossy(t).into_owned()),
    }
}

#[tauri::command]
pub fn query(sql: String, params: Vec<Value>, db: State<Database>) -> Result<Vec<Map<String, Value>>, String> {
    let guard = db.0.lock().map_err(|e| e.to_string())?;
    read(&guard.as_ref().ok_or("No core is open.")?.conn, &sql, params)
}

fn read(conn: &Connection, sql: &str, params: Vec<Value>) -> Result<Vec<Map<String, Value>>, String> {
    let mut statement = conn.prepare(sql).map_err(|e| format!("{e} in: {sql}"))?;
    if !statement.readonly() {
        return Err(format!("query only reads; use write for: {sql}"));
    }
    let names: Vec<String> = statement.column_names().map(|n| n.to_string()).collect();
    let values: Vec<rusqlite::types::Value> = params.into_iter().map(to_sql).collect();
    let mut rows = statement.query(rusqlite::params_from_iter(values.iter())).map_err(|e| e.to_string())?;
    let mut result = Vec::new();
    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let mut object = Map::new();
        for (i, name) in names.iter().enumerate() {
            object.insert(name.clone(), to_json(row.get_ref(i).map_err(|e| e.to_string())?));
        }
        result.push(object);
    }
    Ok(result)
}

#[derive(Deserialize)]
pub struct Step {
    sql: String,
    #[serde(default)]
    params: Vec<Value>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Done {
    changes: usize,
    last_id: i64,
}

#[tauri::command]
pub fn write(steps: Vec<Step>, db: State<Database>) -> Result<Vec<Done>, String> {
    let mut guard = db.0.lock().map_err(|e| e.to_string())?;
    save(guard.as_mut().ok_or("No core is open.")?, steps)
}

fn save(open: &mut Open, steps: Vec<Step>) -> Result<Vec<Done>, String> {
    backup(open)?;
    let tx = open.conn.transaction().map_err(|e| e.to_string())?;
    let mut done = Vec::with_capacity(steps.len());
    for step in steps {
        let values: Vec<rusqlite::types::Value> = step.params.into_iter().map(to_sql).collect();
        let changes = tx
            .execute(&step.sql, rusqlite::params_from_iter(values.iter()))
            .map_err(|e| format!("{e} in: {}", step.sql))?;
        done.push(Done { changes, last_id: tx.last_insert_rowid() });
    }
    tx.commit().map_err(|e| e.to_string())?; // dropped without commit on any error above: rolled back
    Ok(done)
}

/// Today as YYYY-MM-DD, the day the person is living (SQLite knows this computer's time zone): a backup made in the
/// evening carries that evening's date. If SQLite can't say, the day in UTC.
pub fn today() -> String {
    Connection::open_in_memory().and_then(|c| c.query_row("SELECT date('now', 'localtime')", [], |r| r.get(0))).unwrap_or_else(|_| today_utc())
}

fn today_utc() -> String {
    day_from(SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs() / 86_400).unwrap_or(0) as i64)
}

/// Days since 1970 -> civil date.
fn day_from(days: i64) -> String {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = yoe + era * 400 + if month <= 2 { 1 } else { 0 };
    format!("{year:04}-{month:02}-{day:02}")
}

/// Only the daily copies this app makes ("timesight-2026-12-17.db"), never a backup made by hand
/// ("timesight-2026-12-17-before-some-fix.db"): those sit in the same folder and are never removed.
fn is_daily_backup(name: &str, prefix: &str) -> bool {
    let Some(day) = name.strip_prefix(prefix).and_then(|r| r.strip_suffix(".db")) else { return false };
    day.len() == 10 && day.chars().enumerate().all(|(i, c)| if i == 4 || i == 7 { c == '-' } else { c.is_ascii_digit() })
}

/// Whether a copy just made is sound: SQLite finds nothing wrong in it, and it has every row the original has.
fn check_copy(original: &Connection, copy: &Path) -> Result<(), String> {
    let conn = connect(copy, false)?;
    let said: String = conn.query_row("PRAGMA integrity_check(1)", [], |r| r.get(0)).map_err(|e| e.to_string())?;
    if said != "ok" {
        return Err(said);
    }
    if count_rows(&conn)? != count_rows(original)? {
        return Err("it doesn't have every row".into());
    }
    Ok(())
}

/// Copies the open database to backups/<name>-<day>.db next to it (once a day), checks the copy, and only then lets go
/// of the oldest ones, keeping the newest few. A copy that isn't sound is removed, nothing else is, and nothing is saved.
fn backup(open: &mut Open) -> Result<(), String> {
    if open.path.as_os_str().is_empty() {
        return Ok(()); // the demo
    }
    let day = today();
    if open.backed_up_on.as_deref() == Some(day.as_str()) {
        return Ok(());
    }
    let folder = open.path.parent().unwrap_or(Path::new(".")).join("backups");
    std::fs::create_dir_all(&folder).map_err(|e| format!("Couldn't make {}: {e}", folder.display()))?;
    let prefix = format!("{}-", open.path.file_stem().and_then(|s| s.to_str()).unwrap_or("allsight"));
    let target = folder.join(format!("{prefix}{day}.db"));
    if !target.exists() {
        open.conn
            .backup(rusqlite::MAIN_DB, &target, None::<fn(rusqlite::backup::Progress)>)
            .map_err(|e| format!("Couldn't back up the database before saving ({e}); nothing was saved."))?;
        if let Err(e) = check_copy(&open.conn, &target) {
            let _ = std::fs::remove_file(&target);
            return Err(format!("Today's backup didn't pass its check ({e}), so nothing was saved and no older backup was removed. They're in {}.", folder.display()));
        }
    }
    let mut old: Vec<PathBuf> = std::fs::read_dir(&folder)
        .map_err(|e| e.to_string())?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| is_daily_backup(n, &prefix)))
        .collect();
    old.sort(); // the day is in the name, so oldest first
    while old.len() > KEEP_BACKUPS {
        let _ = std::fs::remove_file(old.remove(0));
    }
    open.backed_up_on = Some(day);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn step(sql: &str) -> Step {
        Step { sql: sql.into(), params: vec![] }
    }

    #[test]
    fn only_daily_copies_are_pruned() {
        assert!(is_daily_backup("allsight-2026-12-11.db", "allsight-"));
        assert!(!is_daily_backup("allsight-2026-12-11-before-restructure.db", "allsight-"));
        assert!(!is_daily_backup("allsight-2026-12-11.db.bak", "allsight-"));
        assert!(!is_daily_backup("other-2026-12-11.db", "allsight-"));
        assert!(!is_daily_backup("allsight-2026-1a-11.db", "allsight-"));
    }

    #[test]
    fn days_are_named_right() {
        // Here and in UTC, the dates are the same day or neighbours.
        let near = |t: u64| day_from(((SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs() + t - 86_400) / 86_400) as i64);
        assert!([near(0), near(86_400), near(2 * 86_400)].contains(&today()), "{}", today());
        assert_eq!(day_from(0), "1970-01-01");
        assert_eq!(day_from(19_782), "2024-02-29");
        assert_eq!(day_from(20_819), "2027-01-01");
    }

    #[test]
    fn a_write_is_all_or_nothing_after_a_backup() {
        let root = std::env::temp_dir().join(format!("sight-write-{}", std::process::id()));
        std::fs::create_dir_all(&root).unwrap();
        let path = root.join("allsight.db");
        let conn = connect(&path, true).unwrap();
        conn.execute_batch("CREATE TABLE t (id INTEGER PRIMARY KEY, a TEXT NOT NULL); INSERT INTO t (a) VALUES ('before');").unwrap();
        let mut open = Open { conn, path, backed_up_on: None };

        let failed = save(&mut open, vec![step("INSERT INTO t (a) VALUES ('one')"), step("INSERT INTO t (a) VALUES (NULL)")]);
        assert!(failed.is_err());
        assert_eq!(count_rows(&open.conn).unwrap()["t"], 1, "the first step was rolled back too");

        let done = save(&mut open, vec![step("INSERT INTO t (a) VALUES ('two')")]).unwrap();
        assert_eq!((done[0].changes, done[0].last_id), (1, 2));
        let copy = connect(&root.join("backups").join(format!("allsight-{}.db", today())), false).unwrap();
        assert_eq!(count_rows(&copy).unwrap()["t"], 1, "the backup is from before the write");

        assert!(read(&open.conn, "DELETE FROM t", vec![]).unwrap_err().contains("only reads"));
        assert_eq!(read(&open.conn, "SELECT a FROM t WHERE id = ?", vec![Value::from(2)]).unwrap()[0]["a"], "two");
        drop((open, copy));
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn a_copy_is_checked_before_an_older_one_goes() {
        let root = std::env::temp_dir().join(format!("sight-check-{}", std::process::id()));
        let backups = root.join("backups");
        std::fs::create_dir_all(&backups).unwrap();
        let path = root.join("allsight.db");
        let conn = connect(&path, true).unwrap();
        conn.execute_batch("CREATE TABLE t (id INTEGER PRIMARY KEY, a TEXT); WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000) INSERT INTO t (a) SELECT printf('row %d of some length', i) FROM n;").unwrap();
        for day in 1..=KEEP_BACKUPS {
            std::fs::write(backups.join(format!("allsight-2020-01-{day:02}.db")), b"old").unwrap();
        }
        let count = || std::fs::read_dir(&backups).unwrap().count();

        // Sound: nothing to say. A row short, or with a damaged page: refused.
        let copy = root.join("copy.db");
        conn.backup(rusqlite::MAIN_DB, &copy, None::<fn(rusqlite::backup::Progress)>).unwrap();
        assert_eq!(check_copy(&conn, &copy), Ok(()));
        Connection::open(&copy).unwrap().execute_batch("DELETE FROM t WHERE id = 7;").unwrap();
        assert!(check_copy(&conn, &copy).unwrap_err().contains("every row"));
        let mut bytes = std::fs::read(&path).unwrap();
        let middle = bytes.len() / 2 / 4096 * 4096;
        bytes[middle..middle + 4096].fill(0x5A);
        std::fs::write(&copy, bytes).unwrap();
        assert!(check_copy(&conn, &copy).is_err());

        // A day's first save: the new copy is there and the oldest is gone, the newest 14 kept.
        let mut open = Open { conn, path, backed_up_on: None };
        save(&mut open, vec![step("DELETE FROM t WHERE id = 1")]).unwrap();
        assert_eq!(count(), KEEP_BACKUPS);
        assert!(!backups.join("allsight-2020-01-01.db").exists() && backups.join("allsight-2020-01-02.db").exists());
        drop(open);
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn the_demo_is_only_in_memory() {
        let mut open = memory().unwrap();
        save(&mut open, vec![step("CREATE TABLE t (id INTEGER PRIMARY KEY)"), step("INSERT INTO t DEFAULT VALUES")]).unwrap();
        assert_eq!(count_rows(&open.conn).unwrap()["t"], 1);
        assert!(open.path.as_os_str().is_empty() && !Path::new("backups").exists());
    }

    #[test]
    fn other_databases_are_refused() {
        let path = std::env::temp_dir().join(format!("sight-other-{}.db", std::process::id()));
        Connection::open(&path).unwrap().execute_batch("CREATE TABLE t (id INTEGER);").unwrap();
        assert!(connect(&path, false).unwrap_err().contains("doesn't look like"));
        std::fs::remove_file(&path).unwrap();
    }
}
