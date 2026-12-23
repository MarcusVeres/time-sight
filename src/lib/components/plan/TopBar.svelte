<script lang="ts">
  // THE TOP BAR, one line: the views (Plan and Act, where cards are worked on, apart from the ones that look), the zoom and what the colours mean (each event, or its type) on the left; the open chapter (ChapterPick.svelte), the
  // days in view and their months as a strip in the middle, between arrows that move a day at a time, and past an end into
  // the next chapter (after the last one, a + starts a new one; in Free Roam they turn the map's year, or a free week; in Stats the chapter or the year looked at); Settings (a cog) on the right. Settings closes on a press anywhere outside
  // it (heard on its way down: a card keeps its own presses to itself), a right click or Escape.
  import ChapterPick from "./ChapterPick.svelte";
  import SettingsMenu from "./SettingsMenu.svelte";
  import TypeIcon from "./TypeIcon.svelte";
  import { addDays, rangeText } from "$lib/time";
  import { ZOOMS } from "$lib/units";
  import type { Block } from "$lib/domain/blocks";
  import type { Chapter } from "$lib/domain/chapters";
  import type { Pattern } from "$lib/domain/patterns";
  import type { Plan } from "$lib/domain/plan";
  import type { Project } from "$lib/domain/projects";
  import type { WeekStart } from "$lib/domain/settings";
  import type { Scope } from "$lib/domain/stats";
  import type { ColorBy } from "$lib/domain/types";
  import type { Look, ThemeName } from "$lib/look";

  export type View = "plan" | "lived" | "days" | "month";
  // Where, if not in the open chapter. Free Roam: the map of a year, all the years, a week outside the chapters. Or Stats.
  export type Roam = null | "year" | "years" | "week" | "stats";
  let { roam, scope, onturn, year, onroam, onyear, onweek, onopenday, view, zoom, days, today, inView, look, mine, chapters, chapter, pattern, onpattern, projects, history, onchapter, onrename, onstart, onremove, coreName, demo, weekStart, onweekstart, begins, colorBy, oncolorby, onview, onzoom, onstep, onjump, onlook, onplan, onexport, onswitch }: {
    roam: Roam; scope: Scope; onturn: (id: number) => void; year: number; onroam: (to: Roam) => void; onyear: (year: number) => void; onweek: (by: number) => void; onopenday: (day: string) => void; view: View; zoom: number; days: string[]; today: string; inView: [number, number];
    look: Look; mine: ThemeName[]; coreName: string; demo: boolean; weekStart: WeekStart; onweekstart: (w: WeekStart) => void; begins: number; chapters: Chapter[]; chapter: Chapter; pattern: Pattern; onpattern: (p: Pattern) => void; projects: Project[]; history: Block[]; onchapter: (id: number, end?: boolean) => void; onremove: () => void; onrename: (c: Chapter, name: string) => void;
    onstart: (c: Plan & { name: string }, budgets: { projectId: number; hours: number }[]) => boolean; colorBy: ColorBy; oncolorby: (by: ColorBy) => void;
    onview: (v: View) => void; onzoom: (z: number) => void; onstep: (n: number) => void; onjump: (i: number) => void;
    onlook: (patch: Partial<Look>, said: string) => void; onplan: (c: Chapter) => boolean; onexport: () => void; onswitch: () => void;
  } = $props();

  let open = $state(false);
  let box = $state<HTMLElement>();
  let pick = $state<ReturnType<typeof ChapterPick>>();
  const place = $derived(chapters.findIndex((c) => c.id === chapter.id));
  const before = $derived(chapters[place - 1]), after = $derived(chapters[place + 1]);
  const stats = $derived(roam === "stats");
  const map = $derived(roam === "year" || roam === "years"), calendar = $derived(!map && !stats);
  const range = $derived(stats ? (scope === "chapter" ? chapter.name : scope === "year" ? String(year) : "All time") : roam === "years" ? "All years" : roam === "year" ? String(year) : days.length ? rangeText(days[inView[0]] ?? days[0], days[inView[1]] ?? days[days.length - 1]) : "");
  const scrolls = $derived(calendar && (view === "plan" || view === "lived"));
  const moreLeft = $derived(scrolls && inView[0] > 0), moreRight = $derived(scrolls && inView[1] < days.length - 1);
  const at = $derived(ZOOMS.indexOf(zoom));
  // Past 1× the zoom goes on out: the map of the year, then all the years; and back in the same way.
  const zoomOut = () => (roam === "year" ? onroam("years") : scrolls && at > 0 ? onzoom(ZOOMS[at - 1]) : onroam("year"));
  const zoomIn = () => (roam === "years" ? onroam("year") : roam === "year" ? onroam(null) : onzoom(ZOOMS[at + 1]));
  // What the arrows do, and say they do.
  type Arrow = { t: string; go?: () => void; sign?: string };
  const left: Arrow = $derived(
    moreLeft ? { t: "Earlier days", go: () => onstep(-1) }
    : stats && scope === "chapter" ? (before ? { t: `Back to ${before.name}`, go: () => onturn(before.id) } : { t: "Earlier chapters" })
    : stats && scope === "year" ? { t: `Back to ${year - 1}`, go: () => onyear(year - 1) }
    : stats ? { t: "Earlier" }
    : roam === "years" ? { t: "Earlier years" }
    : roam === "year" ? { t: `Back to ${year - 1}`, go: () => onyear(year - 1) }
    : roam === "week" ? { t: "The week before", go: () => onweek(-1) }
    : before ? { t: `Back to ${before.name}`, go: () => onchapter(before.id, true) } : { t: "Earlier days" });
  const right: Arrow = $derived(
    moreRight ? { t: "Later days", go: () => onstep(1) }
    : stats && scope === "chapter" ? (after ? { t: `On to ${after.name}`, go: () => onturn(after.id) } : { t: "Later chapters" })
    : stats && scope === "year" ? { t: `On to ${year + 1}`, go: () => onyear(year + 1) }
    : stats ? { t: "Later" }
    : roam === "years" ? { t: "Later years" }
    : roam === "year" ? { t: `On to ${year + 1}`, go: () => onyear(year + 1) }
    : roam === "week" ? { t: "The week after", go: () => onweek(1) }
    : after ? { t: `On to ${after.name}`, go: () => onchapter(after.id) } : { t: "Start a new chapter", go: () => pick?.startNew(), sign: "+" });

  // The strip: every day of the months the plan touches; the plan's days darker, the ones in view darker still.
  const strip = $derived.by(() => {
    if (!days.length) return [];
    const first = days[0].slice(0, 8) + "01", lastMonth = days[days.length - 1].slice(0, 7), out: string[] = [];
    for (let d = first; d.slice(0, 7) <= lastMonth; d = addDays(d, 1)) out.push(d);
    return out;
  });
  const newWeek = (iso: string) => new Date(iso + "T12:00").getDay() === begins;

  function outside(e: PointerEvent) {
    if (open && box && !box.contains(e.target as Node)) open = false;
  }
