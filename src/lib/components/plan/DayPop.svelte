<script lang="ts">
  // A DAY, clicked, in any view (the map, the calendar's and the Days view's tiles, the Month view): what its hours came
  // to; the occasions on it (domain/occasions.ts), as many as there are, to add, change or remove; and, where there's
  // somewhere to go, the way in (`into`). Beside the day (what has its data-date), inside the window. It stays open while
  // occasions are added, and closes on a press outside, a right click or Escape; each change is saved as made, with Undo.
  import { addOccasion, KINDS, occasionsOn, removeOccasion, restoreOccasion, saveOccasion, type Occasion } from "$lib/domain/occasions";
  import type { Block } from "$lib/domain/blocks";
  import type { Project } from "$lib/domain/projects";
  import { weigh } from "$lib/domain/roam";
  import { tauriDb } from "$lib/tauri-db";
  import { dayText, hoursText } from "$lib/time";
  import PartsBar from "./PartsBar.svelte";
  import TypeIcon from "./TypeIcon.svelte";

  type Save = (work: () => Promise<unknown>, said: string | (() => string), undo?: () => Promise<unknown>) => Promise<void>;
  let { day, blocks, projects, occasions, into, save, onenter, onclose }: {
    day: string; blocks: Block[]; projects: Project[]; occasions: Occasion[]; into: string | null; save: Save; onenter: () => void; onclose: () => void;
  } = $props();

  const mine = $derived(occasionsOn(occasions, day));
  const w = $derived(weigh({ first: day, last: day }, blocks, projects, day));
  const title = $derived(dayText(day, { weekday: true }));
  const short = $derived(dayText(day, { year: false }));

  let kind = $state(KINDS[0]);
  let name = $state("");
  let yearly = $state(KINDS[0].yearly);
  let editing = $state<Occasion | null>(null);
  let input = $state<HTMLInputElement>();
  let pop = $state<HTMLElement>();
  let place = $state({ left: 0, top: 0 });

  $effect(() => {
    void mine.length; // taller or shorter: placed again
    const cell = document.querySelector(`[data-date="${day}"]`)?.getBoundingClientRect();
    if (!cell || !pop) return;
    const w = pop.offsetWidth, h = pop.offsetHeight;
    place = { left: cell.right + 8 + w > innerWidth ? cell.left - w - 8 : cell.right + 8, top: Math.max(8, Math.min(cell.top, innerHeight - h - 8)) };
  });
  $effect(() => input?.focus());

  function pick(k: (typeof KINDS)[number]) { kind = k; yearly = k.yearly; input?.focus(); }
  function edit(o: Occasion) {
    editing = o; name = o.name; yearly = o.yearly;
    kind = KINDS.find((k) => k.icon === o.icon) ?? KINDS[KINDS.length - 1];
    input?.focus();
  }
  function keep(e: Event) {
    e.preventDefault();
    if (!name.trim()) { input?.focus(); return; }
    const now = { name: name.trim(), yearly, icon: kind.icon }, was = editing, at = day, when = short; // read now: it may be closed by the time it's saved
    editing = null; name = "";
    input?.focus();
    if (was) save(() => saveOccasion(tauriDb, { ...was, ...now }), `${when}: ${now.name}`, async () => { await saveOccasion(tauriDb, was); return `${was.name} as it was`; });
    else {
      let made: Occasion;
      save(async () => (made = await addOccasion(tauriDb, { ...now, day: at })), `Marked ${when}: ${now.name}${now.yearly ? ", every year" : ""}`,
        async () => { await removeOccasion(tauriDb, made.id); return `${now.name} is gone again`; });
    }
  }
  function remove(o: Occasion) {
    const when = short;
    if (editing?.id === o.id) { editing = null; name = ""; }
    input?.focus();
    save(() => removeOccasion(tauriDb, o.id), `Removed ${o.name}, ${when}`, async () => { await restoreOccasion(tauriDb, o); return `${o.name} is back`; });
  }
</script>

<svelte:window onpointerdowncapture={(e) => { if (!pop?.contains(e.target as Node)) onclose(); }} />

