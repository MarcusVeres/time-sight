<script lang="ts">
  // THE LIST of things to pencil in, shared by "Let me pencil you in" and the fill pop-up: each row a colour, the name
  // (what's typed is marked), its project and what's left of its budget (or how far this goes over), and its length.
  import type { Block } from "$lib/domain/blocks";
  import type { Option } from "$lib/domain/catalog";
  import Mark from "./Mark.svelte";
  import { tally } from "$lib/domain/insights";
  import type { Project } from "$lib/domain/projects";
  import { hoursText } from "$lib/time";

  let { options, query, need, projects, blocks, active, onpick }: {
    options: Option[]; query: string; need: number | null; projects: Project[]; blocks: Block[]; active: number; onpick: (o: Option) => void;
  } = $props();

  const q = $derived(query.trim().toLowerCase());
  function parts(label: string): [string, string, string] {
    const i = q ? label.toLowerCase().indexOf(q) : -1;
    return i < 0 ? [label, "", ""] : [label.slice(0, i), label.slice(i, i + q.length), label.slice(i + q.length)];
  }
  function note(o: Option): string {
    if (o.kind === "new") return `${o.note ? `${o.note} · ` : ""}${o.projectId ? `new, under ${o.projectName}` : "new: joins the budget"}`;
    const p = projects.find((x) => x.id === o.thing.projectId);
    if (!p) return "";
    if (!p.here && !blocks.some((b) => b.projectId === p.id)) return `${p.name}, joins this chapter`;
    const t = tally(blocks, p.id), left = p.budget - t.done - t.plan, h = need ?? o.thing.hours;
    const base = `${p.name}, ${left > 0 ? `${hoursText(left)} left` : "budget used"}`;
    return h > Math.max(0, left) ? `${base}, ${hoursText(h - Math.max(0, left))} over` : base;
  }
  const colorOf = (o: Option) => (o.kind === "new" && !o.projectId ? "var(--cnew)" : `var(--c${projects.find((p) => p.id === (o.kind === "thing" ? o.thing.projectId : o.projectId))?.color ?? "new"})`);
  const length = (o: Option) => hoursText(need ?? (o.kind === "thing" ? o.thing.hours : 1));
</script>

<div class="list" role="listbox" aria-label="Things to pencil in">
  <div class="label">{q ? "Matches" : "What you do most"}</div>
  {#each options as o, i}
    {@const [a, m, b] = parts(o.kind === "thing" ? o.thing.label : o.label)}
    <div class="opt" role="option" tabindex="-1" aria-selected={i === active} style:--c={colorOf(o)} onmousedown={(e) => { if (e.button === 0) { e.preventDefault(); onpick(o); } }}>
      <Mark icon={projects.find((p) => p.id === (o.kind === "thing" ? o.thing.projectId : o.projectId))?.icon} />
      <span><span class="nm">{#if o.kind === "new"}Add “{o.label}”{:else}{a}{#if m}<mark>{m}</mark>{/if}{b}{/if}</span><small>{note(o)}</small></span>
      <span class="len">{length(o)}</span>
    </div>
  {:else}
    <div class="label">Type a name to add something new</div>
  {/each}
</div>

<style>
  .list{background:var(--surface); border:1px solid var(--line2); padding:4px; max-height:calc(var(--u) * 34); overflow-y:auto}
  .label{font-size:calc(var(--u) * 1.02 * var(--fs)); color:var(--faint); padding:0 8px}
  .opt{display:grid; grid-template-columns:auto 1fr auto; column-gap:4px; align-items:center; padding:2px 8px; cursor:pointer}
  .opt[aria-selected="true"]{background:color-mix(in srgb, var(--ink) 7%, transparent)}
  .nm{font-family:var(--hand); font-weight:600; color:var(--ink)}
  small{display:block; color:var(--faint); font-size:calc(var(--u) * 1.02 * var(--fs)); line-height:calc(var(--u) * 1.5)}
  .len{color:var(--soft); font-size:calc(var(--u) * 1.1 * var(--fs))}
  mark{background:color-mix(in srgb, var(--c4) 40%, transparent); color:inherit}
</style>
