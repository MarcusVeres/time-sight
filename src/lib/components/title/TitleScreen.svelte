<script lang="ts">
  // THE TITLE SCREEN, like a game's (Marcus, 2026-12-21): Demo, New, Load; Settings, About, Quit; and first of all, once
  // there's something to go on with, Continue. Light and dark in the corner, one click, so it's comfortable from the start
  // (a core made or a demo opened here begins with that look). Shown while nothing is open. The arrow keys walk the menu;
  // Escape comes back to it. Its text is 13.5 px (as on a 1920x1080 screen in full), zoomed only when the zoom sizes everything. The words are for someone who has never seen the app: no "core" and no "vault".
  import { NAME } from "$lib/brand";
  import { onMount } from "svelte";
  import logo from "../../../../src-tauri/app-icon.svg?url";
  import { openCore, openDemo, recentCores, type CoreRef } from "$lib/cores";
  import { setLook, THEMES } from "$lib/look";
  import { QUOTES, quoteOfTheDay } from "$lib/quotes";
  import { tauriDb } from "$lib/tauri-db";
  import { isoDate } from "$lib/time";
  import { zoom } from "$lib/zoom.svelte";
  import { quit, setShade, shade, showShade, themeOf, type Shade } from "$lib/window";
  import About from "./About.svelte";
  import LoadGame from "./Load.svelte";
  import NewGame from "./New.svelte";
  import TitleSettings from "./TitleSettings.svelte";

  let { error = "", onopened }: { error?: string; onopened: () => Promise<void> } = $props();

  type Place = "menu" | "new" | "load" | "settings" | "about";
  let at = $state<Place>("menu");
  let look = $state<Shade>(shade());
  let busy = $state("");
  let problem = $state("");
  let last = $state<CoreRef | undefined>(recentCores()[0]);
  let menu = $state<HTMLElement>();
  const quote = QUOTES[quoteOfTheDay()];

  onMount(() => showShade(look));
  function pickShade(s: Shade) { look = s; setShade(s); }

  /** Does it, then shows what's open; whatever goes wrong is said on the screen. */
  async function run(what: string, task: () => Promise<unknown>) {
    busy = what;
    problem = "";
    try {
      await task();
      await onopened();
    } catch (e) {
      problem = String(e instanceof Error ? e.message : e);
    } finally {
      busy = "";
    }
  }
  /** A new core, or the demo, looks like this screen does. */
  const dress = () => setLook(tauriDb, THEMES[themeOf(look)]);
  const demo = () => run("Setting up the demo…", async () => { await openDemo(isoDate(new Date())); await dress(); });

  const items = $derived<{ name: string; about: string; go: () => void; gap?: boolean }[]>([
    ...(last ? [{ name: "Continue", about: last.name, go: () => { const c = last!; run(`Opening ${c.name}…`, () => openCore(c.folder)); } }] : []),
    { name: "Demo", about: "Poke around in a made-up life", go: demo },
    { name: "New", about: "Start your own", go: () => (at = "new") },
    { name: "Load", about: "Open one you have", go: () => (at = "load") },
    { name: "Settings", about: "", go: () => (at = "settings"), gap: true },
    { name: "About", about: "", go: () => (at = "about") },
    { name: "Quit", about: "", go: () => { quit().catch((e) => (problem = String(e))); } },
  ]);

  function back() { at = "menu"; problem = ""; last = recentCores()[0]; }
  function key(e: KeyboardEvent) {
    if (e.key === "Escape" && at !== "menu" && !busy) { back(); return; }
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (at !== "menu" || !by || !menu) return;
    e.preventDefault();
    const all = [...menu.querySelectorAll("button")], here = all.indexOf(document.activeElement as HTMLButtonElement);
    all[here < 0 ? (by > 0 ? 0 : all.length - 1) : (here + by + all.length) % all.length].focus();
  }
</script>

<svelte:window onkeydown={key} />

