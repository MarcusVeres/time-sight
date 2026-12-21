<script lang="ts">
  // THE OPEN CHAPTER, in the top bar: its name (or, in Free Roam and Stats (`section`), `place`: the time looked at); a click lists Free Roam (the map) and every chapter, to open one (ChapterList.svelte),
  // or to start a new one (NewChapter.svelte, in the same place). Closes on a press outside, a right click or
  // Escape. A chapter is renamed in the list; its name, days and the shape of a day are in Settings too.
  import type { Block } from "$lib/domain/blocks";
  import { nextChapter, type Chapter } from "$lib/domain/chapters";
  import type { Plan } from "$lib/domain/plan";
  import type { Project } from "$lib/domain/projects";
  import { rangeText } from "$lib/time";
  import ChapterList from "./ChapterList.svelte";
  import NewChapter from "./NewChapter.svelte";

  let { chapters, chapter, place, section, projects, history, today, onopen, onrename, onroam, onstart }: {
    chapters: Chapter[]; chapter: Chapter; place: string | null; section: "Free Roam" | "Stats"; onroam: () => void; projects: Project[]; history: Block[]; today: string; onopen: (id: number) => void; onrename: (c: Chapter, name: string) => void;
    onstart: (c: Plan & { name: string }, budgets: { projectId: number; hours: number }[]) => boolean;
  } = $props();

  let shown = $state<"" | "list" | "new">("");
  let box = $state<HTMLElement>();
  let plan = $state<Plan | null>(null); // the new chapter's days

  export const startNew = () => { plan = nextChapter(chapters, today); shown = "new"; };
  const close = () => { shown = ""; };
</script>

<svelte:window onpointerdowncapture={(e) => { if (shown && !box?.contains(e.target as Node)) close(); }} oncontextmenu={close} onkeydown={(e) => { if (e.key === "Escape") close(); }} />

<div class="box" bind:this={box}>
  <button type="button" class="open" aria-expanded={!!shown} aria-label={place ? `${section}: ${place}` : `Chapter: ${chapter.name}`} title={place ? section : rangeText(chapter.first, chapter.last)} onclick={() => (shown = shown ? "" : "list")}><span>{place ?? chapter.name}</span> ▾</button>
  {#if shown === "list"}
    <div class="pop" role="group" aria-label="Chapters">
      <button type="button" class="row free" aria-current={place !== null && section === "Free Roam"} onclick={() => { close(); onroam(); }}>Free Roam</button>
      <ChapterList {chapters} current={place ? null : chapter.id} {history} {onrename} onopen={(id) => { close(); if (place || id !== chapter.id) onopen(id); }} />
      <button type="button" class="row add" onclick={startNew}>New chapter…</button>
    </div>
  {:else if shown === "new" && plan}
    <div class="pop wide"><NewChapter bind:plan={() => plan!, (p) => (plan = p)} {chapter} {projects} {history} oncancel={close} onstart={(c, b) => { if (onstart(c, b)) close(); }} /></div>
  {/if}
</div>

<style>
  .box{position:relative; flex:0 1 auto; min-width:calc(var(--u) * 5)}
  .open{display:flex; gap:4px; max-width:calc(var(--u) * 18); border:0; background:none; padding:0 4px; cursor:pointer; color:var(--ink); font-weight:600; font-size:calc(var(--u) * 1.25 * var(--fs)); line-height:calc(var(--u) * 2)}
  .open{width:100%}
  .open span{overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  .open:hover,.open[aria-expanded="true"]{background:color-mix(in srgb, var(--ink) 8%, transparent)}
  .pop{position:absolute; z-index:40; left:50%; transform:translateX(-50%); top:calc(100% + 8px); width:calc(var(--u) * 26); max-height:calc(100vh - var(--u) * 7); overflow-y:auto; padding:var(--u);
    background:var(--surface); border:1px solid var(--line2); box-shadow:0 16px 40px -18px rgba(0,0,0,.6); white-space:normal}
  .wide{width:calc(var(--u) * 36)}
  .row{width:100%; min-height:24px; border:0; background:none; padding:calc(var(--u) * .4) calc(var(--u) * .6); cursor:pointer; text-align:left; color:var(--text); font-size:calc(var(--u) * 1.15 * var(--fs))}
  .row:hover{background:color-mix(in srgb, var(--ink) 7%, transparent)}
  .row[aria-current="true"]{box-shadow:inset 3px 0 0 var(--ink)}
  .free{color:var(--ink); font-weight:600}
  .add{color:var(--soft)}
</style>
