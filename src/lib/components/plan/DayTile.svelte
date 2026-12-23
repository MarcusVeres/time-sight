<script lang="ts">
  // A DAY'S TILE, like the periodic table: the date's number in the middle, the day's name top left, a box top right that
  // checks or unchecks the whole day, the day's hours bottom right, its occasions bottom left (the first by name, then
  // how many more). A click on it opens the day (DayPop.svelte). A fully done day
  // takes a muted colour of its biggest done project. Today says so where the day's name goes, with a line along its top.
  import type { Block } from "$lib/domain/blocks";
  import { biggest, dayState } from "$lib/domain/insights";
  import { occasionsOn, type Occasion } from "$lib/domain/occasions";
  import type { Project } from "$lib/domain/projects";
  import { dayText, hoursText } from "$lib/time";
  import { hideTip, tip } from "$lib/tooltip.svelte";
  import TypeIcon from "./TypeIcon.svelte";

  let { day, today = false, blocks, projects, occasions, lived, onday, onflipday }: {
    day: string; today?: boolean; blocks: Block[]; projects: Project[]; occasions: Occasion[]; lived: boolean; onday: (day: string) => void; onflipday: (to: boolean) => void;
  } = $props();

  const date = $derived(new Date(day + "T12:00"));
  const state = $derived(dayState(blocks, day));
  const mine = $derived(blocks.filter((b) => b.day === day && (!lived || b.done)));
  const total = $derived(mine.reduce((a, b) => a + b.end - b.start, 0));
  const top = $derived(state === "all" ? biggest(blocks, day, true, projects) : null);
  const color = $derived(top ? projects.find((p) => p.id === top.projectId)?.color : undefined);
  const marks = $derived(occasionsOn(occasions, day));
  const name = $derived(date.toLocaleDateString("en", { weekday: "short" }));
</script>

<div class="tile" class:now={today} class:full={color !== undefined} style:--c={color !== undefined ? `var(--c${color})` : null}>
  <span class="wd">{today ? "Today" : name}</span>
  {#if state !== "empty"}
    <button type="button" class="dbox {state}" aria-label="{name} {date.getDate()}: {state === 'all' ? 'all done (click to pencil again)' : 'mark the whole day done'}"
      title={state === "all" ? "All done" : state === "some" ? "Some done" : "Mark the whole day done"} onclick={() => onflipday(state !== "all")}>{state === "all" ? "✓" : ""}</button>
  {/if}
  <button type="button" class="n" data-date={day} aria-label="{today ? 'Today, ' : ''}{dayText(day, { weekday: true, year: false })}{marks.length ? `: ${marks.map((o) => o.name).join(', ')}` : ''}"
    use:tip={() => (marks.length ? { title: dayText(day, { weekday: true, year: false }), lines: marks.map((o) => o.name) } : null)} onclick={() => { hideTip(); onday(day); }}>{date.getDate()}</button>
  {#if marks.length}<span class="occ" class:alone={!total} aria-hidden="true"><TypeIcon icon={marks[0].icon} />{#if !total || marks.length === 1}<b>{marks[0].name}</b>{/if}{#if marks.length > 1}<i>+{marks.length - 1}</i>{/if}</span>{/if}
  {#if total}<span class="h">{hoursText(total)}</span>{/if}
</div>

<style>
  .tile{position:relative; height:calc(var(--u) * 4); background:var(--tile); transition:background .15s}
  .wd{position:absolute; left:5px; top:3px; font-size:calc(var(--u) * .95 * var(--fs)); line-height:1; color:var(--faint)}
  .n{position:absolute; inset:0; display:grid; place-items:center; padding:calc(var(--u) * .15) 0 0; border:0; background:none; cursor:pointer; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.9 * var(--fs) * var(--hs)); line-height:1; color:var(--ink)}
  .h{position:absolute; right:5px; bottom:3px; font-size:calc(var(--u) * .9 * var(--fs)); line-height:1; color:var(--faint)}
  .now::before{content:""; position:absolute; left:0; right:0; top:0; height:2px; background:var(--ink); pointer-events:none}
  .now .wd{color:var(--ink); font-weight:600}
  .wd,.occ,.h{pointer-events:none} /* the whole tile is the button */
  .occ{position:absolute; left:5px; right:calc(var(--u) * 3.3); bottom:3px; display:flex; align-items:center; gap:3px; font-size:calc(var(--u) * .9 * var(--fs)); line-height:1.15; color:var(--ink)}
  .occ.alone{right:5px}
  .occ i{flex:none; font-style:normal}
  .occ b{font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  .dbox{z-index:1; position:absolute; right:4px; top:4px; width:12px; height:12px; border:1.5px solid var(--soft); background:transparent; padding:0; cursor:pointer; font-size:10px; line-height:9px; color:var(--bg); text-align:center}
  .dbox.all{background:var(--ink); border-color:var(--ink)}
  .dbox.some::after{content:""; position:absolute; left:2px; right:2px; top:50%; height:1.5px; margin-top:-.75px; background:var(--soft)}
  .full{background:color-mix(in srgb, var(--c) 30%, var(--bg))}
  :global(.dh.today) .tile{background:color-mix(in srgb, var(--ink) 3.8%, var(--tile))}
  /* on a highlighted tile the faint grey would drop under 4.5:1: the stronger grey there */
  :global(.dh.today) .wd,:global(.dh.today) .h,:global(.dh.hot) .wd,:global(.dh.hot) .h,.full .wd,.full .h{color:var(--soft)}
  .full .wd,.full .h{color:var(--ink)}
  :global(.dh.hot) .tile{background:color-mix(in srgb, var(--ink) 4.5%, var(--tile))}
  :global(.dh.today.hot) .tile{background:color-mix(in srgb, var(--ink) 8%, var(--tile))}
  :global(.dh.hot) .tile.full{background:color-mix(in srgb, var(--c) 38%, var(--bg))}
  :global(:root[data-view="lived"]) .dbox{border-color:var(--ink); box-shadow:0 0 0 3px color-mix(in srgb, var(--ink) 12%, transparent)}
  :global(.slim) .occ:not(.alone) b,:global(.compact) .occ b{display:none}
  :global(.compact) .wd,:global(.compact) .h{display:none}
</style>
