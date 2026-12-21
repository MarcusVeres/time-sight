<script lang="ts">
  // LOAD, on the title screen: the ones where the app saves, and ones opened before from elsewhere (one click opens
  // one); a file someone exported; or a folder picked by hand. A folder can be shown, deleted (a copy is
  // kept) or, from elsewhere, taken off this list.
  import { NAME } from "$lib/brand";
  import { open } from "@tauri-apps/plugin-dialog";
  import { revealItemInDir } from "@tauri-apps/plugin-opener";
  import { onMount } from "svelte";
  import DeleteCore from "$lib/components/DeleteCore.svelte";
  import ImportCore from "$lib/components/ImportCore.svelte";
  import { forgetRecent, listCores, openCore, recentCores, samePath, vaultFolder, type CoreRef } from "$lib/cores";
  import { say } from "$lib/messages.svelte";
  import { pickPackage, type Manifest } from "$lib/package";

  let { run, onopened }: { run: (what: string, task: () => Promise<unknown>) => Promise<void>; onopened: () => Promise<void> } = $props();

  let vault = $state("");
  let cores = $state<CoreRef[]>([]);
  let elsewhere = $state<CoreRef[]>([]);
  let loaded = $state(false);
  let problem = $state("");
  let importing = $state<{ path: string; manifest: Manifest } | null>(null);
  let deleting = $state<CoreRef | null>(null);
  const folders = $derived(cores.map((c) => c.folder.split(/[\\/]/).pop() ?? c.folder));

  async function refresh() {
    vault = await vaultFolder();
    cores = await listCores(vault);
    elsewhere = recentCores().filter((r) => !cores.some((c) => samePath(c.folder, r.folder)));
    loaded = true;
  }
  onMount(refresh);

  async function pickFolder() {
    const folder = await open({ directory: true, multiple: false, title: `Open a ${NAME} folder` });
    if (folder) await run("Opening…", () => openCore(folder));
  }
  async function pickFile() {
    problem = "";
    try { importing = await pickPackage(); } catch (e) { problem = String(e); }
  }
  async function forget(c: CoreRef) {
    forgetRecent(c.folder);
    await refresh();
    say(`${c.name} is off the list. Its files are still in ${c.folder}`);
  }
  async function deleted(c: CoreRef, copy: string) {
    deleting = null;
    await refresh();
    say(`${c.name} is in the Recycle Bin. A copy is kept in ${copy}`);
  }
</script>

{#snippet row(c: CoreRef, saved: boolean)}
  <li>
    <button type="button" class="open" onclick={() => run(`Opening ${c.name}…`, () => openCore(c.folder))}><b>{c.name}</b>{#if !saved}<span>from elsewhere</span>{/if}</button>
    <button type="button" class="link" aria-label="Show {c.name}'s folder" onclick={() => revealItemInDir(c.folder).catch((e) => (problem = String(e)))}>Show folder</button>
    {#if saved}<button type="button" class="link" aria-label="Delete {c.name}" onclick={() => (deleting = c)}>Delete…</button>
    {:else}<button type="button" class="link" aria-label="Forget {c.name} (its files stay)" onclick={() => forget(c)}>Forget</button>{/if}
  </li>
{/snippet}

{#if deleting}
  {@const c = deleting}
  <DeleteCore core={c} {vault} ondone={(copy) => deleted(c, copy)} onclose={() => (deleting = null)} />
{:else if importing}
  <ImportCore {...importing} {vault} {folders} {onopened} onclose={() => (importing = null)} />
{:else if loaded}
  {#if cores.length || elsewhere.length}
    <ul>
      {#each cores as c (c.folder)}{@render row(c, true)}{/each}
      {#each elsewhere as c (c.folder)}{@render row(c, false)}{/each}
    </ul>
  {:else}
    <p>Nothing saved on this computer yet.</p>
  {/if}
  <div class="more">
    <button type="button" onclick={pickFile}>Open an exported file…</button>
    <button type="button" onclick={pickFolder}>Open a folder…</button>
  </div>
{/if}
{#if problem}<p class="problem" role="alert">{problem}</p>{/if}

<style>
  ul{list-style:none; margin:0; padding:0; max-height:46vh; overflow-y:auto}
  li{display:flex; align-items:center; gap:calc(var(--t) * 1.2)}
  .open{flex:1; min-width:0; display:flex; align-items:baseline; gap:calc(var(--t) * 1); border:0; border-left:3px solid transparent; background:none; margin-left:calc(var(--t) * -1.2); padding:calc(var(--t) * .6) calc(var(--t) * 1.2); cursor:pointer; text-align:left; color:var(--soft)}
  .open:hover,.open:focus-visible{background:color-mix(in srgb, var(--ink) 7%, transparent); border-left-color:var(--ink); outline:none}
  b{font-family:var(--hand); font-weight:600; font-size:calc(var(--t) * 1.8); color:var(--ink); overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  .link{flex:none; border:0; background:none; padding:0; min-height:24px; font-size:calc(var(--t) * 1.15)}
  p{margin:0; color:var(--soft)}
  .more{display:flex; flex-wrap:wrap; gap:calc(var(--t) * .8); margin-top:calc(var(--t) * 2.4)}
  .more button{border:1px solid var(--line2); background:none; color:var(--ink); padding:calc(var(--t) * .5) calc(var(--t) * 1.2); min-height:28px; cursor:pointer}
  .more button:hover{border-color:var(--soft)}
  .problem{margin-top:calc(var(--t) * 1.2); color:var(--danger)}
</style>
