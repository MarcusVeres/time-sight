<script lang="ts">
  // WHAT HOURS WERE MADE OF, as one bar: solid done, outlined pencilled, each part as wide as its hours; tooltips name
  // them. As wide as it's given. For a chapter beside others (ChapterList.svelte) and for a day (DayPop.svelte).
  import type { Part } from "$lib/domain/insights";
  import { tip } from "$lib/tooltip.svelte";
  import { hoursText } from "$lib/time";

  let { parts, of, label }: { parts: Part[]; of: string; label: string } = $props();
</script>

<div class="bar" role="img" aria-label={label}>
  {#each parts as p (`${p.key}:${p.done}`)}
    <div class="part" class:done={p.done} style:--c="var(--c{p.color})" style:flex-grow={p.hours}
      use:tip={() => ({ title: p.name, color: `var(--c${p.color})`, lines: [`${of}: ${hoursText(p.hours)} ${p.done ? "done" : "pencilled"}`,
        ...(p.of.length > 1 || p.of[0].name !== p.name ? p.of.map((x) => `${x.name}, ${hoursText(x.hours)}`) : [])] })}></div>
  {/each}
</div>

<style>
  .bar{display:flex; gap:1px; height:calc(var(--u) * .9); min-width:3px}
  .part{flex:0 1 0; min-width:0; border:1.5px solid var(--c); background:color-mix(in srgb, var(--c) 18%, transparent)}
  .part.done{background:var(--c)}
  .part:hover{filter:var(--hover)}
</style>
