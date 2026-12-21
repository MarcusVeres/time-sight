<script lang="ts">
  // THE PROJECTS: each one's name, placed of budgeted hours, and a bar (done solid, pencilled outlined, a mark at the
  // budget). − and + change the budget an hour at a time (shown when pointed at); − down to 0 / 0 takes it out of
  // the chapter, with Undo on the status line. A click opens the details; a double click on the name renames it, and its cards. A click
  // on the mark opens its colour and type (ProjectPanel.svelte). Sorted as asked (OrderPick.svelte), but never under the
  // pointer: while it's over the list the rows stay where they are.
  import type { Block } from "$lib/domain/blocks";
  import { tally, usualRate } from "$lib/domain/insights";
  import { sortProjects, type Order } from "$lib/domain/project-order";
  import { restoreProject, stepBudget, type Project, type Removed } from "$lib/domain/projects";
  import { renameProject, undoRename, type Renamed } from "$lib/domain/rename";
  import type { ColorBy, Type } from "$lib/domain/types";
  import { tauriDb } from "$lib/tauri-db";
  import { hoursText } from "$lib/time";
  import Mark from "./Mark.svelte";
  import ProjectPanel from "./ProjectPanel.svelte";

  type Save = (work: () => Promise<unknown>, said: string | (() => string), undo?: () => Promise<unknown>, offer?: () => boolean) => Promise<void>;
  let { projects, history, types, colorBy, order, blocks, today, save }: { projects: Project[]; history: Block[]; types: Type[]; colorBy: ColorBy; order: Order; blocks: Block[]; today: string; save: Save } = $props();

  let open = $state<number | null>(null);
  let renaming = $state<number | null>(null);
  let paneled = $state<number | null>(null);
  const sorted = $derived(sortProjects(projects, blocks, order));
  let held = $state<number[] | null>(null); // the rows' order as the pointer came in
  const place = (p: Project) => { const i = held!.indexOf(p.id); return i < 0 ? Infinity : i; };
  const steady = $derived(held ? [...sorted].sort((a, b) => (place(a) === place(b) ? 0 : place(a) - place(b))) : sorted);
  const rows = $derived(steady.map((p) => ({ p, ...tally(blocks, p.id) })));
  const scale = $derived(Math.max(1, ...rows.map((r) => Math.max(r.p.budget, r.done + r.plan))));
  const pct = (v: number) => `${(v / scale) * 100}%`;
  const n = (x: number) => hoursText(x).replace(" h", "");
  function budget(e: Event, p: Project, by: number) {
    e.stopPropagation();
    // Added in the core, not set from what's shown: quick clicks, before the page has loaded again, all count.
    // Undo is offered only once the step has removed the project; it puts it back with what it had before the step
    // (at most the step: it reached 0; the shown budget can only be higher than the real one, never lower).
    let to = 0, removed: Removed | null = null;
    save(async () => ({ budget: to, removed } = await stepBudget(tauriDb, p.id, by)),
      () => (removed ? (removed.gone ? `Removed ${p.name}` : `${p.name} is out of this chapter`) : `${p.name}: ${hoursText(to)} budgeted`),
      async () => { await restoreProject(tauriDb, removed!, Math.min(p.budget, -by)); return `${p.name} is back`; },
      () => removed !== null);
  }
  const outside = (e: Event) => { if (paneled !== null && !(e.target as HTMLElement).closest?.(".panel, .swatch")) paneled = null; };
  // Its cards carrying its name follow (rename.ts). Escape ends the rename first, so the box's blur as it goes saves nothing.
  function rename(p: Project, name: string | null) {
    if (renaming !== p.id) return;
    renaming = null;
    const clean = name?.trim();
    if (!clean || clean === p.name) return;
    let done: Renamed | null = null;
    save(async () => (done = await renameProject(tauriDb, p.id, clean)), `Renamed ${p.name} to ${clean}`,
      async () => { await undoRename(tauriDb, done!); return `${p.name} again`; });
  }
</script>

<svelte:window onpointerdowncapture={outside} oncontextmenu={() => (paneled = null)} onkeydown={(e) => { if (e.key === "Escape") paneled = null; }} />

