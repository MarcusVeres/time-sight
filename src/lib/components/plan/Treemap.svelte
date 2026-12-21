<script lang="ts">
  // A TREEMAP of projects by hours (budgeted, or done): colour only, the tooltip names each box and gives its numbers.
  import type { Block } from "$lib/domain/blocks";
  import { tally, usualRate } from "$lib/domain/insights";
  import type { Project } from "$lib/domain/projects";
  import { squarify } from "$lib/domain/treemap";
  import { tip } from "$lib/tooltip.svelte";
  import { hoursText } from "$lib/time";

  let { title, kind, projects, history, blocks, today, empty }: {
    title: string; kind: "budget" | "done"; projects: Project[]; history: Block[]; blocks: Block[]; today: string; empty: string;
  } = $props();

  const W = 230, H = 140;
  const value = (p: Project) => (kind === "budget" ? p.budget : tally(blocks, p.id).done);
  const boxes = $derived(squarify(projects.map((p) => ({ key: p, value: value(p) })), W, H));
  const total = $derived(boxes.reduce((a, b) => a + b.value, 0));
  function details(p: Project) {
    const t = tally(blocks, p.id), rate = usualRate(history, p.id, today);
    return { title: p.name, color: `var(--c${p.color})`, lines: [
      kind === "budget" ? `${hoursText(p.budget)} budgeted, ${Math.round((p.budget / total) * 100)}% of all budgets` : `${hoursText(t.done)} done, ${Math.round((t.done / total) * 100)}% of all done`,
      `${hoursText(t.done + t.plan)} placed: ${hoursText(t.done)} done, ${hoursText(t.plan)} pencilled`,
      rate === null ? "No history yet" : `So far you've done ${Math.round(rate * 100)}% of what you pencilled`] };
  }
</script>

<div class="tm" role="img" aria-label={title}>
  {#each boxes as b (b.key.id)}
    <div class="box" style:--c="var(--c{b.key.color})" style:left="{(b.x / W) * 100}%" style:top="{(b.y / H) * 100}%" style:width="{(b.w / W) * 100}%" style:height="{(b.h / H) * 100}%"
      use:tip={() => details(b.key)}></div>
  {:else}
    <div class="empty">{empty}</div>
  {/each}
</div>

<style>
  .tm{position:relative; height:calc(var(--u) * 12)}
  .box{position:absolute; background:var(--c); border:1px solid var(--bg); cursor:default}
  .box:hover{filter:var(--hover)}
  .empty{position:absolute; inset:0; display:grid; place-items:center; color:var(--faint); background:var(--tile)}
</style>
