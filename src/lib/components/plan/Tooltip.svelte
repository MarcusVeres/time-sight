<script lang="ts">
  // The one tooltip (lib/tooltip.svelte.ts): beside the pointer, flipped to stay inside the window.
  import { tipState } from "$lib/tooltip.svelte";

  let box = $state<HTMLElement>();
  const at = $derived.by(() => {
    const w = box?.offsetWidth ?? 0, h = box?.offsetHeight ?? 0;
    let x = tipState.x + 14, y = tipState.y + 14;
    if (x + w > innerWidth - 8) x = tipState.x - w - 14;
    if (y + h > innerHeight - 8) y = tipState.y - h - 14;
    return { x, y };
  });
</script>

{#if tipState.shown && tipState.content}
  <div class="tip" bind:this={box} style:left="{at.x}px" style:top="{at.y}px" aria-hidden="true">
    <b>{#if tipState.content.color}<i style:background={tipState.content.color}></i>{/if}{tipState.content.title}</b>
    {#each tipState.content.lines as line}<span>{line}</span>{/each}
  </div>
{/if}

<style>
  .tip{position:fixed; z-index:60; pointer-events:none; background:var(--surface); color:var(--text); border:1px solid var(--line2); box-shadow:0 12px 30px -14px rgba(0,0,0,.5);
    padding:var(--u) calc(var(--u) * 1.4); font-size:calc(var(--u) * 1.1 * var(--fs)); line-height:calc(var(--u) * 1.8); max-width:calc(var(--u) * 28)}
  b{display:block; font-family:var(--hand); font-weight:600; color:var(--ink); font-size:calc(var(--u) * 1.3 * var(--fs))}
  i{display:inline-block; width:9px; height:9px; margin-right:6px}
  span{display:block}
</style>