<div class="daypop" bind:this={pop} role="dialog" aria-label={title} style:left="{place.left}px" style:top="{place.top}px">
  <h2>{title}</h2>
  {#if w.parts.length}
    <div class="hours"><p>{[w.done && `${hoursText(w.done)} done`, w.plan && `${hoursText(w.plan)} pencilled`].filter(Boolean).join(", ")}</p>
    <PartsBar parts={w.parts} of={short} label="{title}: {hoursText(w.done)} done, {hoursText(w.plan)} pencilled" /></div>
  {/if}
  {#each mine as o (o.id)}
    <div class="one" class:editing={editing?.id === o.id}>
      <TypeIcon icon={o.icon} /><b>{o.name}</b><small>{o.yearly ? "every year" : ""}</small>
      <button type="button" class="edit" aria-label="Change {o.name}" title="Change {o.name}" onclick={() => edit(o)}><TypeIcon icon="pen-line" /></button>
      <button type="button" class="edit" aria-label="Remove {o.name}" title="Remove {o.name}" onclick={() => remove(o)}>✕</button>
    </div>
  {/each}
  <form onsubmit={keep}>
    <div class="kinds" role="group" aria-label="What kind of day">
      {#each KINDS as k}<button type="button" aria-pressed={kind.icon === k.icon} aria-label={k.name} title={k.name} onclick={() => pick(k)}><TypeIcon icon={k.icon} /></button>{/each}
    </div>
    <input class="name" bind:this={input} bind:value={name} aria-label="Name of the occasion" placeholder={kind.icon === "cake" ? "Whose birthday?" : `${kind.name}…`} autocomplete="off" />
    <div class="foot">
      <label><input type="checkbox" bind:checked={yearly} />Every year</label>
      <button type="submit" disabled={!name.trim()}>{editing ? "Save" : mine.length ? "Add" : "Mark this day"}</button>
    </div>
  </form>
  {#if into}<button type="button" class="in" onclick={onenter}>{into}</button>{/if}
</div>

<style>
  .daypop{position:fixed; z-index:50; width:calc(var(--u) * 25); padding:calc(var(--u) * 1.2); background:var(--surface); border:1px solid var(--line2); box-shadow:0 16px 40px -18px rgba(0,0,0,.6); font-size:calc(var(--u) * 1.15 * var(--fs)); color:var(--text)}
  h2{margin:0 0 calc(var(--u) * .6); font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.35 * var(--fs)); line-height:calc(var(--u) * 2); color:var(--ink)}
  .one{display:flex; align-items:center; gap:6px; min-height:calc(var(--u) * 2.4); color:var(--ink)}
  .one b{flex:1; min-width:0; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  small{color:var(--soft); font-size:calc(var(--u) * 1.02 * var(--fs))}
  .edit{flex:none; width:24px; height:24px; display:grid; place-items:center; border:0; background:none; padding:0; cursor:pointer; color:var(--soft)}
  .edit:hover{color:var(--ink)}
  .one.editing{background:color-mix(in srgb, var(--ink) 7%, transparent)}
  p{margin:0 0 calc(var(--u) * .4); color:var(--soft)}
  .hours{margin-bottom:calc(var(--u) * .6)}
  form{display:grid; gap:calc(var(--u) * .6); padding-top:calc(var(--u) * .8)}
  .kinds{display:flex; gap:4px}
  .kinds button{flex:1; height:calc(var(--u) * 2.6); min-height:24px; display:grid; place-items:center; border:0; background:none; padding:0; cursor:pointer; color:var(--soft); font-size:calc(var(--u) * 1.5)}
  .kinds button:hover{color:var(--ink)}
  .kinds button[aria-pressed="true"]{color:var(--ink); background:color-mix(in srgb, var(--ink) 11%, transparent)}
  .name{width:100%; height:calc(var(--u) * 3); border:1px solid var(--line2); background:var(--bg); color:var(--ink); padding:0 8px; font-family:var(--hand); font-weight:600; font-size:inherit}
  .name:focus{outline:none; border-color:var(--soft)}
  .foot{display:flex; justify-content:space-between; align-items:center; color:var(--soft)}
  label{display:flex; align-items:center; gap:6px; cursor:pointer}
  label input{accent-color:var(--soft); width:15px; height:15px; margin:0}
  .foot button,.in{border:1px solid var(--line2); background:none; color:var(--ink); padding:2px var(--u); min-height:24px; cursor:pointer; font-size:inherit}
  .foot button:disabled{color:var(--soft); opacity:.6; cursor:default}
  .foot button:hover:enabled,.in:hover{border-color:var(--soft)}
  .in{width:100%; margin-top:var(--u); min-height:calc(var(--u) * 2.6); overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
</style>
