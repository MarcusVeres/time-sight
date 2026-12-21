<script lang="ts">
  // RHYTHMS: the things done most often, one dot a day: filled when done, ringed when pencilled. Five, or all of them on asking.
  import type { Block } from "$lib/domain/blocks";
  import { rhythms, thingKey } from "$lib/domain/insights";
  import type { Project } from "$lib/domain/projects";

  let { days, blocks, projects }: { days: string[]; blocks: Block[]; projects: Project[] } = $props();
  const all = $derived(rhythms(blocks, 1000));
  let open = $state(false);
  const every = $derived(Math.ceil(days.length / 10)); // which dates there's room for
  const top = $derived(open ? all : all.slice(0, 5));
  const color = (id: number) => projects.find((p) => p.id === id)?.color ?? 1;
  const how = (r: { label: string; projectId: number }, day: string) => {
    const mine = blocks.filter((b) => b.day === day && thingKey(b) === thingKey(r));
    return mine.some((b) => b.done) ? "done" : mine.length ? "plan" : "none";
  };
</script>

{#if top.length}
  <div class="row head" style:--n={days.length}><span></span>{#each days as d, i}<span>{i % every ? "" : Number(d.slice(8))}</span>{/each}</div>
  {#each top as r (thingKey(r))}
    <div class="row" style:--n={days.length} style:--c="var(--c{color(r.projectId)})">
      <span class="name">{r.label}</span>
      {#each days as d}<span class="d {how(r, d)}" title="{r.label}, {d}"></span>{/each}
    </div>
  {/each}
  {#if all.length > 5}<button type="button" class="more" aria-expanded={open} onclick={() => (open = !open)}>{open ? "Show fewer" : `Show all ${all.length}`}</button>{/if}
{:else}
  <p class="more">Anything placed twice shows here.</p>
{/if}

<style>
  .row{display:grid; grid-template-columns:calc(var(--u) * 7) repeat(var(--n), minmax(0,1fr)); align-items:center; column-gap:min(2px, 1%); height:calc(var(--u) * 2)}
  .name{font-family:var(--hand); font-weight:600; color:var(--ink); white-space:nowrap; overflow:hidden; text-overflow:ellipsis}
  .head span{display:flex; justify-content:center; white-space:nowrap; font-size:calc(var(--u) * .85 * var(--fs)); color:var(--faint)}
  .d{width:min(9px, 100%); aspect-ratio:1; border-radius:50%; justify-self:center}
  .d.done{background:var(--c)}
  .d.plan{border:1.5px solid color-mix(in srgb, var(--c) 70%, transparent)}
  .d.none{width:min(3px, 60%); background:var(--line2)}
  .more{margin:0; font-size:calc(var(--u) * 1.05 * var(--fs)); color:var(--faint)}
  button.more{border:0; background:none; padding:0; min-height:24px; cursor:pointer; text-align:left}
  button.more:hover{color:var(--ink)}
</style>
