// PICTURES FOR THE README, made from the demo only (a made-up life), in both looks, so they can be made again after any
// change. Writes docs/screenshots/: plan, roam and stats, and the opening clip (a first chapter drawn, then a week),
// each as -dark and -light (.webp); and themes.webp, the same week in three themes side by side. Needs ffmpeg with libwebp.
//   1. node tools/test-window.mjs <scratch folder>      (leave it running)
//   2. node tools/pictures.mjs <scratch folder>          (ONLY=themes or ONLY=start: that picture alone; THEMES=a,b,...: which, in threes)
// It makes a core called Alex in <scratch>/vault-pictures for the clip, and deletes it again.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect, sleep } from "./window.mjs";

if (!process.argv[2]) { console.error("Usage: node tools/pictures.mjs <scratch folder>"); process.exit(2); }
const scratch = resolve(process.argv[2]), vault = join(scratch, "vault-pictures"), frames = join(scratch, "frames");
const out = resolve("docs/screenshots"), brand = JSON.parse(readFileSync("brand.json", "utf8"));
const W = 1800, H = 1000, FPS = 16; // wide enough for the demo's ten days at 1x
mkdirSync(out, { recursive: true });

const w = await connect();
const click = (label) => w.js(`(() => { const b = [...document.querySelectorAll("button")].find((b) => (b.ariaLabel ?? b.textContent).trim().startsWith(${JSON.stringify(label)}));
  if (!b) throw new Error("no button " + ${JSON.stringify(label)}); b.click(); })()`);
const size = (scale) => w.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: scale, mobile: false });
/** Nothing that only the mouse or the demo brings: tooltips, the demo's note, a text cursor. */
const quiet = () => w.js(`(() => { const s = document.createElement("style"); s.textContent = ".tip,.demo{display:none !important} *{caret-color:transparent !important}"; document.head.append(s); })()`);
async function shot(file) {
  const r = await w.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(file, Buffer.from((r.result ?? r).data, "base64"));
}
const ffmpeg = (...args) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args]);
async function still(name) {
  await sleep(700);
  if (process.env.ONLY === "start") return;
  const png = join(scratch, `${name}.png`);
  await shot(png);
  ffmpeg("-i", png, "-c:v", "libwebp", "-quality", "86", join(out, `${name}.webp`));
}
/** Every running animation held at moments `step` ms apart, one picture each. */
async function animate(dir, until, step = 1000 / FPS) {
  mkdirSync(dir, { recursive: true });
  let n = 0;
  for (let t = 0; t <= until; t += step) {
    await w.js(`document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ${t}; }); 1`);
    await shot(join(dir, `${String(++n).padStart(4, "0")}.png`));
  }
  return n / FPS; // seconds
}
async function title(shade) {
  await w.js(`window.__TAURI_INTERNALS__.invoke("close_core")`);
  await w.js(`(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem(${JSON.stringify(brand.file + ".vault")}, ${JSON.stringify(vault)});
    localStorage.setItem(${JSON.stringify(brand.file + ".shade")}, ${JSON.stringify(shade)}); location.href = "/"; return 1; })()`);
  await sleep(800);
  await w.until(`!!document.querySelector("nav")`, "the title screen");
}

