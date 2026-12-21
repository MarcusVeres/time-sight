// A CORE IN ONE FILE: export and import (.timesight, or .allsight from the lab: a zip). The file says what it holds (manifest.json), so the app
// can show it before anything is unpacked:
//   manifest.json        what's inside: the core's name (and person), every table and its rows, how many files
//   data/<brand>.db      a consistent copy of the database (SQLite's backup, safe while open)
//   files/*              the documents the core keeps
// backups/ is never exported (the export is itself the backup).
//
// Importing always makes a NEW core in a new folder: data is never merged into an open core. Only known names are
// unpacked (the data, plain file names under files/): nothing in the file can write anywhere else.

use crate::brand::{brand, known};
use crate::cores::{database_in, is_free, make_folders, write_core_file, CoreFile};
use crate::database::{connect, count_rows, today};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs::File;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

/// What a file says it is: its brand's word ("timesight"), or "all-sight", from the lab's first files.
fn kind() -> String {
    brand().file.clone()
}
fn is_kind(k: &str) -> bool {
    k == "all-sight" || known().iter().any(|f| f == k)
}
const FORMAT: u32 = 1;
/// Where the data is in a file: under this brand's name when made here; read under any.
fn data_name() -> String {
    format!("data/{}", crate::brand::database())
}
fn data_in(zip: &ZipArchive<File>) -> Option<String> {
    known().into_iter().map(|f| format!("data/{f}.db")).find(|n| zip.index_for_name(n).is_some())
}
pub const FILES: &str = "files";

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    pub kind: String,
    pub format: u32,
    pub app_version: String,
    pub made: String, // YYYY-MM-DD
    pub core: CoreFile,
    pub tables: BTreeMap<String, i64>, // rows per table
    pub files: usize,
}

fn err(e: impl std::fmt::Display) -> String {
    e.to_string()
}

fn scratch_file(tag: &str) -> PathBuf {
    let nanos = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    std::env::temp_dir().join(format!("sight-{tag}-{}-{nanos}", std::process::id()))
}

/// The core's documents, as their names in the file ("files/x.pdf"). Hidden ones (.DS_Store) stay behind.
fn kept_files(folder: &Path) -> Vec<(String, PathBuf)> {
    let Ok(entries) = std::fs::read_dir(folder.join(FILES)) else { return Vec::new() };
    let mut found: Vec<(String, PathBuf)> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_file())
        .filter_map(|p| p.file_name().and_then(|n| n.to_str()).map(|n| (format!("{FILES}/{n}"), p.clone())))
        .filter(|(name, _)| kept_name(name).is_some())
        .collect();
    found.sort();
    found
}

/// Writes a core (its database through `conn`, its files from `folder`) to `target`.
pub fn export(conn: &Connection, folder: &Path, core: CoreFile, target: &Path) -> Result<Manifest, String> {
    let snapshot = scratch_file("export.db");
    let result = (|| {
        conn.backup(rusqlite::MAIN_DB, &snapshot, None::<fn(rusqlite::backup::Progress)>)
            .map_err(|e| format!("Couldn't copy the data: {e}"))?;
        let files = kept_files(folder);
        let manifest = Manifest {
            kind: kind(),
            format: FORMAT,
            app_version: env!("CARGO_PKG_VERSION").into(),
            made: today(),
            core,
            tables: count_rows(conn)?,
            files: files.len(),
        };
        write_file(target, &manifest, &snapshot, &files)?;
        Ok(manifest)
    })();
    let _ = std::fs::remove_file(&snapshot);
    result
}

/// Writes the file: beside the target first, renamed at the end, so a failure leaves no half file.
fn write_file(target: &Path, manifest: &Manifest, data: &Path, files: &[(String, PathBuf)]) -> Result<(), String> {
    let partial = target.with_extension("partial");
    let result = (|| {
        let mut zip = ZipWriter::new(File::create(&partial).map_err(|e| format!("Couldn't write {}: {e}", target.display()))?);
        let packed = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated).large_file(true);
        zip.start_file("manifest.json", packed).map_err(err)?;
        zip.write_all(serde_json::to_string_pretty(manifest).map_err(err)?.as_bytes()).map_err(err)?;
        zip.start_file(data_name(), packed).map_err(err)?;
        std::io::copy(&mut File::open(data).map_err(err)?, &mut zip).map_err(err)?;
        for (name, path) in files {
            zip.start_file(name.as_str(), packed).map_err(err)?;
            std::io::copy(&mut File::open(path).map_err(err)?, &mut zip).map_err(err)?;
        }
        zip.finish().map_err(err)?;
        std::fs::rename(&partial, target).map_err(|e| format!("Couldn't write {}: {e}", target.display()))
    })();
    if result.is_err() {
        let _ = std::fs::remove_file(&partial);
    }
    result
}

fn open_zip(path: &Path) -> Result<ZipArchive<File>, String> {
    let file = File::open(path).map_err(|e| format!("Couldn't open {}: {e}", path.display()))?;
    ZipArchive::new(file).map_err(|_| format!("{} isn't a {} file.", path.display(), brand().name))
}

