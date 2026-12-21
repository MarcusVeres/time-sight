// CORES (called from src/lib/cores.ts and package.ts). A core is everything one person keeps in the app: a folder
// holding its database (timesight.db, or allsight.db from the lab: brand.rs), files/ (documents kept beside the data), backups/ and core.json (its name, whose it is, the
// format, the day it was made). The NAME is short ("Sam"): the title screen lists it, exports are named after it,
// and it's what you type to delete the core. The PERSON is whose it is ("Sam Field"), optional.
//   open_core(path)     -> the core opened (its folder, or a database file in it).
//   create_core(folder, name, person?) -> a new, empty core in a new (or empty) folder, opened. The app adds the
//                          tables next (src/lib/domain/schema.ts holds them: one place for the tests and the app).
//   list_cores(vault)   -> the cores in a folder of cores (the vault): every subfolder with a database.
//   open_demo()         -> an empty database in memory, opened: the app fills it (src/lib/domain/demo.ts). No core, no file.
//   close_core()        -> no core open (the app shows its title screen).
//   rename_core(name, person?) -> the open core's name and person, in its core.json (the folder stays).
//   delete_core(folder, keep_as) -> a copy of the core as one file at keep_as (read back and checked), THEN its
//                          folder to the Recycle Bin (never deleted for good here). Not the open core.
//   export_core(target) -> writes the open core to one file (package.rs); returns what it holds (the manifest).
//   read_package(path)  -> what such a file holds, without unpacking it.
//   import_core(path, folder, name, files) -> its data (and files) as a NEW core, opened.
//   database_from_env() -> SIGHT_DB, if set: the app opens that database without remembering it (tests,
//                          development on a copy).

use crate::brand::{brand, known};
use crate::database::{connect, today, Database, Open};
use crate::package;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::State;

/// A core's database in its folder: the one there, by any brand's name; or, for a new core, this brand's.
pub fn database_in(dir: &Path) -> PathBuf {
    known().into_iter().map(|f| dir.join(format!("{f}.db"))).find(|p| p.is_file()).unwrap_or_else(|| dir.join(crate::brand::database()))
}

fn is_database_name(name: &str) -> bool {
    known().iter().any(|f| name == format!("{f}.db"))
}
const CORE_FILE: &str = "core.json";
const CORE_FORMAT: u32 = 1;

/// core.json: what a core says about itself.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct CoreFile {
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub person: Option<String>,
    pub format: u32,
    pub created: String, // YYYY-MM-DD
}

impl CoreFile {
    pub fn new(name: String, person: Option<String>, created: String) -> Self {
        CoreFile { name, person, format: CORE_FORMAT, created }
    }
}

/// A core, as the app sees it.
#[derive(Serialize)]
pub struct Core {
    name: String,
    person: Option<String>,
    folder: String,
    database: String,
}

/// "sam" -> "Sam", "sam-field" -> "Sam Field": a name for a core that has no core.json.
fn name_from_folder(folder: &Path) -> String {
    let raw = folder.file_name().and_then(|n| n.to_str()).unwrap_or("My core");
    raw.split(['-', '_', ' '])
        .filter(|w| !w.is_empty())
        .map(|w| {
            let mut c = w.chars();
            c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
        })
        .collect::<Vec<_>>()
        .join(" ")
}

/// What a core says about itself; a core without a readable core.json is named after its folder.
fn describe(folder: &Path) -> CoreFile {
    std::fs::read_to_string(folder.join(CORE_FILE))
        .ok()
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_else(|| CoreFile::new(name_from_folder(folder), None, today()))
}

/// A name as typed: trimmed; nothing left -> None.
fn tidy(text: Option<String>) -> Option<String> {
    text.map(|t| t.trim().to_string()).filter(|t| !t.is_empty())
}

pub fn write_core_file(folder: &Path, core: &CoreFile) -> Result<(), String> {
    let text = serde_json::to_string_pretty(core).map_err(|e| e.to_string())? + "\n";
    std::fs::write(folder.join(CORE_FILE), text).map_err(|e| format!("Couldn't write {CORE_FILE}: {e}"))
}

fn folder_of(database: &Path) -> PathBuf {
    database.parent().unwrap_or(Path::new(".")).to_path_buf()
}

/// True when `dir` can take a new core: it doesn't exist yet, or it's empty.
pub fn is_free(dir: &Path) -> bool {
    !dir.exists() || std::fs::read_dir(dir).map(|mut d| d.next().is_none()).unwrap_or(false)
}

pub fn make_folders(dir: &Path) -> Result<(), String> {
    for sub in [package::FILES, "backups"] {
        std::fs::create_dir_all(dir.join(sub)).map_err(|e| format!("Couldn't make {}: {e}", dir.join(sub).display()))?;
    }
    Ok(())
}

