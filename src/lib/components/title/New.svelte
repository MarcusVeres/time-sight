<script lang="ts">
  // NEW, on the title screen: a name; then they draw their first chapter (domain/guide.ts). Everything else has a default
  // that can be changed later. It becomes a folder of its own where the app saves (Settings).
  import { onMount } from "svelte";
  import { createCore, folderName, listCores, vaultFolder } from "$lib/cores";
  import { setGuide } from "$lib/domain/guide";
  import { tauriDb } from "$lib/tauri-db";

  let { run, dress }: { run: (what: string, task: () => Promise<unknown>) => Promise<void>; dress: () => Promise<void> } = $props();

  let name = $state("");
  let vault = "";
  let folders = $state<string[]>([]);
  let input = $state<HTMLInputElement>();
  const clean = $derived(name.trim());
  const taken = $derived(!!clean && folders.includes(folderName(clean)));

  onMount(async () => {
    input?.focus();
    vault = await vaultFolder();
    folders = (await listCores(vault)).map((c) => (c.folder.split(/[\\/]/).pop() ?? "").toLowerCase());
  });

  function start(e: Event) {
    e.preventDefault();
    if (!clean || taken) return;
    const who = clean;
    run("Sharpening the pencil…", async () => {
      await createCore(vault || (await vaultFolder()), who);
      await setGuide(tauriDb, "draw");
      await dress();
    });
  }
</script>

<form onsubmit={start}>
  <label for="new-name">What's your name?</label>
  <input id="new-name" class="big" bind:this={input} bind:value={name} autocomplete="off" maxlength="60" />
  {#if taken}<p class="note">There's already one called {clean}. Load it, or pick another name.</p>{/if}

  <button type="submit" class="go" disabled={!clean || taken}>Start</button>
</form>

<style>
  form{display:grid; justify-items:start}
  label{margin:0 0 calc(var(--t) * .7); font-family:var(--hand); font-weight:600; font-size:calc(var(--t) * 1.7); color:var(--ink)}
  .big{width:min(100%, calc(var(--t) * 26)); height:calc(var(--t) * 4); border:1px solid var(--line2); background:var(--surface); padding:0 calc(var(--t) * 1.1); font-family:var(--hand); font-weight:600; font-size:calc(var(--t) * 1.6); color:var(--ink)}
  .big:focus{outline:none; border-color:var(--soft)}
  .note{margin:calc(var(--t) * .6) 0 0; color:var(--soft)}
  .go{margin-top:calc(var(--t) * 2); border:1px solid transparent; min-height:28px; cursor:pointer; background:var(--ink); color:var(--bg); font-weight:600; padding:calc(var(--t) * .8) calc(var(--t) * 2.6)}
  .go:disabled{opacity:.45; cursor:default}
</style>
