<script lang="ts">
  // THE MONTH VIEW: the month (or months) the plan touches, centred; each of the plan's days coloured by
  // its biggest done project (filled), or by its biggest pencilled one (outlined) when nothing is done yet. A click on any day
  // opens it (DayPop.svelte): what it came to, and its occasions.
  import type { Block } from "$lib/domain/blocks";
  import { biggest } from "$lib/domain/insights";
  import { occasionsOn, type Occasion } from "$lib/domain/occasions";
  import type { Project } from "$lib/domain/projects";
  import { weekday } from "$lib/domain/roam";
  import { hideTip, tip } from "$lib/tooltip.svelte";
  import { addDays, dayText, hoursText } from "$lib/time";
  import TypeIcon from "./TypeIcon.svelte";

  let { days, begins, blocks, projects, occasions, onday }: { begins: number; days: string[]; blocks: Block[]; projects: Project[]; occasions: Occasion[]; onday: (day: string) => void } = $props();
  const months = $derived([...new Set(days.map((d) => d.slice(0, 7)))]);
  const project = (id: number) => projects.find((p) => p.id === id);
  function cells(month: string) {
    const first = month + "-01", pad = weekday(first, begins), out: (string | null)[] = Array(pad).fill(null);
    for (let d = first; d.slice(0, 7) === month; d = addDays(d, 1)) out.push(d);
    return out;
  }
  const title = (month: string) => new Date(month + "-01T12:00").toLocaleDateString("en", { month: "long", year: "numeric" });
  const label = (day: string) => dayText(day, { weekday: true, year: false });
  const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
</script>

{#snippet marks(day: string)}
  {@const [first, ...more] = occasionsOn(occasions, day)}
  {#if first}<span class="occ"><TypeIcon icon={first.icon} /><span>{first.name}</span>{#if more.length}<b>+{more.length}</b>{/if}</span>{/if}
{/snippet}

<!-- It scrolls when the plan spans months: focusable, so the keyboard can scroll it too (axe: scrollable-region-focusable). -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="monthview" tabindex="0" role="region" aria-label="The month">
  {#each months as month}
    <section>
      <h2>{title(month)}</h2>
      <div class="mg">
        {#each WEEK as _, i}<div class="wdh">{WEEK[(i + begins) % 7]}</div>{/each}
        {#each cells(month) as day}
          {#if !day}<div></div>
          {:else if !days.includes(day)}<button type="button" class="cell" data-date={day} aria-label={label(day)} onclick={() => onday(day)}><span class="n">{Number(day.slice(8))}</span>{@render marks(day)}</button>
          {:else}
            {@const done = biggest(blocks, day, true, projects)}
            {@const pick = done ?? biggest(blocks, day, false, projects)}
            {@const p = pick ? project(pick.projectId) : undefined}
            <button type="button" class="cell vac" data-date={day} aria-label={label(day)} onclick={() => { hideTip(); onday(day); }} class:has={!!done} class:plan={!done && !!pick} style:--c={p ? `var(--c${p.color})` : null}
              use:tip={() => ({ title: label(day), lines: [...occasionsOn(occasions, day).map((o) => o.name), p && pick ? `Mostly ${p.name}, ${hoursText(pick.hours)} ${done ? "done" : "pencilled"}` : "Nothing yet"] })}>
              <span class="n">{Number(day.slice(8))}</span>
              {#if p && pick}<b>{p.name}</b>{hoursText(pick.hours)}{done ? "" : " planned"}{/if}
              {@render marks(day)}
            </button>
          {/if}
        {/each}
      </div>
    </section>
  {/each}
  <p class="cap">each day by its biggest thing: filled when done, outlined when only pencilled</p>
</div>

<style>
  .monthview{height:100%; overflow-y:auto; overflow-x:hidden; display:flex; flex-direction:column; align-items:center; padding-top:calc(var(--u) * 6); gap:calc(var(--u) * 2)}
  h2{margin:0; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.6 * var(--fs) * var(--hs)); line-height:calc(var(--u) * 3); color:var(--ink); text-align:center}
  section{width:min(100%, calc(var(--u) * 77))}
  .mg{display:grid; grid-template-columns:repeat(7, minmax(0, 1fr)); grid-auto-rows:calc(var(--u) * 8)}
  .wdh{font-size:calc(var(--u) * 1 * var(--fs)); color:var(--faint); text-align:center; line-height:calc(var(--u) * 2); height:calc(var(--u) * 2)}
  .cell{display:flex; flex-direction:column; justify-content:flex-start; border:0; text-align:left; cursor:pointer; min-width:0; position:relative; overflow:hidden; box-shadow:inset 0 0 0 2px var(--bg); background:var(--tile); padding:4px 7px; font-size:calc(var(--u) * 1 * var(--fs)); line-height:calc(var(--u) * 1.6); color:var(--faint)}
  .cell.vac{color:var(--soft)}
  .cell.has{background:color-mix(in srgb, var(--c) var(--box), var(--bg)); color:var(--ink)}
  .cell.plan{background:color-mix(in srgb, var(--c) 14%, var(--bg)); box-shadow:inset 0 0 0 2px var(--bg), inset 0 0 0 3.5px color-mix(in srgb, var(--c) 60%, transparent)}
  b{display:block; font-family:var(--hand); font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis}
  .n{position:absolute; right:7px; top:4px}
  .occ b{flex:none}
  .occ{display:flex; align-items:center; gap:4px; color:var(--ink)} .occ span{overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  .cap{font-size:calc(var(--u) * 1.05 * var(--fs)); color:var(--faint); text-align:center; margin:0}
</style>