<main class="title paper" style:--t="{13.5 * (zoom.all ? zoom.at : 1)}px">
  <div class="shades" role="group" aria-label="Light or dark">
    <button type="button" aria-pressed={look === "light"} aria-label="Light" title="Light" onclick={() => pickShade("light")}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" /></svg></button>
    <button type="button" aria-pressed={look === "dark"} aria-label="Dark" title="Dark" onclick={() => pickShade("dark")}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" /></svg></button>
  </div>

  <div class="middle">
    <header>
      <img src={logo} alt="" />
      <div><h1>{NAME}</h1><p>Let me pencil you in.</p></div>
    </header>

    {#if busy}
      <p class="busy" role="status">{busy}</p>
    {:else if at === "menu"}
      <nav bind:this={menu} aria-label="Menu">
        {#each items as i (i.name)}
          <button type="button" class:gap={i.gap} onclick={i.go}><b>{i.name}</b>{#if i.about}<span>{i.about}</span>{/if}</button>
        {/each}
      </nav>
    {:else}
      <section>
        <button type="button" class="back" onclick={back}>‹ Back</button>
        {#if at === "new"}<NewGame {run} {dress} />
        {:else if at === "load"}<LoadGame {run} {onopened} />
        {:else if at === "settings"}<TitleSettings {look} onlook={pickShade} />
        {:else}<About />{/if}
      </section>
    {/if}
    {#if problem || error}<p class="problem" role="alert">{problem || error}</p>{/if}
  </div>

  <footer><q>{quote.text}</q> <cite>{quote.source}</cite></footer>
</main>

<style>
  .title{min-height:100vh; display:grid; grid-template-rows:1fr auto; justify-items:center; color:var(--text); font-family:var(--ui); font-size:calc(var(--t) * 1.25); line-height:1.5}
  /* from the top, not centred: the name stays put from page to page */
  .middle{align-self:start; width:min(calc(var(--t) * 46), calc(100vw - 48px)); padding:min(calc(var(--t) * 17), 20vh) 0 calc(var(--t) * 2)}
  header{display:flex; align-items:center; gap:calc(var(--t) * 2.2); margin-bottom:calc(var(--t) * 4)}
  header img{width:calc(var(--t) * 9.5); height:calc(var(--t) * 9.5)}
  h1{margin:0; font-family:var(--title, var(--hand)); font-weight:600; font-size:calc(var(--t) * 5.4); line-height:1.05; letter-spacing:-.02em; color:var(--ink)}
  header p{margin:calc(var(--t) * .5) 0 0; font-family:var(--hand); font-size:calc(var(--t) * 1.7); color:var(--soft)}
  nav{display:flex; flex-direction:column; align-items:stretch; padding-left:calc(var(--t) * 11.7)}
  nav button{display:grid; grid-template-columns:calc(var(--t) * 11.5) minmax(0,1fr); align-items:baseline; border:0; border-left:3px solid transparent; background:none; margin-left:calc(var(--t) * -1.2); padding:calc(var(--t) * .55) calc(var(--t) * 1.2); cursor:pointer; text-align:left}
  nav b{font-family:var(--hand); font-weight:600; font-size:calc(var(--t) * 2.1); line-height:1.3; color:var(--ink)}
  nav span{color:var(--soft); overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  nav button:hover,nav button:focus-visible{background:color-mix(in srgb, var(--ink) 7%, transparent); border-left-color:var(--ink); outline:none}
  .gap{margin-top:calc(var(--t) * 2)}
  .gap b,.gap ~ button b{font-size:calc(var(--t) * 1.5); color:var(--soft)}
  .gap:hover b,.gap ~ button:hover b,.gap:focus-visible b,.gap ~ button:focus-visible b{color:var(--ink)}
  section{padding-left:calc(var(--t) * 11.7)}
  .back{border:0; background:none; padding:0; min-height:24px; margin-bottom:calc(var(--t) * 1.2); cursor:pointer; color:var(--soft)}
  .back:hover{color:var(--ink)}
  .busy{padding-left:calc(var(--t) * 11.7); font-size:calc(var(--t) * 1.6); color:var(--soft)}
  .problem{padding-left:calc(var(--t) * 11.7); color:var(--danger)}
  .shades{position:absolute; top:calc(var(--t) * 2); right:calc(var(--t) * 2); display:flex; border:1px solid var(--line2)}
  .shades button{width:calc(var(--t) * 3.2); height:calc(var(--t) * 3.2); min-width:28px; min-height:28px; display:grid; place-items:center; border:0; background:none; padding:0; cursor:pointer; color:var(--soft)}
  .shades button:hover{color:var(--ink)}
  .shades button[aria-pressed="true"]{background:color-mix(in srgb, var(--ink) 11%, transparent); color:var(--ink)}
  .shades svg{width:55%; height:55%; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round}
  footer{padding:0 24px calc(var(--t) * 2.5); text-align:center; color:var(--soft)}
  q{font-family:var(--hand); font-weight:600; color:var(--text)}
  cite{font-style:normal; color:var(--faint); margin-left:calc(var(--t) * .8); font-size:calc(var(--t) * 1.1)}
  @media (max-width: 760px){ nav,section,.busy,.problem{padding-left:calc(var(--t) * 1.2)} }
</style>
