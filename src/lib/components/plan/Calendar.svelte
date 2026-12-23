<script lang="ts" module>
  // Where the calendar was left, in hours down and days across, so coming back from Days or Month finds it there (for as
  // long as the app is open; a fresh start opens at the evening).
  let left: { hours: number; days: number } | null = null;
  // The day a chapter opens at, when it's turned to (as far as there is, if past its end); the hour stays.
  let across: number | null = null;
  export function openAt(day: number) { across = day; }
</script>

<script lang="ts">
  // THE CALENDAR (Act and Plan): the plan's days side by side, opening at the evening. The hours wrap like a globe: past
  // 24:00 comes the SAME date's 00:00 (lib/wrap.ts: the day drawn COPIES times, the view settling back into the middle
  // one when a scroll ends), with a gap between two quiet lines at the seam. A card is drawn where it's in view; a drag or a
  // stretch stops at the seam. Sticky day tiles and hour column; faint hour lines across all days; grey sleep lines that move when a done block runs past
  // them; the now line on today. Cards: a click selects and lifts one (only it can be resized), a drag moves it with a
  // shadow (across days too), its edges resize it, its box marks it done, a double click or F2 renames it, a middle click
  // or Delete erases it (Undo on the status line). A click or a drag on an empty stretch goes to the page
  // (onclickday, ondragday), which fills it. The wheel scrolls the hours at the system's speed; Shift + wheel: a
  // day (Ctrl + wheel is the zoom's, +layout.svelte). Times snap to the quarter hour.
  import Card from "./Card.svelte";
  import DayTile from "./DayTile.svelte";
  import { moveBlock, eraseBlock, restoreBlock, setDone, setNote, type Block } from "$lib/domain/blocks";
  import { renameCard, undoRename, type Renamed } from "$lib/domain/rename";
  import { sleepEdges } from "$lib/domain/insights";
  import type { Occasion } from "$lib/domain/occasions";
  import type { Plan } from "$lib/domain/plan";
  import type { Project } from "$lib/domain/projects";
  import type { Look } from "$lib/look";
  import { tauriDb } from "$lib/tauri-db";
  import { clock, hoursText } from "$lib/time";
  import { hideTip } from "$lib/tooltip.svelte";
  import { openingScroll } from "$lib/units";
  import { COPIES, GAP_UNITS, MIDDLE, copiesShown, copyOf, hourIn, hourTop as pos, nearest, recenter } from "$lib/wrap";

  type Size = { u: number; zv: number; calu: number; dw: number; slim: boolean; compact: boolean };
  type Save = (work: () => Promise<unknown>, said: string | (() => string), undo?: () => Promise<unknown>) => Promise<void>;
  let { days, plan, projects, blocks, occasions, look, today, now, lived, size, selection, save, onday, onclickday, ondragday, oninview }: {
    days: string[]; plan: Plan; projects: Project[]; blocks: Block[]; occasions: Occasion[]; look: Look; today: string; now: number; lived: boolean; size: Size;
    selection: { day: string; start: number; end: number } | null; save: Save; onday: (day: string) => void;
    onclickday: (day: string, hour: number) => void; ondragday: (day: string, start: number, end: number) => void; oninview: (range: [number, number]) => void;
  } = $props();

  let cal = $state<HTMLElement>();
  let picked = $state<number | null>(null);
  let renaming = $state<number | null>(null);
  let hot = $state<number | null>(null);
  let ghost = $state<{ copy: number; day: string; start: number; end: number; color: number } | null>(null);
  let moving = $state<number | null>(null);
  let dragSel = $state<{ day: string; start: number; end: number } | null>(null);

  const color = (projectId: number) => projects.find((p) => p.id === projectId)?.color ?? 1;
  const icon = (projectId: number) => projects.find((p) => p.id === projectId)?.icon;
  /** The project's name, and its type if it has one: the card's tooltip. */
  const projectName = (projectId: number) => { const p = projects.find((x) => x.id === projectId); return p ? p.name + (p.type ? ` · ${p.type}` : "") : ""; };
  const dayName = (day: string) => new Date(day + "T12:00").toLocaleDateString("en", { weekday: "short", day: "numeric" });
  const copies = Array.from({ length: COPIES }, (_, k) => k);
  const span = (a: number, b: number) => `calc(var(--u) * var(--z) * ${(b - a) * 4})`;
  const snap = (h: number, per = 4) => Math.round(h * per) / per;

  // ---- scrolling: open at the evening (or where it was left); keep the hour and the day when the zoom changes ----
  let opened = false, lastHour = 0, lastDw = 0; // an hour's height (px), and a day's width, when last drawn
  // The hours in view, to the whole hour (so a scroll redraws the cards only when an hour goes by).
  let view = $state({ top: 24 * MIDDLE, hours: 24 });
  const hourPx = () => size.u * 4 * size.zv;
  const gapAt = (_zv: number) => GAP_UNITS / 4; // the seam's gap, in hours: one row, at every zoom
  const gap = $derived(gapAt(size.zv));
  $effect(() => {
    const { u, zv, calu, dw } = size;
    if (!cal || !u) return;
    if (!opened) {
      opened = true; lastHour = u * 4 * zv; lastDw = dw;
      const back = left;
      requestAnimationFrame(() => {
        if (back) { cal!.scrollTop = (MIDDLE * (24 + gapAt(zv)) + back.hours) * u * 4 * zv; cal!.scrollLeft = back.days * dw; }
        else cal!.scrollTop = MIDDLE * (24 + gapAt(zv)) * u * 4 * zv + openingScroll(u, zv, calu);
        if (across !== null) { cal!.scrollLeft = Math.min(across, days.length) * dw; across = null; }
        report();
      });
      return;
    }
    if (u * 4 * zv !== lastHour) {
      // Taller or shorter hours: the hour at the top stays at the top.
      const at = cal.scrollTop / lastHour, hour = at - copyOf(at, gap) * (24 + gap);
      lastHour = u * 4 * zv;
      requestAnimationFrame(() => { cal!.scrollTop = (MIDDLE * (24 + gapAt(zv)) + hour) * u * 4 * zv; report(); });
    }
    if (dw !== lastDw) {
      // Wider or narrower days: today keeps its place on the screen if it's in view (or the day of the card that's
      // picked); else the first day in view does.
      const from = left?.days ?? 0, across = (cal.clientWidth - 5 * u) / lastDw, inside = (i: number) => i >= from - 0.01 && i + 1 <= from + across + 0.01;
      const anchor = [blocks.find((b) => b.id === picked)?.day, today].map((d) => (d ? days.indexOf(d) : -1)).find((i) => i >= 0 && inside(i)) ?? from;
      const x = (anchor - from) * lastDw;
      lastDw = dw;
      requestAnimationFrame(() => { cal!.scrollLeft = anchor * dw - x; report(); });
    } else requestAnimationFrame(report);
  });
  /** What hours are in view now (top, how many): kept for the cards, and returned exactly. */
  function readView(): [number, number] {
    const top = cal!.scrollTop / hourPx(), hours = (cal!.clientHeight - 5 * size.u) / hourPx();
    if (Math.floor(top) !== view.top || Math.ceil(hours) !== view.hours) view = { top: Math.floor(top), hours: Math.ceil(hours) };
    return [top, hours];
  }
  function report() {
    if (!cal || !size.u) return;
    const [top, hours] = readView();
    // Never within reach of an end mid-scroll (a long turn of the wheel); otherwise settle() waits for the scroll to end.
    if (opened && (top < 2 || top > (24 + gap) * COPIES - hours - 2)) settle();
    if (opened) left = { hours: cal.scrollTop / hourPx() - copyOf(cal.scrollTop / hourPx(), gap) * (24 + gap), days: cal.scrollLeft / size.dw };
    const first = Math.round(cal.scrollLeft / size.dw), count = Math.max(1, Math.floor((cal.clientWidth - 5 * size.u) / size.dw));
    // Scrolled to an end, that end's day is in view, whatever the rounding says (else the arrow would offer more days).
    const atStart = cal.scrollLeft <= 1, atEnd = cal.scrollLeft >= cal.scrollWidth - cal.clientWidth - 1;
    oninview([atStart ? 0 : Math.min(first, days.length - 1), atEnd ? days.length - 1 : Math.min(days.length - 1, first + count - 1)]);
  }
  /** Back into the middle copy at the same hour, the cards with it before the next paint: nothing on screen changes. */
  function settle() {
    if (!cal || !size.u) return;
    const top = cal.scrollTop / hourPx(), to = recenter(top, gap);
    if (Math.abs(to - top) > 0.01 && !press && !selecting) { cal.scrollTop = to * hourPx(); readView(); }
  }
  const goHour = (hour: number) => cal?.scrollTo({ top: nearest(hour, cal.scrollTop / hourPx(), gap) * hourPx(), behavior: "smooth" });
  export function stepDays(n: number) { cal?.scrollBy({ left: n * size.dw, behavior: "smooth" }); }
  export function jumpTo(i: number) { cal?.scrollTo({ left: i * size.dw, behavior: "smooth" }); }
  // Up and down is the system's own scrolling (a smooth slide per notch lost distance on a quick wheel); sideways, a
  // day at a time.
  function wheel(e: WheelEvent) {
    if (e.ctrlKey || e.metaKey) return; // the zoom's
    const sideways = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY);
    if (!sideways || !cal) return;
    const dir = Math.sign(e.deltaX || e.deltaY);
    if (!dir) return;
    e.preventDefault();
    cal.scrollBy({ left: dir * size.dw, behavior: "smooth" });
  }

  // ---- what the right click and Escape put away (the page asks first for its own things) ----
  export function cancel(): boolean {
    if (drop()) return true;
    if (renaming !== null) { renaming = null; return true; }
    if (picked !== null) { picked = null; return true; }
    return false;
  }

  // ---- writes ----
  const toggle = (b: Block) => save(() => setDone(tauriDb, [b.id], !b.done), b.done ? `${b.label}: pencilled again` : `${b.label}: done`);
  function erase(b: Block) {
    if (picked === b.id) picked = null;
    hideTip();
    save(() => eraseBlock(tauriDb, b.id), `Erased ${b.label}, ${dayName(b.day)}`, async () => { await restoreBlock(tauriDb, b); return `${b.label} is back`; });
  }
  // A card's name and note. One name everywhere (rename.ts): a card named after its project renames the project and all
  // its cards; the note is this card's alone. An edit already cancelled (Escape, a right click) is over: the box leaving
  // must not save it.
  function rename(b: Block, edit: { label: string; note: string } | null) {
    if (renaming !== b.id) return;
    renaming = null;
    if (!edit) return;
    const clean = edit.label.trim(), note = edit.note.trim();
    const named = !!clean && clean !== b.label, noted = note !== b.note;
    if (!named && !noted) return;
    let done: Renamed | null = null;
    const said = () => [
      named && ((done?.blocks.length ?? 0) > 1 ? `Renamed ${b.label} to ${clean} on ${done!.blocks.length} cards` : `Renamed ${b.label} to ${clean}`),
      noted && (note ? `Note: ${note}` : "Note cleared"),
    ].filter(Boolean).join(" · ");
    save(async () => { if (noted) await setNote(tauriDb, b.id, note); if (named) done = await renameCard(tauriDb, b.id, clean); }, said,
      async () => { if (done) await undoRename(tauriDb, done); if (noted) await setNote(tauriDb, b.id, b.note); return `${b.label} as it was`; });
  }
  function flipDay(day: string, to: boolean) {
    const mine = blocks.filter((b) => b.day === day);
    save(() => setDone(tauriDb, mine.map((b) => b.id), to), to ? `${dayName(day)}: all ${mine.length} done` : `${dayName(day)}: all pencilled again`);
  }
  function key(e: KeyboardEvent, b: Block) {
    if (e.key === " ") { e.preventDefault(); toggle(b); }
    else if (e.key === "Delete" || e.key === "Backspace") erase(b);
    else if (e.key === "F2") { e.preventDefault(); picked = b.id; renaming = b.id; }
    else if (e.key === "Enter") picked = b.id;
  }

  // ---- pointer work: moving and resizing a card; selecting a stretch of a day ----
  // Both keep the copy they began in: hours are read inside it, so they stop at its midnights.
  let press: { b: Block; copy: number; mode: string; x: number; y: number; dy: number; moved: boolean } | null = null;
  let selecting: { day: string; copy: number; from: number; moved: boolean } | null = null;
  function track(i: number) { return cal?.querySelector(`.track[data-day="${i}"]`) as HTMLElement | null; }
  const rawAt = (i: number, clientY: number) => { const r = track(i)!.getBoundingClientRect(); return (clientY - r.top) / hourPx(); };
  const hourAt = (i: number, clientY: number, copy: number) => hourIn(copy, rawAt(i, clientY), gap);
  function dayAt(x: number, y: number): number | null {
    const t = document.elementsFromPoint(x, y).find((n) => (n as HTMLElement).classList?.contains("track")) as HTMLElement | undefined;
    return t ? Number(t.dataset.day) : null;
  }
  function pressCard(e: PointerEvent, b: Block, el: HTMLElement, copy: number) {
    if (e.button === 1) { e.preventDefault(); e.stopPropagation(); erase(b); return; }
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation(); hideTip();
    const target = e.target as HTMLElement;
    if (target.dataset.tick) { toggle(b); return; }
    const mode = picked === b.id ? target.dataset.mode || "move" : "move";
    picked = b.id;
    press = { b, copy, mode, x: e.clientX, y: e.clientY, dy: e.clientY - el.getBoundingClientRect().top, moved: false };
  }
  function pointermove(e: PointerEvent) {
    if (!press) return;
    if (e.buttons === 0) { drop(); return; } // the button came up where we didn't hear it
    if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 4) return;
    press.moved = true; moving = press.b.id;
    const b = press.b, length = b.end - b.start, here = days.indexOf(b.day);
    if (press.mode === "move") {
      const i = dayAt(e.clientX, e.clientY) ?? days.indexOf(ghost?.day ?? b.day);
      const s = Math.max(0, Math.min(snap(hourAt(i, e.clientY - press.dy, press.copy)), 24 - length));
      ghost = { copy: press.copy, day: days[i], start: s, end: s + length, color: color(b.projectId) };
    } else if (press.mode === "top") {
      ghost = { copy: press.copy, day: b.day, start: Math.max(0, Math.min(snap(hourAt(here, e.clientY, press.copy)), b.end - 0.25)), end: b.end, color: color(b.projectId) };
    } else {
      ghost = { copy: press.copy, day: b.day, start: b.start, end: Math.min(24, Math.max(snap(hourAt(here, e.clientY, press.copy)), b.start + 0.25)), color: color(b.projectId) };
    }
  }
  function pointerup() {
    if (!press) return;
    const { b, moved, mode } = press;
    press = null; moving = null;
    const g = ghost;
    ghost = null;
    if (!moved || !g) return;
    save(() => moveBlock(tauriDb, b.id, g.day, g.start, g.end),
      mode === "move" ? `Moved ${b.label} to ${dayName(g.day)}, ${clock(g.start)}` : `${b.label}: ${clock(g.start)}–${clock(g.end)}, ${hoursText(g.end - g.start)}`);
  }
  /** Lets go of a drag or a stretch being picked, saving nothing; true if there was one. */
  function drop(): boolean {
    const was = press !== null || selecting !== null;
    press = null; moving = null; ghost = null; selecting = null; dragSel = null;
    return was;
  }
  function downOnTrack(e: MouseEvent, i: number) {
    if (e.button !== 0 || (e.target as HTMLElement).closest(".card")) return;
    e.preventDefault();
    picked = null;
    const at = rawAt(i, e.clientY), copy = copyOf(at, gap);
    const hour = at - copy * (24 + gap);
    if (hour > 24) return; // the gap is no time at all
    if (blocks.some((b) => b.day === days[i] && hour > b.start && hour < b.end)) return; // the thin margin beside a card
    selecting = { day: days[i], copy, from: snap(hourAt(i, e.clientY, copy)), moved: false };
  }
  function mousemove(e: MouseEvent) {
    if (!selecting) return;
    const i = days.indexOf(selecting.day), h = snap(hourAt(i, e.clientY, selecting.copy));
    if (Math.abs(h - selecting.from) >= 0.25) { selecting.moved = true; dragSel = { day: selecting.day, start: Math.min(selecting.from, h), end: Math.max(selecting.from, h) }; }
  }
  function mouseup(e: MouseEvent) {
    if (!selecting || e.button !== 0) return;
    const s = selecting, d = dragSel;
    selecting = null; dragSel = null;
    if (s.moved && d) ondragday(d.day, d.start, d.end);
    else onclickday(s.day, hourAt(days.indexOf(s.day), e.clientY, s.copy));
  }
  function outside(e: MouseEvent) {
    if (picked !== null && !(e.target as HTMLElement).closest?.(".card, .track")) picked = null;
  }
  const shown = $derived(dragSel ?? selection);
  const lines = $derived(Array.from({ length: 24 }, (_, h) => h).filter((h) => h % 2 === 0 || size.u * size.zv >= 18));
