<script lang="ts">
  // THE YEARS (Free Roam, further out; after B Keeper's coverage grid): years down, months across, each box with its hours,
  // filled in the colour of the month's biggest thing (stronger with more hours) once something's done, outlined while it's
  // only pencilled. Under each year its chapters, where they lie in it. A box opens its year on the map, a chapter itself.
  import type { Block } from "$lib/domain/blocks";
  import type { Chapter } from "$lib/domain/chapters";
  import type { Project } from "$lib/domain/projects";
  import { alongYear, bands, sums, yearsOf } from "$lib/domain/roam";
  import { hoursText, rangeText } from "$lib/time";
  import { hideTip, tip } from "$lib/tooltip.svelte";

  let { chapters, blocks, projects, today, onyear, onchapter }: {
    chapters: Chapter[]; blocks: Block[]; projects: Project[]; today: string; onyear: (year: number) => void; onchapter: (id: number) => void;
  } = $props();

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const years = $derived(yearsOf(chapters, blocks, today));
  const hours = $derived(sums(blocks, "month", projects));
  const top = $derived([...hours.values()].reduce((a, s) => Math.max(a, s.done), 1));
  const project = (id: number) => projects.find((p) => p.id === id);
  const key = (year: number, m: number) => `${year}-${String(m + 1).padStart(2, "0")}`;
  const long = (month: string) => new Date(month + "-01T12:00").toLocaleDateString("en", { month: "long", year: "numeric" });
  function about(month: string): string[] {
    const s = hours.get(month);
    return s ? [`${hoursText(s.done)} done, ${hoursText(s.plan)} pencilled`, `Mostly ${project(s.projectId)?.name ?? "one thing"}`] : ["Nothing here"];
  }
</script>

<!-- It scrolls when there are many years: focusable, so the keyboard can scroll it too. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="years" tabindex="0" role="region" aria-label="The years">
  <div class="row head" aria-hidden="true"><span></span>{#each MONTHS as m}<span>{m}</span>{/each}</div>
  {#each years as year (year)}
    {@const mine = bands(chapters, `${year}-01-01`, `${year}-12-31`)}
    <section aria-label={String(year)}>
      <div class="row">
        <h2>{year}</h2>
        {#each MONTHS as _, m}
          {@const month = key(year, m)}
          {@const s = hours.get(month)}
          <button type="button" class="box" class:has={!!s?.done} class:plan={!!s && !s.done} class:now={today.startsWith(month)} data-month={month}
            style:--c={s ? `var(--c${project(s.projectId)?.color ?? 1})` : null} style:--part={s ? s.done / top : null}
            aria-label="{long(month)}: {about(month).join(', ')}" use:tip={() => ({ title: long(month), lines: about(month) })} onclick={() => { hideTip(); onyear(year); }}>
            {#if s}{hoursText(Math.round(s.done || s.plan)).replace(" h", "")}{/if}</button>
        {/each}
      </div>
      <div class="lanes" style:--lanes={Math.max(1, ...mine.map((b) => b.lane + 1))}>
        {#each mine as { chapter: c, lane } (c.id)}
          {@const at = alongYear(c, year)}
          <button type="button" class="name" style:--lane={lane} style:left="{at.left * 100}%" style:width="{at.width * 100}%" data-chapter={c.id} aria-label="Enter {c.name}"
            use:tip={() => ({ title: c.name, lines: [rangeText(c.first, c.last)] })} onclick={() => { hideTip(); onchapter(c.id); }}><span>{c.name}</span></button>
        {/each}
      </div>
    </section>
  {/each}
  <p>hours done each month, in the color of its biggest thing; outlined when only pencilled</p>
</div>

<style>
  .years{height:100%; overflow-y:auto; scrollbar-width:thin; scrollbar-color:var(--line2) transparent}
  .row{display:grid; grid-template-columns:calc(var(--u) * 5) repeat(12, minmax(0,1fr))}
  .head{height:calc(var(--u) * 5); align-items:end; text-align:center; font-size:calc(var(--u) * .95 * var(--fs)); color:var(--faint); line-height:calc(var(--u) * 2)}
  section{margin-bottom:var(--u)}
  h2{margin:0; align-self:center; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.3 * var(--fs) * var(--hs)); line-height:1; color:var(--soft)}
  .box{height:calc(var(--u) * 6); margin:2px; border:0; background:var(--tile); color:var(--ink); cursor:pointer; font-size:calc(var(--u) * 1.5 * var(--fs)); padding:0; min-width:0}
  .box.has{background:color-mix(in srgb, var(--c) calc(20% + (var(--box) - 20%) * var(--part)), var(--bg))}
  .box.plan{background:color-mix(in srgb, var(--c) 14%, var(--bg)); box-shadow:inset 0 0 0 1.5px color-mix(in srgb, var(--c) 60%, transparent)}
  .box.now{border:solid var(--soft); border-width:0 2px}
  .box:hover{filter:var(--hover)}
  .lanes{position:relative; margin-left:calc(var(--u) * 5); height:calc(var(--u) * 1.9 * var(--lanes))}
  .name{position:absolute; top:calc(var(--u) * 1.9 * var(--lane)); height:calc(var(--u) * 1.7); min-width:6px; container-type:inline-size; border:0; border-left:1px solid var(--bg); padding:0 calc(var(--u) * .3); overflow:hidden; cursor:pointer; text-align:left;
    background:color-mix(in srgb, var(--ink) 12%, transparent); color:var(--ink); font-size:calc(var(--u) * 1 * var(--fs)); line-height:calc(var(--u) * 1.7)}
  @container (max-width: 3em){ .name span{visibility:hidden} } /* no room for a name: the tooltip has it */
  .name:hover{background:color-mix(in srgb, var(--ink) 20%, transparent)}
  .name span{display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  p{margin:0; text-align:center; font-size:calc(var(--u) * 1.05 * var(--fs)); color:var(--faint)}
</style>