/// What the file holds. Refuses a file that isn't the app's, or one from a newer version.
pub fn read(path: &Path) -> Result<Manifest, String> {
    let not_ours = || format!("{} isn't a {} file.", path.display(), brand().name);
    let mut text = String::new();
    open_zip(path)?.by_name("manifest.json").map_err(|_| not_ours())?.read_to_string(&mut text).map_err(|_| not_ours())?;
    // Kind and format first: a newer file's manifest may have another shape.
    let raw: serde_json::Value = serde_json::from_str(&text).map_err(|_| not_ours())?;
    if !raw["kind"].as_str().is_some_and(is_kind) {
        return Err(not_ours());
    }
    if raw["format"].as_u64().is_some_and(|f| f > FORMAT as u64) {
        return Err(format!("This file was made by a newer {} (format {}): update the app to open it.", brand().name, raw["format"]));
    }
    serde_json::from_value(raw).map_err(|_| not_ours())
}

/// Reads a file just written all the way back: its database holds the same rows per table, and every file is whole.
pub fn verify(path: &Path, made: &Manifest) -> Result<(), String> {
    if read(path)? != *made {
        return Err("its manifest differs".into());
    }
    let mut zip = open_zip(path)?;
    let mut files = 0;
    for i in 0..zip.len() {
        let mut entry = zip.by_index(i).map_err(err)?;
        std::io::copy(&mut entry, &mut std::io::sink()).map_err(err)?; // reading to the end checks its CRC
        files += entry.name().is_ok_and(|n| kept_name(&n).is_some()) as usize;
    }
    if files != made.files {
        return Err(format!("{files} of {} files", made.files));
    }
    let scratch = scratch_file("verify.db");
    let result = (|| {
        let name = data_in(&zip).ok_or("The file's data is missing.")?;
        std::io::copy(&mut zip.by_name(&name).map_err(err)?, &mut File::create(&scratch).map_err(err)?).map_err(err)?;
        if count_rows(&connect(&scratch, false)?)? != made.tables {
            return Err("its rows differ".to_string());
        }
        Ok(())
    })();
    let _ = std::fs::remove_file(&scratch);
    result
}

/// "files/x.pdf" -> "x.pdf" when it's a plain file name in files/; else None.
fn kept_name(entry: &str) -> Option<&str> {
    let name = entry.strip_prefix(FILES)?.strip_prefix('/')?;
    let plain = !name.is_empty() && !name.contains(['/', '\\', ':']) && !name.starts_with('.');
    plain.then_some(name)
}

