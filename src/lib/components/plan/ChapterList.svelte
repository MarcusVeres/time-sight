<script lang="ts">
  // CHAPTERS, one under the other: name, the hours done in each and its days; a click enters one, its pen (or F2) renames
  // it in place: Enter or a click elsewhere keeps the name, Escape or a right click doesn't. An empty name becomes its
  // days (chapters.ts). In the top bar's list, and beside the map: there with `weighed`, which lays them side by side: a bar
  // each, on one scale, of what its hours were made of (solid done, outlined pencilled), and its hours a day.
  import type { Block } from "$lib/domain/blocks";
  import type { Chapter } from "$lib/domain/chapters";
  import { inPlan } from "$lib/domain/insights";
  import type { Project } from "$lib/domain/projects";
  import { weigh, type Weight } from "$lib/domain/roam";
  import { hoursText, rangeText } from "$lib/time";
  import PartsBar from "./PartsBar.svelte";
  import TypeIcon from "./TypeIcon.svelte";

  let { chapters, current = null, history, weighed = null, onopen, onrename }: {
    chapters: Chapter[]; current?: number | null; history: Block[]; weighed?: { projects: Project[]; today: string; year?: number } | null; onopen: (id: number) => void; onrename: (c: Chapter, name: string) => void;
  } = $props();
  let renaming = $state<number | null>(null);
  // Escape and a right click end the rename first, so the box's blur as it goes saves nothing.
  function rename(c: Chapter, name: string) {
    if (renaming !== c.id) return;
    renaming = null;
    if (name.trim() !== c.name) onrename(c, name);
  }
  function key(e: KeyboardEvent & { currentTarget: HTMLInputElement }, c: Chapter) {
    e.stopPropagation(); // the list and the page have their own Escape
    if (e.key === "Enter") rename(c, e.currentTarget.value);
    if (e.key === "Escape") renaming = null;
  }
  const ready = (input: HTMLInputElement) => { input.focus(); input.select(); };
  const done = (c: Chapter) => inPlan(history, c).reduce((a, b) => a + (b.done ? b.end - b.start : 0), 0);
  const weights = $derived(new Map<number, Weight>(weighed ? chapters.map((c) => [c.id, weigh(c, history, weighed.projects, weighed.today)]) : []));
  const most = $derived(Math.max(1, ...[...weights.values()].map((w) => w.done + w.plan)));
  const days = (c: Chapter) => rangeText(c.first, c.last);
  /** Its days, without the year when it's all in the one the map shows. */
  const shortDays = (c: Chapter) => { const y = String(weighed?.year); return c.first.startsWith(y) && c.last.startsWith(y) ? days(c).replace(` ${y}`, "") : days(c); };
</script>

<svelte:window oncontextmenucapture={() => (renaming = null)} />

{#each chapters as c (c.id)}
  {@const w = weights.get(c.id)}
  <div class="chapter" class:weighed>
    {#if renaming === c.id}
      <input aria-label="New name for {c.name}" value={c.name} placeholder={days(c)} use:ready onkeydown={(e) => key(e, c)} onblur={(e) => rename(c, e.currentTarget.value)} />
    {:else}
      <button type="button" class="row" aria-current={c.id === current} onclick={() => onopen(c.id)} onkeydown={(e) => { if (e.key === "F2") { e.preventDefault(); renaming = c.id; } }}>
        <b>{c.name}</b><span>{hoursText(done(c))} done</span>{#if days(c) !== c.name || w}<small>{days(c) !== c.name ? shortDays(c) : ""}</small>{/if}{#if w?.perDay}<small class="rate">{hoursText(Math.round(w.perDay * 10) / 10)} a day</small>{/if}
      </button>
      <button type="button" class="edit" aria-label="Rename {c.name}" title="Rename {c.name}" onclick={() => (renaming = c.id)}><TypeIcon icon="pen-line" /></button>
    {/if}
    {#if w?.parts.length}
      <div class="scale"><div style:width="{((w.done + w.plan) / most) * 100}%"><PartsBar parts={w.parts} of={c.name} label="{c.name}: {hoursText(w.done)} done, {hoursText(w.plan)} pencilled" /></div></div>
    {/if}
  </div>
{/each}

<style>
  .chapter{display:flex; flex-wrap:wrap; align-items:flex-start}
  .weighed{padding-bottom:calc(var(--u) * .7)}
  .weighed .row{padding-left:0}
  .scale{flex:0 0 100%}
  .edit{flex:none; width:24px; min-height:24px; height:calc(var(--u) * 2.8); display:grid; place-items:center; border:0; background:none; padding:0; cursor:pointer; color:var(--faint); font-size:calc(var(--u) * 1.1)}
  .edit:hover{color:var(--ink)}
  input{flex:1; min-width:0; border:1px solid var(--line2); background:var(--bg); color:var(--ink); font-weight:600; padding:calc(var(--u) * .3) calc(var(--u) * .5); margin:calc(var(--u) * .1) 0; font-size:calc(var(--u) * 1.15 * var(--fs))}
  .row{flex:1; min-width:0; display:grid; grid-template-columns:minmax(0,1fr) auto; column-gap:var(--u); align-items:baseline; min-height:24px; border:0; background:none; padding:calc(var(--u) * .4) calc(var(--u) * .6); cursor:pointer; text-align:left; color:var(--text); font-size:calc(var(--u) * 1.15 * var(--fs))}
  .row:hover{background:color-mix(in srgb, var(--ink) 7%, transparent)}
  .row[aria-current="true"]{box-shadow:inset 3px 0 0 var(--ink)}
  b{font-weight:600; color:var(--ink); overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  span{color:var(--soft); font-size:calc(var(--u) * 1.05 * var(--fs))}
  .weighed small:not(.rate){grid-column:1} .weighed .rate{grid-column:2; text-align:right}
  small{grid-column:1/-1; color:var(--soft); font-size:calc(var(--u) * 1.02 * var(--fs))}
</style>
