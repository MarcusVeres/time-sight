<script lang="ts">
  // "I'LL FILL THIS WITH…": opens beside a selected stretch of a day; the same list as "Let me pencil you in", sized to
  // the stretch. Enter or a click fills it; Escape or a right click (the page) drops it.
  import OptionList from "./OptionList.svelte";
  import type { Block } from "$lib/domain/blocks";
  import { search, type Option, type Thing } from "$lib/domain/catalog";
  import type { Project } from "$lib/domain/projects";
  import { clock, hoursText } from "$lib/time";

  let { selection, dayIndex, things, projects, blocks, onpick, oncancel }: {
    selection: { day: string; start: number; end: number }; dayIndex: number; things: Thing[]; projects: Project[]; blocks: Block[];
    onpick: (o: Option) => void; oncancel: () => void;
  } = $props();

  let query = $state("");
  let active = $state(0);
  let input = $state<HTMLInputElement>();
  let pop = $state<HTMLElement>();
  const need = $derived(selection.end - selection.start);
  const options = $derived(search(things, projects, query));
  const when = $derived(new Date(selection.day + "T12:00").toLocaleDateString("en", { weekday: "long", day: "numeric" }));

  // Beside the day, at the stretch's height, kept inside the middle column.
  let place = $state({ left: 0, top: 0 });
  $effect(() => {
    void selection; void dayIndex;
    const t = document.querySelector(`.track[data-day="${dayIndex}"]`), host = pop?.offsetParent as HTMLElement | null;
    if (!t || !host || !pop) return;
    const tr = t.getBoundingClientRect(), hr = host.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    let left = tr.right - hr.left + 6;
    if (left + w > hr.width) left = tr.left - hr.left - w - 6;
    // The hours wrap: the day is drawn several times, so beside the drawing of it whose stretch is in view.
    const tops = [...document.querySelectorAll(".hours")].map((s) => s.getBoundingClientRect()).map((s) => s.top - hr.top + (selection.start / 24) * s.height);
    const at = tops.find((y) => y >= 0 && y < hr.height) ?? tops.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a), tops[0] ?? 0);
    const top = Math.min(hr.height - h - 8, Math.max(8, at));
    place = { left, top };
    input?.focus();
  });
  function key(e: KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); active = Math.min(options.length - 1, active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(0, active - 1); }
    else if (e.key === "Enter" && options[active]) { e.preventDefault(); onpick(options[active]); }
    else if (e.key === "Escape") { e.stopPropagation(); oncancel(); }
  }
</script>

<div class="fill" bind:this={pop} role="dialog" aria-label="Fill this time" style:left="{place.left}px" style:top="{place.top}px">
  <h2>I'll fill this with…</h2>
  <small>{when}, {clock(selection.start)}–{clock(selection.end)} ({hoursText(need)}). Right click to cancel.</small>
  <input bind:this={input} bind:value={query} autocomplete="off" aria-label="Fill it with" placeholder="Fill it with…" oninput={() => (active = 0)} onkeydown={key} />
  <OptionList {options} {query} {need} {projects} {blocks} {active} {onpick} />
</div>

<style>
  .fill{position:absolute; z-index:30; width:calc(var(--u) * 26); background:var(--surface); border:1px solid var(--line2); box-shadow:0 16px 40px -18px rgba(0,0,0,.6); padding:var(--u)}
  h2{margin:0; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.35 * var(--fs)); color:var(--ink); line-height:calc(var(--u) * 2)}
  small{display:block; font-size:calc(var(--u) * 1.02 * var(--fs)); color:var(--faint); margin-bottom:var(--u)}
  input{width:100%; height:calc(var(--u) * 3); border:1px solid var(--line2); background:var(--bg); padding:0 8px; font-family:var(--hand); font-weight:600; margin-bottom:6px; color:var(--ink); font-size:inherit}
  input:focus{outline:none; border-color:var(--soft)}
  .fill :global(.list){border:0; padding:0; max-height:calc(var(--u) * 26)}
</style>
