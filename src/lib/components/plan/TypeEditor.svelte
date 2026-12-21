<script lang="ts">
  // ONE TYPE, edited: its name, colour and icon; each change is saved as it's made, for every project of that type.
  // Remove leaves its projects without a type, with Undo.
  import { removeType, restoreType, saveType, type RemovedType, type Type } from "$lib/domain/types";
  import { ICONS } from "$lib/icons";
  import { tauriDb } from "$lib/tauri-db";
  import ColorRow, { COLORS } from "./ColorRow.svelte";
  import TypeIcon from "./TypeIcon.svelte";

  type Save = (work: () => Promise<unknown>, said: string | (() => string), undo?: () => Promise<unknown>) => Promise<void>;
  let { type, save, ondone }: { type: Type; save: Save; ondone: () => void } = $props();

  function change(patch: Partial<Type>, said: string) {
    const was = { ...type };
    save(() => saveType(tauriDb, { ...was, ...patch }), said, async () => { await saveType(tauriDb, was); return `${was.name} as it was`; });
  }
  function rename(input: HTMLInputElement) {
    const name = input.value.trim();
    if (!name) input.value = type.name;
    else if (name !== type.name) change({ name }, `Renamed ${type.name} to ${name}`);
  }
  function remove() {
    const { id, name } = type; // read before the editor closes: after that there is no type to read
    let gone: RemovedType;
    ondone();
    save(async () => (gone = await removeType(tauriDb, id)), `Removed the type ${name}`, async () => { await restoreType(tauriDb, gone); return `${name} is back`; });
  }
  // Escape puts the name back first: the box's change event, as it goes, then has nothing to save.
  function key(e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
    if (e.key === "Enter") rename(e.currentTarget);
    if (e.key === "Escape") e.currentTarget.value = type.name;
  }
</script>

<div class="head"><button type="button" onclick={ondone}>‹ Types</button><button type="button" onclick={remove}>Remove type</button></div>
<input aria-label="Name of the type" value={type.name} onkeydown={key} onchange={(e) => rename(e.currentTarget)} />
<ColorRow label="Colors for {type.name}" color={type.color} onpick={(color) => color !== type.color && change({ color }, `${type.name} is ${COLORS[color - 1]}`)} />
<div class="icons" role="group" aria-label="Icons for {type.name}" style:--c="var(--c{type.color})">
  {#each Object.keys(ICONS) as icon}
    <button type="button" aria-label={icon.replace(/-\d+$/, "").replaceAll("-", " ")} title={icon.replace(/-\d+$/, "").replaceAll("-", " ")} aria-pressed={icon === type.icon}
      onclick={() => icon !== type.icon && change({ icon }, `${type.name} has a new icon`)}><TypeIcon {icon} /></button>
  {/each}
</div>

<style>
  .head{display:flex; justify-content:space-between}
  .head button{border:0; background:none; padding:0 2px; min-height:24px; color:var(--soft); cursor:pointer; font-size:calc(var(--u) * 1.02 * var(--fs))}
  .head button:hover{color:var(--ink)}
  input{width:100%; min-height:24px; margin:2px 0 6px; padding:0 4px; border:1px solid var(--line2); background:var(--bg); color:var(--ink); font-size:inherit; font-weight:600}
  .icons{display:grid; grid-template-columns:repeat(9, 1fr); gap:4px; margin-top:6px}
  .icons button{border:0; background:none; padding:0; min-height:24px; height:calc(var(--u) * 1.75); display:grid; place-items:center; color:var(--soft); font-size:calc(var(--u) * 1.3); cursor:pointer}
  .icons button:hover{color:var(--ink)}
  .icons button[aria-pressed="true"]{color:var(--c); outline:2px solid var(--ink); outline-offset:1px}
</style>
