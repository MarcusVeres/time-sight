<script lang="ts">
  // What just happened, top right (lib/messages.svelte.ts). A click puts a message away. Two regions, both there from
  // the start, so a screen reader hears what's added: errors at once, the rest when it's quiet.
  import { dismiss, messages } from "$lib/messages.svelte";
</script>

{#snippet list(error: boolean)}
  {#each messages.filter((m) => m.error === error) as m (m.id)}
    <button type="button" class="card cursor-pointer px-4 py-3 text-left text-sm break-words text-strong" class:!border-danger={m.error}
      title="Put this away" onclick={() => dismiss(m.id)}>{m.text}</button>
  {/each}
{/snippet}

<div class="fixed top-4 right-4 z-10 flex w-80 flex-col gap-2">
  <div class="flex flex-col gap-2" role="alert">{@render list(true)}</div>
  <div class="flex flex-col gap-2" role="status">{@render list(false)}</div>
</div>
