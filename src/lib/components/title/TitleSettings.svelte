<script lang="ts">
  // SETTINGS, on the title screen: what belongs to this computer, not to a person's data. Light or dark, a window or the
  // full screen, and where the app saves. The deeper ones (theme, chapter, weeks) are inside, behind the cog.
  import { NAME } from "$lib/brand";
  import { open } from "@tauri-apps/plugin-dialog";
  import { onMount } from "svelte";
  import { setVaultFolder, vaultFolder } from "$lib/cores";
  import { isFull, setFull, type Shade } from "$lib/window";

  let { look, onlook }: { look: Shade; onlook: (s: Shade) => void } = $props();

  let vault = $state("");
  let full = $state(isFull());
  let problem = $state("");
  onMount(async () => { vault = await vaultFolder(); });

  async function pickWindow(f: boolean) {
    try { await setFull(f); full = f; } catch (e) { problem = String(e); }
  }
  async function pickVault() {
    const folder = await open({ directory: true, multiple: false, title: `Where ${NAME} saves` });
    if (!folder) return;
    setVaultFolder(folder);
    vault = folder;
  }
</script>

<!-- F11 (the layout) changes it too -->
<svelte:window onresize={() => (full = isFull())} />

<div class="rows">
  <span class="what">Look</span>
  <div class="row" role="group" aria-label="Look">
    <button type="button" aria-pressed={look === "light"} onclick={() => onlook("light")}>Light</button>
    <button type="button" aria-pressed={look === "dark"} onclick={() => onlook("dark")}>Dark</button>
  </div>
  <span class="what">Window</span>
  <div class="row" role="group" aria-label="Window">
    <button type="button" aria-pressed={!full} onclick={() => pickWindow(false)}>In a window</button>
    <button type="button" aria-pressed={full} onclick={() => pickWindow(true)}>Full screen</button>
    <small>F11, any time</small>
  </div>
  <span class="what">Saves in</span>
  <div class="row"><span class="path">{vault}</span><button type="button" onclick={pickVault}>Change…</button></div>
</div>
<p>More themes, fonts and colors are inside, behind the cog.</p>
{#if problem}<p class="problem" role="alert">{problem}</p>{/if}

<style>
  .rows{display:grid; grid-template-columns:calc(var(--t) * 7.5) minmax(0,1fr); gap:calc(var(--t) * 1.6) calc(var(--t) * 1); margin:0; align-items:center}
  .what{color:var(--soft)}
  .row{display:flex; flex-wrap:wrap; align-items:center; gap:calc(var(--t) * .7)}
  button{border:1px solid var(--line2); background:none; color:var(--soft); padding:calc(var(--t) * .45) calc(var(--t) * 1.1); min-height:28px; cursor:pointer}
  button:hover{color:var(--ink)}
  button[aria-pressed="true"]{color:var(--ink); background:color-mix(in srgb, var(--ink) 11%, transparent)}
  small{color:var(--faint); font-size:calc(var(--t) * 1.1)}
  .path{color:var(--ink); overflow-wrap:anywhere}
  p{margin:calc(var(--t) * 2.4) 0 0; color:var(--faint)}
  .problem{color:var(--danger)}
</style>
