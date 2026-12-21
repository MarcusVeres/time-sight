<script lang="ts">
  // THE MAP'S TOOLS (the left column in Free Roam): how far out (a year, or all of them), a new chapter (by its length, or
  // drawn over the days; the form sits here while the map outlines it), how the next
  // chapters come about (domain/patterns.ts), the days themselves, and the occasions coming up.
  import type { Block } from "$lib/domain/blocks";
  import type { Chapter, Length } from "$lib/domain/chapters";
  import type { Pattern } from "$lib/domain/patterns";
  import { comingUp, type Occasion } from "$lib/domain/occasions";
  import type { Plan } from "$lib/domain/plan";
  import type { Project } from "$lib/domain/projects";
  import { dayText } from "$lib/time";
  import NewChapter, { LENGTHS } from "./NewChapter.svelte";
  import TypeIcon from "./TypeIcon.svelte";

  let { far, draft = $bindable(), chapter, projects, history, occasions, today, pattern, onpattern, onfar, onnew, onstart, onweek, onoccasion }: {
    far: boolean; draft: Plan | null; chapter: Chapter; projects: Project[]; history: Block[]; occasions: Occasion[]; today: string; pattern: Pattern; onpattern: (p: Pattern) => void; onoccasion: (day: string) => void; onfar: (far: boolean) => void; onnew: (length: Length) => void;
    onstart: (c: Plan & { name: string }, budgets: { projectId: number; hours: number }[]) => void; onweek: () => void;
  } = $props();
  const MODES: [Pattern["mode"], string, string][] = [["hand", "By hand", "you start each one"], ["suggest", "Suggest", "shown faintly; click to keep one"], ["make", "Make it", "made for you, one at a time"]];
  const next = $derived(comingUp(occasions, today));
  const when = (day: string) => dayText(day, { year: day.slice(0, 4) !== today.slice(0, 4) });
</script>

<div class="far" role="group" aria-label="How far out">
  <button type="button" aria-pressed={!far} onclick={() => onfar(false)}>Year</button>
  <button type="button" aria-pressed={far} onclick={() => onfar(true)}>Years</button>
</div>
{#if draft}
  <section><NewChapter bind:plan={() => draft!, (p) => (draft = p)} {chapter} {projects} {history} oncancel={() => (draft = null)} {onstart} /></section>
{:else}
  <section>
    <h2>New chapter</h2>
    <p>{far ? "pick a length" : "drag over the days, or pick a length"}</p>
    <div class="chips">{#each LENGTHS as [l, t]}<button type="button" onclick={() => onnew(l)}>{t}</button>{/each}</div>
  </section>
  <section>
    <h2>Next chapters</h2>
    <p>{MODES.find(([m]) => m === pattern.mode)?.[2]}</p>
    <div class="chips" role="group" aria-label="The next chapters">{#each MODES as [m, t]}<button type="button" aria-pressed={pattern.mode === m} onclick={() => pattern.mode !== m && onpattern({ ...pattern, mode: m })}>{t}</button>{/each}</div>
    {#if pattern.mode !== "hand"}
      <div class="chips" role="group" aria-label="How long they are">{#each LENGTHS as [l, t]}<button type="button" aria-pressed={pattern.length === l} onclick={() => pattern.length !== l && onpattern({ ...pattern, length: l })}>{t}</button>{/each}</div>
    {/if}
  </section>
  <section>
    <h2>Any day</h2>
    <p>{far ? "with or without a chapter" : "click one to mark it, or to go there"}</p>
    <div class="chips"><button type="button" onclick={onweek}>This week</button></div>
  </section>
  {#if next.length}
    <section>
      <h2>Coming up</h2>
      <p>birthdays and occasions</p>
      {#each next as { occasion: o, day } (o.id)}
        <button type="button" class="next" onclick={() => onoccasion(day)}><TypeIcon icon={o.icon} /><b>{o.name}</b><span>{day === today ? "today" : when(day)}</span></button>
      {/each}
    </section>
  {/if}
{/if}

<style>
  .far{display:flex; height:calc(var(--u) * 4); margin-bottom:calc(var(--u) * 2); background:var(--tile)}
  .far button{flex:1; border:0; background:none; cursor:pointer; color:var(--soft); font-size:calc(var(--u) * 1.2 * var(--fs))}
  .far button[aria-pressed="true"]{background:color-mix(in srgb, var(--ink) 11%, var(--tile)); color:var(--ink); font-weight:600}
  section{margin-bottom:calc(var(--u) * 2)}
  h2{margin:0; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.45 * var(--fs) * var(--hs)); line-height:calc(var(--u) * 2); color:var(--ink)}
  p{margin:0; font-size:calc(var(--u) * 1.1 * var(--fs)); line-height:calc(var(--u) * 2); color:var(--faint)}
  .next{display:flex; align-items:center; gap:calc(var(--u) * .7); width:100%; min-height:calc(var(--u) * 2.4); border:0; background:none; padding:0; cursor:pointer; text-align:left; color:var(--ink); font-size:calc(var(--u) * 1.15 * var(--fs))}
  .next:hover{background:color-mix(in srgb, var(--ink) 7%, transparent)}
  .next b{flex:1; min-width:0; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  .next span{color:var(--soft); white-space:nowrap}
  .chips{display:flex; flex-wrap:wrap; gap:calc(var(--u) * .4); padding-top:calc(var(--u) * .5)}
  .chips button{border:1px solid var(--line2); background:none; color:var(--soft); padding:2px calc(var(--u) * .55); white-space:nowrap; min-height:24px; cursor:pointer; font-size:calc(var(--u) * 1.15 * var(--fs))}
  .chips button:hover{color:var(--ink)}
  .chips button[aria-pressed="true"]{color:var(--ink); background:color-mix(in srgb, var(--ink) 10%, transparent)}
</style>
