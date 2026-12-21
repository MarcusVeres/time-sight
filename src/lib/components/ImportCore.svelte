<script lang="ts">
  // IMPORTING A CORE from one file: what it holds, then a name for the NEW core it becomes (never merged into another).
  import { untrack } from "svelte";
  import { folderName } from "$lib/cores";
  import { say } from "$lib/messages.svelte";
  import { freeName, importCore, type Manifest } from "$lib/package";

  let { path, manifest, vault, folders, onopened, onclose }:
    { path: string; manifest: Manifest; vault: string; folders: string[]; onopened: () => Promise<void>; onclose: () => void } = $props();

  let name = $state(untrack(() => freeName(manifest.core.name, folders)));
  let files = $state(true);
  let busy = $state(false);
  let problem = $state("");
  const taken = $derived(folders.some((f) => f.toLowerCase() === folderName(name)));

  async function go(event: SubmitEvent) {
    event.preventDefault();
    if (busy || !name.trim() || taken) return;
    busy = true;
    problem = "";
    try {
      const core = await importCore(path, vault, name.trim(), files);
      say(`${core.name} is here.`);
      await onopened();
    } catch (e) {
      problem = String(e);
    } finally {
      busy = false;
    }
  }
</script>

<form class="card w-[30rem] max-w-full p-6 text-left" onsubmit={go}>
  <h2 class="font-semibold break-all text-strong">{path.split(/[\\/]/).pop()}</h2>
  <p class="mt-1 text-sm text-faint">{manifest.core.person ?? manifest.core.name}, exported {manifest.made} by {manifest.kind === "all-sight" || manifest.kind === "allsight" ? "All Sight" : "Time Sight"} {manifest.appVersion}</p>
  <label class="mt-4 flex flex-col gap-1 text-sm">
    <span>Bring it in as</span>
    <input class="field" bind:value={name} />
  </label>
  {#if taken}<p class="mt-1 text-sm">There's already one by that name.</p>{/if}
  {#if manifest.files}
    <label class="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={files} />
      With its documents ({manifest.files})</label>
  {/if}
  {#if problem}<p class="mt-2 text-sm text-danger" role="alert">{problem}</p>{/if}
  <div class="mt-5 flex justify-end gap-2">
    <button type="button" class="button quiet" onclick={onclose} disabled={busy}>Cancel</button>
    <button type="submit" class="button" disabled={busy || !name.trim() || taken}>{busy ? "Importing…" : "Import"}</button>
  </div>
</form>
