<script lang="ts" module>
  /** --c1 to --c9 in words, near enough in every palette. */
  export const COLORS = ["blue", "purple", "pink", "yellow", "green", "teal", "orange", "red", "lime"];
</script>

<script lang="ts">
  // THE NINE COLOURS of the palette, one picked.
  let { label, color, onpick }: { label: string; color: number; onpick: (color: number) => void } = $props();
</script>

<div class="colors" role="group" aria-label={label}>
  {#each COLORS as name, i}<button type="button" style:--c="var(--c{i + 1})" aria-label={name} title={name} aria-pressed={color === i + 1} onclick={() => onpick(i + 1)}></button>{/each}
</div>

<style>
  .colors{display:grid; grid-template-columns:repeat(9, 1fr); gap:4px}
  button{height:calc(var(--u) * 1.75); min-height:24px; padding:0; border:0; background:var(--c); cursor:pointer}
  button:hover,button[aria-pressed="true"]{outline:2px solid var(--ink); outline-offset:1px}
</style>
