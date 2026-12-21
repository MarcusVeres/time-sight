<script lang="ts">
  // THE FIRST THING A NEW PERSON DOES: draw their first chapter on the months around today (domain/guide.ts), see it
  // pulse, and click it to go in; it grows into the calendar (the page's enterFirst). A pencil shows the pull, over and
  // over, until they press. Nothing else is on the screen yet. Someone who'd rather not draw has one made for them.
  import type { Chapter } from "$lib/domain/chapters";
  import { firstDays, type Guide } from "$lib/domain/guide";
  import { addDays, dayText, rangeText } from "$lib/time";
  import RoamYear from "./RoamYear.svelte";
  import StatusLine from "./StatusLine.svelte";
  import Tooltip from "./Tooltip.svelte";

  let { name, guide, chapters, today, begins, ondraw, onredraw, onenter, onleave }: {
    name: string; guide: Guide; chapters: Chapter[]; today: string; begins: number;
    ondraw: (days: { first: string; last: string }) => void; onredraw: () => void; onenter: () => void; onleave: () => void;
  } = $props();

  const chapter = $derived(guide === "enter" ? chapters[0] : undefined);
  // Two months back, two ahead; the chapter's own month in the middle once it's drawn far off.
  const middle = $derived((chapter?.first ?? today).slice(0, 7) + "-15");
  const from = $derived(addDays(addDays(middle, -61), 0).slice(0, 7));
  let over = $state(false); // they pulled over days that are past

  function draw(first: string, last: string) {
    const days = firstDays(first, last, today);
    over = !days;
    if (days) ondraw(days);
  }
</script>

<main class="stage paper">
  <button type="button" class="leave" onclick={onleave}>‹ Title screen</button>
  <header aria-live="polite">
    {#if chapter}
      <h1>There it is: your first chapter.</h1>
      <p>Click it to go in.</p>
      <div class="or"><button type="button" onclick={onredraw}>Draw it again</button></div>
    {:else}
      <h1>Hello, {name}. Let's draw your first chapter.</h1>
      <p>{over ? "Those days are over. Start from today, or any day after it." : "Press on a day, pull to where it should end, and let go."}</p>
      <div class="or"><button type="button" onclick={() => ondraw(firstDays(today, today, today)!)}>Create one for me</button></div>
    {/if}
  </header>
  <div class="months">
    <RoamYear year={0} months={{ from, count: 5 }} {begins} {chapters} blocks={[]} projects={[]} {today} occasions={[]} draft={null} suggested={null} picked={null}
      coach={guide === "draw" ? { first: today, last: addDays(today, 6) } : null} past={guide === "draw"} pulse={chapter?.id ?? null}
      onday={(d) => (chapter ? (d >= chapter.first && d <= chapter.last && onenter()) : draw(d, d))} onenter={() => {}} onchapter={onenter} ondraw={(a, b) => { if (!chapter) draw(a, b); }} onkeep={() => {}} />
  </div>
  <footer>{#if chapter}<span class="sr">{chapter.name}, {rangeText(chapter.first, chapter.last)}</span>{:else}<span class="sr">Today is {dayText(today, { weekday: true })}</span>{/if}<StatusLine /></footer>
</main>
<Tooltip />

<style>
  .stage{position:relative; height:100vh; overflow:hidden; display:grid; grid-template-rows:auto minmax(0,1fr) auto; justify-items:center; padding:calc(var(--u) * 6) calc(var(--u) * 6) var(--u); color:var(--text); font-size:calc(var(--u) * 1.3 * var(--fs)); line-height:calc(var(--u) * 2)}
  .leave{position:absolute; left:calc(var(--u) * 3); top:calc(var(--u) * 2); border:0; background:none; min-height:24px; padding:0; cursor:pointer; color:var(--soft)}
  .leave:hover{color:var(--ink)}
  header{text-align:center}
  h1{margin:0; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 3.2 * var(--fs) * var(--hs)); line-height:1.25; letter-spacing:-.01em; color:var(--ink)}
  header p{margin:calc(var(--u) * .8) 0 0; font-family:var(--hand); font-size:calc(var(--u) * 1.7 * var(--fs)); line-height:1.4; color:var(--soft)}
  .or{margin:calc(var(--u) * 1.6) 0 calc(var(--u) * 1)}
  .or button{border:1px solid var(--line2); background:none; color:var(--ink); padding:calc(var(--u) * .4) calc(var(--u) * 1.6); min-height:28px; cursor:pointer}
  .or button:hover{border-color:var(--soft)}
  .months{width:min(100%, calc(var(--u) * 132)); min-height:0}
  footer{width:100%}
  .sr{position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); white-space:nowrap}
</style>
