<script lang="ts">
  // The shell around every screen: the title screen until a core (or the demo) is open, then the page (the plan screen holds the
  // core's name, Export and the way back to the title in its Settings). F11 turns full screen on and off anywhere, and the
  // zoom (lib/zoom.svelte.ts) works anywhere: Ctrl or Cmd with the wheel, a touchpad's pinch, or plus, minus and 0. It
  // says its size on the status line, where each new size takes the place of the last.
  import { NAME } from "$lib/brand";
  import "../app.css";
  import { goto } from "$app/navigation";
  import Messages from "$lib/components/Messages.svelte";
  import TitleScreen from "$lib/components/title/TitleScreen.svelte";
  import { say as sayStatus, sayError } from "$lib/status.svelte";
  import { say } from "$lib/messages.svelte";
  import { updatedTo } from "$lib/updates";
  import { isFull, setFull } from "$lib/window";
  import { setZoom, stepZoom, zoomText } from "$lib/zoom.svelte";
  import { onMount } from "svelte";

  let { data, children } = $props();

  // A core opened or closed: every page loads again, from the home page (the address may point into the other core).
  const restart = () => goto("/", { invalidateAll: true });

  onMount(() => {
    if (data.outside) return;
    if (isFull()) setFull(true).catch(() => {});
    updatedTo().then((said) => said && say(said), () => {});
    // The wheel's listener can't be passive: it stops the page's own zoom. A notch is about 100; a pinch sends many small
    // steps, so they're added up until they make one.
    let turned = 0, pinched = 1;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      turned += e.deltaY;
      if (Math.abs(turned) < 40) return;
      zoomed(stepZoom(turned < 0 ? 1 : -1));
      turned = 0;
    };
    // Safari's pinch (a Mac's touchpad) comes as gestures, not the wheel.
    const gesture = (e: Event & { scale?: number }) => {
      e.preventDefault();
      const scale = e.scale ?? 1;
      if (e.type === "gesturestart") pinched = 1;
      else if (scale / pinched > 1.15 || scale / pinched < 0.87) { zoomed(stepZoom(scale > pinched ? 1 : -1)); pinched = scale; }
    };
    addEventListener("wheel", wheel, { passive: false });
    for (const t of ["gesturestart", "gesturechange"]) addEventListener(t, gesture as EventListener, { passive: false } as AddEventListenerOptions);
    return () => {
      removeEventListener("wheel", wheel);
      for (const t of ["gesturestart", "gesturechange"]) removeEventListener(t, gesture as EventListener);
    };
  });
  const zoomed = (z: number | null) => z !== null && sayStatus(zoomText(z));
  function keys(e: KeyboardEvent) {
    if (e.key === "F11" && !data.outside) { e.preventDefault(); full(); return; }
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (e.key === "=" || e.key === "+") { e.preventDefault(); zoomed(stepZoom(1)); }
    else if (e.key === "-" || e.key === "_") { e.preventDefault(); zoomed(stepZoom(-1)); }
    else if (e.key === "0") { e.preventDefault(); setZoom(1); sayStatus(zoomText(1)); }
  }
  const full = () => setFull(!isFull()).catch((e) => sayError(String(e)));
</script>

<svelte:head><title>{NAME}</title></svelte:head>

<svelte:window onkeydown={keys} />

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
