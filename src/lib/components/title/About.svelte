<script lang="ts">
  // ABOUT, on the title screen: what it is, the promise about the person's data, the version, and the work of others that
  // comes along, each with its licence in full (their licences ask for that).
  import { NAME } from "$lib/brand";
  import atkinson from "@fontsource/atkinson-hyperlegible/LICENSE?raw";
  import plex from "@fontsource/ibm-plex-sans/LICENSE?raw";
  import klee from "@fontsource/klee-one/LICENSE?raw";
  import shantell from "@fontsource/shantell-sans/LICENSE?raw";
  import lobster from "@fontsource/lobster-two/LICENSE?raw";
  import { getVersion } from "@tauri-apps/api/app";
  import lucide from "$lib/icons-LICENSE.txt?raw";

  const CREDITS: [string, string, string][] = [
    ["Klee One", "by The Klee Project Authors", klee], ["IBM Plex Sans", "by IBM", plex], ["Atkinson Hyperlegible", "by the Braille Institute", atkinson],
    ["Shantell Sans", "by The Shantell Sans Project Authors", shantell], ["Lobster Two", "by Pablo Impallari", lobster], ["Lucide", "the icons", lucide]];
  let version = $state("");
  getVersion().then((v) => (version = v), () => {});
</script>

<p class="lead">See where your time goes.</p>
<p>Plan your days, see your year, and see where your time went.</p>
<p><b>Private.</b> Nothing leaves your computer: no account, no cloud, nothing sent anywhere.</p>
<p><b>Free and open source,</b> for everyone, under the GNU AGPL v3 or later.</p>
<p class="sign">Marcus</p>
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
  .sign{margin-top:calc(var(--t) * 1.4); font-family:var(--hand); font-weight:600; font-size:calc(var(--t) * 1.7); color:var(--ink)}
  .sign::before{content:"— "}
  .version{margin-top:calc(var(--t) * 2.2); color:var(--faint)}
</style>
