<script lang="ts">
  // THE MAP OF A YEAR (Free Roam): a row per month, the weekdays lined up, a dot per day. The dot's size is the day's
  // hours: the ring is all of them, the solid part what's done, in the colour of the day's biggest thing. Chapters lie
  // behind their days as quiet bands with their names on top. An occasion's icon stands where its day's number was, with
  // a +2 when there are two more. A click on
  // a name enters the chapter; on a day, the page asks what to do with it (onday), a double click goes in (onenter); a drag over days draws a new chapter (ondraw), and the one being made is outlined (draft);
  // one the pattern suggests is only a faint outline, and a click on its name keeps it.
  // Or any `months` in a row, for the first chapter (FirstChapter.svelte): `coach` shows a pull over these days, again and
  // again, until one begins; `past` dims the days gone by; `pulse` is a chapter asking to be clicked.
  // From the keyboard: one day is in the tab order, the arrows walk from there, Enter is the click.
  import type { Block } from "$lib/domain/blocks";
  import type { Chapter } from "$lib/domain/chapters";
  import { occasionsOn, type Occasion } from "$lib/domain/occasions";
  import type { Project } from "$lib/domain/projects";
  import { bands, chapterOn, monthRows, sums, yearRows } from "$lib/domain/roam";
  import { addDays, dayText, hoursText, rangeText } from "$lib/time";
  import { hideTip, tip } from "$lib/tooltip.svelte";
  import TypeIcon from "./TypeIcon.svelte";

  let { year, begins, chapters, blocks, projects, today, occasions, draft, suggested, picked, months = null, coach = null, past = false, pulse = null, onday, onenter, onchapter, ondraw, onkeep }: {
    months?: { from: string; count: number } | null; coach?: { first: string; last: string } | null; past?: boolean; pulse?: number | null;
    year: number; begins: number; chapters: Chapter[]; blocks: Block[]; projects: Project[]; today: string; occasions: Occasion[]; draft: { first: string; last: string } | null; suggested: { first: string; last: string } | null; onkeep: () => void; picked: string | null;
    onday: (day: string) => void; onenter: (day: string) => void; onchapter: (id: number) => void; ondraw: (first: string, last: string) => void;
  } = $props();

  const LANES = 2; // chapters that overlap: two names fit above the dots; a third keeps only its band
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const rows = $derived(months ? monthRows(months.from, months.count, begins) : yearRows(year, begins));
  const first = $derived(rows[0].days[0]), last = $derived(rows[rows.length - 1].days.slice(-1)[0]);
  const shown = $derived(bands(chapters, first, last));
  const lanes = $derived(shown.some((b) => b.lane > 0) ? LANES : 1);
  const hours = $derived(sums(blocks, "day", projects));
  const project = (id: number) => projects.find((p) => p.id === id);
  /** A dot's diameter, as a share of the largest: its area is the hours, 16 of them the whole. */
  const size = (h: number) => Math.min(1, Math.max(0.24, Math.sqrt(h / 16)));

  /** The part of a stretch of days that lies on a row, or null. */
  function piece(row: { pad: number; days: string[] }, a: string, b: string) {
    const inside = row.days.filter((d) => d >= a && d <= b);
    if (!inside.length) return null;
    return { column: `${row.pad + row.days.indexOf(inside[0]) + 2} / span ${inside.length}`, starts: inside[0] === a, ends: inside[inside.length - 1] === b };
  }

  // ---- drawing: press a day, pull over others, let go ----
  let from = $state<string | null>(null), to = $state<string | null>(null);
  let hot = $state<string | null>(null);
  const drawn = $derived(from && to && from !== to ? (from < to ? { first: from, last: to } : { first: to, last: from }) : draft);
  const lit = $derived(hot && !from ? chapterOn(chapters, hot)?.id : undefined);
  const drop = () => { from = to = null; };
  const dayAt = (e: PointerEvent) => (document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-date]") as HTMLElement | null)?.dataset.date;
  function move(e: PointerEvent) {
    if (!from) return;
    if (e.buttons === 0) { drop(); return; } // the button came up where we didn't hear it
    to = dayAt(e) ?? to;
    if (to !== from) hideTip();
  }
  function up() {
    if (from && to && from !== to) ondraw(from < to ? from : to, from < to ? to : from);
    drop();
  }

  // ---- the keyboard ----
  let map = $state<HTMLElement>();
  let walked = $state<string | null>(null);
  const within = (day: string | null) => !!day && day >= first && day <= last;
  const stop = $derived(within(walked) ? walked : within(today) ? today : first);
  function key(e: KeyboardEvent, day: string) {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = addDays(day, by);
    if (next < first || next > last) return;
    walked = next;
    (map?.querySelector(`[data-date="${next}"]`) as HTMLElement | null)?.focus();
  }

  const long = (day: string) => dayText(day, { weekday: true, year: false });
  function about(day: string): string[] {
    const s = hours.get(day), c = chapterOn(chapters, day);
    return [...occasionsOn(occasions, day).map((o) => o.name), ...(s ? [`${hoursText(s.done)} done, ${hoursText(s.plan)} pencilled`, `Mostly ${project(s.projectId)?.name ?? "one thing"}`] : []), ...(c ? [`In ${c.name}`] : [])];
  }
