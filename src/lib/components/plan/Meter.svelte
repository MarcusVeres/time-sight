<script lang="ts">
  // A METER at the level of the day tiles: a tall muted bar with its numbers inside (value of max, a percent); the
  // tooltip has the details. Over 100% the bar stays full and the percent says how far over.
  import { percent } from "$lib/domain/insights";
  import { tip, type TipContent } from "$lib/tooltip.svelte";
  import { hoursText } from "$lib/time";

  let { value, max, text, details }: { value: number; max: number; text: string; details: () => TipContent } = $props();
  const pct = $derived(percent(value, max));
  const n = (x: number) => hoursText(x).replace(" h", "");
</script>

<div class="meter" role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label="{n(value)} of {hoursText(max)} {text}" use:tip={details}>
  <div class="fill" style:width="{Math.min(100, pct)}%"></div>
  <span><b>{n(value)}</b> of {hoursText(max)} {text}</span>
  <span><b>{Math.round(pct)}%</b></span>
</div>

<style>
  .meter{position:relative; height:calc(var(--u) * 4); background:var(--tile); margin-bottom:calc(var(--u) * 2); display:flex; align-items:center; justify-content:space-between; gap:var(--u); padding:0 var(--u); overflow:hidden; cursor:default}
  span:first-of-type{min-width:0; overflow:hidden; text-overflow:ellipsis} /* a wide font shortens the words, never the number */
  .fill{position:absolute; left:0; top:0; bottom:0; background:color-mix(in srgb, var(--ink) 11%, var(--tile))}
  span{position:relative; font-size:calc(var(--u) * 1.1 * var(--fs)); color:var(--text); white-space:nowrap}
  b{color:var(--ink); font-size:calc(var(--u) * 1.35 * var(--fs)); font-weight:600}
</style>
