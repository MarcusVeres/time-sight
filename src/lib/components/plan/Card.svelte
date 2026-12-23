<script lang="ts">
  // A CARD: one block on the calendar. Done = a solid bar on top, an outline in its colour, a tinted body and a ticked
  // box; pencilled = a faint outline and an empty box. Its note, if any, under the name, smaller and lighter. Hours in
  // the middle when the look says so (from two hours, or two and a half with a note, so it never runs into the note). Too low for two lines (`units`, quarter hours as drawn), it's one line: the name,
  // then the note; at 3, two close lines. A name with a note under it doesn't wrap until there's room for both. Editing (double click, F2) opens the name with the note below it: Tab between
  // them; Enter or a click elsewhere saves both, Escape cancels. The calendar (Calendar.svelte) does the pointer work; this draws, and says when it's pressed, edited or keyed.
  import type { Block } from "$lib/domain/blocks";
  import { tip } from "$lib/tooltip.svelte";
  import { clock, hoursText } from "$lib/time";
  import { hourTop } from "$lib/wrap";
  import TypeIcon from "./TypeIcon.svelte";

  // `copy`: which drawing of the day it's in (the hours wrap, lib/wrap.ts); a `twin` is the same card's other end, drawn
  // as well when both show: for the pointer only, out of the keyboard's and the screen reader's way.
  let { block, copy, twin, units, color, icon, project, dayName, selected, renaming, showHours, moving, onpress, onkey, onstartrename, onrename, onhover }: {
    block: Block; copy: number; twin: boolean; units: number; color: number; icon?: string | null; project: string; dayName: string; selected: boolean; renaming: boolean; showHours: boolean; moving: boolean;
    onpress: (e: PointerEvent, el: HTMLElement) => void; onkey: (e: KeyboardEvent) => void; onstartrename: () => void;
    onrename: (edit: { label: string; note: string } | null) => void; onhover: (on: boolean) => void;
  } = $props();

  const length = $derived(block.end - block.start);
  let el = $state<HTMLElement>();
  let input = $state<HTMLInputElement>();
  let noteInput = $state<HTMLInputElement>();
  let finished = false;
  $effect(() => {
    if (renaming && input) { finished = false; input.focus(); input.select(); }
  });
  const finish = (ok: boolean) => { if (finished) return; finished = true; onrename(ok ? { label: input!.value, note: noteInput!.value } : null); };
  const keys = (e: KeyboardEvent) => { e.stopPropagation(); if (e.key === "Enter") finish(true); if (e.key === "Escape") finish(false); };
</script>

