<script lang="ts">
  // The status line under the calendar (lib/status.svelte.ts): what just happened, with Undo when it can be undone; else
  // the day's quote (a click shows the next). An error stays until it's clicked.
  import { QUOTES } from "$lib/quotes";
  import { clearStatus, nextQuote, status } from "$lib/status.svelte";

  const q = $derived(QUOTES[status.quote]);
  async function undo(e: MouseEvent) {
    e.stopPropagation();
    const run = status.undo;
    clearStatus();
    await run?.();
  }
</script>

<div class="status" class:event={!!status.text} class:error={status.error} role="status" aria-live="polite">
  {#if status.text}
    <button type="button" class="text" onclick={clearStatus} title="Put this away">{status.text}</button>
    {#if status.undo}<button type="button" class="undo" onclick={undo}>Undo</button>{/if}
  {:else}
    <button type="button" class="text" onclick={nextQuote} title="Another one"><q>{q.text}</q><cite>{q.source}</cite></button>
  {/if}
</div>

<style>
  .status{padding:calc(var(--u) * .4) 0 0 calc(var(--u) * 5); text-align:center; color:var(--soft); line-height:calc(var(--u) * 1.6); font-size:calc(var(--u) * 1.05 * var(--fs)); white-space:nowrap; overflow:hidden; text-overflow:ellipsis}
  button{border:0; background:none; padding:0; cursor:pointer; color:inherit; font:inherit}
  q{font-family:var(--hand); font-weight:600; color:var(--text)}
  cite{font-style:normal; color:var(--faint); font-size:calc(var(--u) * .9 * var(--fs)); margin-left:var(--u)}
  .event .text{color:var(--ink); font-weight:600}
  .error .text{color:var(--danger)}
  .undo{margin-left:var(--u); color:var(--ink); text-decoration:underline; text-underline-offset:3px; font-weight:600}
</style>
