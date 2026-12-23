// THE UPDATE FILE (latest.json), written once after every build of a release is in: the release workflow's last job
// runs it (.github/workflows/release.yml). Each build used to add its own line to the file, and two builds finishing in
// the same second each saved over the other's (0.5.1 lost Windows). Here it's made from what the release holds: every
// installer the updater can use and the signature beside it. A missing one stops the job, so a release never
// says it has an update for a computer it doesn't. The links point at the version's own tag, not "latest".
//   node tools/updater-json.cjs <tag>     prints it for a published release (a check; needs nothing but the network)

/** The updater's names for each computer (Tauri's: os-arch, and os-arch-installer), and the file each gets. */
const FILES = [
  [["windows-x86_64", "windows-x86_64-nsis"], /_x64-setup\.exe$/],
  [["darwin-aarch64", "darwin-x86_64", "darwin-aarch64-app", "darwin-x86_64-app"], /\.app\.tar\.gz$/],
  [["linux-x86_64", "linux-x86_64-appimage"], /\.AppImage$/],
  [["linux-x86_64-deb"], /\.deb$/],
  [["linux-x86_64-rpm"], /\.rpm$/],
];

/** latest.json for a release: `assets` its files ({ name }), `read(name)` a file's text, `base` where its files are. */
async function updaterJson({ version, assets, read, base, date = new Date() }) {
  const names = assets.map((a) => a.name), platforms = {};
  for (const [keys, file] of FILES) {
    const name = names.find((n) => file.test(n));
    if (!name) throw new Error(`No installer for ${keys[0]} in the release`);
    if (!names.includes(`${name}.sig`)) throw new Error(`No signature for ${name}`);
    const entry = { signature: (await read(`${name}.sig`)).trim(), url: `${base}/${encodeURIComponent(name)}` };
    for (const key of keys) platforms[key] = entry;
  }
  return { version, notes: "", pub_date: date.toISOString(), platforms };
}

module.exports = { updaterJson, FILES };

if (require.main === module) {
  const tag = process.argv[2], repo = "MarcusVeres/time-sight";
  if (!tag) { console.error("Usage: node tools/updater-json.cjs <tag>"); process.exit(2); }
  const base = `https://github.com/${repo}/releases/download/${tag}`;
  (async () => {
    const release = await (await fetch(`https://api.github.com/repos/${repo}/releases/tags/${tag}`)).json();
    const json = await updaterJson({ version: tag.replace(/^v/, ""), assets: release.assets, base, read: async (n) => (await fetch(`${base}/${n}`)).text() });
    console.log(JSON.stringify(json, null, 2));
  })().catch((e) => { console.error(e.message); process.exit(1); });
}
