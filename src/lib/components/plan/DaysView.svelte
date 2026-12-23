<script lang="ts">
  // THE DAYS VIEW: each day's hours as a stacked bar, done first (solid), pencilled above (outlined), in the same order
  // every day (stacks() in insights.ts), on the same 17-hour scale as the calendar's waking day (taller only if a day
  // holds more). Coloured by type, a type is one part. Tooltips name each part, and the projects in it.
  import DayTile from "./DayTile.svelte";
  import type { Block } from "$lib/domain/blocks";
  import { stacks } from "$lib/domain/insights";
  import type { Occasion } from "$lib/domain/occasions";
  import type { Project } from "$lib/domain/projects";
  import { tip } from "$lib/tooltip.svelte";
  import { hoursText } from "$lib/time";

  let { days, blocks, projects, occasions, today, onday, onflipday }: {
    days: string[]; blocks: Block[]; projects: Project[]; occasions: Occasion[]; today: string; onday: (day: string) => void; onflipday: (day: string, to: boolean) => void;
  } = $props();

  const parts = $derived(stacks(blocks, days, projects));
  const totals = $derived(days.map((d) => blocks.filter((b) => b.day === d).reduce((a, b) => a + b.end - b.start, 0)));
  const top = $derived(Math.max(17, Math.ceil(Math.max(0, ...totals))));
  const height = (h: number) => `calc(var(--u) * 68 * ${h / top})`;
  const dayName = (day: string) => new Date(day + "T12:00").toLocaleDateString("en", { weekday: "short", day: "numeric" });
</script>

<div class="daysview" style:--days={days.length}>
  <div></div>
  {#each days as day}
    <div class="dh" class:today={day === today}><DayTile {day} today={day === today} {blocks} {projects} {occasions} lived={false} {onday} onflipday={(to) => onflipday(day, to)} /></div>
  {/each}
  <div class="yax">{#each Array.from({ length: Math.floor(top / 2) + 1 }, (_, i) => i * 2) as h}<span style:bottom={height(h)}>{h} h</span>{/each}</div>
  {#each days as day, i}
    <div class="col">
      {#each parts[i] as p (`${p.key}:${p.done}`)}
        <div class="seg2" class:done={p.done} style:--c="var(--c{p.color})" data-part={p.name} style:height="calc({height(p.hours)} - 2px)"
          use:tip={() => ({ title: p.name, color: `var(--c${p.color})`, lines: [`${dayName(day)}: ${hoursText(p.hours)} ${p.done ? "done" : "pencilled"}`,
            ...(p.of.length > 1 || p.of[0].name !== p.name ? p.of.map((x) => `${x.name}, ${hoursText(x.hours)}`) : [])] })}></div>
      {/each}
      {#if totals[i]}<b style:bottom="calc({height(totals[i])} + var(--u) * .5)">{hoursText(totals[i]).replace(" h", "")}</b>{/if}
    </div>
  {/each}
</div>

<style>
  .daysview{display:grid; grid-template-columns:calc(var(--u) * 5) repeat(var(--days), minmax(0,1fr)); grid-template-rows:calc(var(--u) * 5) calc(var(--u) * 68); height:100%}
  .dh{padding:var(--u) 3px 0}
  .yax{position:relative}
  .yax span{position:absolute; left:0; font-size:calc(var(--u) * .95 * var(--fs)); color:var(--faint); transform:translateY(50%); line-height:1}
  .col{position:relative; display:flex; flex-direction:column-reverse; padding:0 14%}
  .seg2{border:1.5px solid var(--c); background:color-mix(in srgb, var(--c) 18%, transparent); margin-top:2px}
  .seg2.done{background:var(--c)}
  b{position:absolute; left:0; right:0; text-align:center; font-size:calc(var(--u) * 1.05 * var(--fs)); color:var(--soft); font-weight:400; line-height:1}
</style>