</script>

<svelte:window onpointerdowncapture={outside} oncontextmenu={() => (open = false)} onkeydown={(e) => { if (e.key === "Escape") open = false; }} />

{#snippet tabs(list: [View, string, string][])}
  {#each list as [v, t, tip]}<button type="button" aria-pressed={calendar && view === v} title={tip} onclick={() => onview(v)}>{t}</button>{/each}
{/snippet}

<div class="room"><div class="bar">
  <div class="ctl">
    <div class="views" role="group" aria-label="View">
    <div class="seg">{@render tabs([["plan", "Plan", "Pencil in and move things around"], ["lived", "Act", "What you did: done cards bright, the rest faded"]])}</div>
    <div class="seg">
      {@render tabs([["days", "Days", "Each day's hours as one bar"], ["month", "Month", "The whole month, each day by its biggest thing"]])}
      <button type="button" aria-pressed={map} title="The map: every chapter, on the year" onclick={() => { if (!map) onroam("year"); }}>Roam</button>
      <button type="button" aria-pressed={stats} title="What your hours say, across everything" onclick={() => { if (!stats) onroam("stats"); }}>Stats</button>
    </div>
    </div>
    <div class="seg" role="group" aria-label="Zoom">
      <button type="button" aria-label="Zoom out" title={roam === "year" ? "Out to all the years" : scrolls && at > 0 ? "Zoom out" : "Out to the year"} disabled={roam === "years" || stats} onclick={zoomOut}>−</button>
      <span class="lbl">{roam === "years" ? "Years" : roam === "year" ? "Year" : `${zoom}×`}</span>
      <button type="button" aria-label="Zoom in" title={roam === "years" ? "In to the year" : roam === "year" ? `Back into ${chapter.name}` : "Zoom in"} disabled={stats || !map && (!scrolls || at >= ZOOMS.length - 1)} onclick={zoomIn}>+</button>
    </div>
    <div class="seg" role="group" aria-label="Color by">
      <span class="cap" title="Color by"><TypeIcon icon="palette" /></span>
      {#each [["event", "Event"], ["type", "Type"]] as [by, t]}
        <button type="button" aria-pressed={colorBy === by} title={by === "event" ? "Each project its own color" : "Every project its type's color"} onclick={() => oncolorby(by as ColorBy)}>{t}</button>
      {/each}
    </div>
  </div>
  <div class="nav">
    <button type="button" class="arrow" aria-label={left.t} title={left.t} disabled={!left.go} onclick={() => left.go?.()}>‹</button>
    <div class="where">
    <ChapterPick bind:this={pick} {chapters} {chapter} place={roam ? range : null} section={stats ? "Stats" : "Free Roam"} onroam={() => onroam("year")} {projects} {history} {today} onopen={(id) => onchapter(id)} {onrename} {onstart} />
    {#if !roam && range !== chapter.name}<span class="range" title={range}>{range}</span>{/if}
    {#if calendar}<span class="strip" aria-hidden="true">
      {#each strip as d}
        {@const i = days.indexOf(d)}
        <button type="button" tabindex="-1" class:vac={i >= 0} class:inview={i >= inView[0] && i <= inView[1] && (inView[0] > 0 || inView[1] < days.length - 1)} class:today={d === today} class:mon={newWeek(d)}
          title={d} onclick={() => (i >= 0 ? onjump(i) : roam && onopenday(d))}></button>
      {/each}
    </span>{/if}
    </div>
    <button type="button" class="arrow" aria-label={right.t} title={right.t} disabled={!right.go} onclick={() => right.go?.()}>{right.sign ?? "›"}</button>
  </div>
  <div class="ctl r" bind:this={box}>
    <button type="button" class="settings" aria-label="Settings" title="Settings" aria-expanded={open} onclick={() => (open = !open)}>
      <!-- Lucide's "settings" (icons-LICENSE.txt); not among lib/icons.ts, whose icons are for types -->
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" /><circle cx="12" cy="12" r="3" /></svg></button>
    {#if open}<SettingsMenu {pattern} {onpattern} {look} {mine} plan={roam ? null : chapter} only={chapters.length < 2} onremove={() => { open = false; onremove(); }} {coreName} {demo} {weekStart} {onweekstart} {onlook} {onplan} onexport={() => { open = false; onexport(); }} onswitch={() => { open = false; onswitch(); }} />{/if}
  </div>
</div></div>

<style>
  .room{container-type:inline-size; min-width:0}
  .bar{display:grid; grid-template-columns:auto minmax(0,1fr) auto; gap:calc(var(--u) * 1.25); align-items:center; height:calc(var(--u) * 5); padding:0 calc(var(--u) * 2)}
  .ctl{display:flex; gap:var(--u); align-items:center}
  .ctl.r{justify-content:flex-end; position:relative}
  .seg{display:flex; border:1px solid var(--line2)}
  .seg button,.settings{border:0; background:transparent; padding:0 var(--u); cursor:pointer; font-size:calc(var(--u) * 1.15 * var(--fs)); color:var(--soft); line-height:calc(var(--u) * 2)}
  .seg button[aria-pressed="true"]{background:color-mix(in srgb, var(--ink) 10%, transparent); color:var(--ink)}
  .seg button:disabled{opacity:.35; cursor:default}
  .lbl{padding:0 calc(var(--u) * .6); color:var(--ink); font-size:calc(var(--u) * 1.15 * var(--fs)); line-height:calc(var(--u) * 2); min-width:calc(var(--u) * 3.4); text-align:center}
  .cap{display:grid; place-items:center; padding-left:calc(var(--u) * .6); color:var(--soft); font-size:calc(var(--u) * 1.3)}
  .views{display:flex; gap:calc(var(--u) * .6)}
  .settings{border:1px solid var(--line2); display:grid; place-items:center; width:calc(var(--u) * 2 + 10px); height:calc(var(--u) * 2 + 2px); padding:0}
  .settings:hover{color:var(--ink)}
  .settings svg{width:calc(var(--u) * 1.45); height:calc(var(--u) * 1.45); fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round}
  .settings[aria-expanded="true"]{color:var(--ink); border-color:var(--soft)}
  /* one width whatever the chapter's called, an arrow at each end: they stay under the pointer from chapter to chapter */
  .nav{display:flex; align-items:center; justify-self:center; width:min(100%, calc(var(--u) * 64)); white-space:nowrap; min-width:0}
  .where{flex:1 1 0; display:flex; align-items:center; justify-content:center; gap:calc(var(--u) * .6); min-width:0}
  /* too little room: the strip's marks get narrower; then the dates, then the chapter's name */
  .arrow{flex:none}
  .range{flex:0 30 auto; min-width:0; overflow:hidden; text-overflow:ellipsis; font-size:calc(var(--u) * 1.2 * var(--fs)); color:var(--soft)}
  .arrow{border:0; background:none; width:calc(var(--u) * 2); height:calc(var(--u) * 2); cursor:pointer; color:var(--soft); font-size:calc(var(--u) * 1.5); line-height:1}
  .arrow:disabled{opacity:.25; cursor:default}
  .strip{display:flex; gap:1px; align-items:center; height:var(--u); flex:0 900 auto; min-width:0; overflow:hidden}
  .strip button{flex:0 1 calc(var(--u) * .55); min-width:2px; height:4px; border:0; padding:0; background:var(--line2); cursor:default}
  .strip button.vac{background:var(--faint); cursor:pointer}
  .strip button.inview{background:var(--soft)}
  .strip button.today{background:var(--ink); height:8px}
  .strip button.mon{margin-left:4px}
  /* a narrow window: the buttons stand closer, so the chapter's name keeps its room */
  @container (max-width: 1050px){
    .bar{gap:calc(var(--u) * .8); padding:0 var(--u)}
    .ctl{gap:calc(var(--u) * .6)}
    .seg button{padding:0 calc(var(--u) * .55)}
    .views{gap:calc(var(--u) * .5)}
    .lbl{padding:0; min-width:calc(var(--u) * 2.8)}
    .cap{display:none}
  }
</style>
