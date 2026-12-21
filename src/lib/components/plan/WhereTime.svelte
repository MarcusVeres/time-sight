<script lang="ts">
  // WHERE THE TIME GOES: every project's placed hours, in the order picked (OrderPick.svelte); the bar solid for done, outlined for pencilled.
  import type { Block } from "$lib/domain/blocks";
  import { tally } from "$lib/domain/insights";
  import { sortProjects, type Order } from "$lib/domain/project-order";
  import type { Project } from "$lib/domain/projects";
  import { hoursText } from "$lib/time";
  import Mark from "./Mark.svelte";

  let { projects, order, blocks }: { projects: Project[]; order: Order; blocks: Block[] } = $props();
  const rows = $derived(sortProjects(projects, blocks, order).map((p) => ({ p, ...tally(blocks, p.id) })).filter((r) => r.done + r.plan > 0));
  const scale = $derived(Math.max(1, ...rows.map((r) => r.done + r.plan)));
</script>

{#each rows as r (r.p.id)}
  <div class="use" style:--c="var(--c{r.p.color})">
    <span class="name"><Mark icon={r.p.icon} />{r.p.name}</span><span class="h">{hoursText(r.done + r.plan)}</span>
    <div class="bar"><div class="plan" style:width="{((r.done + r.plan) / scale) * 100}%"></div>{#if r.done > 0}<div class="done" style:width="{(r.done / scale) * 100}%"></div>{/if}</div>
  </div>
{:else}
  <p class="none">Nothing placed yet.</p>
{/each}

<style>
  .use{display:grid; grid-template-columns:1fr auto; column-gap:var(--u); align-items:center; height:calc(var(--u) * 3); align-content:start}
  .name{white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-family:var(--hand); font-weight:600; color:var(--ink)}
  .h{font-size:calc(var(--u) * 1.15 * var(--fs)); color:var(--soft)}
  .bar{grid-column:1/-1; height:5px; position:relative}
  .plan{position:absolute; left:0; top:0; bottom:0; border:1.5px solid var(--c); background:color-mix(in srgb, var(--c) 18%, transparent)}
  .done{position:absolute; left:0; top:0; bottom:0; background:var(--c)}
  .none{margin:0; font-size:calc(var(--u) * 1.05 * var(--fs)); color:var(--faint)}
</style>