fn open_at(path: &str) -> Result<(Open, Core), String> {
    let given = PathBuf::from(path);
    let database = if given.is_dir() { database_in(&given) } else { given };
    let conn = connect(&database, false)?;
    let folder = folder_of(&database);
    let file = describe(&folder);
    if file.format > CORE_FORMAT {
        return Err(format!("{} was made by a newer {} (format {}): update the app to open it.", file.name, brand().name, file.format));
    }
    // Only a core's own database (timesight.db, allsight.db) makes its folder a core: a copy opened from elsewhere (a backup, a
    // file in Downloads) leaves that folder alone.
    if database.file_name().and_then(|n| n.to_str()).is_some_and(is_database_name) && !folder.join(CORE_FILE).exists() {
        write_core_file(&folder, &file)?;
    }
    let core = Core {
        name: file.name,
        person: file.person,
        folder: folder.to_string_lossy().into_owned(),
        database: database.to_string_lossy().into_owned(),
    };
    Ok((Open { conn, path: database, backed_up_on: None }, core))
}

#[tauri::command]
pub fn open_core(path: String, db: State<Database>) -> Result<Core, String> {
    let (open, core) = open_at(&path)?;
    *db.0.lock().map_err(|e| e.to_string())? = Some(open);
    Ok(core)
}

#[tauri::command]
pub fn create_core(folder: String, name: String, person: Option<String>, db: State<Database>) -> Result<Core, String> {
    let name = tidy(Some(name)).ok_or("A core needs a name.")?;
    let dir = PathBuf::from(&folder);
    if !is_free(&dir) {
        return Err(format!("{} already has files in it: a new core needs a new folder.", dir.display()));
    }
    make_folders(&dir)?;
    write_core_file(&dir, &CoreFile::new(name, tidy(person), today()))?;
    drop(connect(&database_in(&dir), true)?);
    let (mut open, core) = open_at(&folder)?;
    open.backed_up_on = Some(today()); // nothing in it yet, so nothing to back up today
    *db.0.lock().map_err(|e| e.to_string())? = Some(open);
    Ok(core)
}

/// A core in the vault, without opening it.
#[derive(Serialize)]
pub struct Listed {
    name: String,
    person: Option<String>,
    folder: String,
}

#[tauri::command]
pub fn list_cores(vault: String) -> Vec<Listed> {
    let Ok(entries) = std::fs::read_dir(&vault) else { return Vec::new() }; // no vault yet: no cores
    let mut cores: Vec<Listed> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| database_in(p).is_file())
        .map(|p| {
            let file = describe(&p);
            Listed { name: file.name, person: file.person, folder: p.to_string_lossy().into_owned() }
        })
        .collect();
    cores.sort_by_key(|c| c.name.to_lowercase());
    cores
}

#[tauri::command]
pub fn open_demo(db: State<Database>) -> Result<(), String> {
    *db.0.lock().map_err(|e| e.to_string())? = Some(crate::database::memory()?);
    Ok(())
}

#[tauri::command]
pub fn close_core(db: State<Database>) -> Result<(), String> {
    *db.0.lock().map_err(|e| e.to_string())? = None; // the connection closes as it's dropped
    Ok(())
}

#[tauri::command]
pub fn rename_core(name: String, person: Option<String>, db: State<Database>) -> Result<(), String> {
    let name = tidy(Some(name)).ok_or("A core needs a name.")?;
    let guard = db.0.lock().map_err(|e| e.to_string())?;
    let folder = folder_of(&guard.as_ref().ok_or("No core is open.")?.path);
    write_core_file(&folder, &CoreFile { name, person: tidy(person), ..describe(&folder) })
}

#[tauri::command]
pub fn export_core(target: String, db: State<Database>) -> Result<package::Manifest, String> {
    let guard = db.0.lock().map_err(|e| e.to_string())?;
    let open = guard.as_ref().ok_or("No core is open.")?;
    if open.path.as_os_str().is_empty() {
        return Err("The demo isn't kept, so there's nothing to export.".into());
    }
    let folder = folder_of(&open.path);
    package::export(&open.conn, &folder, describe(&folder), Path::new(&target))
}

#[tauri::command]
pub fn read_package(path: String) -> Result<package::Manifest, String> {
    package::read(Path::new(&path))
}

#[tauri::command]
pub fn import_core(path: String, folder: String, name: String, files: bool, db: State<Database>) -> Result<Core, String> {
    let name = tidy(Some(name)).ok_or("A core needs a name.")?;
    package::import(Path::new(&path), Path::new(&folder), &name, files)?;
    let (open, core) = open_at(&folder)?;
    *db.0.lock().map_err(|e| e.to_string())? = Some(open);
    Ok(core)
}

