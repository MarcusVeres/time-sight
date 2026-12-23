// SMOKE TEST: the whole round in a real window. Makes a core, opens the plan screen, changes the theme, reloads,
// exports, deletes, imports it back, and runs axe-core (accessibility) on every screen on the way, in both themes. Screenshots go to the scratch folder.
//   1. node tools/test-window.mjs <scratch folder>      (leave it running)
//   2. node tools/smoke.mjs <scratch folder>
// Everything it makes is inside the scratch folder, except the deleted core's folder: that goes to the Recycle Bin.
// The system's open and save dialogs can't be clicked by a script: they're answered at the network level (CDP Fetch).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { connect, sleep } from "./window.mjs";

const out = resolve(process.argv[2] ?? "");
if (!process.argv[2]) { console.error("Usage: node tools/smoke.mjs <scratch folder>"); process.exit(2); }
const vault = join(out, "vault");
const brand = JSON.parse(readFileSync("brand.json", "utf8"));
const exported = join(out, `sam.${brand.file}`);

const w = await connect();
await w.js(`window.__TAURI_INTERNALS__.invoke("close_core")`); // left open by the last run: its files are in use
rmSync(vault, { recursive: true, force: true });
rmSync(exported, { force: true });
mkdirSync(vault, { recursive: true });
const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf-8");
let failed = 0;
function check(what, ok, detail = "") {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail && !ok ? `: ${detail}` : ""}`);
  if (!ok) failed++;
}

// Dialogs: the next one answers with this path.
let answer = null;
let calls = 0, opens = 0; // every IPC request, and how many opened a core (counted at the network level)
await w.send("Fetch.enable", { patterns: [{ urlPattern: "*ipc.localhost*" }] });
w.on(({ method, params }) => {
  if (method !== "Fetch.requestPaused") return;
  calls++;
  if (/open_core/.test(decodeURIComponent(params.request.url))) opens++;
  if (params.request.method === "POST" && /dialog/.test(decodeURIComponent(params.request.url))) {
    const headers = { "Content-Type": "application/json", "Tauri-Response": "ok", "Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "Tauri-Response" };
    w.send("Fetch.fulfillRequest", { requestId: params.requestId, responseCode: 200, body: Buffer.from(JSON.stringify(answer)).toString("base64"),
      responseHeaders: Object.entries(headers).map(([name, value]) => ({ name, value })) });
  } else w.send("Fetch.continueRequest", { requestId: params.requestId });
});

const click = (label) => w.js(`(() => { const b = [...document.querySelectorAll("button")].find((b) => (b.ariaLabel ?? b.textContent).trim().startsWith(${JSON.stringify(label)}));
  if (!b) throw new Error("no button " + ${JSON.stringify(label)}); b.click(); })()`);
const type = (text) => w.js(`(() => { const i = document.querySelector("input.field"); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
const shows = (text) => w.until(`document.body.innerText.includes(${JSON.stringify(text)})`, `"${text}" on the screen`);
const theme = () => w.js(`document.documentElement.dataset.theme`);
const pick = (label, value) => w.js(`(() => { const s = document.querySelector(${JSON.stringify(`select[aria-label="${label}"]`)});
  s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
const onPlan = () => w.until(`!!document.querySelector('input[placeholder="Let me pencil you in…"]')`, "the plan screen");
const ask = (sql) => w.js(`window.__TAURI_INTERNALS__.invoke("query", { sql: ${JSON.stringify(sql)}, params: [] })`);
/** Types into an input (by its label) and presses a key there. */
const typeIn = (label, text, key = "Enter") => w.js(`(() => { const i = document.querySelector(${JSON.stringify(`input[aria-label="${label}"]`)});
  i.focus(); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event("input", { bubbles: true }));
  i.dispatchEvent(new KeyboardEvent("keydown", { key: ${JSON.stringify(key)}, bubbles: true })); })()`);
/** A point on day i of the calendar at an hour: the hours wrap (five days tall), so in the copy that's in view. */
// A point at an hour of a day, on screen: the calendar shows only as many hours as the window has room for (the zoom
// sets their size), so an hour out of sight is scrolled to first, the middle copy's, as a person would.
const pointAt = (i, hour) => w.js(`(() => { const r = document.querySelector('.track[data-day="${i}"]').getBoundingClientRect(), c = document.querySelector(".cal").getBoundingClientRect();
  const head = document.querySelector(".dh").getBoundingClientRect().bottom, strips = [...document.querySelectorAll(".hours")].map((s) => s.getBoundingClientRect());
  const ys = [2, 3, 1, 4, 0].map((k) => strips[k].top + strips[k].height * ${hour} / 24), y = ys.find((y) => y > head + 4 && y < c.bottom - 4);
  return { x: r.left + r.width / 2, y: y ?? ys[0], seen: y !== undefined }; })()`);
async function hourPoint(i, hour) {
  const p = await pointAt(i, hour);
  if (p.seen) return p;
  await w.js(`(() => { const c = document.querySelector(".cal"), s = document.querySelectorAll(".hours")[2].getBoundingClientRect(), box = c.getBoundingClientRect();
    c.scrollTop += s.top + s.height * ${hour} / 24 - (box.top + box.bottom) / 2; return 1; })()`);
  await sleep(400);
  return pointAt(i, hour);
}
const mouse = (type, p) => w.js(`(() => { const t = document.elementFromPoint(${p.x}, ${p.y});
  t.dispatchEvent(new MouseEvent(${JSON.stringify(type)}, { bubbles: true, button: 0, clientX: ${p.x}, clientY: ${p.y} })); return t.className; })()`);

/** A screenshot, and nothing for axe to complain about. Colours come from the theme (the core's look), not the system. */
async function look(name) {
  await sleep(300); // colors settle
  await w.js(`${axe};1`);
  const found = await w.js(`axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] })
    .then((r) => r.violations.map((v) => v.id + " " + v.nodes.map((n) => n.target.join(" ")).join(", ")))`);
  check(`${name}: accessible`, found.length === 0, found.join("; "));
  writeFileSync(join(out, `${name}.png`), await w.screenshot());
}

await w.js(`localStorage.clear(); sessionStorage.clear(); localStorage.setItem(${JSON.stringify(brand.file + ".vault")}, ${JSON.stringify(vault)}); location.href = "/"; 1`);
// The title screen: light and dark, every place on the menu, and nothing to continue yet.
const menu = () => w.js(`[...document.querySelectorAll("nav b")].map((b) => b.textContent).join()`);
await shows("Let me pencil you in.");
check("the menu is a game's, with nothing to continue", (await menu()) === "Demo,New,Load,Settings,About,Quit", await menu());
await click("Light");
await w.until(`document.documentElement.dataset.theme === "crayola-light"`, "a light title");
await look("title-light");
await click("Dark");
await w.until(`document.documentElement.dataset.theme === "solar-dark"`, "a dark title");
await look("title-dark");
await w.js(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })); document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })); 1`);
check("the arrow keys walk the menu", (await w.js(`document.activeElement.querySelector("b")?.textContent`)) === "New");
for (const [place, said] of [["Settings", "Saves in"], ["About", "Your data never leaves your computer"], ["Load", "Nothing saved on this computer yet."]]) {
  await click(place);
  await shows(said);
  await look(`title-${place.toLowerCase()}`);
  await w.js(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); 1`);
  await w.until(`!!document.querySelector("nav")`, "the menu again");
}

// The demo: a full life, in the look picked, that can be changed; left, it's gone, and nothing was written anywhere.
await click("Demo");
await onPlan();
await shows("A made-up life");
await w.until(`document.querySelectorAll(".card").length > 8`, "the demo's cards");
check("the demo opens in the look picked, in a chapter under way", (await theme()) === "solar-dark" && (await w.js(`!!document.querySelector(".dh.today")`)));
check("every card in the demo can be read: its name is there", await w.js(`[...document.querySelectorAll(".card .t")].length > 8 && [...document.querySelectorAll(".card .t")].every((t) => t.getBoundingClientRect().width > 20)`));
check("nothing sticks out of the sides", await w.js(`[...document.querySelectorAll("aside.side")].every((a) => a.scrollWidth <= a.clientWidth)`));
await look("demo");
// The theme pack: the demo in each, readable and accessible.
for (const [theme, palette] of [["pastel-paper", "pastel"], ["rose-evening", "rose"], ["neon-night", "neon"], ["universe", "universe"]]) {
  await click("Settings");
  await pick("Theme", theme);
  await w.until(`document.documentElement.dataset.theme === "${palette}"`, `the ${theme} theme`);
  await click("Settings");
  await look(`demo-${theme}`);
}
await w.js(`window.__TAURI_INTERNALS__.invoke("write", { steps: [{ sql: "DELETE FROM blocks", params: [] }] }).then(() => 1)`);
await w.js(`location.reload(); 1`);
await sleep(500);
await shows("A made-up life");
await w.until(`document.querySelectorAll(".card").length === 0`, "the demo changed, still open after a reload");
await click("Leave");
await w.until(`!!document.querySelector("nav")`, "the title again");
check("the demo leaves nothing behind", readdirSync(vault).length === 0 && !(await menu()).includes("Continue"), readdirSync(vault).join());
await click("Demo");
await w.until(`document.querySelectorAll(".card").length > 8`, "a fresh demo");
await click("Settings");
check("the demo can't be exported", !(await w.js(`[...document.querySelectorAll("button")].some((b) => b.textContent.startsWith("Export"))`)));
await click("Leave the demo");
await w.until(`!!document.querySelector("nav")`, "the title again");

// New: a name.
await click("New");
await shows("What's your name?");
await w.js(`(() => { const i = document.querySelector("#new-name"); i.value = "Sam"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
await look("title-new");
await click("Start");
// The first chapter: drawn on the months around today, over New Year or not; it pulses; a click goes in.
const day = (n) => w.js(`(() => { const d = new Date(); d.setDate(d.getDate() + ${n}); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })()`);
const pullDays = async (a, b) => { const [from, to] = [await day(a), await day(b)];
  await w.js(`(() => { const fire = (d, type, buttons) => { const r = document.querySelector('.day[data-date="' + d + '"]').getBoundingClientRect(), p = { clientX: r.left + r.width / 2, clientY: r.top + r.height * .7 };
    document.elementFromPoint(p.clientX, p.clientY).dispatchEvent(new PointerEvent(type, { ...p, button: 0, buttons, bubbles: true, cancelable: true })); };
    fire("${from}", "pointerdown", 1); fire("${to}", "pointermove", 1); fire("${to}", "pointerup", 0); })()`); };
const firsts = async () => (await ask("SELECT first || ' ' || last AS d FROM chapters")).map((c) => c.d).join();
await shows("Hello, Sam. Let's draw your first chapter.");
check("this month is in the middle, and a pencil shows how", (await w.js(`[...document.querySelectorAll(".map .row[data-month]")].map((r) => r.dataset.month)[2]`)) === (await day(0)).slice(0, 7) && (await w.js(`document.querySelectorAll(".coach").length`)) > 0);
await look("first-draw");
await pullDays(-8, -3);
await shows("Those days are over.");
check("days that are over make no chapter", (await firsts()) === "");
await click("Create one for me");
await shows("There it is: your first chapter.");
check("one made for them is a week from today", (await firsts()) === `${await day(0)} ${await day(6)}`, await firsts());
await click("Draw it again");
await shows("Let's draw your first chapter.");
check("drawing again starts clean", (await firsts()) === "");
await pullDays(0, 11);
await shows("Click it to go in.");
check("the chapter has the days pulled over", (await firsts()) === `${await day(0)} ${await day(11)}`, await firsts());
await look("first-enter");
await w.js(`location.reload(); 1`);
await sleep(500);
await shows("Click it to go in.");
check("left halfway, it goes on where it was, and the chapter pulses", await w.js(`!!document.querySelector(".band.pulse")`));
await w.js(`document.querySelector(".map .name").click()`);
await onPlan();
await shows("Click a time, and type what you'd like to do.");
check("a click goes in, and the guide is over", (await w.js(`document.querySelectorAll(".dh .tile").length`)) === 12 && (await ask("SELECT value FROM settings WHERE key = 'guide'"))[0].value === '"none"');
await look("first-minute");
// The checks below know this chapter: twelve days, called Sam, weeks from Monday.
await w.js(`window.__TAURI_INTERNALS__.invoke("write", { steps: [{ sql: "UPDATE chapters SET name = 'Sam', eating = 2.5", params: [] }] }).then(() => 1)`);
await click("Settings");
await pick("Weeks begin on", "1");
await shows("Weeks begin on Monday");
await click("Settings");
await shows("Budgets");
check("a new core opens in Code at Night", (await theme()) === "solar-dark", await theme());
await look("plan-dark");
await click("Settings");
await shows("Color palette");
check("Settings name the theme", await w.js(`document.querySelector('select[aria-label="Theme"]').selectedOptions[0].textContent`) === "\u263E\uFE0E Code at Night");
await shows(`${brand.name} ${JSON.parse(readFileSync("package.json", "utf8")).version}`);
await look("settings");
// Updates go online only when asked: the button checks, and says what it found (this copy is a test build: whichever answer).
check("nothing is checked until asked", await w.js(`[...document.querySelectorAll("button")].some((b) => b.textContent === "Check for updates")`));
await click("Check for updates");
await w.until(`["This is the newest version.", " is ready.", "Couldn't check for updates"].some((t) => document.querySelector(".updates").innerText.includes(t))`, "an answer about updates", 30);
await pick("Theme", "marcus-bright");
await w.until(`document.documentElement.dataset.theme === "crayola-light"`, "Whiteboard");
await shows("Theme: Whiteboard");
check("Whiteboard writes in a marker hand, smaller", await w.js(`getComputedStyle(document.body).fontFamily.includes("Shantell Sans") && document.documentElement.style.getPropertyValue("--fs") === "0.7"`));
// Each theme remembers its changes: marked "(changed)", back when picked again, and Reset puts it back as it comes.
const fs = () => w.js(`document.documentElement.style.getPropertyValue("--fs")`);
const themeText = () => w.js(`document.querySelector('select[aria-label="Theme"]').selectedOptions[0].textContent`);
await w.js(`(() => { const i = document.querySelector('input[aria-label="Text size"]'); i.value = "90"; i.dispatchEvent(new Event("change", { bubbles: true })); })()`);
await shows("Text size: 90%");
await w.until(`document.querySelector('select[aria-label="Theme"]').selectedOptions[0].textContent.endsWith("(changed)")`, "Whiteboard marked as changed");
await pick("Theme", "universe");
await w.until(`document.documentElement.dataset.theme === "universe"`, "Universe");
await pick("Theme", "marcus-bright");
await w.until(`document.documentElement.dataset.theme === "crayola-light"`, "Whiteboard again");
check("a theme picked again brings back its changes", (await fs()) === "0.9", await fs());
await click("Reset Whiteboard");
await shows("Whiteboard, as it comes");
check("Reset puts the theme back as it comes, no longer marked", (await fs()) === "0.7" && !(await themeText()).includes("(changed)") && !(await w.js(`[...document.querySelectorAll("button")].some((b) => b.textContent.startsWith("Reset "))`)), `${await fs()} ${await themeText()}`);
await look("plan-bright");
await w.js(`location.reload(); 1`);
await sleep(500);
await onPlan();
check("the theme stays after a reload", (await theme()) === "crayola-light", await theme());

// The calendar: two made-up blocks today, through the app's own write path, then the page again.
const today = await w.js(`(() => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); })()`);
await w.js(`window.__TAURI_INTERNALS__.invoke("write", { steps: [
  { sql: "INSERT INTO projects (name, color) VALUES ('Garden', 1)", params: [] },
  { sql: "INSERT INTO blocks (project_id, label, day, starts, ends) VALUES ((SELECT id FROM projects WHERE name = 'Garden'), 'Weeding', ?, 10, 12)", params: [${JSON.stringify(today)}] },
  { sql: "INSERT INTO blocks (project_id, label, day, starts, ends) VALUES ((SELECT id FROM projects WHERE name = 'Garden'), 'Mulch', ?, 15, 16)", params: [${JSON.stringify(today)}] },
  { sql: "INSERT INTO budgets (chapter_id, project_id, hours) SELECT 1, id, 6 FROM projects", params: [] }] }).then(() => 1)`);
await w.js(`location.reload(); 1`);
await sleep(500);
await onPlan();
await w.until(`document.querySelectorAll(".card:not([aria-hidden])").length === 2`, "two cards");
const card = (label) => `document.querySelector('.card[data-label="${label}"]')`;
check("then the second step's hint", await w.js(`document.querySelector(".hint")?.textContent`) === "Did it? Tick the box in its corner.");
check("the calendar opens with the day's end, the seam, at the foot of the view", await w.js(`(() => { const c = document.querySelector(".cal").getBoundingClientRect();
  return [...document.querySelectorAll(".seam")].some((s) => Math.abs(s.getBoundingClientRect().top - c.bottom) < 12); })()`));
await w.js(`${card("Weeding")}.querySelector(".tick").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })); 1`);
await shows("Weeding: done");
await w.until(`${card("Weeding")}.classList.contains("done")`, "Weeding drawn done");
check("both steps taken: no more hints", !(await w.js(`!!document.querySelector(".hint")`)));
await look("calendar");
await w.js(`${card("Mulch")}.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 1 })); 1`);
await shows("Erased Mulch");
await w.until(`!${card("Mulch")}`, "Mulch gone");
await click("Undo");
await shows("Mulch is back");
await w.until(`!!${card("Mulch")}`, "Mulch back");

// Pencil in: a new thing, placed with a click; "Project: note" a card of it with a note; a dragged stretch filled with another.
await typeIn("Pencil something in", "Piano");
await shows("Click a time for Piano");
let p19 = await hourPoint(0, 19.3);
await mouse("mousedown", p19); await mouse("mouseup", p19);
await w.until(`!!${card("Piano")}`, "a Piano card");
await shows("Pencilled Piano");
check("a click places to the quarter hour", (await ask("SELECT starts FROM blocks WHERE label = 'Piano'"))[0]?.starts === 19.25,
  JSON.stringify(await ask("SELECT starts FROM blocks WHERE label = 'Piano'")));
await typeIn("Pencil something in", "Piano: scales");
let p20 = await hourPoint(0, 20.6);
await mouse("mousedown", p20); await mouse("mouseup", p20);
await w.until(`[...document.querySelectorAll(".card .n")].some((n) => n.textContent === "scales")`, "a Piano card with the note scales");
check("Piano: scales is a Piano card noted scales", (await ask("SELECT COUNT(*) AS n FROM blocks WHERE label = 'Piano' AND note = 'scales'"))[0].n === 1);
check("one Piano project, not two", (await ask("SELECT COUNT(*) AS n FROM projects WHERE name = 'Piano'"))[0].n === 1);
const from = await hourPoint(1, 9), to = await hourPoint(1, 10.75);
await mouse("mousedown", from); await mouse("mousemove", to); await mouse("mouseup", to);
await shows("I'll fill this with");
await typeIn("Fill it with", "Novel");
await w.until(`!!${card("Novel")}`, "a Novel card");
check("Novel joins the budget with its 1.75 hours (a stretch picked to the quarter hour)", (await ask("SELECT b.hours AS budget FROM budgets b JOIN projects p ON p.id = b.project_id WHERE p.name = 'Novel'"))[0]?.budget === 1.75,
  JSON.stringify(await ask("SELECT b.hours AS budget FROM budgets b JOIN projects p ON p.id = b.project_id WHERE p.name = 'Novel'")));
await look("pencil-in");

// The sides: the budgets as a treemap, the projects with their budgets, the insights.
check("the Given out treemap has a box per budget", (await w.js(`document.querySelectorAll('[aria-label="Given out"] .box').length`)) === 3);
await w.js(`document.querySelector('[aria-label="Given out"] .box').dispatchEvent(new MouseEvent("mouseenter", { clientX: 100, clientY: 200 })); 1`);
await w.until(`document.querySelector(".tip")?.textContent.includes("budgeted")`, "a treemap tooltip");
await w.js(`document.querySelector('[aria-label="Given out"] .box').dispatchEvent(new MouseEvent("mouseleave")); 1`);
await click("More time for Piano");
await shows("Piano: 2 h budgeted");
await shows("Where the time goes");
await look("sides");

// The review's findings, each pinned. A write doesn't reopen the core:
const callsBefore = calls, opensBefore = opens;
const gardenBefore = (await ask("SELECT b.hours AS budget FROM budgets b JOIN projects p ON p.id = b.project_id WHERE p.name = 'Garden'"))[0].budget;
await w.js(`(() => { const b = document.querySelector('[aria-label="More time for Garden"]'); b.click(); b.click(); b.click(); })()`);
await w.until(`document.body.innerText.includes("Garden: ")`, "the budget message");
await sleep(800);
check("three quick clicks add three hours", (await ask("SELECT b.hours AS budget FROM budgets b JOIN projects p ON p.id = b.project_id WHERE p.name = 'Garden'"))[0].budget === gardenBefore + 3);
check("the request counter sees the writes", calls > callsBefore, String(calls - callsBefore));
check("a write doesn't reopen the core", opens === opensBefore, String(opens - opensBefore));
// A project stepped down to 0 / 0 goes, with Undo:
await w.js(`window.__TAURI_INTERNALS__.invoke("write", { steps: [{ sql: "INSERT INTO projects (name, color) VALUES ('Spare', 4)", params: [] }, { sql: "INSERT INTO budgets (chapter_id, project_id, hours) VALUES (1, last_insert_rowid(), 1)", params: [] }] }).then(() => 1)`);
await w.js(`location.reload(); 1`);
await sleep(500);
await onPlan();
await click("Less time for Spare");
await shows("Removed Spare");
await w.until(`!document.querySelector('[aria-label="Less time for Spare"]')`, "Spare gone from the list");
await click("Undo");
await shows("Spare is back");
check("Undo puts Spare back with its hour", (await ask("SELECT b.hours AS budget FROM budgets b JOIN projects p ON p.id = b.project_id WHERE p.name = 'Spare'"))[0]?.budget === 1);
await click("Less time for Novel");
await shows("Novel: ");
check("a project with time placed stays at any budget", (await ask("SELECT COUNT(*) AS n FROM projects WHERE name = 'Novel'"))[0].n === 1);
// Escape during a drag leaves the card where it was:
const wBox = await w.js(`(() => { const r = ${card("Weeding")}.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 12 }; })()`);
const other = await hourPoint(3, 10);
await w.js(`(() => { const c = ${card("Weeding")}; c.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, clientX: ${wBox.x}, clientY: ${wBox.y} }));
  window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, buttons: 1, clientX: ${other.x}, clientY: ${other.y} }));
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: ${other.x}, clientY: ${other.y} })); })()`);
await sleep(600);
check("Escape during a drag moves nothing", (await ask("SELECT day FROM blocks WHERE label = 'Weeding'"))[0].day === today);
// Escape during a project's rename keeps its name; a right click during a card's rename keeps its label:
await w.js(`document.querySelector('aside[aria-label="Budgets"] span.name').dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); 1`);
await w.until(`!!document.querySelector('input[aria-label^="New name for"]')`, "the project rename box");
await w.js(`(() => { const i = document.querySelector('input[aria-label^="New name for"]'); i.value = "Yard"; i.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); })()`);
await sleep(600);
check("Escape cancels a project's rename", (await ask("SELECT COUNT(*) AS n FROM projects WHERE name = 'Yard'"))[0].n === 0);
await w.js(`${card("Weeding")}.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); 1`);
await w.until(`!!document.querySelector('input[aria-label="New name"]')`, "the card rename box");
await w.js(`(() => { document.querySelector('input[aria-label="New name"]').value = "Hoe"; document.querySelector(".app").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })); })()`);
await sleep(600);
check("a right click cancels a card's rename", (await ask("SELECT COUNT(*) AS n FROM blocks WHERE label = 'Hoe'"))[0].n === 0);
// One name everywhere: renaming the project renames its cards that carry its name; a card renames the project back.
await w.js(`[...document.querySelectorAll('aside[aria-label="Budgets"] span.name')].find((s) => s.textContent === "Piano").dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); 1`);
await w.until(`!!document.querySelector('input[aria-label="New name for Piano"]')`, "Piano's rename box");
await w.js(`(() => { const i = document.querySelector('input[aria-label="New name for Piano"]'); i.value = "Keys"; i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); })()`);
await shows("Renamed Piano to Keys");
await w.until(`!!${card("Keys")}`, "the Piano card renamed Keys");
check("both Piano cards follow the project, and the note stays", (await ask("SELECT COUNT(*) AS n FROM blocks WHERE label = 'Keys'"))[0].n === 2
  && (await ask("SELECT COUNT(*) AS n FROM blocks WHERE label = 'Keys' AND note = 'scales'"))[0].n === 1);
await w.js(`${card("Keys")}.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); 1`);
await w.until(`!!document.querySelector('input[aria-label="New name"]')`, "the Keys card's rename box");
await w.js(`(() => { const i = document.querySelector('input[aria-label="New name"]'); i.value = "Piano"; i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); })()`);
await shows("Renamed Keys to Piano");
check("a card named after its project renames the project", (await ask("SELECT COUNT(*) AS n FROM projects WHERE name = 'Piano'"))[0].n === 1);
// A note: Tab from the name to the note, Enter saves it; it shows under the name.
await w.js(`${card("Weeding")}.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); 1`);
await w.until(`!!document.querySelector('input[aria-label="Note"]')`, "the note box");
await w.js(`(() => { const n = document.querySelector('input[aria-label="Note"]'); n.focus(); n.value = "compost"; n.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); })()`);
await shows("Note: compost");
await w.until(`${card("Weeding")}?.querySelector(".n")?.textContent === "compost"`, "the note under Weeding");
// The fill pop-up closes on a click elsewhere:
const gap = await hourPoint(5, 13);
await mouse("mousedown", gap); await mouse("mouseup", gap);
await shows("I'll fill this with");
const beside = await w.js(`(() => { const p = document.querySelector(".fill[role=dialog]").getBoundingClientRect(), v = document.querySelector(".cal").getBoundingClientRect();
  const s = [...document.querySelectorAll(".selection")].map((x) => x.getBoundingClientRect()).find((x) => x.bottom > v.top && x.top < v.bottom); return { off: Math.round(p.top - s.top), room: Math.round(v.bottom - s.top - p.height) }; })()`);
check("the fill pop-up opens beside its stretch", Math.abs(beside.off) < 12 || (beside.room < 0 && beside.off < 0 && beside.off > beside.room - 40), JSON.stringify(beside));
await w.js(`document.querySelector('aside[aria-label="Budgets"] h2').dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 })); 1`);
await w.until(`!document.body.innerText.includes("I'll fill this with")`, "the fill pop-up to close");
// A cleared date is refused; a one-day plan works:
await click("Settings");
const setDate = (label, value) => w.js(`(() => { const i = document.querySelector('input[aria-label="${label}"]');
  i.value = ${JSON.stringify(value)}; i.dispatchEvent(new Event("change", { bubbles: true })); })()`);
await setDate("First day", "");
await shows("The first day needs a date");
check("a refused date keeps the plan's 12 days", (await w.js(`document.querySelectorAll(".dh .tile").length`)) === 12);
check("a refused date puts the input back", (await w.js(`document.querySelector('input[aria-label="First day"]').value`)) === today);
const lastDay = await w.js(`document.querySelector('input[aria-label="Last day"]').value`);
await setDate("Last day", today);
await w.until(`document.querySelectorAll(".dh .tile").length === 1`, "a one-day plan");
check("a one-day plan shows without errors", w.errors.length === 0, w.errors.join("\n"));
await setDate("Last day", lastDay);
await w.until(`document.querySelectorAll(".dh .tile").length === 12`, "the 12 days back");
await click("Settings");

// The projects list: sorted as asked, still while the pointer's over it; the square picks a colour, everywhere, with Undo.
const listed = async () => (await w.js(`[...document.querySelectorAll(".projects span.name")].map((s) => s.textContent)`)).join();
const sortBy = (v) => w.js(`(() => { const s = document.querySelector('select[aria-label="Order of Projects"]'); s.value = "${v}"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
await sortBy("name");
await shows("Projects: A to Z");
check("the projects sort A to Z", (await listed()) === "Garden,Novel,Piano,Spare", await listed());
await sortBy("budget");
await shows("Projects: Biggest budget");
const before = await listed();
const list = (type) => w.js(`document.querySelector(".projects").dispatchEvent(new PointerEvent("${type}")); 1`);
await list("pointerenter");
for (let i = 0; i < 12; i++) await click("More time for Spare");
await shows("Spare: 13 h budgeted");
check("nothing moves under the pointer", (await listed()) === before, await listed());
await list("pointerleave");
await w.until(`document.querySelector(".projects span.name").textContent === "Spare"`, "Spare, now the biggest, to go first");
await click("Color and type of Piano");
await w.until(`document.querySelectorAll(".colors button").length === 30`, "thirty colours");
await look("colours");
await click("orange");
await shows("Piano is orange");
check("a colour shows on the project's cards", await w.js(`document.querySelector('.card[data-label="Piano"]').style.getPropertyValue("--c")`) === "var(--c7)");
await click("Undo");
await shows("Piano is purple again");
await click("Color and type of Piano");
await w.until(`document.querySelectorAll(".colors button").length === 30`, "the colours again");
await click("deep teal");
await shows("Piano is deep teal");
check("a deeper colour shows too, from the palette's own", await w.js(`(() => { const c = document.querySelector('.card[data-label="Piano"]'); return c.style.getPropertyValue("--c") === "var(--c26)" && getComputedStyle(c).getPropertyValue("--c").trim() !== ""; })()`));
await click("Undo");
await shows("Piano is purple again");
// Types: a hint is suggested, a pick puts the icon on the list and the cards; by type, the colours are the types'.
await click("Color and type of Garden");
await w.until(`document.querySelector(".panel .hint")?.textContent.includes("Home")`, "Home suggested for Garden");
await click("Home");
await shows("Garden: Home");
await w.until(`!!document.querySelector('.card[data-label="Weeding"] svg')`, "Home's icon on Garden's cards");
await click("Color and type of Piano");
await w.until(`!!document.querySelector('input[aria-label="New type"]')`, "the types");
await look("types");
await typeIn("New type", "Practice");
await shows("Piano: Practice");
await w.until(`!!document.querySelector('.icons button[aria-label="music"]')`, "the new type's editor");
await click("music");
await shows("Practice has a new icon");
await look("type-editor");
await w.js(`(() => { const i = document.querySelector('input[aria-label="Name of the type"]'); i.focus(); i.value = "Oops"; i.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); })()`);
await w.until(`!document.querySelector(".panel")`, "Escape to close the panel");
check("Escape cancels a type's rename", (await ask("SELECT COUNT(*) AS n FROM types WHERE name = 'Practice'"))[0].n === 1);
const cardColor = (label) => w.js(`document.querySelector('.card[data-label="${label}"]').style.getPropertyValue("--c")`);
const own = await cardColor("Weeding");
await click("Type");
await shows("Colored by type");
check("by type, cards take their type's color, grey without one", (await cardColor("Weeding")) === "var(--c6)" && (await cardColor("Novel")) === "var(--c0)", `${await cardColor("Weeding")} ${await cardColor("Novel")}`);
await look("by-type");
await click("Days");
await w.until(`document.querySelectorAll('.daysview [data-part="Home"]').length > 0`, "Home as one part of a day");
check("by type, the days stack by type, the rest together", await w.js(`[...document.querySelectorAll(".daysview .col")].every((c) => { const n = [...c.querySelectorAll(".seg2")].map((s) => s.dataset.part + s.classList.contains("done")); return new Set(n).size === n.length; }) && !!document.querySelector('.daysview [data-part="No type"]')`));
await look("days-by-type");
await click("Plan");
await onPlan();
await sortBy("type");
await shows("Projects: By type");
check("the projects sort by type, none last", (await listed()) === "Garden,Piano,Spare,Novel" || (await listed()) === "Garden,Piano,Novel,Spare", await listed());
// The right column has an order of its own:
const spent = async () => (await w.js(`[...document.querySelectorAll(".use .name")].map((s) => s.textContent)`)).join();
await w.js(`(() => { const s = document.querySelector('select[aria-label="Order of Where the time goes"]'); s.value = "name"; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
await shows("Where the time goes: A to Z");
check("where the time goes sorts on its own", (await spent()) === "Garden,Novel,Piano", await spent());
await click("Color and type of Garden");
await click("Edit Home");
await click("Remove type");
await shows("Removed the type Home");
await click("Undo");
await shows("Home is back");
check("Undo gives a removed type back to its projects", (await cardColor("Weeding")) === "var(--c6)", await cardColor("Weeding"));
await click("Event");
await shows("Colored by event");
check("by event, each project has its own color again", (await cardColor("Weeding")) === own);
await sortBy("added");
await shows("Projects: As added");
// A press on a card, or a right click, closes Settings; the margin beside a card picks no stretch; zooming keeps today.
const settingsOpen = () => w.js(`!!document.querySelector('[aria-label="Settings"][role="dialog"]')`);
await click("Settings");
await w.js(`document.querySelector('.card[data-label="Weeding"]').dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })); window.dispatchEvent(new PointerEvent("pointerup")); 1`);
await sleep(100);
check("a press on a card closes Settings", !(await settingsOpen()));
await click("Settings");
await w.js(`document.querySelector(".app").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })); 1`);
await sleep(100);
check("a right click closes Settings", !(await settingsOpen()));
await w.js(`(() => { const r = document.querySelector('.card[data-label="Weeding"]').getBoundingClientRect(), t = document.querySelector('.track[data-day="0"]'), o = { bubbles: true, button: 0, clientX: r.left - 2, clientY: r.top + r.height / 2 };
  t.dispatchEvent(new MouseEvent("mousedown", o)); t.dispatchEvent(new MouseEvent("mouseup", o)); })()`);
await sleep(200);
check("the margin beside a card picks nothing", !(await w.js(`document.body.innerText.includes("I'll fill this with")`)));
const zoomTo = async (how) => { for (let i = 0; i < 4; i++) { await click(how); await sleep(120); } await sleep(150); };
await zoomTo("Zoom in");
const dayX = (i) => w.js(`document.querySelector('.dh[data-day="${i}"]').getBoundingClientRect().left`);
const calLeft = await w.js(`document.querySelector(".cal").getBoundingClientRect().left`);
check("zooming in keeps today in view", (await dayX(0)) > calLeft - 1, String(await dayX(0)));
await zoomTo("Zoom out");
// The tabs: Plan, then Act, each saying what it shows on hover. The wheel scrolls the hours at the system's speed; Shift + wheel scrolls the days at the same speed;
// Ctrl + wheel (or a pinch) is the zoom: it stretches the timeline (or, in Settings, everything); the window only decides how much shows.
check("the tabs are Plan, Act, Days, Month, Roam, Stats, each with a hint", JSON.stringify(await w.js(`[...document.querySelectorAll('[aria-label="View"] button')].map((b) => b.textContent.trim() + (b.title ? "+" : ""))`)) === JSON.stringify(["Plan+", "Act+", "Days+", "Month+", "Roam+", "Stats+"]),
  JSON.stringify(await w.js(`[...document.querySelectorAll('[aria-label="View"] button')].map((b) => b.textContent.trim())`)));
const wheel = (opts) => w.js(`(() => { const e = new WheelEvent("wheel", { bubbles: true, cancelable: true, ...${JSON.stringify(opts)} });
  document.querySelector(".cal").dispatchEvent(e); return e.defaultPrevented; })()`);
check("a plain wheel is left to the system", (await wheel({ deltaY: 100 })) === false);
check("Shift + wheel is the system's too: the days, at the speed of the hours", (await wheel({ deltaY: 100, shiftKey: true })) === false);
const unit = () => w.js(`getComputedStyle(document.documentElement).getPropertyValue("--u").trim()`);
const row = () => w.js(`Math.round(document.querySelector(".hours").getBoundingClientRect().height / 96)`);
check("the zoom starts at 1×: a 13-pixel unit and a 13-pixel quarter hour, whatever the window", (await unit()) === "13px" && (await row()) === 13, `${await unit()} ${await row()}`);
await wheel({ deltaY: -100, ctrlKey: true });
await shows("Zoom 1.25×");
check("Ctrl + wheel zooms the timeline only: taller hours, the same text", (await unit()) === "13px" && (await row()) === 16, `${await unit()} ${await row()}`);
await click("Settings");
await pick("What the zoom sizes", "all");
await shows("Zoom sizes everything at once");
check("asked to, it sizes everything at once", (await unit()) === "16px" && (await row()) === 16, `${await unit()} ${await row()}`);
await pick("What the zoom sizes", "timeline");
await click("Settings");
await w.js(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "0", ctrlKey: true, bubbles: true, cancelable: true })); 1`);
await w.until(`Math.round(document.querySelector(".hours").getBoundingClientRect().height / 96) === 13`, "Ctrl + 0 back to 1×");
await w.send("Emulation.setDeviceMetricsOverride", { width: 1100, height: 650, deviceScaleFactor: 1, mobile: false });
await sleep(400);
check("a smaller window shows less, at the same size", (await unit()) === "13px" && (await w.js(`document.querySelector(".cal").clientHeight < 600`)), await unit());
await w.send("Emulation.clearDeviceMetricsOverride");
await sleep(400);
// The hours wrap: past midnight, the same date's small hours and morning; the scroll settles in the middle day.
const hourPx = await w.js(`document.querySelector(".hours").getBoundingClientRect().height / 24`);
const eight = (k) => `(document.querySelectorAll(".hours")[${k}].offsetTop + ${hourPx} * 20)`; // 20:00 of a copy at the top
await w.js(`document.querySelector(".cal").scrollTop = ${eight(3)}; 1`);
await w.until(`Math.abs(document.querySelector(".cal").scrollTop - ${eight(2)}) < 2`, "the scroll to settle in the middle day");
check("the seam is a real gap, 10 to 20 pixels", await w.js(`(() => { const [a, b] = [...document.querySelectorAll(".hours")].map((s) => s.getBoundingClientRect()); const g = b.top - a.bottom; return g >= 10 && g <= 20; })()`));
check("a quiet seam marks midnight in view", await w.js(`(() => { const c = document.querySelector(".cal").getBoundingClientRect();
  return [...document.querySelectorAll(".seam")].filter((s) => { const y = s.getBoundingClientRect().top; return y > c.top && y < c.bottom; }).length; })()`) === 1);
const eleven = await hourPoint(0, 11);
check("past midnight comes the same date's morning", await w.js(`document.elementFromPoint(${eleven.x}, ${eleven.y})?.closest(".card")?.dataset.label`) === "Weeding");
await look("seam");
// Dragged down over the seam, a card stops at it, on its own date:
const late = (await ask("SELECT id FROM blocks WHERE label = 'Piano' AND note = 'scales'"))[0].id;
await w.js(`(() => { const c = document.querySelector('.card[data-id="${late}"]'), r = c.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 6;
  c.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, clientX: x, clientY: y }));
  window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, buttons: 1, clientX: x, clientY: y + ${hourPx} * 6 }));
  window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: x, clientY: y + ${hourPx} * 6 })); })()`);
await shows("Moved Piano");
const landed = (await ask(`SELECT day, ends FROM blocks WHERE id = ${late}`))[0];
check("a card dragged over the seam stops at it", landed.day === today && landed.ends === 24, JSON.stringify(landed));
// Back from another view, the calendar is where it was left.
await w.js(`(() => { const c = document.querySelector(".cal"); c.scrollTop = 200; c.scrollLeft = 0; })()`);
await sleep(300);
const left = await w.js(`document.querySelector(".cal").scrollTop`);

// How the next chapters come: suggested (faintly on the map, a click keeps it) or made, one at a time; both undone.
const thisYear = Number(today.slice(0, 4));
const mapped = (year) => w.until(`!!document.querySelector('[aria-label="The year ${year}"]')`, `the map of ${year}`);
const chaptersNow = async () => (await ask("SELECT COUNT(*) AS n FROM chapters"))[0].n;
const following = (await ask("SELECT date(last, '+1 day') AS d FROM chapters"))[0].d;
const toYear = async (year) => { for (let y = thisYear; y < year; y++) { await click(`On to ${y + 1}`); await mapped(y + 1); } };
await click("Roam");
await mapped(thisYear);
await toYear(Number(following.slice(0, 4)));
check("by hand, nothing is suggested", !(await w.js(`!!document.querySelector(".maybe")`)));
await click("Suggest");
await w.until(`!!document.querySelector(".maybe")`, "the suggestion");
await look("roam-suggest");
check("a suggestion is no chapter yet", (await chaptersNow()) === 1);
await click("Keep the suggested chapter");
await shows("New chapter: ");
await w.until(`!document.querySelector(".maybe")`, "no suggestion while one waits ahead");
check("kept, it's a chapter from the day after the last, with the projects along", (await ask("SELECT first FROM chapters ORDER BY last DESC"))[0].first === following
  && (await ask("SELECT COUNT(*) AS n FROM budgets WHERE chapter_id = 2"))[0].n === (await ask("SELECT COUNT(*) AS n FROM budgets WHERE chapter_id = 1"))[0].n);
await click("Undo");
await shows("is gone again");
await click("Make it");
await shows("Made your next chapter");
check("made for you: one", (await chaptersNow()) === 2);
await click("Undo");
await shows("is gone again");
await sleep(500);
check("taken back, it isn't made again", (await chaptersNow()) === 1);
check("Settings has the same choice", (await click("Settings"), await w.js(`document.querySelector('select[aria-label="How the next chapters come"]').value`)) === "make");
await look("settings-next");
await click("Settings");
await click("By hand");
await shows("you start each one");
await click("Zoom in");
await w.until(`document.querySelectorAll(".dh .tile").length === 12`, "back in the chapter");

// Chapters: a new one with a project along and its own hours; the arrows turn from one to the other; removing keeps the cards.
const tiles = () => w.js(`document.querySelectorAll(".dh .tile").length`);
const cards = async () => (await ask("SELECT COUNT(*) AS n FROM blocks"))[0].n;
const cardsBefore = await cards(), listBefore = await listed();
/** Where the arrows are on a wide screen: in this window the bar is full, and nothing in it could move anyway. */
const arrows = async () => {
  await w.send("Emulation.setDeviceMetricsOverride", { width: 2560, height: 1300, deviceScaleFactor: 1, mobile: false });
  await sleep(400);
  const at = await w.js(`[...document.querySelectorAll(".nav .arrow")].map((a) => Math.round(a.getBoundingClientRect().left)).join(" ")`);
  await w.send("Emulation.clearDeviceMetricsOverride");
  await sleep(400);
  return at;
};
const arrowsBefore = await arrows();
// The chapter is wider than this window: at its last day, the arrow on the right starts the next one.
await w.js(`document.querySelector(".cal").scrollLeft = 1e6; 1`);
await w.until(`[...document.querySelectorAll("button")].some((b) => b.ariaLabel === "Start a new chapter")`, "the end of the chapter");
await click("Start a new chapter");
await w.until(`!!document.querySelector('form[aria-label="New chapter"]')`, "the new chapter's form");
await look("new-chapter");
await w.js(`(() => { const set = (l, v) => { const i = document.querySelector('[aria-label="' + l + '"]'); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); };
  set("Name of the chapter", "Fresh start, and a name longer than most"); set("Hours for Garden", "5"); })()`);
await shows("5 h given of");
await click("Start chapter");
await shows("New chapter: Fresh start");
await w.until(`document.querySelectorAll(".dh .tile").length === 7`, "a week of days");
check("a new chapter has the project picked, with its own hours, and no cards", (await listed()) === "Garden" && (await w.js(`document.querySelectorAll(".card").length`)) === 0
  && (await w.js(`document.querySelector(".projects .amt").textContent`)).replace(/\s/g, "") === "0/5", await listed());
await look("chapter");
check("the arrows stay where they are, however long the chapter's name", (await arrows()) === arrowsBefore, `${arrowsBefore} then ${await arrows()}`);
await click("Back to ");
await w.until(`document.querySelectorAll(".card").length > 0`, "the first chapter's cards");
check("the arrow goes back to the chapter before, as it was", (await tiles()) === 12 && (await listed()) === listBefore, `${await tiles()} ${await listed()}`);
await click("On to Fresh start");
await w.until(`document.querySelectorAll(".dh .tile").length === 7`, "the new chapter again");
await click("Chapter: ");
await w.until(`document.querySelectorAll('[aria-label="Chapters"] .row').length === 4`, "the list: Free Roam, two chapters and a new one");
await look("chapters");
// The pen beside a name: Escape keeps the old one, Enter the new one, Undo brings it back.
const renaming = (name, k) => w.js(`(() => { const i = document.querySelector('input[aria-label^="New name for"]'); i.value = "${name}"; i.dispatchEvent(new KeyboardEvent("keydown", { key: "${k}", bubbles: true })); })()`);
const chapterNames = async () => (await ask("SELECT name FROM chapters ORDER BY id")).map((c) => c.name).join("|");
const namesBefore = await chapterNames();
await click("Rename Fresh start");
await renaming("Never", "Escape");
await sleep(300);
check("Escape keeps the chapter's name, and the list open", (await chapterNames()) === namesBefore && (await w.js(`!!document.querySelector('[aria-label="Chapters"] .row')`)));
await click("Rename Fresh start");
await look("chapter-rename");
await renaming("Second wind", "Enter");
await shows("to Second wind");
check("a chapter is renamed from the list", (await chapterNames()) === namesBefore.replace(/\|.*/, "|Second wind"), await chapterNames());
await click("Undo");
await shows("Fresh start, and a name longer than most again");
check("Undo gives the name back", (await chapterNames()) === namesBefore);
if (!(await w.js(`!!document.querySelector('[role="group"][aria-label="Chapters"]')`))) await click("Chapter: ");
await w.js(`document.querySelector(".app").dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })); 1`);
await click("Settings");
await click("Remove chapter");
await shows("Removed the chapter Fresh start, and a name longer than most");
await w.until(`document.querySelectorAll(".dh .tile").length === 12`, "the first chapter, open again");
await click("Undo");
await shows("Fresh start, and a name longer than most is back");
await w.until(`document.querySelectorAll(".dh .tile").length === 7`, "the chapter back, open");
check("no card was lost or moved on the way", (await cards()) === cardsBefore, String(await cards()));
await click("Back to ");
await w.until(`document.querySelectorAll(".dh .tile").length === 12`, "the first chapter");

// Free Roam: the map of a year and of the years; draw a chapter, open a week that's in none, walk back in.
const budgetsNow = async () => JSON.stringify(await ask("SELECT * FROM budgets ORDER BY chapter_id, project_id"));
const opened = async () => (await ask("SELECT value FROM settings WHERE key = 'chapter'"))[0].value;
const openBefore = await opened(), budgetsBefore = await budgetsNow();
for (let i = 0; i < 12 && !(await w.js(`!!document.querySelector(".map")`)); i++) { await click("Zoom out"); await sleep(120); }
await mapped(thisYear);
await w.js(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "0", ctrlKey: true, bubbles: true, cancelable: true })); 1`);
check("zooming out past the smallest size is the map: twelve months, every day, a dot for the days with cards",
  (await w.js(`document.querySelectorAll(".map .row[data-month]").length + " " + (document.querySelectorAll(".map .day").length >= 365)`)) === "12 true"
  && (await w.js(`document.querySelectorAll(".map .all").length`)) === (await ask(`SELECT COUNT(DISTINCT day) AS n FROM blocks WHERE day LIKE '${thisYear}-%'`))[0].n);
