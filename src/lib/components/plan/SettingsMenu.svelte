<script lang="ts">
  // SETTINGS: the look (a theme, or each setting on its own: any change makes it "Custom"), the open chapter's name, days and
  // the shape of a day in it,
  // the window, and the core (its name, Export, back to the title screen; the demo can only be left). Every change says it happened (the page saves and says). At the foot,
  // the app's version, so an update can be seen to have landed, and Check for updates (Updates.svelte).
  import Updates from "$lib/components/Updates.svelte";
  import type { Chapter } from "$lib/domain/chapters";
  import type { Pattern } from "$lib/domain/patterns";
  import { isChanged, LIGHT, THEMES as LOOKS, type Look, type ThemeName } from "$lib/look";
  import type { WeekStart } from "$lib/domain/settings";
  import { isFull, setFull } from "$lib/window";
  import { say } from "$lib/status.svelte";
  import { setZoomAll, zoom } from "$lib/zoom.svelte";
  import { LENGTHS } from "./NewChapter.svelte";

  let { look, mine, plan, coreName, demo, weekStart, onweekstart, pattern, onpattern, onlook, onplan, only, onremove, onexport, onswitch }: {
    look: Look; mine: ThemeName[]; plan: Chapter | null; coreName: string; demo: boolean; weekStart: WeekStart; onweekstart: (w: WeekStart) => void; pattern: Pattern; onpattern: (p: Pattern) => void;
    onlook: (patch: Partial<Look>, said: string) => void; onplan: (plan: Chapter) => boolean; only: boolean; onremove: () => void; onexport: () => void; onswitch: () => void;
  } = $props();

  const THEMES: [string, string, boolean?][] = [["marcus-dark", "Code at Night"], ["rose-evening", "Dark Chocolate"], ["neon-night", "Neon Night"], ["pastel-paper", "Pastel Journal"], ["universe", "Universe"], ["marcus-bright", "Whiteboard"], ["create", "Create your own theme (coming soon)", true]];
  const PALETTES = [["solar-dark", "Solarized dark"], ["night", "Night"], ["crayola-dark", "Crayola dark"], ["crayola-light", "Crayola light"], ["paper", "Paper"], ["solar-light", "Solarized light"], ["pastel", "Pastel"], ["rose", "Chocolate"], ["neon", "Neon"], ["universe", "Universe"]];
  const PATTERNS = [["grid", "Grid, a quarter hour"], ["hours", "Grid, an hour"], ["dots", "Dots"], ["ruled", "Ruled lines"], ["none", "No pattern"]];
  const TYPES = [["sans", "A quiet sans (Segoe UI)"], ["plex", "IBM Plex Sans"], ["atkinson", "Atkinson Hyperlegible"], ["mixed", "Klee One + a quiet sans"], ["hand", "Klee One everywhere"], ["marker", "Shantell Sans (a marker)"]];
  // A sun or a moon before each theme: light or dark, at a glance (text, not emoji: \uFE0E).
  const shade = (v: string) => (LIGHT.includes(LOOKS[v as ThemeName].palette) ? "\u2600\uFE0E" : "\u263E\uFE0E");
  // Back to the theme as it comes: its settings, without naming the theme (that would bring the changes back).
  function reset() {
    const { theme, ...as } = LOOKS[look.theme];
    onlook(as, `${name(THEMES as string[][], theme)}, as it comes`);
  }
  const name = (list: string[][], v: string) => list.find(([k]) => k === v)?.[1] ?? v;
  const value = (e: Event) => (e.currentTarget as HTMLSelectElement | HTMLInputElement).value;
  // A refused change puts the input back to the plan as it is (the plan didn't change, so nothing else would).
  function setPlan(e: Event, key: keyof Chapter, v: string | number) {
    if (plan && !onplan({ ...plan, [key]: v })) (e.currentTarget as HTMLInputElement).value = String(plan[key]);
  }
</script>

