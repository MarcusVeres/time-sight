// ONE TOOLTIP for the whole screen: `use:tip={() => content}` on anything; components/plan/Tooltip.svelte draws it near
// the pointer, kept inside the window; nothing to say (null), no tooltip. Hidden while something is being dragged (hideTip).

export interface TipContent {
  title: string;
  color?: string; // a colour square before the title, e.g. "var(--c3)"
  lines: string[];
}

export const tipState = $state({ shown: false, x: 0, y: 0, content: null as TipContent | null });

export function hideTip() {
  tipState.shown = false;
}

export function tip(node: HTMLElement, make: () => TipContent | null) {
  let current = make;
  const move = (e: MouseEvent) => Object.assign(tipState, { x: e.clientX, y: e.clientY });
  const enter = (e: MouseEvent) => { const content = e.buttons ? null : current(); if (!content) return; Object.assign(tipState, { shown: true, content }); move(e); };
  node.addEventListener("mouseenter", enter);
  node.addEventListener("mousemove", move);
  node.addEventListener("mouseleave", hideTip);
  return {
    update(next: () => TipContent | null) { current = next; },
    destroy() { node.removeEventListener("mouseenter", enter); node.removeEventListener("mousemove", move); node.removeEventListener("mouseleave", hideTip); hideTip(); },
  };
}