check("the chapters stand side by side, with what they were made of", (await w.js(`document.querySelectorAll('aside[aria-label="Insights"] .bar .part').length`)) > 0);
await look("roam-year");
await w.js(`document.querySelector('.day[data-date="${today}"]').focus(); document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true })); 1`);
check("the arrow keys walk the days", (await w.js(`document.activeElement.dataset.date`)) < today);
await click("Zoom out");
await w.until(`!!document.querySelector('[aria-label="The years"] .box.has, [aria-label="The years"] .box.plan')`, "the years, with a month that has hours");
await look("roam-years");
check("the years show each chapter in its place", (await w.js(`new Set([...document.querySelectorAll(".years .name")].map((b) => b.dataset.chapter)).size`)) === 2);
await w.js(`document.querySelector('.box[data-month="${thisYear + 1}-05"]').click()`);
await mapped(thisYear + 1);
await click(`On to ${thisYear + 2}`);
await mapped(thisYear + 2);
await click(`Back to ${thisYear + 1}`);
await mapped(thisYear + 1);
const pull = (a, b, last = "pointerup") => w.js(`(() => { const at = (d) => { const r = document.querySelector('.day[data-date="' + d + '"]').getBoundingClientRect(); return { clientX: r.left + r.width / 2, clientY: r.top + r.height * .7 }; };
  const fire = (d, type, buttons) => { const p = at(d); document.elementFromPoint(p.clientX, p.clientY).dispatchEvent(new PointerEvent(type, { ...p, button: 0, buttons, bubbles: true, cancelable: true })); };
  fire("${a}", "pointerdown", 1); fire("${b}", "pointermove", 1); ${last === "pointerup" ? `fire("${b}", "pointerup", 0);` : `window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); fire("${b}", "pointerup", 0);`} })()`);