// ONLY=themes makes the themes picture alone; ONLY=start the opening clip alone.
const only = process.env.ONLY;
for (const shade of only === "themes" ? [] : ["dark", "light"]) {
  rmSync(vault, { recursive: true, force: true });
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  await title(shade);

  // The demo: a week, the year, what it added up to.
  await size(2);
  await click("Demo");
  await w.until(`document.querySelectorAll(".card").length > 8`, "the demo");
  await quiet();
  await still(`plan-${shade}`);
  await click("Roam");
  await w.until(`!!document.querySelector(".map .all")`, "the map");
  await still(`roam-${shade}`);
  await click("Stats");
  await w.until(`!!document.querySelector(".life .box")`, "the stats");
  await still(`stats-${shade}`);
  await click("Plan");
  await w.until(`!!document.querySelector(".cal")`, "the week again");
  await size(1);
  await sleep(700);
  await shot(join(frames, "week.png"));

  // The clip: a new person, the pencil showing the pull, their first chapter breathing, then a week like the demo's.
  await title(shade);
  await click("New");
  await w.js(`(() => { const i = document.querySelector("#new-name"); i.value = "Alex"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await click("Start");
  await w.until(`!!document.querySelector(".coach")`, "the first chapter's map");
  await quiet();
  await sleep(600);
  const pull = await animate(join(frames, "pull"), 4400);
  await click("Create one for me");
  await w.until(`!!document.querySelector(".pulse")`, "the chapter, breathing");
  await sleep(300);
  const breathe = await animate(join(frames, "breathe"), 3400);
  await click("‹ Title screen");
  await w.until(`!!document.querySelector("nav")`, "the title screen");
  await w.js(`window.__TAURI_INTERNALS__.invoke("close_core")`);

  const fade = 0.5, cut = 0.3, hold = 3.5;
  const input = (dir) => ["-framerate", String(FPS), "-i", join(frames, dir, "%04d.png")];
  ffmpeg(...input("pull"), ...input("breathe"), "-loop", "1", "-framerate", String(FPS), "-t", String(hold + fade), "-i", join(frames, "week.png"),
    "-filter_complex", [
      `[0]settb=AVTB,format=yuv420p[a]`, `[1]settb=AVTB,format=yuv420p[b]`, `[2]settb=AVTB,format=yuv420p[c]`,
      `[a][b]xfade=transition=fade:duration=${cut}:offset=${(pull - cut).toFixed(3)}[ab]`,
      `[ab][c]xfade=transition=fade:duration=${fade}:offset=${(pull + breathe - cut - fade).toFixed(3)},scale=1200:-2:flags=lanczos[v]`].join(";"),
    "-map", "[v]", "-loop", "0", "-c:v", "libwebp_anim", "-quality", "72", "-compression_level", "6", join(out, `start-${shade}.webp`));
  console.log(`${shade}: done`);
}
if (only === "start") { rmSync(vault, { recursive: true, force: true }); await w.send("Emulation.clearDeviceMetricsOverride"); console.log(`Clips in ${out}`); process.exit(0); }
// The six themes, three by two in the app's order: the same week of the demo, the calendar's part of the screen in each.
// The gaps are transparent, so the picture sits well on GitHub's light and dark pages.
const THEMES = (process.env.THEMES ?? "marcus-dark,rose-evening,neon-night,pastel-paper,universe,marcus-bright").split(",");
await title("light");
await size(2);
await click("Demo");
await w.until(`document.querySelectorAll(".card").length > 8`, "the demo");
await quiet();
for (const theme of THEMES) {
  await click("Settings");
  await w.js(`(() => { const s = document.querySelector('select[aria-label="Theme"]'); s.value = ${JSON.stringify(theme)}; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await click("Settings");
  await sleep(900);
  await shot(join(scratch, `theme-${theme}.png`));
}
const GAP = 40, COLS = 3, rows = Math.ceil(THEMES.length / COLS);
const panel = (i) => `[${i}]crop=iw*0.6:ih:0:0,scale=900:-2:flags=lanczos,format=rgba` +
  (i % COLS < COLS - 1 ? `,pad=iw+${GAP}:ih:0:0:color=0x00000000` : "") + (Math.floor(i / COLS) < rows - 1 ? `,pad=iw:ih+${GAP}:0:0:color=0x00000000` : "") + `[p${i}]`;
const row = (r) => `${THEMES.slice(r * COLS, r * COLS + COLS).map((_, j) => `[p${r * COLS + j}]`).join("")}hstack=inputs=${COLS}[r${r}]`;
ffmpeg(...THEMES.flatMap((t) => ["-i", join(scratch, `theme-${t}.png`)]), "-filter_complex",
  [...THEMES.map((_, i) => panel(i)), ...Array.from({ length: rows }, (_, r) => row(r)), `${Array.from({ length: rows }, (_, r) => `[r${r}]`).join("")}vstack=inputs=${rows}[v]`].join(";"),
  "-map", "[v]", "-c:v", "libwebp", "-pix_fmt", "yuva420p", "-quality", "86", join(out, "themes.webp"));
rmSync(vault, { recursive: true, force: true });
await w.send("Emulation.clearDeviceMetricsOverride");
console.log(`Pictures in ${out}`);
process.exit(0);