</script>

<svelte:window onpointermove={move} onpointerup={up} onpointercancel={drop} onblur={drop} oncontextmenu={drop} onkeydown={(e) => { if (e.key === "Escape") drop(); }} />

<div class="map" class:few={!!months} bind:this={map} role="group" aria-label={months ? "The months around today" : `The year ${year}`} style:--lanes={lanes} style:--rows={rows.length}>
  <div class="row head" aria-hidden="true">{#each { length: 37 } as _, i}<span style:grid-column={i + 2}>{"SMTWTFS"[(i + begins) % 7]}</span>{/each}</div>
  {#each rows as row, m (row.month)}
    <div class="row" data-month={row.month}>
      <h2>{MONTHS[Number(row.month.slice(5)) - 1]}{#if months && (m === 0 || row.month.endsWith("-01"))}<small>{row.month.slice(0, 4)}</small>{/if}</h2>
      {#each shown as { chapter: c, lane } (c.id)}
        {@const p = piece(row, c.first, c.last)}
        {#if p}
          <div class="band" class:pulse={pulse === c.id} class:first={p.starts} class:lit={lit === c.id} class:starts={p.starts} class:ends={p.ends} style:grid-column={p.column}></div>
          {#if lane < LANES}
            <button type="button" class="name" tabindex={p.starts || m === 0 ? 0 : -1} style:grid-column={p.column} style:--lane={lane} data-chapter={c.id}
              aria-label="Enter {c.name}" use:tip={() => ({ title: c.name, lines: [rangeText(c.first, c.last)] })} onclick={() => { hideTip(); onchapter(c.id); }}><span>{c.name}</span></button>
          {/if}
        {/if}
      {/each}
      {#each row.days as day, d (day)}
        {@const s = hours.get(day)}
        {@const marks = occasionsOn(occasions, day)}
        <button type="button" class="day" class:gone={past && day < today} class:today={day === today} class:picked={day === picked} style:grid-column={row.pad + d + 2} data-date={day} tabindex={day === stop ? 0 : -1}
          style:--c={s ? `var(--c${project(s.projectId)?.color ?? 1})` : null}
          aria-label="{long(day)}{about(day).length ? `: ${about(day).join(', ')}` : ''}" use:tip={() => ({ title: long(day), lines: about(day) })}
          onpointerdown={(e) => { if (e.button === 0) from = to = day; }} onpointerenter={() => (hot = day)} onpointerleave={() => (hot = null)}
          onkeydown={(e) => key(e, day)} onclick={() => { hideTip(); onday(day); }} ondblclick={() => onenter(day)}>
          <span class="dot">
            {#if s}
              {@const all = s.done + s.plan}
              <i class="all" style:width="{size(all) * 100}%"></i>
              {#if s.done}<i class="full" style:width="{size(all) * Math.sqrt(s.done / all) * 100}%"></i>{/if}
            {:else}<i class="none"></i>{/if}
          </span>
          {#if marks.length}<span class="n mark"><TypeIcon icon={marks[0].icon} />{#if marks.length > 1}<b>+{marks.length - 1}</b>{/if}</span>{:else}<span class="n">{d + 1}</span>{/if}
          {#if months && day === today}<span class="now">today</span>{/if}
        </button>
      {/each}
      {#if coach && !from}
        {@const p = piece(row, coach.first, coach.last)}
        {#if p}<div class="coach" class:second={!p.starts} style:grid-column={p.column} aria-hidden="true"><i></i>
          <svg viewBox="0 0 24 24"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /></svg></div>{/if}
      {/if}
      {#if suggested && !drawn}
        {@const p = piece(row, suggested.first, suggested.last)}
        {#if p}
          <div class="draft maybe" class:starts={p.starts} class:ends={p.ends} style:grid-column={p.column}></div>
          <button type="button" class="name keep" tabindex={p.starts || m === 0 ? 0 : -1} style:grid-column={p.column} style:--lane={0} aria-label="Keep the suggested chapter, {rangeText(suggested.first, suggested.last)}"
            use:tip={() => ({ title: "A suggestion", lines: [rangeText(suggested.first, suggested.last), "Click to keep it: the last chapter's projects come along"] })} onclick={() => { hideTip(); onkeep(); }}><span>Keep this?</span></button>
        {/if}
      {/if}
      {#if drawn}
        {@const p = piece(row, drawn.first, drawn.last)}
        {#if p}<div class="draft" class:starts={p.starts} class:ends={p.ends} style:grid-column={p.column}></div>{/if}
      {/if}
    </div>
  {/each}
</div>

<style>
  .map{height:100%; display:grid; grid-template-rows:calc(var(--u) * 5) repeat(var(--rows), minmax(0,1fr)); user-select:none; touch-action:none}
  .row{display:grid; grid-template-columns:calc(var(--u) * 5) repeat(37, minmax(0,1fr)); grid-template-rows:minmax(0,1fr); min-height:0; padding:1px 0}
  .row > *{grid-row:1}
  .head{align-items:end; text-align:center; font-size:calc(var(--u) * .95 * var(--fs)); color:var(--faint); line-height:calc(var(--u) * 2)}
  h2{grid-column:1; margin:0; align-self:center; padding-top:calc(var(--u) * 1.3 * var(--lanes)); font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.3 * var(--fs) * var(--hs)); line-height:1; color:var(--soft)}
  .band{background:color-mix(in srgb, var(--ink) 6%, transparent); pointer-events:none}
  h2 small{display:block; font-weight:400; font-size:.7em; color:var(--faint); margin-top:.3em}
  /* a few months: closer together, and today said in a word instead of between two lines */
  .few{grid-template-rows:calc(var(--u) * 4) repeat(var(--rows), minmax(0, calc(var(--u) * 8))); align-content:center}
  .few .day{position:relative}
  .few .day.today{box-shadow:none}
  .now{position:absolute; bottom:calc(var(--u) * .5); font-size:calc(var(--u) * .85 * var(--fs)); line-height:1; color:var(--ink)}
  .gone{opacity:.4}
  /* asking to be clicked: it breathes; the first piece is what grows into the calendar */
  .pulse{animation:breathe 1.7s ease-in-out infinite}
  @keyframes breathe{0%,100%{background:color-mix(in srgb, var(--ink) 8%, transparent); box-shadow:inset 0 0 0 1px color-mix(in srgb, var(--ink) 20%, transparent)} 50%{background:color-mix(in srgb, var(--ink) 24%, transparent); box-shadow:inset 0 0 0 2px color-mix(in srgb, var(--ink) 65%, transparent)}}
  .pulse.first{view-transition-name:chapter}
  /* how to pull: a band drawn by a pencil from today to a week on, then again; over a month's end, on into the next row */
  .coach{position:relative; z-index:3; pointer-events:none}
  .coach i{position:absolute; inset:0; transform:none; width:100%; aspect-ratio:auto; border-radius:0; border:1.5px solid var(--soft); background:color-mix(in srgb, var(--ink) 9%, transparent); animation:pull 5s cubic-bezier(.45,.05,.4,1) infinite both}
  .coach svg{position:absolute; bottom:18%; left:0; width:calc(var(--u) * 2.4); height:calc(var(--u) * 2.4); fill:var(--bg); stroke:var(--ink); stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; animation:pencil 5s cubic-bezier(.45,.05,.4,1) infinite both}
  .coach.second i,.coach.second svg{animation-delay:1.3s}
  @keyframes pull{0%,8%{clip-path:inset(0 100% 0 0); opacity:1} 45%,75%{clip-path:inset(0); opacity:1} 88%,100%{clip-path:inset(0); opacity:0}}
  @keyframes pencil{0%{left:0; opacity:0} 8%{left:0; opacity:1} 45%{left:100%; opacity:1} 60%,100%{left:100%; opacity:0}}
  @media (prefers-reduced-motion: reduce){ .pulse,.coach i,.coach svg{animation:none !important} .pulse{background:color-mix(in srgb, var(--ink) 20%, transparent); box-shadow:inset 0 0 0 2px var(--soft)} .coach svg{display:none} }
  .band.starts{margin-left:1px} .band.ends{margin-right:1px}
  .band.lit{background:color-mix(in srgb, var(--ink) 11%, transparent)}
  .name{z-index:2; align-self:start; height:calc(var(--u) * 1.5); margin-top:calc(var(--u) * 1.3 * var(--lane)); container-type:inline-size; border:0; background:none; padding:0 calc(var(--u) * .4); min-width:0; cursor:pointer; text-align:left;
    color:var(--ink); font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.05 * var(--fs)); line-height:calc(var(--u) * 1.5)}
  .name span{display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  @container (max-width: 3em){ .name span{visibility:hidden} } /* no room for a name: the tooltip has it */
  .name:hover{background:color-mix(in srgb, var(--ink) 9%, transparent)}
  .day{z-index:1; min-width:0; border:0; background:none; padding:calc(var(--u) * 1.3 * var(--lanes)) 0 0; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:1px; cursor:pointer}
  .day:hover{background:color-mix(in srgb, var(--ink) 5%, transparent)}
  .day.today{box-shadow:inset 2px 0 0 var(--soft), inset -2px 0 0 var(--soft)}
  .dot{position:relative; width:min(calc(var(--u) * 2.1), 86%); aspect-ratio:1; flex:none}
  i{position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); aspect-ratio:1; border-radius:50%}
  .all{border:1.5px solid var(--c); background:color-mix(in srgb, var(--c) 18%, transparent)}
  .full{background:var(--c)}
  .none{width:4px; background:var(--faint); opacity:.45}
  .n{font-size:calc(var(--u) * .9 * var(--fs)); line-height:1; color:var(--faint)}
  .mark{color:var(--ink); font-size:calc(var(--u) * 1.15); height:calc(var(--u) * .9 * var(--fs)); display:flex; align-items:flex-end}
  .mark b{font-weight:600; font-size:calc(var(--u) * .9 * var(--fs)); line-height:1}
  .day.picked{background:color-mix(in srgb, var(--ink) 14%, transparent)}
  .today .n{color:var(--ink); font-weight:600}
  .draft{z-index:1; pointer-events:none; border:solid var(--soft); border-width:1.5px 0; background:color-mix(in srgb, var(--ink) 8%, transparent)}
  .maybe{border-color:color-mix(in srgb, var(--soft) 45%, transparent); background:none}
  .keep{color:var(--soft); font-weight:400}
  .draft.starts{border-left-width:1.5px} .draft.ends{border-right-width:1.5px}
</style>
