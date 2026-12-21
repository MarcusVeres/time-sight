// THE PRIVACY GUARD (tools/privacy-check.mjs), on a made-up workspace: a repo beside a vault and a private folder.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, expect, it } from "vitest";

const GUARD = resolve("tools/privacy-check.mjs");
const workspace = mkdtempSync(join(tmpdir(), "sight-guard-"));
const repo = join(workspace, "repo");
// Without git's own variables: run from a hook, they'd point at the real repo.
// A home of its own too, so the cores in this computer's real Documents aren't read.
const home = join(workspace, "home");
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("GIT_") && k !== "SIGHT_DB")), HOME: home, USERPROFILE: home };

function core(name: string, text: string, vault = join(workspace, "vault")) {
  mkdirSync(join(vault, name), { recursive: true });
  const db = new DatabaseSync(join(vault, name, "allsight.db"));
  db.exec("CREATE TABLE things (name TEXT); CREATE TABLE settings (key TEXT, value TEXT)");
  db.prepare("INSERT INTO things VALUES (?), ('short')").run(text);
  db.prepare("INSERT INTO settings VALUES ('look', 'a long setting value')").run();
  db.close();
}

/** Stages one file and runs the guard as the hook does. */
function check(file: string, text: string) {
  writeFileSync(join(repo, file), text);
  execFileSync("git", ["add", "-f", file], { cwd: repo, env });
  const { status, stderr } = spawnSync(process.execPath, ["--no-warnings", GUARD, "--staged"], { cwd: repo, env, encoding: "utf-8" });
  execFileSync("git", ["rm", "-q", "-f", "--cached", file], { cwd: repo, env });
  return { refused: status === 1, said: stderr };
}

beforeAll(() => {
  mkdirSync(join(workspace, "private"), { recursive: true });
  mkdirSync(repo);
  execFileSync("git", ["init", "-q"], { cwd: repo, env });
  writeFileSync(join(repo, ".privacy-allow"), "path: ok.png\n");
  writeFileSync(join(workspace, "private", "privacy-terms.txt"), "# words\nElm Street\n");
  core("sam", "BLUE HERON LANE 42");
  core("demo", "MADE UP DEMO TEXT");
  core("home", "RED MAPLE COURT 9", join(home, "Documents", "All Sight"));
  const db = new DatabaseSync(join(home, "Documents", "All Sight", "home", "allsight.db"));
  db.exec("CREATE TABLE projects (name TEXT); CREATE TABLE blocks (label TEXT, note TEXT); INSERT INTO projects VALUES ('Mend + Sew'), ('Rowing'), ('Tea'); INSERT INTO blocks VALUES ('Mend + Sew', 'Attic')");
  db.close();
  writeFileSync(join(workspace, "private", "privacy-allow.txt"), "Rowing\n");
});
afterAll(() => rmSync(workspace, { recursive: true, force: true }));

it("lets made-up and generic text through", () => {
  expect(check("a.ts", "short; a long setting value; MADE UP DEMO TEXT").refused).toBe(false);
  expect(check("ok.png", "x").refused).toBe(false);
});

it("refuses a core's text and the private words, without repeating them", () => {
  const one = check("a.ts", "// fine\nconst x = 'BLUE HERON LANE 42';");
  expect(one.refused).toBe(true);
  expect(one.said).toContain("a.ts:2: core text #1");
  expect(one.said).not.toContain("HERON");
  expect(check("a.md", "lives on elm street").said).toContain("a.md:1: private term #1");
});

it("refuses data and picture files", () => {
  for (const file of ["x.db", "x.csv", "x.allsight", "x.timesight", "shot.PNG"]) expect(check(file, "x").refused, file).toBe(true);
});

it("reads the cores in Documents too, where the app keeps them", () => {
  expect(check("a.ts", "at RED MAPLE COURT 9").refused).toBe(true);
});

it("refuses short names, whole words in any case; not very short ones, nor the ones privately allowed", () => {
  const one = check("a.ts", 'hint("mend + sew")');
  expect(one.said).toContain("a.ts:1: core name");
  expect(one.said).not.toContain("sew");
  expect(check("a.ts", "up in the attic").refused).toBe(true);
  expect(check("a.ts", "tea, rowing, atticus").refused).toBe(false);
});

it("refuses a commit message that holds a name", () => {
  const message = (text: string) => {
    writeFileSync(join(workspace, "message.txt"), text);
    return spawnSync(process.execPath, ["--no-warnings", GUARD, "--message", join(workspace, "message.txt")], { cwd: repo, env, encoding: "utf-8" }).status;
  };
  expect(message('Types ("Mend + Sew" suggests one)')).toBe(1);
  expect(message("Types, with a suggestion")).toBe(0);
});

it("refuses to pass when it finds no core beside a workspace; a plain clone only checks file types", () => {
  const other = mkdtempSync(join(tmpdir(), "sight-guard-")), clone = join(other, "repo"), empty = { ...env, HOME: other, USERPROFILE: other };
  mkdirSync(clone);
  execFileSync("git", ["init", "-q"], { cwd: clone, env: empty });
  const run = () => spawnSync(process.execPath, ["--no-warnings", GUARD, "--staged"], { cwd: clone, env: empty, encoding: "utf-8" });
  expect(run().status).toBe(0);
  mkdirSync(join(other, "private"));
  expect(run().status).toBe(1);
  expect(run().stderr).toContain("found no core");
  rmSync(other, { recursive: true, force: true });
});
