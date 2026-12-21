<script lang="ts">
  // ABOUT, on the title screen: what it is, the promise about the person's data, the version, and the work of others that
  // comes along, each with its licence in full (their licences ask for that).
  import { NAME } from "$lib/brand";
  import atkinson from "@fontsource/atkinson-hyperlegible/LICENSE?raw";
  import plex from "@fontsource/ibm-plex-sans/LICENSE?raw";
  import klee from "@fontsource/klee-one/LICENSE?raw";
  import { getVersion } from "@tauri-apps/api/app";
  import lucide from "$lib/icons-LICENSE.txt?raw";

  const CREDITS: [string, string, string][] = [
    ["Klee One", "by The Klee Project Authors", klee], ["IBM Plex Sans", "by IBM", plex], ["Atkinson Hyperlegible", "by the Braille Institute", atkinson], ["Lucide", "the icons", lucide]];
  let version = $state("");
  getVersion().then((v) => (version = v), () => {});
</script>

<p class="lead">See where your time goes, and decide where it goes next.</p>
<p>Pencil in what you'd like to do. Tick off what you did. {NAME} shows you what your days were made of: no scores, no streaks,
  no pressure.</p>
<p><b>Yours alone.</b> Everything stays on this computer. Nothing is sent anywhere, and there's no account.</p>
<p><b>Free, and open source.</b> For everyone, under the GNU AGPL, version 3 or later.</p>
<h2>With thanks to</h2>
{#each CREDITS as [name, by, text]}
  <details><summary>{name}<span>{by}</span></summary><pre>{text}</pre></details>
{/each}
{#if version}<p class="version">{NAME} {version}</p>{/if}

<style>
  p{margin:0 0 calc(var(--t) * 1.2); max-width:calc(var(--t) * 34); color:var(--text)}
  .lead{font-family:var(--hand); font-weight:600; font-size:calc(var(--t) * 1.7); color:var(--ink)}
  b{color:var(--ink); font-weight:600}
  h2{margin:calc(var(--t) * 2.2) 0 calc(var(--t) * .5); font-family:var(--hand); font-weight:600; font-size:calc(var(--t) * 1.4); color:var(--ink)}
  summary{cursor:pointer; padding:calc(var(--t) * .25) 0; color:var(--ink)}
  summary span{margin-left:calc(var(--t) * .8); color:var(--faint)}
  pre{max-height:24vh; overflow:auto; margin:calc(var(--t) * .4) 0 calc(var(--t) * 1); padding:calc(var(--t) * 1); background:var(--surface); border:1px solid var(--line2); white-space:pre-wrap; font-size:calc(var(--t) * 1); line-height:1.45; color:var(--soft)}
  .version{margin-top:calc(var(--t) * 2.2); color:var(--faint)}
</style>
