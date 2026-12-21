// PRIVACY CHECK: refuses real data in this repository. Run by the hooks in .githooks: pre-commit (the files) and
// commit-msg (the message).
//
//   node tools/privacy-check.mjs --staged    what is about to be committed (the hook's mode)
//   node tools/privacy-check.mjs --message <file>   the message about to be committed
//   node tools/privacy-check.mjs --tracked   every tracked file as it is now
//   node tools/privacy-check.mjs --history   every file and commit message ever committed, on every branch
//
// RULES
//   1. No data or picture files (databases, exports, documents, screenshots, videos, archives), except under the
//      paths .privacy-allow names ("path: src-tauri/icons/").
//   2. No text of 12 characters or more that one of the owner's cores holds, in any table but settings (shorter
//      ones are generic). Generic phrases that are long anyway can be allowed in .privacy-allow ("text: ...").
//   3. No project, card, chapter or note name of 5 characters or more, as whole words in any case: short ones say a lot about a
//      life. Ones too ordinary to refuse ("Reading") go in <workspace>/private/privacy-allow.txt, one per line: that
//      list is private too, so it isn't in .privacy-allow.
//   4. None of the words in <workspace>/private/privacy-terms.txt, one per line: a name, an address, a number...
//
// THIS FILE HOLDS NO DATA. The terms are read when it runs, from privacy-terms.txt and from the cores on this computer:
// the ones in <workspace>/vault, in Documents/Time Sight and Documents/All Sight (where the apps keep them unless told otherwise), in any folder
// listed in <workspace>/private/privacy-vaults.txt, and SIGHT_DB if set. A core in a folder named "demo" is made-up
// and skipped. In someone else's clone, or in CI, there are none and only rule 1 runs. But beside a workspace with a
// private/ or vault/ folder, finding no core is REFUSED: from 12-18 to 12-21 the real core was somewhere this didn't
// look, it said so in passing at every commit, and three real names went in.
// Findings name the file, the line and the kind ("core text #2"), never the value, so the report is safe to read and
// to paste. It can't see inside a picture: only pictures of the demo go under the allowed paths.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

const REPO = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf-8" }).trim();
const WORKSPACE = dirname(REPO);
const MIN_TEXT = 12;
const MIN_NAME = 5;
const DATA_FILE = /\.(db|sqlite3?|db-journal|sqbpro|allsight|timesight|pdf|docx?|csv|tsv|xlsx?|ods|ofx|qfx|qif|png|jpe?g|gif|webp|bmp|tiff?|heic|mp3|wav|m4a|mp4|mov|webm|mkv|zip|7z|rar)$/i;

// .privacy-allow: "path: <prefix>" and "text: <phrase>" lines; # starts a comment.
const allow = { paths: [], texts: new Set() };
const allowFile = join(REPO, ".privacy-allow");
if (existsSync(allowFile)) {
  for (const line of readFileSync(allowFile, "utf-8").split(/\r?\n/)) {
    const m = line.match(/^\s*(path|text):\s*(.+?)\s*$/);
    if (m && m[1] === "path") allow.paths.push(m[2]);
    else if (m) allow.texts.add(m[2]);
  }
}

