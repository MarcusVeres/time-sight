<script lang="ts">
  // DELETING A CORE, asked twice over: the name typed to confirm, and a copy kept as one file in the vault's deleted/
  // folder (importing it brings the core back) before its folder goes to the Recycle Bin.
  import { NAME } from "$lib/brand";
  import type { CoreRef } from "$lib/cores";
  import { DELETED, deleteCore } from "$lib/package";

  let { core, vault, ondone, onclose }: { core: CoreRef; vault: string; ondone: (copy: string) => void; onclose: () => void } = $props();

  let typed = $state("");
  let busy = $state(false);
  let problem = $state("");
  const matches = $derived(typed.trim().toLowerCase() === core.name.trim().toLowerCase());

  async function go(event: SubmitEvent) {
    event.preventDefault();
    if (!matches || busy) return;
    busy = true;
    problem = "";
    try {
      ondone(await deleteCore(vault, core));
    } catch (e) {
      problem = String(e);
    } finally {
      busy = false;
    }
  }
</script>

<form class="card w-[30rem] max-w-full p-6 text-left" onsubmit={go}>
  <h2 class="text-lg font-semibold text-strong">Delete {core.name}?</h2>
  <ol class="mt-2 list-decimal pl-5 text-sm">
    <li>A copy is saved as one file, in the <span class="font-mono">{DELETED}</span> folder where {NAME} saves. Loading it brings everything back.</li>
    <li>Then its folder goes to the Recycle Bin.</li>
  </ol>
  <label class="mt-4 flex flex-col gap-1 text-sm">
    <span>Type <strong class="text-strong">{core.name}</strong> to confirm</span>
    <!-- svelte-ignore a11y_autofocus -->
    <input class="field" bind:value={typed} autofocus autocomplete="off" />
  </label>
  {#if problem}<p class="mt-2 text-sm text-danger" role="alert">{problem}</p>{/if}
  <div class="mt-5 flex justify-end gap-2">
    <button type="button" class="button quiet" onclick={onclose} disabled={busy}>Cancel</button>
    <button type="submit" class="button danger" disabled={!matches || busy}>{busy ? "Deleting…" : "Delete"}</button>
  </div>
</form>
