<script lang="ts" module>
  // The thirty colours, as paints: 1-10 a palette's own, 11-20 lighter, 21-30 deeper (app.css). Shown as in Marcus's
  // "Metaverse" picture: the lighter row on top, the palette's own in the middle, the deeper below.
  const HUES = ["blue", "purple", "pink", "yellow", "green", "teal", "orange", "red", "lime", "brown"];
  export const COLORS = [...HUES, ...HUES.map((h) => `light ${h}`), ...HUES.map((h) => `deep ${h}`)];
  const ROWS = [10, 0, 20].map((from) => HUES.map((_, i) => from + i + 1));
</script>

<script lang="ts">
  let { label, color, onpick }: { label: string; color: number; onpick: (color: number) => void } = $props();
</script>

<div class="colors" role="group" aria-label={label}>
  {#each ROWS as row}{#each row as c}<button type="button" style:--c="var(--c{c})" aria-label={COLORS[c - 1]} title={COLORS[c - 1]} aria-pressed={color === c} onclick={() => onpick(c)}></button>{/each}{/each}
</div>

<style>
  .colors{display:grid; grid-template-columns:repeat(10, 1fr); gap:5px 4px}
  button{height:calc(var(--u) * 2.6); min-height:28px; padding:0; border:0; border-radius:999px; background:var(--c); cursor:pointer;
    box-shadow:inset 0 0 0 1px color-mix(in srgb, var(--ink) 10%, transparent)}
  button:hover,button[aria-pressed="true"]{outline:2px solid var(--ink); outline-offset:2px}
</style>