</script>

<svelte:window onpointermove={pointermove} onpointerup={pointerup} onpointercancel={drop} onblur={drop} onmousemove={mousemove} onmouseup={mouseup} onmousedown={outside} />

<div class="cal" class:slim={size.slim} class:compact={size.compact} bind:this={cal} onscroll={report} onscrollend={settle} onwheel={wheel}>
  <div class="calgrid paper-local" style:--days={days.length}>
    <div class="corner paper">
      <button type="button" title="Up to 00:00" aria-label="Scroll to midnight" onclick={() => goHour(0)}>▲ 00</button>
      <button type="button" title="Down to the evening" aria-label="Scroll to the evening" onclick={() => cal && goHour(24 - (cal.clientHeight - 5 * size.u) / hourPx())}>▼ 24</button>
    </div>
    {#each days as day, i (day)}
      <div class="dh paper" class:today={day === today} class:hot={hot === i} data-day={i} style:grid-column={i + 2}
        role="presentation" onmouseenter={() => (hot = i)} onmouseleave={() => (hot = null)}>
        <DayTile {day} today={day === today} {blocks} {projects} {occasions} {lived} {onday} onflipday={(to) => flipDay(day, to)} />
      </div>
    {/each}
    <div class="gutter paper">
      {#each copies as k}
        {#each lines as h}<span class="h" class:midnight={h === 0} style:top={h === 0 ? `calc(${pos(0, k)} - var(--u) * var(--z) * ${GAP_UNITS / 2})` : pos(h, k)}>{clock(h)}</span>{/each}
        <span class="moon" style:top={pos(plan.wake, k)} title="Usual wake-up">☾</span><span class="moon" style:top={pos(plan.bed, k)} title="Usual bedtime">☾</span>
      {/each}
    </div>
    <div class="hourlines">
      {#each copies as k}<div class="hours" style:top={pos(0, k)} style:height={span(0, 24)}></div><div class="seam" style:top={pos(24, k)} style:height="calc(var(--u) * var(--z) * {GAP_UNITS} + 1px)"></div>{/each}
    </div>
    {#each days as day, i (day)}
      {@const [wake, bed] = sleepEdges(blocks, day, plan)}
      <!-- The mouse picks a stretch here; from the keyboard, the cards and "Let me pencil you in" do the same. -->
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <div class="track" class:today={day === today} class:hot={hot === i} data-day={i} style:grid-column={i + 2} role="group" aria-label={dayName(day)}
        onmousedown={(e) => downOnTrack(e, i)} onmouseenter={() => (hot = i)} onmouseleave={() => (hot = null)}>
        {#each copies as k}
          <div class="sleep am" style:top={pos(0, k)} style:height={span(0, wake)}></div>
          <div class="sleep pm" style:top={pos(bed, k)} style:height={span(bed, 24)}></div>
          {#if day === today}<div class="now" style:top={pos(now, k)}></div>{/if}
        {/each}
        {#each blocks.filter((b) => b.day === day).flatMap((b) => copiesShown(b.start, b.end, view.top, view.hours, gap).map((copy, n) => ({ b, copy, n }))) as { b, copy, n } (`${b.id}:${n}`)}
          <Card block={b} {copy} twin={n > 0} units={(b.end - b.start) * 4 * size.zv} color={color(b.projectId)} icon={icon(b.projectId)} project={projectName(b.projectId)} dayName={dayName(day)} selected={picked === b.id} renaming={renaming === b.id && n === 0}
            showHours={look.cards === "hours"} moving={moving === b.id} onpress={(e, el) => pressCard(e, b, el, copy)} onkey={(e) => key(e, b)}
            onstartrename={() => { picked = b.id; renaming = b.id; hideTip(); }} onrename={(edit) => rename(b, edit)} onhover={(on) => (hot = on ? i : hot)} />
        {/each}
        {#if shown && shown.day === day}
          {#each copies as k}<div class="selection" style:top={pos(shown.start, k)} style:height={span(shown.start, shown.end)}><span>{clock(shown.start)}–{clock(shown.end)}</span></div>{/each}
        {/if}
        {#if ghost && ghost.day === day}
          <div class="ghost" style:--c="var(--c{ghost.color})" style:top={pos(ghost.start, ghost.copy)} style:height="calc({span(ghost.start, ghost.end)} - 1px)"><span>{clock(ghost.start)}–{clock(ghost.end)}</span></div>
        {/if}
      </div>
    {/each}
  </div>
</div>

<style>
  .cal{height:100%; overflow:auto; scrollbar-width:none; position:relative}
  .cal::-webkit-scrollbar{display:none}
  /* the paper's rows stretch with the hours (--zy, app.css), so a card always sits on them */
  .calgrid{--zy:var(--z); display:grid; grid-template-columns:calc(var(--u) * 5) repeat(var(--days), var(--dw)); grid-template-rows:calc(var(--u) * 5) calc(var(--u) * var(--z) * 485); position:relative; --pyo:calc(var(--u) * 5)} /* COPIES times 96 rows and the gap; the paper's rows start under the day tiles */
  .corner{position:sticky; left:0; top:0; z-index:12; height:calc(var(--u) * 5); display:flex; flex-direction:column; align-items:flex-start; justify-content:flex-end; padding-bottom:4px; grid-row:1; grid-column:1}
  .corner button{border:0; background:none; padding:0 2px; font-size:calc(var(--u) * .9 * var(--fs)); line-height:calc(var(--u) * 1.4); color:var(--faint); cursor:pointer}
  .corner button:hover{color:var(--ink)}
  .dh{position:sticky; top:0; z-index:11; padding:var(--u) 3px 0; grid-row:1}
  .gutter{position:sticky; left:0; z-index:10; grid-row:2; grid-column:1}
  .gutter .h{position:absolute; left:0; font-size:calc(var(--u) * .95 * var(--fs)); color:var(--faint); transform:translateY(-50%); line-height:1}
  .gutter .h.midnight{color:var(--soft)}
  .gutter .moon{position:absolute; right:6px; font-size:calc(var(--u) * .9 * var(--fs)); color:var(--faint); transform:translateY(-50%); line-height:1}
  .hourlines{grid-column:2/-1; grid-row:2; position:relative; pointer-events:none}
  .hours{position:absolute; left:0; right:0;
    background-image:linear-gradient(to bottom, color-mix(in srgb, var(--sleep-line) 30%, transparent) 1px, transparent 1px); background-size:100% calc(var(--u) * 4 * var(--z))}
  /* The day's seam: an empty gap one square high between two quiet solid lines, so cards that meet at midnight stand
     clearly apart ("increase the gap... 10-20 pixels", 2026-12-20). */
  .seam{position:absolute; z-index:5; left:0; right:0; box-sizing:border-box; background:var(--bg);
    border-top:1px solid color-mix(in srgb, var(--sleep-line) 85%, transparent); border-bottom:1px solid color-mix(in srgb, var(--sleep-line) 85%, transparent)}
  .track{grid-row:2; position:relative; cursor:crosshair; user-select:none; transition:background .15s}
  .track.today{background:color-mix(in srgb, var(--ink) 2.5%, transparent)}
  .track.hot{background:color-mix(in srgb, var(--ink) 3%, transparent)}
  .track.today.hot{background:color-mix(in srgb, var(--ink) 5.5%, transparent)}
  :global(:root[data-tint="on"]) .track{background:color-mix(in srgb, var(--ink) 2.5%, transparent)}
  :global(:root[data-tint="on"]) .track.hot{background:color-mix(in srgb, var(--ink) 5.5%, transparent)}
  :global(:root[data-tint="on"]) .track.today{background:color-mix(in srgb, var(--ink) 5%, transparent)}
  :global(:root[data-tint="on"]) .track.today.hot{background:color-mix(in srgb, var(--ink) 8%, transparent)}
  .sleep{position:absolute; left:0; right:0; pointer-events:none}
  .sleep.am{border-bottom:2px solid color-mix(in srgb, var(--sleep-line) 50%, transparent)}
  .sleep.pm{border-top:2px solid color-mix(in srgb, var(--sleep-line) 50%, transparent)}
  .now{position:absolute; left:0; right:0; border-top:1.5px solid var(--ink); z-index:6; pointer-events:none}
  .now::before{content:""; position:absolute; left:-3px; top:-4px; width:7px; height:7px; border-radius:50%; background:var(--ink)}
  .selection{position:absolute; left:2px; right:2px; border:1.5px solid var(--soft); background:color-mix(in srgb, var(--ink) 7%, transparent); z-index:8; pointer-events:none}
  .selection span,.ghost span{position:absolute; left:4px; top:3px; font-size:calc(var(--u) * .95 * var(--fs)); padding:0 3px; line-height:1.4}
  .selection span{background:var(--soft); color:var(--bg)}
  .ghost{position:absolute; left:3px; right:3px; z-index:10; pointer-events:none; border:2px solid var(--c); background:color-mix(in srgb, var(--c) 14%, transparent); box-shadow:var(--lift)}
  .ghost span{background:var(--c); color:#111}
</style>
