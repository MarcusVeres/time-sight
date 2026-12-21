<script lang="ts">
  // STATS, the right column: the story of what's picked (a type, a project, or everything): its hours, how much of what
  // was pencilled got done, when it was first and last done, the chapters it was in (a click enters one), and the things
  // inside it done most often.
  import type { Block } from "$lib/domain/blocks";
  import type { Chapter } from "$lib/domain/chapters";
  import type { Project } from "$lib/domain/projects";
  import { story, type Period } from "$lib/domain/stats";
  import { hoursText, rangeText } from "$lib/time";
  import Mark from "./Mark.svelte";

  let { title, color, icon, period, blocks, projects, chapters, today, onchapter }: {
    title: string; color: number | null; icon: string | null; period: Period; blocks: Block[]; projects: Project[]; chapters: Chapter[]; today: string; onchapter: (id: number) => void;
  } = $props();

  const s = $derived(story(period, blocks, chapters, today));
  const most = $derived(s.chapters.reduce((a, c) => Math.max(a, c.hours), 0));
  const project = (id: number) => projects.find((p) => p.id === id);
  const one = (n: number) => hoursText(Math.round(n * 10) / 10);
</script>

<div class="story" style:--c={color === null ? "var(--soft)" : `var(--c${color})`}>
  <h2>{#if color !== null}<Mark {icon} />{/if}{title}</h2>
  <div class="big"><b>{hoursText(s.done).replace(" h", "")}</b> h done{#if s.plan}<span>, {hoursText(s.plan)} pencilled</span>{/if}</div>
  {#if s.rate !== null}<p>did {Math.round(s.rate * 100)}% of what you pencilled</p>{/if}
  {#if s.perWeek}<p>{one(s.perWeek)} a week</p>{/if}
  {#if s.first && s.last}<p>{rangeText(s.first, s.last)}</p>{/if}

  {#if s.chapters.length}
    <h3>In {s.chapters.length === 1 ? "one chapter" : `${s.chapters.length} chapters`}</h3>
    {#each s.chapters as { chapter: c, hours } (c.id)}
      <button type="button" class="row" aria-label="Enter {c.name}, {hoursText(hours)} done" onclick={() => onchapter(c.id)}>
        <span class="name">{c.name}</span><span>{hoursText(hours)}</span>
        <i style:width="{(hours / most) * 100}%"></i>
      </button>
    {/each}
  {/if}

  {#if s.often.length}
    <h3>Most often</h3>
    {#each s.often as r (`${r.projectId}:${r.label.toLowerCase()}`)}
      <div class="row" style:--c="var(--c{project(r.projectId)?.color ?? 1})"><span class="name"><em></em>{r.label}</span><span>{r.count} times, {hoursText(r.hours)}</span></div>
    {/each}
  {/if}
</div>

<style>
  .story{font-size:calc(var(--u) * 1.15 * var(--fs)); color:var(--soft)}
  h2{margin:0; height:calc(var(--u) * 4); display:flex; align-items:center; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.7 * var(--fs) * var(--hs)); line-height:calc(var(--u) * 2); color:var(--ink)}
  .big{margin:var(--u) 0 calc(var(--u) * .4); line-height:calc(var(--u) * 2.4)}
  .big b{color:var(--ink); font-weight:600; font-size:calc(var(--u) * 2.3 * var(--fs))}
  p{margin:0; line-height:calc(var(--u) * 2)}
  h3{margin:calc(var(--u) * 2) 0 calc(var(--u) * .3); font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.45 * var(--fs) * var(--hs)); line-height:calc(var(--u) * 2); color:var(--ink)}
  .row{display:grid; grid-template-columns:minmax(0,1fr) auto; column-gap:var(--u); align-items:center; width:100%; min-height:max(24px, calc(var(--u) * 2.2)); border:0; background:none; padding:0; text-align:left; color:var(--soft); font-size:inherit}
  button.row{cursor:pointer; padding-bottom:calc(var(--u) * .5)}
  button.row:hover{background:color-mix(in srgb, var(--ink) 7%, transparent)}
  .name{color:var(--ink); overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  i{grid-column:1/-1; justify-self:start; height:5px; min-width:2px; background:var(--c)}
  em{display:inline-block; width:9px; height:9px; margin-right:var(--u); background:var(--c)}
</style>