await pull(`${thisYear + 1}-05-10`, `${thisYear + 1}-06-02`, "Escape");
check("Escape while drawing draws nothing", !(await w.js(`!!document.querySelector(".draft, form")`)));
await pull(`${thisYear + 1}-06-02`, `${thisYear + 1}-05-10`); // backwards too
await w.until(`!!document.querySelector('form[aria-label="New chapter"]')`, "the drawn chapter's form");
check("a chapter drawn over the days has them", (await w.js(`document.querySelector('[aria-label="Chapter\\'s first day"]').value + " " + document.querySelector('[aria-label="Chapter\\'s last day"]').value`)) === `${thisYear + 1}-05-10 ${thisYear + 1}-06-02`);
check("and is outlined on both months", (await w.js(`document.querySelectorAll(".draft").length`)) === 2);
await w.js(`(() => { const i = document.querySelector('[aria-label="Name of the chapter"]'); i.value = "Drawn"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
await look("roam-draw");
await click("Start chapter");
await shows("New chapter: Drawn");
await w.until(`document.querySelectorAll('.map .name[aria-label="Enter Drawn"]').length === 2`, "the drawn chapter on the map");
check("it takes its place on the map, and the open chapter stays open", (await chaptersNow()) === 3 && (await opened()) === openBefore);
await click("Undo");
await shows("The chapter Drawn is gone again");
check("Undo takes it back", (await chaptersNow()) === 2 && (await opened()) === openBefore);
// A day clicked: mark it (a birthday), see it on the map and in what's coming up, change it, take it back.
const free = `${thisYear + 1}-07-14`;
const clickDay = (d) => w.js(`(() => { const b = document.querySelector('.day[data-date="${d}"]'); b.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0, buttons: 1 })); b.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, button: 0 })); b.click(); })()`);
const popped = () => w.until(`!!document.querySelector(".daypop")`, "the day's pop-up");
const occasions = async () => (await ask("SELECT name, day, yearly, icon FROM occasions ORDER BY id")).map((o) => `${o.name} ${o.day} ${o.yearly} ${o.icon}`).join("|");
await clickDay(free);
await popped();
await look("roam-day");
await w.js(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); 1`);
await sleep(200);
check("Escape puts the day's pop-up away, and the day has the focus", !(await w.js(`!!document.querySelector(".daypop")`)) && (await w.js(`document.activeElement.dataset.date`)) === free);
await clickDay(free);
await popped();
const occasionName = (name) => w.js(`(() => { const i = document.querySelector('[aria-label="Name of the occasion"]'); i.value = "${name}"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
await occasionName("Robin");
await click("Mark this day");
await shows("Robin, every year");
check("a day is marked: in the core, on the map, in what's coming up", (await occasions()) === `Robin ${free} 1 cake` && (await w.js(`!!document.querySelector('.day[data-date="${free}"] .mark')`))
  && (await w.js(`!!document.querySelector('aside .next')`)), await occasions());
// More on the same day: the pop-up is still open; the map shows the first and how many more.
await click("Special day");
await occasionName("Kite fair");
await click("Add");
await shows("Kite fair");
await w.until(`document.querySelectorAll(".daypop .one").length === 2`, "both in the pop-up");
check("two occasions on a day: both in the pop-up, the first and +1 on the map", (await w.js(`document.querySelector('.day[data-date="${free}"] .mark').textContent.trim()`)) === "+1");
await look("roam-two");
await click("Remove Kite fair");
await shows("Removed Kite fair");
await w.until(`document.querySelectorAll(".daypop .one").length === 1`, "one again, the pop-up still open");
await click(`On to ${thisYear + 2}`);
await mapped(thisYear + 2);
check("it comes back the year after", await w.js(`!!document.querySelector('.day[data-date="${thisYear + 2}-07-14"] .mark')`));
await w.js(`document.querySelector("aside .next").click()`);
await mapped(thisYear + 1);
await popped();
await look("roam-marked");
await click("Remove Robin");
await shows("Removed Robin");
check("removed, and not only from this year", (await occasions()) === "");
await click("Undo");
await shows("Robin is back");
check("and back as it was", (await occasions()) === `Robin ${free} 1 cake`);
await clickDay(free);
await popped();
await click("Open this week");
await w.until(`document.querySelectorAll(".dh .tile").length === 7`, "a week outside the chapters");
await w.until(`!!document.querySelector('.track[data-day="2"]')`, "its days");
const ten = await hourPoint(2, 10);
await mouse("mousedown", ten); await mouse("mouseup", ten);
await w.until(`!!document.querySelector(".fill input")`, "what to fill it with");
await w.js(`(() => { const i = document.querySelector(".fill input"); i.value = "Roamer"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
await sleep(200);
await w.js(`document.querySelector(".fill input").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); 1`);
await shows("Pencilled Roamer");
check("pencilling in there places the card and touches no budget", (await ask("SELECT COUNT(*) AS n FROM blocks WHERE label = 'Roamer'"))[0].n === 1 && (await budgetsNow()) === budgetsBefore);
check("the day's tile names the birthday", (await w.js(`document.querySelector('.dh[data-day="2"] .occ')?.textContent.trim()`)) === "Robin");
await w.js(`document.querySelector('.dh[data-day="2"] button.n').click()`);
await popped();
check("a day's tile opens the same pop-up: its hours, its birthday, and nowhere else to go", (await w.js(`(() => { const p = document.querySelector(".daypop"); return [p.querySelector("p")?.textContent, p.querySelector(".one b")?.textContent, !!p.querySelector(".in")].join("|"); })()`)) === "2 h pencilled|Robin|false");
await look("day-tile");
await click("Milestone");
await occasionName("Launch");
await click("Add");
await w.until(`document.querySelector('.dh[data-day="2"] .occ i')?.textContent === "+1"`, "the tile's +1");
await click("Remove Launch");
await shows("Removed Launch");
await w.js(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); 1`);
await sleep(200);
await look("roam-week");
await click("The week after");
await w.until(`document.querySelectorAll(".dh .tile").length === 7 && !document.querySelector(".card")`, "the next week, empty");
await click("The week before");
await w.until(`!!document.querySelector(".card")`, "the week before, with its card");
await w.js(`window.__TAURI_INTERNALS__.invoke("write", { steps: [{ sql: "DELETE FROM blocks WHERE label = 'Roamer'", params: [] }, { sql: "DELETE FROM projects WHERE name = 'Roamer'", params: [] }] }).then(() => 1)`);
await click("Roam");
await mapped(thisYear + 1);
await click(`Back to ${thisYear}`);
await mapped(thisYear);
await w.js(`document.querySelector('.day[data-date="${today}"]').dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))`);
await w.until(`document.querySelectorAll(".dh .tile").length === 12`, "the chapter today is in");
check("a double click on a day enters its chapter, as it was", (await opened()) === openBefore && (await listed()) === listBefore && (await budgetsNow()) === budgetsBefore, await listed());
await w.js(`(() => { const c = document.querySelector(".cal"); c.scrollTop = ${left}; c.scrollLeft = 0; })()`);
await sleep(200);

// Stats: three charts over everything; one thing picked stands out and tells its story; a chapter in it leads there.
await click("Stats");
await w.until(`document.querySelectorAll(".life .box").length > 0`, "the hours of my life");
const lived = await w.js(`(() => { const all = document.querySelector(".life").getBoundingClientRect(), n = document.querySelector('[aria-label="How much of my life?"] p').textContent.replaceAll(",", "").match(/[\\d.]+/g).map(Number);
  const area = [...document.querySelectorAll(".life .box")].reduce((a, b) => { const r = b.getBoundingClientRect(); return a + r.width * r.height; }, 0); return { drawn: area / (all.width * all.height), said: n[0] / n[1] }; })()`);
const doneHours = (await ask("SELECT SUM(ends - starts) AS h FROM blocks WHERE done = 1"))[0].h;
check("what was done is drawn at its true share of the waking hours", Math.abs(lived.drawn - lived.said) < 0.02, JSON.stringify(lived));
check("the story of everything has all the hours done", (await w.js(`document.querySelector(".story .big b").textContent.replaceAll(",", "")`)) === String(doneHours), String(doneHours));
await look("stats");
const thing = await w.js(`[...document.querySelectorAll(".tree .one")].find((b) => !b.textContent.trim().endsWith(" 0 h") && !/\\D0 h$/.test(b.textContent)).querySelector(".name").textContent.trim()`);
await w.js(`[...document.querySelectorAll(".tree .one")].find((b) => b.querySelector(".name").textContent.trim() === ${JSON.stringify(thing)}).click()`);
await w.until(`document.querySelector(".story h2").textContent.trim() === ${JSON.stringify(thing)}`, "its story");
check("a picked thing keeps its colour, the rest fades", (await w.js(`document.querySelector('.life .box[data-part=${JSON.stringify(JSON.stringify(thing)).slice(1, -1)}]').classList.contains("fade")`)) === false && (await w.js(`document.querySelectorAll(".bars .part.fade").length`)) > 0);
await look("stats-one");
await w.js(`window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); 1`);
await w.until(`document.querySelector(".story h2").textContent.trim() === "Everything"`, "everything again");
await click("Chapter");
await w.until(`document.querySelectorAll(".bars .col").length === 12`, "a bar for each of the chapter's days");
await click("On to Fresh start");
await w.until(`document.querySelectorAll(".bars .col").length === 7`, "the next chapter's days, still in Stats");
await look("stats-empty");
await click("Back to ");
await w.until(`document.querySelectorAll(".bars .col").length === 12`, "the first chapter's");
await click("All time");
await w.js(`document.querySelector(".story button.row").click()`);
await w.until(`document.querySelectorAll(".dh .tile").length === 12`, "the chapter, entered from the story");
await w.js(`(() => { const c = document.querySelector(".cal"); c.scrollTop = ${left}; c.scrollLeft = 0; })()`);
await sleep(200);

// The other views: each day's hours stacked; the month by each day's biggest thing.
await click("Days");
await w.until(`document.querySelectorAll(".daysview .seg2").length > 0`, "the Days view's bars");
await look("days");
await click("Month");
await w.until(`document.querySelectorAll(".monthview .cell.plan, .monthview .cell.has").length > 0`, "the Month view's days");
await look("month");
await w.js(`document.querySelector('.monthview button[data-date="${today}"]').click()`);
await popped();
await look("month-day");
await click("See it on the calendar");
await w.until(`!!document.querySelector(".cal") && !document.querySelector(".daypop")`, "the calendar, from the month's day");
check("a day in the Month view leads to the calendar", await w.js(`document.documentElement.dataset.view`) === "plan");
await click("Plan");
await onPlan();
await sleep(300);
check("back on Plan, the hours are where they were", Math.abs((await w.js(`document.querySelector(".cal").scrollTop`)) - left) < 2,
  `${await w.js(`document.querySelector(".cal").scrollTop`)} vs ${left}`);
await click("Act");
await w.until(`document.documentElement.dataset.view === "lived"`, "the Act view");
await click("Plan");

answer = exported;
await click("Settings");
await click("Export");
await shows("Exported to");
check("the export is a file", existsSync(exported));

await click("Settings");
await click("Title screen");
await w.until(`!!document.querySelector("nav")`, "the title screen");
check("Continue comes first once there's something to go on with", (await menu()).startsWith("Continue,Demo") && (await w.js(`document.querySelector("nav span").textContent`)) === "Sam", await menu());
await click("Continue");
await onPlan();
await click("Settings");
await click("Title screen");
await w.until(`!!document.querySelector("nav")`, "the title screen again");
await click("Load");
await shows("Show folder");
await look("title-load-one");
await click("Delete Sam");
await shows("Delete Sam?");
await look("delete");
await type("sam");
await click("Delete");
await shows("is in the Recycle Bin");
check("the core's folder is gone", !existsSync(join(vault, "sam")));

await click("Open an exported file");
await shows("Bring it in as");
await look("import");
await click("Import");
await onPlan();
check("the imported core keeps its theme", (await theme()) === "crayola-light", await theme());
await w.until(`!!${card("Piano")}`, "the imported core's Piano card");

await w.js(`document.querySelectorAll(".fixed [role=status] button").forEach((b) => b.click())`); // messages so far, put away
await w.until(`!document.querySelector(".fixed [role=status] button")`);
await w.until(`!document.body.innerText.includes("Exported to")`, "the earlier export's message to fade", 15);
answer = null; // cancelled
await click("Settings");
await click("Export");
await sleep(500);
check("a cancelled export says nothing", !(await w.js(`document.body.innerText.includes("Exported to")`)));
check("no JavaScript errors", w.errors.length === 0, w.errors.join("\n"));
await w.send("Fetch.disable");
w.close();
console.log(failed ? `\n${failed} FAILED` : `\nAll good. Screenshots in ${out}`);
process.exit(failed ? 1 : 0);
