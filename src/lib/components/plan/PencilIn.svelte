<script lang="ts">
  // "LET ME PENCIL YOU IN": a search over the things already done (the catalog), most used first; typing narrows it,
  // arrows and Enter pick. With a stretch already selected, the pick fills it; else the pick is held ("armed") until
  // a time is clicked. The list closes on Escape, a right click, or any click outside it (the input is blurred first,
  // so the restored focus can't open it again).
  import OptionList from "./OptionList.svelte";
  import type { Block } from "$lib/domain/blocks";
  import { search, type Option, type Thing } from "$lib/domain/catalog";
  import type { Project } from "$lib/domain/projects";

  let { things, projects, blocks, need, armedLabel, onpick }: {
    things: Thing[]; projects: Project[]; blocks: Block[]; need: number | null; armedLabel: string | null; onpick: (o: Option) => void;
  } = $props();

  let query = $state("");
  let open = $state(false);
  let active = $state(0);
  let input = $state<HTMLInputElement>();
  let box = $state<HTMLElement>();
  const options = $derived(search(things, projects, query));
  $effect(() => { if (active >= options.length) active = Math.max(0, options.length - 1); });

  export function close() {
    if (!open) return false;
    input?.blur(); open = false;
    return true;
  }
  function pick(o: Option) {
    onpick(o);
    query = ""; active = 0; close();
  }
  function key(e: KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); open = true; active = Math.min(options.length - 1, active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); active = Math.max(0, active - 1); }
    else if (e.key === "Enter" && options[active]) { e.preventDefault(); pick(options[active]); }
    else if (e.key === "Escape") { e.stopPropagation(); close(); }
  }
  // Heard on its way down: a card keeps its own presses to itself.
  function outside(e: PointerEvent) {
    if (open && box && !box.contains(e.target as Node)) close();
  }
</script>

<svelte:window onpointerdowncapture={outside} />

<div class="pin" bind:this={box}>
  <input bind:this={input} bind:value={query} autocomplete="off" role="combobox" aria-expanded={open} aria-controls="pencil-list" aria-label="Pencil something in"
    placeholder="Let me pencil you in…" onfocus={() => (open = true)} oninput={() => { open = true; active = 0; }} onkeydown={key} />
  {#if open}<div class="drop" id="pencil-list"><OptionList {options} {query} {need} {projects} {blocks} {active} onpick={pick} /></div>{/if}
</div>
{#if armedLabel}<div class="armed">Click a time for {armedLabel}, or drag to size it. Right click cancels.</div>{/if}

<style>
  .pin{position:relative}
  input{width:100%; height:calc(var(--u) * 4); border:1px solid var(--line2); background:var(--surface); padding:0 var(--u); font-family:var(--hand); font-weight:600; color:var(--ink); font-size:inherit}
  input::placeholder{color:var(--faint); font-weight:400}
  input:focus{outline:none; border-color:var(--soft)}
  .drop{position:absolute; left:0; right:0; top:calc(100% + 4px); z-index:20; box-shadow:0 12px 28px -14px rgba(0,0,0,.5)}
  .armed{font-size:calc(var(--u) * 1.1 * var(--fs)); color:var(--soft); margin-top:var(--u)}
</style>