// The terms to refuse, each with a kind and a number (the report shows those, never the term).
const lines = (file) => (existsSync(file) ? readFileSync(file, "utf-8").split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith("#")) : []);
const PRIVATE = join(WORKSPACE, "private");
const cores = [];
for (const vault of new Set([join(WORKSPACE, "vault"), join(homedir(), "Documents", "Time Sight"), join(homedir(), "Documents", "All Sight"), ...lines(join(PRIVATE, "privacy-vaults.txt"))])) {
  if (!existsSync(vault)) continue;
  for (const name of readdirSync(vault)) {
    const file = ["timesight.db", "allsight.db"].map((f) => join(vault, name, f)).find((f) => existsSync(f));
    if (name !== "demo" && file) cores.push(file);
  }
}
if (process.env.SIGHT_DB && existsSync(process.env.SIGHT_DB)) cores.push(process.env.SIGHT_DB);
if (!cores.length && (existsSync(PRIVATE) || existsSync(join(WORKSPACE, "vault")))) {
  console.error("PRIVACY CHECK: found no core to check against, so real names could slip through. List the folder that holds your cores in private/privacy-vaults.txt.");
  process.exit(1);
}
const texts = new Set(), names = new Set();
const ordinary = new Set([...allow.texts, ...lines(join(PRIVATE, "privacy-allow.txt"))].map((t) => t.toLowerCase()));
const NAMES = { projects: ["name"], blocks: ["label", "note"], chapters: ["name"], occasions: ["name"] };
const quoted = (name) => `"${name.replaceAll('"', '""')}"`;
for (const file of cores) {
  const db = new DatabaseSync(file, { readOnly: true });
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name <> 'settings'").all();
  for (const { name: table } of tables) {
    for (const { name: column } of db.prepare("SELECT name FROM pragma_table_info(?)").all(table)) {
      const c = quoted(column);
      for (const row of db.prepare(`SELECT DISTINCT ${c} AS v FROM ${quoted(table)} WHERE typeof(${c}) = 'text'`).all()) {
        const text = row.v.trim().replaceAll("\r\n", "\n");
        if (ordinary.has(text.toLowerCase())) continue;
        if (text.length >= MIN_TEXT) texts.add(text);
        if (text.length >= MIN_NAME && NAMES[table]?.includes(column)) names.add(text.toLowerCase());
      }
    }
  }
  db.close();
}
const terms = [...texts].map((text, i) => ({ kind: "core text", n: i + 1, text }));
[...names].forEach((t, i) => terms.push({ kind: "core name", n: i + 1, text: t, words: new RegExp(`(?<![\\p{L}\\p{N}])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu") }));
lines(join(PRIVATE, "privacy-terms.txt")).forEach((t, i) => terms.push({ kind: "private term", n: i + 1, text: t.toLowerCase(), anyCase: true }));

const findings = [];
const lineOf = (text, index) => text.slice(0, index).split("\n").length;
function checkName(path) {
  if (DATA_FILE.test(path) && !allow.paths.some((p) => path.startsWith(p))) findings.push(`${path}: a data or picture file`);
}
function checkText(where, raw) {
  const text = raw.replaceAll("\r\n", "\n");
  const lower = text.toLowerCase();
  for (const t of terms) {
    const index = t.words ? text.search(t.words) : (t.anyCase ? lower : text).indexOf(t.text);
    if (index >= 0) findings.push(`${where}:${lineOf(text, index)}: ${t.kind} #${t.n}`);
  }
}
const isBinary = (buf) => buf.subarray(0, 8000).includes(0);

const mode = process.argv[2] ?? "--staged";
const git = (args) => execFileSync("git", args, { cwd: REPO, maxBuffer: 1 << 30 });
let scanned = 0;
if (mode === "--staged" || mode === "--tracked") {
  const paths = (mode === "--staged" ? git(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"]) : git(["ls-files", "-z"]))
    .toString("utf-8").split("\0").filter(Boolean);
  for (const path of paths) {
    checkName(path);
    const buf = mode === "--staged" ? git(["show", `:${path}`]) : readFileSync(join(REPO, path));
    if (!isBinary(buf)) checkText(path, buf.toString("utf-8"));
    scanned++;
  }
} else if (mode === "--message") {
  checkText("the commit message", readFileSync(process.argv[3], "utf-8"));
  scanned++;
} else if (mode === "--history") {
  // Every blob reachable from any ref, once, with a path it had; then every commit message.
  const seen = new Map();
  for (const line of git(["rev-list", "--objects", "--all"]).toString("utf-8").split("\n")) {
    const [sha, ...rest] = line.split(" ");
    if (sha && rest.length && !seen.has(sha)) seen.set(sha, rest.join(" "));
  }
  const shas = [...seen.keys()];
  const out = spawnSync("git", ["cat-file", "--batch"], { cwd: REPO, input: shas.join("\n") + "\n", maxBuffer: 1 << 30 }).stdout;
  let at = 0;
  while (at < out.length) {
    const nl = out.indexOf(10, at);
    const [sha, type, size] = out.subarray(at, nl).toString().split(" ");
    const body = out.subarray(nl + 1, nl + 1 + Number(size));
    at = nl + 1 + Number(size) + 1;
    if (type !== "blob") continue;
    const path = seen.get(sha);
    checkName(path);
    if (!isBinary(body)) checkText(`${path} (blob ${sha.slice(0, 8)})`, body.toString("utf-8"));
    scanned++;
  }
  for (const entry of git(["log", "--all", "--format=%H%x00%B%x01"]).toString("utf-8").split("\x01")) {
    const [sha, message] = entry.trim().split("\0");
    if (sha && message) checkText(`commit ${sha.slice(0, 8)} message`, message);
  }
} else {
  console.error("Usage: node tools/privacy-check.mjs [--staged | --message <file> | --tracked | --history]");
  process.exit(2);
}

const unique = [...new Set(findings)];
const source = terms.length ? `${cores.length} core(s), ${terms.length} terms` : "no terms found: file types only";
if (unique.length) {
  console.error(`PRIVACY CHECK: ${unique.length} finding(s) in ${scanned} file(s) (${source}):`);
  for (const f of unique) console.error("  " + f);
  console.error("Nothing private may be committed. Fix the lines above (made-up values), or allow a generic phrase or path in .privacy-allow.");
  process.exit(1);
}
console.log(`privacy check (${mode.slice(2)}): ${scanned} file(s) clean (${source}).`);
