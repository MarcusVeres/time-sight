<script lang="ts">
  // STATS, the left column: which stretch of time (the open chapter, a year, everything), and what to look at: everything,
  // a type, or a project, each with its hours done. Picking one lights it in the charts and tells its story on the right;
  // picking it again lets go.
  import type { Block } from "$lib/domain/blocks";
  import type { Project } from "$lib/domain/projects";
  import { tree, type Pick, type Scope } from "$lib/domain/stats";
  import type { Type } from "$lib/domain/types";
  import { hoursText } from "$lib/time";
  import Mark from "./Mark.svelte";

  let { scope, year, pick, blocks, projects, types, onscope, onpick }: {
    scope: Scope; year: number; pick: Pick; blocks: Block[]; projects: Project[]; types: Type[]; onscope: (s: Scope) => void; onpick: (p: Pick) => void;
  } = $props();

  const branches = $derived(tree(blocks, projects, types));
  const total = $derived(branches.reduce((a, b) => a + b.hours, 0));
  const on = (kind: "type" | "project", id: number) => pick?.kind === kind && pick.id === id;
  const choose = (kind: "type" | "project", id: number) => onpick(on(kind, id) ? null : { kind, id });
</script>

<div class="scope" role="group" aria-label="Which time">
  {#each [["chapter", "Chapter"], ["year", String(year)], ["all", "All time"]] as [s, t]}
    <button type="button" aria-pressed={scope === s} onclick={() => onscope(s as Scope)}>{t}</button>
  {/each}
</div>
<h2>Look at</h2>
<p>hours done; pick one for its story</p>
<div class="tree">
  <button type="button" class="row" aria-pressed={!pick} onclick={() => onpick(null)}><b>Everything</b><span>{hoursText(total)}</span></button>
  {#each branches as t (t.id)}
    {#if t.id || branches.length > 1}
      <button type="button" class="row type" aria-pressed={on("type", t.id)} style:--c="var(--c{t.color})" onclick={() => choose("type", t.id)}>
        <b><Mark icon={t.icon} />{t.name}</b><span>{hoursText(t.hours)}</span></button>
    {/if}
    {#each t.projects as { project: p, hours } (p.id)}
      <button type="button" class="row one" class:in={t.id || branches.length > 1} aria-pressed={on("project", p.id)} style:--c="var(--c{p.color})" onclick={() => choose("project", p.id)}>
        <span class="name"><i></i>{p.name}</span><span>{hoursText(hours)}</span></button>
    {/each}
  {:else}
    <p>Nothing placed in this time yet.</p>
  {/each}
</div>

<style>
  .scope{display:flex; height:calc(var(--u) * 4); margin-bottom:calc(var(--u) * 2); background:var(--tile)}
  .scope button{flex:1; border:0; background:none; padding:0; cursor:pointer; color:var(--soft); font-size:calc(var(--u) * 1.2 * var(--fs))}
  .scope button[aria-pressed="true"]{background:color-mix(in srgb, var(--ink) 11%, var(--tile)); color:var(--ink); font-weight:600}
  h2{margin:0; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.45 * var(--fs) * var(--hs)); line-height:calc(var(--u) * 2); color:var(--ink)}
  p{margin:0; font-size:calc(var(--u) * 1.1 * var(--fs)); line-height:calc(var(--u) * 2); color:var(--faint)}
  .row{display:flex; justify-content:space-between; align-items:center; gap:var(--u); width:100%; min-height:max(24px, calc(var(--u) * 2.2)); border:0; background:none; padding:0 calc(var(--u) * .6) 0 calc(var(--u) * .6); margin-left:calc(var(--u) * -.6); width:calc(100% + var(--u) * 1.2);
    cursor:pointer; text-align:left; color:var(--soft); font-size:calc(var(--u) * 1.15 * var(--fs))}
  .row:hover{background:color-mix(in srgb, var(--ink) 7%, transparent)}
  .row[aria-pressed="true"]{background:color-mix(in srgb, var(--ink) 11%, transparent); color:var(--ink)}
  .row span:last-child{white-space:nowrap}
  b,.name{color:var(--ink); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0}
  b{font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.25 * var(--fs))}
  .type{margin-top:calc(var(--u) * .7)}
  .in{padding-left:calc(var(--u) * 1.6 + 9px)}
  i{display:inline-block; width:9px; height:9px; margin-right:var(--u); background:var(--c)}
</style>