<div class="projects" role="presentation" onpointerenter={() => (held = sorted.map((p) => p.id))} onpointerleave={() => (held = null)}>
{#each rows as r (r.p.id)}
  {@const left = r.p.budget - r.done - r.plan}
  {@const rate = usualRate(history, r.p.id, today)}
  <!-- The mark's button lies over the row, not in it: a button can't hold another. -->
  <div class="item" style:--c="var(--c{r.p.color})">
  <button type="button" class="swatch" class:iconed={!!r.p.icon} aria-label="Color and type of {r.p.name}" title={r.p.type ? `${r.p.type}: change type or color` : "Pick a type or color"} aria-expanded={paneled === r.p.id}
    onclick={() => (paneled = paneled === r.p.id ? null : r.p.id)}></button>
  <div class="budget" class:open={open === r.p.id} role="button" tabindex="0" aria-expanded={open === r.p.id}
    onclick={() => (open = open === r.p.id ? null : r.p.id)} onkeydown={(e) => { if (e.key === "Enter") open = open === r.p.id ? null : r.p.id; }}>
    <div class="row1">
      {#if renaming === r.p.id}
        <!-- svelte-ignore a11y_autofocus -->
        <input class="name" value={r.p.name} aria-label="New name for {r.p.name}" autofocus onclick={(e) => e.stopPropagation()}
          onkeydown={(e) => { e.stopPropagation(); if (e.key === "Enter") rename(r.p, e.currentTarget.value); if (e.key === "Escape") renaming = null; }}
          onblur={(e) => rename(r.p, e.currentTarget.value)} />
      {:else}
        <span class="name" role="presentation" ondblclick={(e) => { e.stopPropagation(); renaming = r.p.id; }}><Mark icon={r.p.icon} />{r.p.name}</span>
      {/if}
      <span class="steps">
        <button type="button" aria-label="Less time for {r.p.name}" onclick={(e) => budget(e, r.p, -1)}>−</button>
        <button type="button" aria-label="More time for {r.p.name}" onclick={(e) => budget(e, r.p, 1)}>+</button>
      </span>
      <span class="amt">{n(r.done + r.plan)}<span>{` / ${n(r.p.budget)}`}</span></span>
    </div>
    <div class="bar">
      {#if r.done + r.plan > 0}<div class="plan" style:width={pct(r.done + r.plan)}></div>{/if}
      {#if r.done > 0}<div class="done" style:width={pct(r.done)}></div>{/if}
      <div class="goal" style:left={pct(r.p.budget)}></div>
    </div>
    {#if open === r.p.id}
      <p class="detail">{hoursText(r.done)} done, {hoursText(r.plan)} pencilled.
        {left > 0 ? `${hoursText(left)} still to place.` : left < 0 ? `${hoursText(-left)} more than budgeted.` : "All placed."}
        {rate === null ? "No history yet." : `So far you've done ${Math.round(rate * 100)}% of what you pencilled.`} Double click the name to rename it.</p>
    {/if}
  </div>
  {#if paneled === r.p.id}<ProjectPanel project={r.p} {types} {colorBy} {save} onclose={() => (paneled = null)} />{/if}
  </div>
{:else}
  <p class="none">Nothing budgeted yet: pencil something in and it joins.</p>
{/each}
</div>

<style>
  .item{position:relative}
  .swatch{position:absolute; z-index:1; left:-6px; top:0; width:calc(var(--u) + 11px); height:calc(var(--u) * 2); padding:0; border:0; background:none; cursor:pointer}
  .swatch::after{content:""; position:absolute; left:4px; top:50%; width:13px; height:13px; margin-top:-6.5px; box-sizing:border-box; border:2px solid transparent}
  .swatch.iconed::after{left:3px; width:calc(var(--u) * 1.3 + 6px); height:calc(var(--u) * 1.3 + 6px); margin-top:calc(var(--u) * -.65 - 3px)}
  .swatch:hover::after,.swatch[aria-expanded="true"]::after{border-color:var(--ink)}
  .budget{height:calc(var(--u) * 3); cursor:pointer; position:relative}
  .budget.open{height:auto; padding-bottom:var(--u)}
  .row1{display:flex; align-items:center; gap:6px; height:calc(var(--u) * 2)}
  .name{flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-family:var(--hand); font-weight:600; color:var(--ink)}
  input.name{border:0; border-bottom:1.5px solid var(--c); background:transparent; padding:0; font-size:inherit; outline:none}
  .amt{white-space:nowrap; color:var(--text); font-size:calc(var(--u) * 1.15 * var(--fs))}
  .amt span{color:var(--faint)}
  .steps{display:flex; gap:2px; visibility:hidden}
  .budget:hover .steps,.budget:focus-within .steps,.budget.open .steps{visibility:visible}
  .steps button{border:1px solid var(--line2); background:var(--surface); width:calc(var(--u) * 2); height:calc(var(--u) * 2); line-height:calc(var(--u) * 2 - 2px); padding:0; cursor:pointer; color:var(--soft)}
  .bar{position:relative; height:6px; margin-top:1px; background:color-mix(in srgb, var(--ink) 7%, transparent)}
  .plan{position:absolute; left:0; top:0; bottom:0; border:1.5px solid var(--c); background:color-mix(in srgb, var(--c) 18%, transparent)}
  .done{position:absolute; left:0; top:0; bottom:0; background:var(--c)}
  .goal{position:absolute; top:-3px; bottom:-3px; width:2px; background:var(--soft)}
  .detail,.none{margin:var(--u) 0 0; font-size:calc(var(--u) * 1.1 * var(--fs)); color:var(--soft); line-height:calc(var(--u) * 1.8)}
</style>
