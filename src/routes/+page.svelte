<script lang="ts">
  // THE PLAN SCREEN: budgets on the left, the plan's days in the middle, insights on the right; one line on top, the
  // status line under the calendar. Everything is sized by the unit (lib/units.ts), set here on the page's root as CSS
  // variables. In Free Roam (`roam`) the middle is the map of a year (or of all of them), or any week outside the chapters,
  // with its own tools on the left; in Stats it's the charts, with what to look at on the left and its story on the right. Writes go to the core, then the page loads again (invalidate("app:plan"), the core stays open) and says what happened.
  import { FILE } from "$lib/brand";
  import { goto, invalidate } from "$app/navigation";
  import { tick, untrack } from "svelte";
  import ChapterList from "$lib/components/plan/ChapterList.svelte";
  import Calendar, { openAt } from "$lib/components/plan/Calendar.svelte";
  import DayPop from "$lib/components/plan/DayPop.svelte";
  import DaysView from "$lib/components/plan/DaysView.svelte";
  import MonthView from "$lib/components/plan/MonthView.svelte";
  import FirstChapter from "$lib/components/plan/FirstChapter.svelte";
  import FillPopup from "$lib/components/plan/FillPopup.svelte";
  import PencilIn from "$lib/components/plan/PencilIn.svelte";
  import OrderPick from "$lib/components/plan/OrderPick.svelte";
  import Projects from "$lib/components/plan/Projects.svelte";
  import RoamTools from "$lib/components/plan/RoamTools.svelte";
  import RoamYear from "$lib/components/plan/RoamYear.svelte";
  import RoamYears from "$lib/components/plan/RoamYears.svelte";
  import Rhythms from "$lib/components/plan/Rhythms.svelte";
  import Treemap from "$lib/components/plan/Treemap.svelte";
  import WhereTime from "$lib/components/plan/WhereTime.svelte";
  import { catalog, pencilIn, type Option } from "$lib/domain/catalog";
  import { PROJECT_ORDERS, TIME_ORDERS } from "$lib/domain/project-order";
  import { paint, setColorBy } from "$lib/domain/types";
  import { setDone } from "$lib/domain/blocks";
  import Meter from "$lib/components/plan/Meter.svelte";
  import Stats from "$lib/components/plan/Stats.svelte";
  import StatsStory from "$lib/components/plan/StatsStory.svelte";
  import StatsTree from "$lib/components/plan/StatsTree.svelte";
  import StatusLine from "$lib/components/plan/StatusLine.svelte";
  import Tooltip from "$lib/components/plan/Tooltip.svelte";
  import TopBar, { type Roam, type View } from "$lib/components/plan/TopBar.svelte";
  import { closeCore } from "$lib/cores";
  import { gapAround, inPlan } from "$lib/domain/insights";
  import { addChapter, checkChapter, lastDay, nextChapter, openChapter, removeChapter, renameChapter, restoreChapter, saveChapter, type Chapter, type Length, type RemovedChapter } from "$lib/domain/chapters";
  import { freeHours, planDays, type Plan } from "$lib/domain/plan";
  import { addFollowing, continueChapters, following, setPattern, type Pattern } from "$lib/domain/patterns";
  import { bands, chapterOn, weekOf } from "$lib/domain/roam";
  import { inside, period, pickedOf, standOut, type Pick as Picked, type Scope } from "$lib/domain/stats";
  import { drawFirst, redrawFirst, setGuide } from "$lib/domain/guide";
  import { setSetting } from "$lib/domain/settings";
  import { applyLook, lookAfter, setLook, type Look } from "$lib/look";
  import { exportWithDialog } from "$lib/package";
  import { say, sayError } from "$lib/status.svelte";
  import { tauriDb } from "$lib/tauri-db";
  import { addDays, clock, hoursText, isoDate, nowHour, rangeText } from "$lib/time";
  import { units, ZOOMS } from "$lib/units";

  let { data } = $props();

  // This computer's: which view and how far zoomed in.
  const kept = localStorage.getItem(`${FILE}.view`);
  let view = $state<View>((["plan", "lived", "days", "month"] as View[]).find((v) => v === kept) ?? "plan");
  let zoom = $state(ZOOMS.includes(Number(localStorage.getItem(`${FILE}.zoom`))) ? Number(localStorage.getItem(`${FILE}.zoom`)) : 1);
  $effect(() => { localStorage.setItem(`${FILE}.view`, view); localStorage.setItem(`${FILE}.zoom`, String(zoom)); });

  let innerHeight = $state(900);
  let calWidth = $state(1000);
  // The days the calendar shows, as it last said; all of them until it says, or when the plan has changed under it.
  let seen = $state<[number, number] | null>(null);
  let calendar = $state<ReturnType<typeof Calendar>>();
  // A stretch of a day picked to fill (Task 8 opens the fill pop-up on it).
  let selection = $state<{ day: string; start: number; end: number } | null>(null);
  // A thing picked from "Let me pencil you in", waiting for a time to be clicked.
  let armed = $state<{ option: Option; hours: number } | null>(null);
  let pencil = $state<ReturnType<typeof PencilIn>>();
  const things = $derived(catalog(data.blocks));
  // Now: the hour, moved on every minute (and the date, should the page stay open past midnight).
  let clockNow = $state(new Date());
  $effect(() => { const t = setInterval(() => (clockNow = new Date()), 60_000); return () => clearInterval(t); });
  const now = $derived(nowHour(clockNow));
  const today = $derived(isoDate(clockNow));
  // Free Roam: where (null: in the open chapter), the map's year, the free week's Monday, the chapter being drawn.
  let roam = $state<Roam>(null);
  // svelte-ignore state_referenced_locally
  let year = $state(Number(data.today.slice(0, 4)));
  let week = $state("");
  let draft = $state<Plan | null>(null);
  let asked = $state<string | null>(null); // the day that was clicked, in any view: DayPop.svelte
  const map = $derived(roam === "year" || roam === "years"), stats = $derived(roam === "stats");
  // Stats: which time, and the thing picked, if any.
  let scope = $state<Scope>("all");
  let picked = $state<Picked>(null);
  // What the calendar shows: the open chapter, or a free week (the day's shape from the chapter it's in, if any).
  const open = $derived<Chapter>(roam === "week"
    ? { ...(chapterOn(data.chapters, week) ?? data.chapter), id: 0, name: rangeText(week, addDays(week, 6)), first: week, last: addDays(week, 6) } : data.chapter);
  const days = $derived(planDays(open));
  // What's counted beside it: the calendar's days, the map's year, or everything; and the chapters there.
  const blocks = $derived(roam === "years" ? data.blocks : roam === "year" ? data.blocks.filter((b) => b.day.startsWith(`${year}-`)) : inPlan(data.blocks, open));
  const around = $derived(roam === "years" ? data.chapters : bands(data.chapters, ...((roam === "year" ? [`${year}-01-01`, `${year}-12-31`] : [open.first, open.last]) as [string, string])).map((b) => b.chapter));
  const size = $derived(units({ innerHeight, calWidth, days: days.length, zoom }));
  // Every part of the screen draws these: coloured by event or by type in this one place (types.ts).
  const projects = $derived(paint(data.projects, data.types, data.colorBy));
  const span = $derived(period(scope, data.chapter, year, data.blocks, today));
  const chosen = $derived(pickedOf(projects, picked));
  const spanBlocks = $derived(inside(data.blocks, span));
  const chosenBlocks = $derived(spanBlocks.filter((b) => chosen.some((p) => p.id === b.projectId)));
  const chosenType = $derived(picked?.kind === "type" ? data.types.find((t) => t.id === picked!.id) : undefined);
  // The first steps, said once each, where the first card goes: gone for good when they've been taken.
  let growing = $state(false); // the first chapter is growing into the calendar
  const hint = $derived(roam || (view !== "plan" && view !== "lived") || data.core?.demo || data.blocks.length > 6 || data.blocks.some((b) => b.done) ? ""
    : selection || armed ? "" : !data.blocks.length ? "Click a time, and type what you'd like to do." : "Did it? Tick the box in its corner.");
  // In this chapter: given a budget in it, or placed on its days. The others stay out of the lists until pencilled in.
  const here = $derived(projects.filter((p) => (!roam && p.here) || blocks.some((b) => b.projectId === p.id)));
  const budgeted = $derived(data.projects.reduce((a, p) => a + p.budget, 0));
  const free = $derived(freeHours(data.chapter));
  const planned = $derived(blocks.reduce((a, b) => a + b.end - b.start, 0));
  const done = $derived(blocks.filter((b) => b.done).reduce((a, b) => a + b.end - b.start, 0));

  $effect(() => applyLook(data.look, document.documentElement));
  $effect(() => {
    const s = document.documentElement.style;
    s.setProperty("--u", `${size.u}px`); s.setProperty("--z", String(size.zv)); s.setProperty("--dw", `${size.dw}px`); s.setProperty("--calu", String(size.calu));
    document.documentElement.dataset.view = view;
  });
  const inView = $derived<[number, number]>(seen && seen[1] < days.length ? seen : [0, days.length - 1]);

  /** Writes, loads again and says so (`said` may be worked out after the write); with `undo`, the status line offers Undo
   * (undo returns what to say then), unless `offer`, asked after the write, says no. */
  async function save(work: () => Promise<unknown>, said: string | (() => string), undo?: () => Promise<unknown>, offer?: () => boolean) {
    try {
      await work();
      await invalidate("app:plan");
      say(typeof said === "function" ? said() : said, undo && (offer?.() ?? true) ? async () => {
        try { const back = await undo(); await invalidate("app:plan"); say(String(back)); } catch (e) { sayError(String(e instanceof Error ? e.message : e)); }
      } : undefined);
    } catch (e) {
      sayError(String(e instanceof Error ? e.message : e));
    }
  }
  // Right click or Escape: out of whatever is half made, the page's things first.
  function cancel(e: Event) {
    if (e.type === "contextmenu") e.preventDefault();
    if (pencil?.close()) return;
    if (asked) { const was = asked; asked = null; (document.querySelector(`button[data-date="${was}"]`) as HTMLElement | null)?.focus(); return; }
    if (draft) { draft = null; say("Cancelled"); return; }
    if (stats && picked) { picked = null; return; }
    if (selection) { selection = null; say("Cancelled"); return; }
    if (armed) { armed = null; say("Cancelled"); return; }
    calendar?.cancel();
  }

  // A press anywhere but the pop-up, a day or the pencil-in list lets go of the picked stretch (a press on a day picks anew).
  function outside(e: MouseEvent) {
    if (selection && !(e.target as HTMLElement).closest?.(".fill[role=dialog], .track, .pin")) selection = null;
  }

  // ---- pencilling in ----
  const label = (o: Option) => (o.kind === "thing" ? o.thing.label : o.note ? `${o.label} (${o.note})` : o.label);
  const dayName = (day: string) => new Date(day + "T12:00").toLocaleDateString("en", { weekday: "short", day: "numeric" });
  function place(o: Option, day: string, start: number, end: number) {
    selection = null; armed = null;
    save(() => pencilIn(tauriDb, o, day, start, end, !roam), `Pencilled ${label(o)}, ${dayName(day)}, ${clock(start)}–${clock(end)}`);
  }
  function pickFromList(o: Option) {
    if (selection) return place(o, selection.day, selection.start, selection.end);
    armed = { option: o, hours: o.kind === "thing" ? o.thing.hours : 1 };
    say(`Click a time for ${label(o)}, or drag to size it. Right click cancels.`);
  }
  function clickDay(day: string, hour: number) {
    if (armed) {
      const start = Math.max(0, Math.min(Math.round(hour * 4) / 4, 24 - armed.hours));
      return place(armed.option, day, start, start + armed.hours);
    }
    const [start, end] = gapAround(blocks, day, hour, open);
    selection = { day, start, end };
  }
  function dragDay(day: string, start: number, end: number) {
    if (armed) return place(armed.option, day, start, end);
    selection = { day, start, end };
  }
  const onlook = (patch: Partial<Look>, said: string) => save(async () => setLook(tauriDb, await lookAfter(tauriDb, data.look, patch)), said);
  // ---- chapters ----
  /** Leaves what's half made behind, and has the next calendar open at a day: the one asked for, or today if it's there,
   * else an end. */
  function turnTo(c: Pick<Plan, "first" | "last">, end = false, day = today) {
    selection = null; armed = null; seen = null; draft = null; asked = null;
    openAt(end ? Infinity : Math.max(0, planDays(c as Plan).indexOf(day)));
  }
  async function goChapter(id: number, end = false, day = today) {
    const c = data.chapters.find((x) => x.id === id);
    if (!c) return;
    turnTo(c, end, day);
    await save(() => openChapter(tauriDb, id), c.name);
    roam = null; // only now that it's open: the chapter before must not flash by
  }
  /** Into the first chapter: on the map it grows into the calendar (a view transition, where the window can do them). */
  async function enterFirst() {
    const go = async () => { view = "plan"; zoom = 1; turnTo(data.chapter); await setGuide(tauriDb, "none"); await invalidate("app:plan"); await tick(); };
    const move = (document as Document & { startViewTransition?: (f: () => Promise<void>) => { finished: Promise<void> } }).startViewTransition;
    try {
      if (!move || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return await go();
      growing = true;
      await tick();
      await move.call(document, go).finished;
    } catch (e) { sayError(String(e instanceof Error ? e.message : e)); } finally { growing = false; }
  }
  // ---- Free Roam ----
  /** Out to the map (at the year being looked at), further out, or (null) back into the open chapter. */
  function goRoam(to: Roam) {
    if (to === null) { turnTo(data.chapter); roam = null; return; }
    if (!map && !stats) year = Number((days.includes(today) ? today : days[inView[0]]).slice(0, 4));
    selection = null; armed = null; roam = to;
  }
  /** Stats' arrows: another chapter's, without entering it. */
  function turnStats(id: number) {
    const c = data.chapters.find((x) => x.id === id);
    if (c) save(() => openChapter(tauriDb, id), c.name);
  }
  function goWeek(day: string) {
    const w = weekOf(day, data.begins);
    turnTo(w, false, day);
    week = w.first; roam = "week";
  }
  /** What a day on the map leads to: the chapter that has it, or its week. */
  const into = (day: string) => { const c = chapterOn(data.chapters, day); return c ? `Enter ${c.name}` : "Open this week"; };
  /** Where a clicked day leads: from the map, in; from Days and Month, to that day on the calendar; on the calendar, nowhere. */
  const way = $derived(!asked ? null : map ? into(asked) : view === "plan" || view === "lived" || !days.includes(asked) ? null : "See it on the calendar");
  function goIn(day: string) {
    if (map) return goDay(day);
    turnTo(open, false, day); view = "plan";
  }
  function goDay(day: string) {
    const c = chapterOn(data.chapters, day);
    if (c) goChapter(c.id, false, day); else goWeek(day);
  }
  /** These days as a new chapter's: the form opens beside the map, or follows if it's open already. */
  function draw(first: string, last: string) {
    selection = null; armed = null;
    draft = { ...(draft ?? nextChapter(data.chapters, today)), first, last };
    year = Number(first.slice(0, 4));
    if (!map) roam = "year";
  }
  /** From the list of what's coming up: its day on the map, asked about as if clicked. */
  async function goOccasion(at: string) {
    year = Number(at.slice(0, 4)); roam = "year";
    await tick();
    asked = at;
  }
  // ---- how the next chapters come about (patterns.ts) ----
  const suggested = $derived(data.pattern.mode === "suggest" ? following(data.chapters, today, data.pattern.length) : null);
  const takeBack = (c: Chapter) => async () => { await removeChapter(tauriDb, c.id); return `The chapter ${c.name} is gone again`; };
  function onpattern(p: Pattern) {
    const said = { hand: "The next chapters: you start each one", suggest: "The next chapter is suggested on the map", make: "The next chapters are made for you, one at a time" }[p.mode];
    save(() => setPattern(tauriDb, p), said);
  }
  function keepSuggested() {
    const plan = suggested;
    if (!plan) return;
    let made: Chapter;
    save(async () => (made = await addFollowing(tauriDb, plan)), () => `New chapter: ${made.name}`, () => takeBack(made)());
  }
  // Made for them: looked at when the core opens, when the pattern is chosen, and when a new day begins.
  let making = false;
  async function makeNext(day: string) {
    if (making) return;
    making = true;
    try {
      const made = await continueChapters(tauriDb, day);
      if (made) await save(async () => {}, `Made your next chapter: ${made.name}`, takeBack(made));
    } catch (e) { sayError(String(e instanceof Error ? e.message : e)); } finally { making = false; }
  }
  $effect(() => { const day = today; if (data.chapter.id && data.pattern.mode === "make") untrack(() => makeNext(day)); });
  function drawNext(length: Length) {
    const { first } = nextChapter(data.chapters, today);
    draw(first, lastDay(first, length));
  }
  function startChapter(asked: Plan & { name: string }, budgets: { projectId: number; hours: number }[]): boolean {
    const checked = checkChapter(asked);
    if ("error" in checked) { sayError(checked.error); return false; }
    const { chapter } = checked;
    if (map) { // drawn on the map: it takes its place there, and the map stays
      let id = 0;
      draft = null; year = Number(chapter.first.slice(0, 4));
      save(async () => (id = await addChapter(tauriDb, chapter, budgets, false)), `New chapter: ${chapter.name}`,
        async () => { await removeChapter(tauriDb, id); return `The chapter ${chapter.name} is gone again`; });
      return true;
    }
    turnTo(chapter);
    save(() => addChapter(tauriDb, chapter, budgets), `New chapter: ${chapter.name}`).then(() => (roam = null));
    return true;
  }
  function renameTo(c: Chapter, name: string) {
    let now = "";
    save(async () => (now = await renameChapter(tauriDb, c, name)), () => `Renamed ${c.name} to ${now}`,
      async () => { await renameChapter(tauriDb, c, c.name); return `${c.name} again`; }, () => now !== c.name);
  }
  function dropChapter() {
    const { name } = data.chapter;
    let gone: RemovedChapter;
    selection = null; armed = null; seen = null; openAt(0);
    save(async () => (gone = await removeChapter(tauriDb, data.chapter.id)), `Removed the chapter ${name}. Its cards stay on their days`,
      async () => { await restoreChapter(tauriDb, gone); return `${name} is back`; });
  }
  /** Saves the open chapter's name and days if they make sense; if not, says why and returns false (Settings puts the old
   * value back). */
  function onplan(asked: Chapter): boolean {
    const checked = checkChapter(asked);
    if ("error" in checked) { sayError(checked.error); return false; }
    const c = checked.chapter;
    seen = null;
    save(() => saveChapter(tauriDb, c), `${c.name}: ${planDays(c).length} days, ${hoursText(freeHours(c))} free`);
    return true;
  }
  async function onexport() {
    try {
      const target = await exportWithDialog(data.core!);
      if (target) say(`Exported to ${target}`);
    } catch (e) {
      sayError(String(e));
    }
  }
  async function onswitch() {
    try {
      await closeCore();
      await goto("/", { invalidateAll: true });
    } catch (e) {
      sayError(String(e));
    }
  }
</script>

<svelte:window bind:innerHeight onkeydown={(e) => { if (e.key === "Escape") cancel(e); }} onmousedown={outside} />

{#if data.guide !== "none"}
<FirstChapter name={data.core?.name ?? ""} guide={data.guide} chapters={data.chapters} {today} begins={data.begins} onenter={enterFirst} onleave={onswitch}
  ondraw={(d) => save(() => drawFirst(tauriDb, d), rangeText(d.first, d.last))} onredraw={() => save(() => redrawFirst(tauriDb), "Draw another")} />
{:else}
<div class="app paper" class:growing class:demoing={data.core?.demo} role="presentation" oncontextmenu={cancel}>
  <header class="top paper">
    <div class="hd"><h1>{stats ? "Stats" : roam ? "Free Roam" : "Budgets"}</h1></div>
    <TopBar {roam} {scope} onturn={turnStats} {year} onroam={goRoam} onyear={(y) => { year = y; asked = null; }} onweek={(by) => goWeek(addDays(week, by * 7))} onopenday={goWeek} {view} {zoom} {days} {today} {inView} look={data.look} mine={data.mine} coreName={data.core?.name ?? ""} demo={!!data.core?.demo} weekStart={data.weekStart} begins={data.begins} onweekstart={(w) => save(() => setSetting(tauriDb, "weekStart", w), "Weeks begin " + (w === "auto" ? "like this computer's" : w === 1 ? "on Monday" : w === 0 ? "on Sunday" : "on Saturday"))} colorBy={data.colorBy} oncolorby={(by) => save(() => setColorBy(tauriDb, by), by === "event" ? "Colored by event" : data.projects.some((p) => p.typeId) ? "Colored by type" : "Colored by type: click a project's square to give it one")}
      chapters={data.chapters} chapter={data.chapter} pattern={data.pattern} {onpattern} {projects} history={data.blocks} onchapter={goChapter} onrename={renameTo} onstart={startChapter} onremove={dropChapter}
      onview={(v) => { view = v; asked = null; if (map || stats) goRoam(null); }} onzoom={(z) => { zoom = z; say(`Zoom ${z}×`); }} onstep={(n) => calendar?.stepDays(n)} onjump={(i) => calendar?.jumpTo(i)}
      {onlook} {onplan} {onexport} {onswitch} />
    <div class="hd"><h1>{stats ? "The story" : "Insights"}</h1></div>
  </header>
  <aside class="side l" aria-label={stats ? "What to look at" : roam ? "Free Roam" : "Budgets"}>
    {#if stats}
    <StatsTree {scope} {year} pick={picked} blocks={spanBlocks} {projects} types={data.types} onscope={(s) => (scope = s)} onpick={(p) => (picked = p)} />
    {:else if map}
    <RoamTools pattern={data.pattern} {onpattern} occasions={data.occasions} {today} onoccasion={goOccasion} far={roam === "years"} bind:draft chapter={data.chapter} {projects} history={data.blocks} onfar={(far) => goRoam(far ? "years" : "year")} onnew={drawNext} onstart={startChapter} onweek={() => goWeek(today)} />
    {:else}
    {#if !roam}
    <Meter value={budgeted} max={free} text="given out" details={() => ({ title: "Budgeted of free hours", lines: [
      `${hoursText(budgeted)} given to projects`, `${hoursText(free)} free over ${days.length} days`,
      budgeted <= free ? `${hoursText(free - budgeted)} not yet given out` : `${hoursText(budgeted - free)} more than you have`,
      `Free: awake ${data.chapter.wake}–${data.chapter.bed}, less ${data.chapter.eating} h a day for eating`] })} />
    <section class="sec">
      <h2>Given out</h2>
      <p class="ex">budgets, sized by hours</p>
      <Treemap title="Given out" kind="budget" projects={here} history={data.blocks} {blocks} {today} empty="No budgets yet" />
    </section>
    {/if}
    <section class="sec">
      <h2>Pencil in</h2>
      <p class="ex">pick one, then click a time</p>
      <PencilIn bind:this={pencil} {things} {projects} {blocks} need={selection ? selection.end - selection.start : null}
        armedLabel={armed ? label(armed.option) : null} onpick={pickFromList} />
    </section>
    {#if roam}
    <section class="sec">
      <h2>Chapters here</h2>
      <p class="ex">{around.length ? "click to enter" : "none: these days stand on their own"}</p>
      <ChapterList chapters={around} history={data.blocks} onopen={(id) => goChapter(id)} onrename={renameTo} />
      <button type="button" class="quiet" onclick={() => draw(open.first, open.last)}>Make this week a chapter</button>
    </section>
    {:else}
    <section class="sec">
      <div class="titled"><h2>Projects</h2><OrderPick orders={PROJECT_ORDERS} order={data.order} {save} /></div>
      <p class="ex">placed of budgeted hours</p>
      <Projects projects={here} history={data.blocks} types={data.types} colorBy={data.colorBy} order={data.order} {blocks} {today} {save} />
    </section>
    {/if}
    {/if}
  </aside>
  <main class="time">
    <div class="calbox" bind:clientWidth={calWidth}>
      {#if stats}
        <Stats period={span} history={data.blocks} projects={standOut(projects, picked)} names={picked && new Set(chosen.map((p) => p.name))} chapters={data.chapters} chapter={data.chapter} {today} begins={data.begins} u={size.u} />
      {:else if roam === "year"}
        <RoamYear {year} begins={data.begins} chapters={data.chapters} {blocks} {projects} {today} occasions={data.occasions} {draft} {suggested} onkeep={keepSuggested} picked={asked} onday={(d) => (asked = d)} onenter={goDay} onchapter={(id) => goChapter(id)} ondraw={draw} />
      {:else if roam === "years"}
        <RoamYears chapters={data.chapters} {blocks} {projects} {today} onyear={(y) => { year = y; goRoam("year"); }} onchapter={(id) => goChapter(id)} />
      {:else if view === "plan" || view === "lived"}
        {#key open.id || open.first}
        <Calendar bind:this={calendar} {days} plan={open} {projects} {blocks} occasions={data.occasions} onday={(d) => (asked = d)} look={data.look} {today} {now} lived={view === "lived"} {size} {selection} {save}
          onclickday={clickDay} ondragday={dragDay} oninview={(r) => (seen = r)} />
        {/key}
      {:else if view === "days"}
        <DaysView {days} {blocks} {projects} occasions={data.occasions} onday={(d) => (asked = d)} {today} onflipday={(day, to) => {
          const mine = blocks.filter((b) => b.day === day);
          save(() => setDone(tauriDb, mine.map((b) => b.id), to), to ? `${dayName(day)}: all ${mine.length} done` : `${dayName(day)}: all pencilled again`); }} />
      {:else}
        <MonthView {days} begins={data.begins} {blocks} {projects} occasions={data.occasions} onday={(d) => (asked = d)} />
      {/if}
    </div>
    {#if selection && !map && !stats && (view === "plan" || view === "lived")}
      <FillPopup {selection} dayIndex={days.indexOf(selection.day)} {things} {projects} {blocks}
        onpick={(o) => place(o, selection!.day, selection!.start, selection!.end)} oncancel={() => (selection = null)} />
    {/if}
    {#if hint}<p class="hint">{hint}</p>{/if}
    <StatusLine />
  </main>
  <aside class="side r" aria-label={stats ? "The story" : "Insights"}>
    {#if stats}
    <StatsStory title={!picked ? "Everything" : picked.kind === "project" ? (chosen[0]?.name ?? "Gone") : (chosenType?.name ?? "No type")} color={!picked ? null : picked.kind === "project" ? (chosen[0]?.color ?? 0) : (chosenType?.color ?? 0)}
      icon={!picked ? null : picked.kind === "project" ? (chosen[0]?.icon ?? null) : (chosenType?.icon ?? null)} period={span} blocks={chosenBlocks} {projects} chapters={data.chapters} {today} onchapter={(id) => goChapter(id)} />
    {:else}
    <Meter value={done} max={planned} text="done" details={() => ({ title: "Done of planned hours", lines: [
      `${hoursText(done)} done`, `${hoursText(planned - done)} still pencilled`, `${hoursText(planned)} planned in all`] })} />
    <section class="sec">
      <h2>Done</h2>
      <p class="ex">projects, sized by hours done</p>
      <Treemap title="Done" kind="done" projects={here} history={data.blocks} {blocks} {today} empty="Nothing done yet" />
    </section>
    {#if map}
    <section class="sec">
      <h2>Chapters</h2>
      <p class="ex">{roam === "years" ? "all of them" : `in ${year}`}, side by side</p>
      <ChapterList weighed={{ projects, today, year: roam === "year" ? year : undefined }} chapters={around} history={data.blocks} onopen={(id) => goChapter(id)} onrename={renameTo} />
    </section>
    {:else}
    <section class="sec">
      <h2>Rhythms</h2>
      <p class="ex">most frequent; filled when done</p>
      <Rhythms {days} {blocks} {projects} />
    </section>
    {/if}
    <section class="sec">
      <h2>Where the time goes</h2>
      <div class="titled"><p class="ex">solid is done</p><OrderPick orders={TIME_ORDERS} order={data.timeOrder} {save} /></div>
      <WhereTime {projects} order={data.timeOrder} {blocks} />
    </section>
    {/if}
  </aside>
</div>
{#if asked && roam !== "years" && !stats}
  {#key asked}<DayPop day={asked} blocks={data.blocks} {projects} occasions={data.occasions} into={way} {save} onenter={() => goIn(asked!)} onclose={() => (asked = null)} />{/key}
{/if}
{#if data.core?.demo}
  <aside class="demo" aria-label="The demo"><span><b>Demo.</b> A made-up life: poke around. Nothing is kept.</span><button type="button" onclick={onswitch}>Leave</button></aside>
{/if}
<Tooltip />
{/if}

<style>
  .growing .calbox{view-transition-name:chapter}
  :global(::view-transition-group(chapter)){animation-duration:.55s; animation-timing-function:cubic-bezier(.3,.7,.2,1)}
  .demo{position:fixed; z-index:30; left:calc(var(--u) * 3); bottom:calc(var(--u) * 1); width:calc(var(--u) * 21); display:flex; align-items:center; gap:var(--u); padding:calc(var(--u) * .7) var(--u); background:var(--surface); border:1px solid var(--line2);
    font-size:calc(var(--u) * 1.1 * var(--fs)); line-height:calc(var(--u) * 1.5); color:var(--soft)}
  .demo b{color:var(--ink)}
  .demo button{border:1px solid var(--line2); background:none; color:var(--ink); padding:2px var(--u); min-height:24px; cursor:pointer}
  .demo button:hover{border-color:var(--soft)}
  .hint{position:absolute; z-index:15; left:50%; bottom:calc(var(--u) * 6); transform:translateX(-50%); margin:0; padding:var(--u) calc(var(--u) * 2); background:var(--surface); border:1px solid var(--line2); pointer-events:none; white-space:nowrap;
    font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.5 * var(--fs)); line-height:calc(var(--u) * 2); color:var(--ink)}
  .app{display:grid; grid-template-columns:calc(var(--u) * 27) minmax(0,1fr) calc(var(--u) * 27); grid-template-rows:calc(var(--u) * 5) minmax(0,1fr); height:100vh;
    font-size:calc(var(--u) * 1.3 * var(--fs)); line-height:calc(var(--u) * 2); color:var(--text); overflow:hidden}
  .top{grid-column:1/-1; display:grid; grid-template-columns:subgrid; position:relative; z-index:20}
  :global(:root[data-shadow="on"]) .top{box-shadow:var(--shade)}
  .hd{display:flex; align-items:center; height:calc(var(--u) * 5); padding:0 calc(var(--u) * 4)}
  h1{margin:0; font-family:var(--title, var(--hand)); font-weight:600; font-size:calc(var(--u) * 2.1 * var(--fs) * var(--hs)); line-height:calc(var(--u) * 3); color:var(--ink); letter-spacing:-.01em}
  /* The scrollbar's room is always kept (11 px, taken from the padding), so one appearing moves nothing. */
  .side{padding:var(--u) calc(var(--u) * 4 - 11px) calc(var(--u) * 2) calc(var(--u) * 4); overflow-y:auto; scrollbar-gutter:stable; scrollbar-width:thin; scrollbar-color:var(--line2) transparent}
  :global(:root[data-shadow="on"]) .side.l{box-shadow:inset -12px 0 16px -16px rgba(0,0,0,.35), inset 0 12px 16px -16px rgba(0,0,0,.25)}
  :global(:root[data-shadow="on"]) .side.r{box-shadow:inset 12px 0 16px -16px rgba(0,0,0,.35), inset 0 12px 16px -16px rgba(0,0,0,.25)}
  .time{position:relative; display:grid; grid-template-rows:calc(var(--u) * var(--calu)) auto; align-content:start; min-width:0; padding:0 calc(var(--u) * 3)}
  .calbox{position:relative; overflow:hidden; min-height:0}
  .demoing .side.l{padding-bottom:calc(var(--u) * 7)}
  .sec{margin-bottom:calc(var(--u) * 2)}
  .titled{display:flex; justify-content:space-between; align-items:center}
  .sec h2{margin:0; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.45 * var(--fs) * var(--hs)); line-height:calc(var(--u) * 2); color:var(--ink)}
  .quiet{border:1px solid var(--line2); background:none; color:var(--soft); padding:2px var(--u); min-height:24px; margin-top:calc(var(--u) * .5); cursor:pointer; font-size:calc(var(--u) * 1.15 * var(--fs))}
  .quiet:hover{color:var(--ink)}
  .ex{margin:0; font-size:calc(var(--u) * 1.1 * var(--fs)); line-height:calc(var(--u) * 2); color:var(--faint)}
</style>