<div bind:this={el} class="card" class:done={block.done} class:short={length < 1} class:small={length >= 1 && (length < 2 || (length < 2.5 && !!block.note))} class:selected class:moving class:editing={renaming} class:line={!renaming && (units <= 2 || (units <= 3 && !block.note))} class:close={!renaming && units === 3 && !!block.note}
  class:sliver={units <= 1 && !renaming} class:noted={!!block.note && units < 6}
  style:--c="var(--c{color})" style:top={hourTop(block.start, copy)} style:height="calc(var(--u) * var(--z) * {length * 4} - 1px)"
  tabindex={twin ? -1 : 0} aria-hidden={twin || undefined} role="button" data-id={block.id} data-label={block.label} aria-label="{block.label}, {clock(block.start)}–{clock(block.end)}, {block.done ? 'done' : 'pencilled'}"
  use:tip={() => ({ title: block.label, color: `var(--c${color})`, lines: [...(block.note ? [block.note] : []), project, `${dayName}, ${clock(block.start)}–${clock(block.end)}, ${hoursText(length)}`, block.done ? "Done" : "Pencilled",
    "click: select · box: done · double click: name and note · middle click: erase"] })}
  onpointerdown={(e) => { if (!renaming) onpress(e, el!); }} onmousedown={(e) => { if (e.button === 1) e.preventDefault(); }}
  ondblclick={(e) => { if (!(e.target as HTMLElement).dataset.tick) onstartrename(); }} onkeydown={(e) => { if (!renaming) onkey(e); }}
  onmouseenter={() => onhover(true)} onmouseleave={() => onhover(false)}>
  {#if renaming}
    <!-- Focus moving from the name to the note stays inside: only leaving the card ends the edit. -->
    <div class="edit" role="group" onfocusout={(e) => { if (!el?.contains(e.relatedTarget as Node | null)) finish(true); }}>
      <input bind:this={input} class="rename" value={block.label} aria-label="New name" onpointerdown={(e) => e.stopPropagation()} onkeydown={keys} />
      <input bind:this={noteInput} class="rename note" value={block.note} aria-label="Note" placeholder="a note" onpointerdown={(e) => e.stopPropagation()} onkeydown={keys} />
    </div>
  {:else}
    <span class="t">{#if icon}<span class="ic"><TypeIcon {icon} /></span>{/if}{block.label}</span>
    {#if block.note}<span class="n">{block.note}</span>{/if}
    {#if showHours}<span class="dur">{hoursText(length).replace(" h", "")}</span>{/if}
  {/if}
  <span class="tick" data-tick="1" aria-hidden="true">✓</span>
  <span class="grip top" data-mode="top"></span><span class="grip bottom" data-mode="bottom"></span>
</div>

<style>
  .card{position:absolute; left:3px; right:3px; z-index:3; overflow:hidden; cursor:pointer; padding:calc(var(--u) * .35) 6px 0 7px; line-height:calc(var(--u) * 1.6);
    border:1.5px solid color-mix(in srgb, var(--c) var(--pencil-line), transparent); background:var(--surface); color:var(--soft)}
  .card:hover{filter:var(--hover)}
  .card.done{border-color:var(--c); box-shadow:inset 0 4px 0 var(--c); padding-top:calc(var(--u) * .35 + 3px); background:color-mix(in srgb, var(--c) var(--tint), var(--surface)); color:var(--ink)}
  .t{display:block; overflow:hidden; hyphens:auto; max-height:100%; padding-right:13px; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.25 * var(--fs))}
  .tick{position:absolute; right:3px; top:4px; width:13px; height:13px; line-height:11px; text-align:center; font-size:11px; color:var(--c); cursor:pointer; border:1.5px solid transparent}
  .card:not(.done) .tick{border-color:color-mix(in srgb, var(--c) 45%, transparent); color:transparent}
  .card.done .tick{top:7px}
  .dur{position:absolute; left:0; right:0; top:50%; transform:translateY(-30%); text-align:center; font-family:var(--hand); font-size:calc(var(--u) * 2 * var(--fs)); font-weight:600; color:color-mix(in srgb, var(--c) var(--num, 62%), var(--num-on, var(--ink))); pointer-events:none} /* toward the ink: 3:1 on the card in every theme */
  .short .dur{display:none}
  /* small numbers lean towards the ink, to be read on any colour */
  .small .dur,:global(.slim) .dur{color:color-mix(in srgb, var(--c) 45%, var(--ink))}
  .small .dur{top:auto; bottom:2px; transform:none; left:auto; right:5px; font-size:calc(var(--u) * 1.2 * var(--fs))}
  /* One line, in the middle of the card (under the bar when done). */
  .line,.line.done{display:flex; align-items:center; gap:7px; padding-block:0; padding-right:20px; line-height:1.15}
  .line.done{padding-top:3px}
  .line .t{flex:0 1 auto; min-width:0; padding-right:0; white-space:nowrap; text-overflow:ellipsis}
  .line .n{flex:1 1 0; min-width:0; margin-top:0; padding-right:0; line-height:inherit}
  .line .tick,.line.done .tick{top:50%; margin-top:-6.5px}
  .line.done .tick{margin-top:-5px}
  .line.noted .t{font-size:calc(var(--u) * 1.1 * var(--fs))}
  .close,.close.done{padding-top:0} .close.done{padding-top:3px}
  .close .t{line-height:calc(var(--u) * 1.35)} .close .n{margin-top:-1px; line-height:calc(var(--u) * 1.15)}
  .noted .t{white-space:nowrap; text-overflow:ellipsis}
  .sliver.done{padding-top:2px; box-shadow:inset 0 2px 0 var(--c)}
  .line.sliver{line-height:1} .line.sliver .t{font-size:calc(var(--u) * .72 * var(--fs))} .line.sliver .n{font-size:calc(var(--u) * .68 * var(--fs))}
  .line.sliver .tick{top:0; margin-top:0; height:100%; border:0; line-height:1.1; font-size:10px}
  .selected{z-index:9; outline:2px solid var(--ink); outline-offset:0; cursor:grab; filter:none}
  .done.selected{box-shadow:inset 0 4px 0 var(--c), var(--lift)} .selected:not(.done){box-shadow:var(--lift)}
  .grip{position:absolute; left:0; right:0; height:8px; cursor:ns-resize; z-index:2; display:none}
  .selected .grip{display:block}
  .selected .grip::after{content:""; position:absolute; left:50%; width:18px; margin-left:-9px; height:3px; background:var(--ink); top:2px}
  .grip.top{top:-1px} .grip.bottom{bottom:-1px}
  .grip.bottom::after{top:auto; bottom:2px}
  .moving{opacity:.3}
  .ic{display:inline-block; margin-right:5px; line-height:0; vertical-align:-.12em; color:var(--c)}
  :global(:root[data-view="lived"]) .card.done .ic{color:inherit}
  .n{display:block; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; padding-right:13px; margin-top:-2px; font-family:var(--hand);
    font-size:calc(var(--u) * 1.05 * var(--fs)); line-height:calc(var(--u) * 1.4); color:color-mix(in srgb, currentColor 75%, transparent)}
  .card:not(.done) .n{color:currentColor} /* pencilled is faint enough already */
  .editing{min-height:calc(var(--u) * 4); z-index:10}
  .note{font-weight:400; font-size:calc(var(--u) * 1.05 * var(--fs)); border-bottom-style:dotted; margin-top:2px}
  .rename{width:calc(100% - 14px); border:0; border-bottom:1.5px solid var(--c); background:transparent; padding:0; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.25 * var(--fs)); color:var(--ink); outline:none}
  /* days not so wide: no icon, and the number out of the name's way, at the foot */
  :global(.slim) .ic{display:none}
  :global(.slim) .t{font-size:calc(var(--u) * 1.12 * var(--fs))}
  :global(.slim) .dur{top:auto; bottom:2px; transform:none; left:auto; right:5px; font-size:calc(var(--u) * 1.2 * var(--fs))}
  /* narrow days: the name, smaller, and the box under it when there's height for both; the rest is in the tooltip */
  :global(.compact) .card{padding:2px 3px}
  :global(.compact) .t{font-size:calc(var(--u) * .95 * var(--fs)); padding:0; margin:0; line-height:1.15}
  :global(.compact) .n,:global(.compact) .dur{display:none}
  :global(.compact) .card .tick{top:auto; bottom:3px; right:3px; margin:0}
  :global(.compact) .card.short .tick{display:none}
  :global(.compact) .card.done{background:color-mix(in srgb, var(--c) 70%, var(--surface))}
  :global(:root[data-view="lived"]) .card.done{background:color-mix(in srgb, var(--c) 82%, var(--surface)); color:var(--on-lived, #111)}
  :global(:root[data-view="lived"]) .card.done .tick{color:var(--on-lived, #111)}
  :global(:root[data-view="lived"]) .card.done .dur{color:rgba(0,0,0,.45)}
  :global(:root[data-view="lived"]) .card:not(.done){opacity:.45}
  :global(:root[data-view="lived"]) .card:not(.done):hover{opacity:.85}
</style>
