<script lang="ts" module>
  import type { Length } from "$lib/domain/chapters";
  export const LENGTHS: [Length, string][] = [["week", "A week"], ["fortnight", "Two weeks"], ["month", "A month"]];
</script>

<script lang="ts">
  // A NEW CHAPTER: a name (or none: its days say it), its days (`plan`, shared with whoever shows the form: the map draws
  // them; a week, two or a month in one click), and which of the open chapter's projects come along, each with fresh hours. What each was
  // given and got last time stands beside it, as a fact, not a suggestion. Everything else can join later by being
  // pencilled in.
  import type { Block } from "$lib/domain/blocks";
  import { lastDay, type Chapter } from "$lib/domain/chapters";
  import { inPlan, tally } from "$lib/domain/insights";
  import { freeHours, planDays, type Plan } from "$lib/domain/plan";
  import type { Project } from "$lib/domain/projects";
  import { hoursText, rangeText } from "$lib/time";
  import Mark from "./Mark.svelte";

  let { plan = $bindable(), chapter, projects, history, onstart, oncancel }: {
    plan: Plan; chapter: Chapter; projects: Project[]; history: Block[];
    onstart: (c: Plan & { name: string }, budgets: { projectId: number; hours: number }[]) => void; oncancel: () => void;
  } = $props();

  let name = $state("");
  const length = $derived(plan.first && plan.last ? LENGTHS.find(([l]) => lastDay(plan.first, l) === plan.last)?.[0] : undefined);
  let hours = $state<Record<number, number | null>>({}); // by project, for the ones that come along
  // svelte-ignore state_referenced_locally
  const before = inPlan(history, chapter);
  const offered = $derived(projects.filter((p) => p.here || before.some((b) => b.projectId === p.id)));
  const last = (p: Project) => { const t = tally(before, p.id); return `had ${hoursText(p.budget)}, did ${hoursText(t.done)}`; };
  const real = $derived(!!plan.first && !!plan.last && plan.first <= plan.last);
  const given = $derived(Object.values(hours).reduce<number>((a, h) => a + (h ?? 0), 0));
  let input = $state<HTMLInputElement>();
  $effect(() => input?.focus());

  function pickLength(l: Length) { if (plan.first) plan = { ...plan, last: lastDay(plan.first, l) }; }
  function setFirst(v: string) { plan = { ...plan, first: v, last: v && length ? lastDay(v, length) : plan.last }; }
  function toggle(p: Project, on: boolean) { if (on) hours[p.id] = 0; else delete hours[p.id]; }
  function start(e: Event) {
    e.preventDefault();
    onstart({ ...plan, name }, Object.entries(hours).map(([id, h]) => ({ projectId: Number(id), hours: h ?? 0 })));
  }
</script>

<form onsubmit={start} aria-label="New chapter">
  <h2>New chapter</h2>
  <input class="name" bind:this={input} bind:value={name} aria-label="Name of the chapter" placeholder={real ? rangeText(plan.first, plan.last) : "A name"} />
  <div class="dates">
    <label>From <input type="date" aria-label="Chapter's first day" value={plan.first} onchange={(e) => setFirst(e.currentTarget.value)} /></label>
    <label>To <input type="date" aria-label="Chapter's last day" value={plan.last} onchange={(e) => (plan = { ...plan, last: e.currentTarget.value })} /></label>
  </div>
  <div class="chips" role="group" aria-label="Length">
    {#each LENGTHS as [l, t]}<button type="button" aria-pressed={length === l} onclick={() => pickLength(l)}>{t}</button>{/each}
  </div>
  {#if offered.length}
    <p>Which projects come along?
      <button type="button" class="all" onclick={() => { const all = offered.every((p) => p.id in hours); hours = all ? {} : Object.fromEntries(offered.map((p) => [p.id, hours[p.id] ?? 0])); }}>{offered.every((p) => p.id in hours) ? "None" : "All"}</button></p>
    <div class="list">
      {#each offered as p (p.id)}
        <div class="row" style:--c="var(--c{p.color})">
          <label><input type="checkbox" checked={p.id in hours} onchange={(e) => toggle(p, e.currentTarget.checked)} /><Mark icon={p.icon} /><span>{p.name}</span></label>
          <small>{last(p)}</small>
          <input type="number" min="0" step="1" aria-label="Hours for {p.name}" placeholder="0" value={hours[p.id] || null} oninput={(e) => (hours[p.id] = Math.max(0, +e.currentTarget.value || 0))} /><small>h</small>
        </div>
      {/each}
    </div>
  {/if}
  <div class="foot">
    <span>{real ? `${hoursText(given)} given of ${hoursText(freeHours(plan))} free, ${planDays(plan).length} days` : ""}</span>
    <button type="button" onclick={oncancel}>Cancel</button><button type="submit" class="go">Start chapter</button>
  </div>
</form>

<style>
  /* in a narrow column: the dates one under the other, and what a project had under its name */
  form{container-type:inline-size; display:grid; grid-template-columns:minmax(0,1fr); gap:calc(var(--u) * .8); font-size:calc(var(--u) * 1.15 * var(--fs)); color:var(--text)}
  h2{margin:0; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.45 * var(--fs) * var(--hs)); color:var(--ink)}
  p{margin:calc(var(--u) * .4) 0 0; color:var(--soft)}
  input{border:1px solid var(--line2); background:var(--bg); color:var(--text); padding:2px 6px; font-size:inherit; min-width:0}
  .name{width:100%; color:var(--ink); font-weight:600}
  .dates{display:grid; grid-template-columns:1fr 1fr; gap:var(--u)}
  .dates label{display:flex; gap:var(--u); align-items:center; color:var(--soft)} .dates input{flex:1}
  .chips{display:flex; flex-wrap:wrap; gap:calc(var(--u) * .6)} .chips button{white-space:nowrap}
  button{border:1px solid var(--line2); background:none; color:var(--soft); padding:2px var(--u); min-height:24px; cursor:pointer; font-size:inherit}
  button:hover{color:var(--ink)}
  .chips button[aria-pressed="true"]{color:var(--ink); background:color-mix(in srgb, var(--ink) 10%, transparent)}
  .all{border:0; text-decoration:underline; padding:0 6px}
  .list{max-height:calc(var(--u) * 34); overflow-y:auto}
  .row{display:grid; grid-template-columns:minmax(0,1fr) auto calc(var(--u) * 5) auto; column-gap:calc(var(--u) * .7); align-items:center; min-height:calc(var(--u) * 2.2)}
  .row label{display:flex; align-items:center; gap:6px; min-width:0; cursor:pointer; color:var(--ink)} .row label span{overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  .row input[type="checkbox"]{accent-color:var(--soft); flex:none; width:15px; height:15px; margin:0}
  small{color:var(--soft); font-size:calc(var(--u) * 1.02 * var(--fs))}
  .foot{display:flex; gap:var(--u); align-items:center; justify-content:flex-end} .foot span{flex:1; color:var(--soft)}
  @container (max-width: 340px){
    .dates{grid-template-columns:minmax(0,1fr); gap:calc(var(--u) * .5)} .dates label{display:grid; grid-template-columns:calc(var(--u) * 4) minmax(0,1fr)}
    .row{grid-template-columns:minmax(0,1fr) calc(var(--u) * 5) auto; padding-bottom:calc(var(--u) * .4)} .row > small:nth-child(2){grid-row:2; grid-column:1}
    .foot{flex-wrap:wrap} .foot span{flex:1 0 100%}
  }
  .go{color:var(--ink); border-color:var(--soft); font-weight:600}
</style>
