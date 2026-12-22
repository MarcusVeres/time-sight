// THE RUST SHELL. Kept thin on purpose: the app is Svelte + TypeScript (src/), and Rust only does what
// a web page can't: open the window, reach the SQLite database, read and write files.
//
//   brand.rs     the app's name and its files' word (brand.json)
//   cores.rs     cores: folders holding one person's data (open, create, list, rename, delete, export, import)
//   package.rs   a core in one file (.timesight, or .allsight from the lab): packing and unpacking
//   database.rs  the open core's database: query (reads only), write (one transaction, after a daily backup)
// Plugins: opener, dialog, and on desktops the updater (it goes online only when the person checks: lib/updates.ts)
// and process (to restart after an update).

use std::sync::Mutex;

mod brand;
mod cores;
mod database;
mod package;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(database::Database(Mutex::new(None)))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            #[cfg(desktop)]
            app.handle().plugin(tauri_plugin_updater::Builder::new().build())?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            cores::open_core, cores::open_demo, cores::create_core, cores::list_cores, cores::close_core, cores::rename_core,
            cores::delete_core, cores::export_core, cores::read_package, cores::import_core, cores::database_from_env,
            database::query, database::write
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
