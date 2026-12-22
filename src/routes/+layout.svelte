<script lang="ts">
  // The shell around every screen: the title screen until a core (or the demo) is open, then the page (the plan screen holds the
  // core's name, Export and the way back to the title in its Settings). F11 turns full screen on and off anywhere.
  import { NAME } from "$lib/brand";
  import "../app.css";
  import { goto } from "$app/navigation";
  import Messages from "$lib/components/Messages.svelte";
  import TitleScreen from "$lib/components/title/TitleScreen.svelte";
  import { sayError } from "$lib/status.svelte";
  import { say } from "$lib/messages.svelte";
  import { updatedTo } from "$lib/updates";
  import { isFull, setFull } from "$lib/window";
  import { onMount } from "svelte";

  let { data, children } = $props();

  // A core opened or closed: every page loads again, from the home page (the address may point into the other core).
  const restart = () => goto("/", { invalidateAll: true });

  onMount(() => {
    if (data.outside) return;
    if (isFull()) setFull(true).catch(() => {});
    updatedTo().then((said) => said && say(said), () => {});
  });
  const full = () => setFull(!isFull()).catch((e) => sayError(String(e)));
</script>

<svelte:head><title>{NAME}</title></svelte:head>

<svelte:window onkeydown={(e) => { if (e.key === "F11" && !data.outside) { e.preventDefault(); full(); } }} />

{#if data.ready}
  {@render children()}
{:else if data.outside}
  <main class="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
    <h1 class="text-5xl font-bold text-strong">{NAME}</h1>
    <p class="max-w-md">This is {NAME}'s page on its own, in a browser: the app around it, which opens your core, isn't running.
      Start the app with</p>
    <p class="card px-4 py-2 font-mono text-strong">npm run tauri dev</p>
  </main>
{:else}
  <TitleScreen error={data.error} onopened={restart} />
{/if}
<Messages />