/// Before a core is deleted: it IS a core, it isn't open, and a copy of it is saved as one file at `keep_as` and
/// holds every row and file. Returns the copy's path.
fn copy_before_delete(dir: &Path, keep_as: &Path, open: Option<&Path>) -> Result<PathBuf, String> {
    let database = database_in(dir);
    if !database.is_file() {
        return Err(format!("{} isn't a core (it has no database).", dir.display()));
    }
    let same = |a: &Path, b: &Path| match (a.canonicalize(), b.canonicalize()) {
        (Ok(a), Ok(b)) => a == b,
        _ => false,
    };
    if open.and_then(|p| p.parent()).is_some_and(|p| same(p, dir)) {
        return Err("This core is open: close it first.".into());
    }
    let conn = connect(&database, false)?;
    if let Some(parent) = keep_as.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("Couldn't make {}: {e}", parent.display()))?;
    }
    let made = package::export(&conn, dir, describe(dir), keep_as)?;
    package::verify(keep_as, &made)
        .map_err(|e| format!("The copy at {} didn't read back right ({e}): nothing was deleted.", keep_as.display()))?;
    Ok(keep_as.to_path_buf())
}

#[tauri::command]
pub fn delete_core(folder: String, keep_as: String, db: State<Database>) -> Result<String, String> {
    let dir = PathBuf::from(&folder);
    let open = db.0.lock().map_err(|e| e.to_string())?.as_ref().map(|o| o.path.clone());
    let copy = copy_before_delete(&dir, Path::new(&keep_as), open.as_deref())?;
    trash::delete(&dir).map_err(|e| {
        format!("Couldn't move {} to the Recycle Bin ({e}). Nothing was deleted; a copy is at {}.", dir.display(), copy.display())
    })?;
    Ok(copy.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn database_from_env() -> Option<String> {
    std::env::var("SIGHT_DB").ok().filter(|p| !p.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_core_is_copied_before_it_is_deleted() {
        let root = std::env::temp_dir().join(format!("sight-delete-{}", std::process::id()));
        let core = root.join("vault").join("sam");
        make_folders(&core).unwrap();
        std::fs::write(core.join("files/note.txt"), b"hello").unwrap();
        let conn = connect(&database_in(&core), true).unwrap();
        conn.execute_batch("CREATE TABLE t (id INTEGER PRIMARY KEY); INSERT INTO t DEFAULT VALUES; INSERT INTO t DEFAULT VALUES;").unwrap();
        drop(conn);
        let deleted = root.join("vault").join("deleted");
        let keep = deleted.join("2026-12-17-1400-sam.allsight");

        assert!(copy_before_delete(&core, &keep, Some(&database_in(&core))).unwrap_err().contains("close it first"));
        assert!(!keep.exists());
        std::fs::create_dir_all(&deleted).unwrap();
        assert!(copy_before_delete(&deleted, &keep, None).unwrap_err().contains("isn't a core"));

        assert_eq!(copy_before_delete(&core, &keep, None).unwrap(), keep);
        let back = package::read(&keep).unwrap();
        assert_eq!((back.tables["t"], back.files), (2, 1));
        assert!(database_in(&core).exists(), "copying never removes anything");
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn a_core_made_by_either_app_is_found() {
        let dir = std::env::temp_dir().join(format!("sight-either-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        assert_eq!(database_in(&dir).file_name().unwrap().to_str().unwrap(), crate::brand::database(), "a new one: this brand's");
        for other in known() {
            let path = dir.join(format!("{other}.db"));
            drop(connect(&path, true).unwrap());
            assert_eq!(database_in(&dir), if other == known()[0] { path.clone() } else { database_in(&dir) });
            assert!(open_at(dir.to_str().unwrap()).is_ok());
            std::fs::remove_file(&path).unwrap();
        }
        let lab = dir.join("allsight.db");
        drop(connect(&lab, true).unwrap());
        assert_eq!(database_in(&dir), lab, "the lab's, when it's the only one");
        assert_eq!(list_cores(dir.parent().unwrap().to_string_lossy().into()).iter().filter(|c| c.folder == dir.to_string_lossy()).count(), 1);
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_core_without_core_json_is_named_after_its_folder() {
        assert_eq!(name_from_folder(Path::new("vault/sam")), "Sam");
        assert_eq!(name_from_folder(Path::new("vault/sam-field")), "Sam Field");
        assert_eq!(name_from_folder(Path::new("vault/my_old things")), "My Old Things");
    }

    #[test]
    fn a_core_from_a_newer_app_is_refused() {
        let dir = std::env::temp_dir().join(format!("sight-newer-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        drop(connect(&database_in(&dir), true).unwrap());
        write_core_file(&dir, &CoreFile { format: 99, ..CoreFile::new("Later".into(), None, "2030-01-01".into()) }).unwrap();
        assert!(open_at(dir.to_str().unwrap()).err().unwrap().contains(&format!("newer {}", brand().name)));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