<div class="menu" role="dialog" aria-label="Settings">
  <label>Theme
    <select aria-label="Theme" value={look.theme} onchange={(e) => onlook({ theme: value(e) as Look["theme"] }, `Theme: ${name(THEMES as string[][], value(e))}`)}>
      {#each THEMES as [v, t, off]}<option value={v} disabled={off}>{off ? "" : `${shade(v)} `}{t}{mine.includes(v as ThemeName) || (v === look.theme && isChanged(look)) ? " (changed)" : ""}</option>{/each}
    </select></label>
  {#if isChanged(look)}<div class="core"><span></span><button type="button" onclick={reset}>Reset {name(THEMES as string[][], look.theme)}</button></div>{/if}
  <label>Color palette
    <select aria-label="Color palette" value={look.palette} onchange={(e) => onlook({ palette: value(e) as Look["palette"] }, `Color palette: ${name(PALETTES, value(e))}`)}>
      {#each PALETTES as [v, t]}<option value={v}>{t}</option>{/each}
    </select></label>
  <label>Pattern
    <select aria-label="Pattern" value={look.pattern} onchange={(e) => onlook({ pattern: value(e) as Look["pattern"] }, `Pattern: ${name(PATTERNS, value(e))}`)}>
      {#each PATTERNS as [v, t]}<option value={v}>{t}</option>{/each}
    </select></label>
  <label>Strength
    <input type="range" aria-label="Pattern strength" min="1" max="20" value={look.strength} onchange={(e) => onlook({ strength: +value(e) }, `Pattern strength: ${value(e)}%`)} />
    <output>{look.strength}%</output></label>
  <label>Calendar tint
    <select aria-label="Calendar tint" value={look.tint ? "on" : "off"} onchange={(e) => onlook({ tint: value(e) === "on" }, `Calendar tint: ${value(e)}`)}>
      <option value="off">Off</option><option value="on">On: a faint shade under the days</option>
    </select></label>
  <label>Type
    <select aria-label="Type" value={look.type} onchange={(e) => onlook({ type: value(e) as Look["type"] }, `Type: ${name(TYPES, value(e))}`)}>
      {#each TYPES as [v, t]}<option value={v}>{t}</option>{/each}
    </select></label>
  <label>Text size
    <input type="range" aria-label="Text size" min="50" max="130" step="5" value={look.text} onchange={(e) => onlook({ text: +value(e) }, `Text size: ${value(e)}%`)} />
    <output>{look.text}%</output></label>
  <label>Headings
    <input type="range" aria-label="Headings" min="50" max="150" step="5" value={look.headings} onchange={(e) => onlook({ headings: +value(e) }, `Headings: ${value(e)}%`)} />
    <output>{look.headings}%</output></label>
  <label>In cards
    <select aria-label="In cards" value={look.cards} onchange={(e) => onlook({ cards: value(e) as Look["cards"] }, value(e) === "hours" ? "Cards show their hours" : "Cards show names only")}>
      <option value="hours">Name and hours</option><option value="names">Name only</option>
    </select></label>
  <label>Shadows
    <select aria-label="Shadows" value={look.shadows ? "on" : "off"} onchange={(e) => onlook({ shadows: value(e) === "on" }, `Shadows: ${value(e)}`)}>
      <option value="off">Off</option><option value="on">On: top bar, sides, almanac</option>
    </select></label>

  <label>Weeks begin
    <select aria-label="Weeks begin on" value={String(weekStart)} onchange={(e) => onweekstart(value(e) === "auto" ? "auto" : (Number(value(e)) as WeekStart))}>
      <option value="auto">Like this computer's</option><option value="1">On Monday</option><option value="0">On Sunday</option><option value="6">On Saturday</option>
    </select></label>
  <label>Window
    <select aria-label="Window" value={isFull() ? "full" : "window"} onchange={(e) => setFull(value(e) === "full")}>
      <option value="window">In a window</option><option value="full">Full screen (F11)</option>
    </select></label>
  <label>Zoom
    <select aria-label="What the zoom sizes" value={zoom.all ? "all" : "timeline"} onchange={(e) => { setZoomAll(value(e) === "all"); say(value(e) === "all" ? "Zoom sizes everything at once" : "Zoom sizes the timeline only"); }}>
      <option value="timeline">The timeline only</option><option value="all">Everything at once</option>
    </select></label>

  {#if plan}
  <h2>This chapter</h2>
  <label>Name <input class="text" aria-label="Chapter's name" value={plan.name} onchange={(e) => setPlan(e, "name", value(e))} /></label>
  <label>From <input type="date" aria-label="First day" value={plan.first} onchange={(e) => setPlan(e, "first", value(e))} /></label>
  <label>To <input type="date" aria-label="Last day" value={plan.last} onchange={(e) => setPlan(e, "last", value(e))} /></label>
  <label>Wake <input type="number" aria-label="Wake at (hour)" min="0" max="23.5" step="0.5" value={plan.wake} onchange={(e) => setPlan(e, "wake", value(e) === "" ? NaN : +value(e))} /></label>
  <label>Bed <input type="number" aria-label="Bed at (hour)" min="0.5" max="24" step="0.5" value={plan.bed} onchange={(e) => setPlan(e, "bed", value(e) === "" ? NaN : +value(e))} /></label>
  <label>Eating <input type="number" aria-label="Hours a day for eating" min="0" max="8" step="0.25" value={plan.eating} onchange={(e) => setPlan(e, "eating", value(e) === "" ? NaN : +value(e))} /><output>h a day</output></label>
  <div class="core"><span></span><button type="button" disabled={only} title={only ? "The only chapter stays" : "Its cards stay on their days"} onclick={onremove}>Remove chapter</button></div>
  {/if}

  <h2>Next chapters</h2>
  <label>They come
    <select aria-label="How the next chapters come" value={pattern.mode} onchange={(e) => onpattern({ ...pattern, mode: value(e) as Pattern["mode"] })}>
      <option value="hand">By hand</option><option value="suggest">Suggested on the map</option><option value="make">Made for me</option>
    </select></label>
  {#if pattern.mode !== "hand"}<label>Length
    <select aria-label="How long they are" value={pattern.length} onchange={(e) => onpattern({ ...pattern, length: value(e) as Pattern["length"] })}>
      {#each LENGTHS as [v, t]}<option value={v}>{t}</option>{/each}
    </select></label>{/if}

  <h2>{demo ? "The demo" : "Your file"}</h2>
  <div class="core"><span>{demo ? "Nothing is kept" : coreName}</span>{#if !demo}<button type="button" onclick={onexport}>Export…</button>{/if}<button type="button" onclick={onswitch}>{demo ? "Leave the demo" : "Title screen"}</button></div>
  <div class="version"><Updates /></div>
</div>

<style>
  .menu{position:absolute; right:0; top:calc(100% + 8px); z-index:40; width:calc(var(--u) * 31); max-height:calc(100vh - var(--u) * 7); overflow-y:auto; background:var(--surface); border:1px solid var(--line2);
    box-shadow:0 16px 40px -18px rgba(0,0,0,.6); padding:calc(var(--u) * 2) calc(var(--u) * 3) calc(var(--u) * 2) calc(var(--u) * 2); display:grid; gap:var(--u); text-align:left}
  label{display:grid; grid-template-columns:calc(var(--u) * 9) minmax(0,1fr) auto; align-items:center; font-size:calc(var(--u) * 1.15 * var(--fs)); color:var(--soft); column-gap:var(--u)}
  select,input{background:var(--bg); border:1px solid var(--line2); padding:0 4px; color:var(--text); width:100%; min-width:0}
  select,input[type=date],input[type=number],.text{grid-column:2/4}
  label:has(output) input[type=number], label:has(output) input[type=range]{grid-column:2/3}
  input[type=range]{border:0; padding:0}
  output{color:var(--ink); min-width:calc(var(--u) * 3); text-align:right}
  h2{font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.3 * var(--fs) * var(--hs)); color:var(--ink); margin:var(--u) 0 0}
  .core{display:flex; gap:var(--u); align-items:center; font-size:calc(var(--u) * 1.15 * var(--fs))}
  .core span{flex:1; color:var(--ink); font-weight:600}
  .version{margin:var(--u) 0 0; font-size:calc(var(--u) * 1 * var(--fs)); color:var(--faint); text-align:right}
  .core button:disabled{opacity:.4; cursor:default}
  .core button{border:1px solid var(--line2); background:transparent; padding:0 var(--u); cursor:pointer; color:var(--text)}
</style>