/// Unpacks a file's data (and its documents, when asked) into a new core folder, named `name`. The folder must be
/// new or empty; on any failure it's removed again.
pub fn import(path: &Path, folder: &Path, name: &str, with_files: bool) -> Result<Manifest, String> {
    let manifest = read(path)?;
    if !is_free(folder) {
        return Err(format!("{} already has files in it: an imported core needs a new folder.", folder.display()));
    }
    let result = (|| {
        let mut zip = open_zip(path)?;
        make_folders(folder)?;
        let database = database_in(folder);
        let inside = data_in(&zip).ok_or("The file's data is missing.")?;
        let mut data = zip.by_name(&inside).map_err(|_| "The file's data is missing.".to_string())?;
        std::io::copy(&mut data, &mut File::create(&database).map_err(err)?).map_err(err)?;
        drop(data);
        drop(connect(&database, false)?); // it's the app's database, or the import stops here
        if with_files {
            for i in 0..zip.len() {
                let mut entry = zip.by_index(i).map_err(err)?;
                let Ok(entry_name) = entry.name().map(|n| n.into_owned()) else { continue };
                let Some(file) = kept_name(&entry_name) else { continue };
                std::io::copy(&mut entry, &mut File::create(folder.join(FILES).join(file)).map_err(err)?).map_err(err)?;
            }
        }
        write_core_file(folder, &CoreFile { name: name.to_string(), ..manifest.core.clone() })
    })();
    if let Err(e) = result {
        let _ = std::fs::remove_dir_all(folder);
        return Err(e);
    }
    Ok(manifest)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fresh(tag: &str) -> PathBuf {
        let dir = scratch_file(tag);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn rows(db: &Path) -> Vec<String> {
        let conn = connect(db, false).unwrap();
        let mut st = conn.prepare("SELECT * FROM things ORDER BY rowid").unwrap();
        let n = st.column_count();
        let mut q = st.query([]).unwrap();
        let mut out = Vec::new();
        while let Some(r) = q.next().unwrap() {
            out.push((0..n).map(|i| format!("{:?}", r.get_ref(i).unwrap())).collect::<Vec<_>>().join(", "));
        }
        out
    }

    fn pack(path: &Path, entries: &[(&str, &[u8])]) {
        let mut zip = ZipWriter::new(File::create(path).unwrap());
        for (name, bytes) in entries {
            zip.start_file(*name, SimpleFileOptions::default()).unwrap();
            zip.write_all(bytes).unwrap();
        }
        zip.finish().unwrap();
    }

    #[test]
    fn a_core_goes_out_and_comes_back_the_same() {
        let root = fresh("roundtrip");
        let core = root.join("sam");
        make_folders(&core).unwrap();
        std::fs::write(core.join("files/jan.pdf"), b"january").unwrap();
        std::fs::write(core.join("files/.DS_Store"), b"mac").unwrap();
        std::fs::write(core.join("backups/allsight-2026-01-01.db"), b"old").unwrap();
        let conn = connect(&database_in(&core), true).unwrap();
        conn.execute_batch("CREATE TABLE things (id INTEGER PRIMARY KEY, name TEXT, size REAL);
            INSERT INTO things (name, size) VALUES ('one', 1.5), ('two', NULL), (NULL, 0);").unwrap();

        let file = root.join("sam.allsight");
        let made = export(&conn, &core, CoreFile::new("Sam".into(), Some("Sam Field".into()), "2025-01-01".into()), &file).unwrap();
        assert_eq!((made.tables["things"], made.files), (3, 1));
        assert!(!root.join("sam.partial").exists());
        assert_eq!(read(&file).unwrap(), made);
        verify(&file, &made).unwrap();

        let back = root.join("sam-2");
        import(&file, &back, "Sam again", true).unwrap();
        assert_eq!(rows(&database_in(&back)), rows(&database_in(&core)));
        assert_eq!(std::fs::read(back.join("files/jan.pdf")).unwrap(), b"january");
        assert!(std::fs::read_dir(back.join("backups")).unwrap().next().is_none(), "backups are never exported");
        let says: CoreFile = serde_json::from_str(&std::fs::read_to_string(back.join("core.json")).unwrap()).unwrap();
        assert_eq!(says, CoreFile::new("Sam again".into(), Some("Sam Field".into()), "2025-01-01".into()));

        let data_only = root.join("sam-3");
        import(&file, &data_only, "Data only", false).unwrap();
        assert!(!data_only.join("files/jan.pdf").exists());
        assert!(import(&file, &back, "Again", true).is_err(), "never into a folder with files");
        drop(conn);
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn a_copy_that_lacks_something_is_noticed() {
        let root = fresh("verify");
        let db = root.join("x.db");
        connect(&db, true).unwrap().execute_batch("CREATE TABLE t (id INTEGER); INSERT INTO t VALUES (1);").unwrap();
        let data = std::fs::read(&db).unwrap();
        let file = root.join("x.allsight");
        let says = |rows: i64, files: usize| Manifest {
            kind: kind(), format: FORMAT, app_version: "1".into(), made: "2026-01-01".into(),
            core: CoreFile::new("X".into(), None, "2026-01-01".into()), tables: BTreeMap::from([("t".into(), rows)]), files,
        };
        for (manifest, wrong) in [(says(1, 1), None), (says(2, 1), Some("rows differ")), (says(1, 2), Some("1 of 2 files"))] {
            pack(&file, &[("manifest.json", &serde_json::to_vec(&manifest).unwrap()), (data_name().as_str(), &data), ("files/a.txt", b"a")]);
            match wrong {
                None => verify(&file, &manifest).unwrap(),
                Some(why) => assert!(verify(&file, &manifest).unwrap_err().contains(why)),
            }
        }
        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn only_known_names_are_unpacked() {
        assert_eq!(kept_name("files/jan.pdf"), Some("jan.pdf"));
        for bad in ["files/../evil.pdf", "files/a/b.pdf", "files/..", "backups/x.db", "../x", "files/", "files", "filesx/a",
                    "files/C:evil", "files/a\\b.pdf", "files/.hidden", "data/allsight.db", "manifest.json"] {
            assert_eq!(kept_name(bad), None, "{bad}");
        }
    }

    #[test]
    fn other_files_are_refused() {
        let root = fresh("refuse");
        let file = root.join("x.allsight");
        std::fs::write(&file, b"hello").unwrap();
        assert!(read(&file).unwrap_err().contains("isn't a"));
        pack(&file, &[("manifest.json", br#"{"kind":"something-else","format":1}"#)]);
        assert!(read(&file).unwrap_err().contains("isn't a"));
        pack(&file, &[("manifest.json", br#"{"kind":"all-sight","format":99}"#)]);
        assert!(read(&file).unwrap_err().contains("newer"));

        // Ours by its manifest, but the data isn't: the half-made core is removed again.
        let manifest = br#"{"kind":"all-sight","format":1,"appVersion":"1","made":"2026-01-01","core":{"name":"X","format":1,"created":"2026-01-01"},"tables":{},"files":0}"#;
        pack(&file, &[("manifest.json", manifest), (data_name().as_str(), b"not a database")]);
        assert!(import(&file, &root.join("x"), "X", true).is_err());
        assert!(!root.join("x").exists());
        std::fs::remove_dir_all(&root).unwrap();
    }
}
