<script lang="ts">
  // A PROJECT'S COLOUR AND TYPE, opened from its mark in the list. The colours change what the screen shows: the project's
  // own, or its type's while the screen is coloured by type. Under them the types: a click gives the project one (a name
  // that hints at one gets it suggested, never set), the pencil beside one edits it (TypeEditor.svelte), and a new one
  // starts by typing its name.
  import { tick } from "svelte";
  import { setColor, type Project } from "$lib/domain/projects";
  import { addType, saveType, setProjectType, suggestType, type ColorBy, type Type } from "$lib/domain/types";
  import { tauriDb } from "$lib/tauri-db";
  import ColorRow, { COLORS } from "./ColorRow.svelte";
  import TypeEditor from "./TypeEditor.svelte";
  import TypeIcon from "./TypeIcon.svelte";

  type Save = (work: () => Promise<unknown>, said: string | (() => string), undo?: () => Promise<unknown>) => Promise<void>;
  let { project, types, colorBy, save, onclose }: { project: Project; types: Type[]; colorBy: ColorBy; save: Save; onclose: () => void } = $props();

  let editing = $state<number | null>(null);
  let el = $state<HTMLElement>();
  const mine = $derived(types.find((t) => t.id === project.typeId));
  const edited = $derived(types.find((t) => t.id === editing));
  const hint = $derived(mine ? undefined : suggestType(project.name, types));
  // Below the row, or above it where there's no room below: the list itself needn't scroll.
  let up = $state(false);
  $effect(() => {
    void editing;
    const side = el?.closest("aside")?.getBoundingClientRect(), row = el?.parentElement?.getBoundingClientRect();
    if (!el || !side || !row) return;
    up = row.top + 24 + el.offsetHeight > side.bottom && row.top - el.offsetHeight >= side.top;
    tick().then(() => el?.scrollIntoView({ block: "nearest" }));
  });

  // What a click changes is read before the panel closes: Undo needs it long after.
  function recolor(color: number) {
    const { id, name, color: was } = project, t = mine && { ...mine }, own = colorBy === "event";
    onclose();
    if (color === was) return;
    const said = (who: string, c: number) => `${who} is ${COLORS[c - 1]}`;
    if (own) save(() => setColor(tauriDb, id, color), said(name, color), async () => { await setColor(tauriDb, id, was); return `${said(name, was)} again`; });
    else if (t) save(() => saveType(tauriDb, { ...t, color }), said(t.name, color), async () => { await saveType(tauriDb, t); return `${said(t.name, t.color)} again`; });
  }
  function choose(t: Type | null) {
    const { id, name, typeId: was } = project, before = mine?.name, to = t && { ...t };
    onclose();
    if ((to?.id ?? null) === was) return;
    save(() => setProjectType(tauriDb, id, to?.id ?? null), to ? `${name}: ${to.name}` : `${name} has no type`,
      async () => { await setProjectType(tauriDb, id, was); return before ? `${name}: ${before} again` : `${name} has no type again`; });
  }
  function make(input: HTMLInputElement) {
    const name = input.value.trim();
    if (!name) return;
    save(async () => { const t = await addType(tauriDb, name); await setProjectType(tauriDb, project.id, t.id); editing = t.id; }, `${project.name}: ${name}. Pick its icon and color`);
  }
</script>

<div class="panel" class:up role="group" aria-label="Color and type of {project.name}" bind:this={el}>
  {#if edited}
    <TypeEditor type={edited} {save} ondone={() => (editing = null)} />
  {:else}
    {#if colorBy === "event" || mine}
      <p>{colorBy === "event" ? "Color" : `Color of ${mine!.name}`}</p>
      <ColorRow label="Colors for {colorBy === 'event' ? project.name : mine!.name}" color={project.color} onpick={recolor} />
    {/if}
    <p>Type</p>
    {#each types as t (t.id)}
      <div class="type">
        <button type="button" class="pick" class:hint={hint?.id === t.id} aria-pressed={t.id === project.typeId} style:--c="var(--c{t.color})" onclick={() => choose(t)}>
          <TypeIcon icon={t.icon} /><span>{t.name}</span>{#if hint?.id === t.id}<small>suggested</small>{/if}
        </button>
        <button type="button" class="edit" aria-label="Edit {t.name}" title="Edit {t.name}" onclick={() => (editing = t.id)}><TypeIcon icon="pen-line" /></button>
      </div>
    {/each}
    {#if mine}<div class="type"><button type="button" class="pick none" onclick={() => choose(null)}>No type</button></div>{/if}
    <input aria-label="New type" placeholder="New type…" onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); make(e.currentTarget); } }} />
  {/if}
</div>

<style>
  /* Over the rows below, so opening it moves nothing. */
  .panel{position:absolute; z-index:5; left:-6px; right:0; top:calc(var(--u) * 2); padding:6px; background:var(--surface); border:1px solid var(--line2); font-size:calc(var(--u) * 1.1 * var(--fs)); color:var(--text)}
  .panel.up{top:auto; bottom:100%}
  p{margin:4px 0 2px; font-size:calc(var(--u) * 1.02 * var(--fs)); color:var(--soft)}
  .type{display:flex}
  .type:hover{background:color-mix(in srgb, var(--ink) 7%, transparent)}
  button{border:0; background:none; color:inherit; cursor:pointer; min-height:24px; line-height:calc(var(--u) * 1.75)}
  .pick{flex:1; min-width:0; display:flex; align-items:center; gap:8px; padding:0 4px; text-align:left}
  .pick span{overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  .pick :global(svg){color:var(--c); font-size:calc(var(--u) * 1.3)}
  .pick[aria-pressed="true"]{color:var(--ink); font-weight:600; box-shadow:inset 0 0 0 2px var(--ink)}
  .pick.hint{box-shadow:inset 0 0 0 1px var(--c)}
  .pick small{margin-left:auto; color:var(--soft); font-size:calc(var(--u) * .95 * var(--fs))}
  .none{color:var(--soft)}
  .edit{width:28px; padding:0; display:grid; place-items:center; color:var(--faint)}
  .edit:hover{color:var(--ink)}
  input{width:100%; min-height:24px; margin-top:4px; padding:0 4px; border:1px solid var(--line2); background:var(--bg); color:var(--text); font-size:inherit}
</style>
