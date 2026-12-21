// THE BRAND: the app's name and the word its files take (brand.json at the root). The product is Time Sight; its private
// lab, All Sight, differs by that file and src-tauri/tauri.conf.json only. Anything a person reads says `name`.

import brand from "../../brand.json";

export const NAME: string = brand.name;
/** "timesight": an exported file's type (.timesight), and the start of what this computer remembers. */
export const FILE: string = brand.file;
/** Exported files either app can open: this one's first. */
export const FILE_TYPES: string[] = [...new Set([FILE, "timesight", "allsight"])];
