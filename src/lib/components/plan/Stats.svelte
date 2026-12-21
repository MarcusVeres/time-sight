<script lang="ts">
  // STATS, the middle: three questions about a stretch of time, a chart each (domain/stats.ts). How much of my life: the
  // whole box is the waking hours lived so far, what was done a box inside it at its true size, the rest left blank. How
  // has it changed: a stacked bar per day, week or month. Did I do what I pencilled: hours done of hours placed, on days
  // gone by. With one thing picked (`names`: its projects), everything else fades, so it's still seen in proportion.
  // Facts only: no goals, scores or advice ("no pressure or bullshit").
  import type { Block } from "$lib/domain/blocks";
  import type { Chapter } from "$lib/domain/chapters";
  import type { Part } from "$lib/domain/insights";
  import type { Project } from "$lib/domain/projects";
  import { buckets, inside, kept, life, overTime, ticks, type Period } from "$lib/domain/stats";
  import { squarify } from "$lib/domain/treemap";
  import { dayText, hoursText, rangeText } from "$lib/time";
  import { tip } from "$lib/tooltip.svelte";

  let { period, history, projects, names, chapters, chapter, today, begins, u }: {
    period: Period; history: Block[]; projects: Project[]; names: Set<string> | null; chapters: Chapter[]; chapter: Chapter; today: string; begins: number; u: number;
  } = $props();

  let width = $state(900);
  const blocks = $derived(inside(history, period));
  const fades = (of: string[]) => !!names && !of.some((n) => names.has(n));
  const whole = (h: number) => (h < 100 ? Math.round(h * 10) / 10 : Math.round(h)).toLocaleString("en"); // hundreds need no decimals

  // ---- how much of my life ----
  const mine = $derived(life(period, blocks, projects, chapters, chapter));
  const H = 20; // units tall
  const side = $derived(mine.waking ? Math.min(1, Math.sqrt(mine.done / mine.waking)) : 0); // the same shape as the whole, so its area is the share
  const boxes = $derived(squarify(mine.parts.map((p) => ({ key: p, value: p.hours })), width * side, H * u * side));
  const share = (h: number) => { const s = mine.waking ? (h / mine.waking) * 100 : 0; return `${s < 10 ? Math.round(s * 10) / 10 : Math.round(s)}%`; };

  // ---- how has it changed ----
  const time = $derived(buckets(period, begins));
  const bars = $derived(overTime(time.list, time.unit, blocks, projects, begins));
  const totals = $derived(bars.map((b) => b.reduce((a, p) => a + p.hours, 0)));
  const lines = $derived(ticks(totals.reduce((a, b) => Math.max(a, b), 0)));
  const top = $derived(lines[lines.length - 1]);
  const every = $derived(Math.max(1, Math.ceil((time.list.length * 4.6 * u) / Math.max(1, width - 5 * u)))); // which labels there's room for

  // ---- did I do what I pencilled ----
  const rows = $derived(kept(blocks, projects, today));
  const most = $derived(rows[0]?.all ?? 1);

  const of = (p: Part) => (p.of.length > 1 || p.of[0].name !== p.name ? p.of.map((x) => `${x.name}, ${hoursText(x.hours)}`) : []);
  const names4 = (p: Part) => p.of.map((x) => x.name);
</script>

<!-- It scrolls: focusable, so the keyboard can scroll it too. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="stats" tabindex="0" role="region" aria-label="Stats">
  <section aria-label="How much of my life?">
    <h2>How much of my life?</h2>
    <p>{mine.waking ? `${whole(mine.done)} of ${whole(mine.waking)} waking hours, ${period.from === period.until ? dayText(period.from) : rangeText(period.from, period.until)}` : "it begins with the first day"}</p>
    <div class="life" bind:clientWidth={width} style:height="{H * u}px">
      {#each boxes as b (b.key.key)}
        <div class="box" class:fade={fades(names4(b.key))} style:--c="var(--c{b.key.color})" style:left="{b.x}px" style:top="{b.y}px" style:width="{b.w}px" style:height="{b.h}px" data-part={b.key.name}
          use:tip={() => ({ title: b.key.name, color: `var(--c${b.key.color})`, lines: [`${hoursText(b.value)} done, ${share(b.value)} of your waking hours`, ...of(b.key)] })}>
          {#if b.w > 5 * u && b.h > 3.6 * u}<b>{b.key.name}</b><span>{whole(b.value)} h{b.w > 9 * u ? `, ${share(b.value)}` : ""}</span>{/if}
        </div>
      {/each}
      {#if mine.waking > mine.done}<span class="rest">everything else, {whole(mine.waking - mine.done)} h</span>{/if}
    </div>
  </section>

  <section aria-label="How has it changed?">
    <h2>How has it changed?</h2>
    <p>hours each {time.unit}; solid is done, outlined is pencilled</p>
    <div class="time" style:--n={time.list.length}>
      <div class="axis">{#each lines as h}<span style:bottom="{(h / top) * 100}%">{h} h</span>{/each}</div>
      <div class="plot">
        {#each lines as h}<i style:bottom="{(h / top) * 100}%"></i>{/each}
        <div class="bars">
          {#each time.list as b, i (b.key)}
            <div class="col" role="img" aria-label="{b.title}: {hoursText(totals[i])}">
              {#each bars[i] as p (`${p.key}:${p.done}`)}
                <div class="part" class:done={p.done} class:fade={fades(names4(p))} style:--c="var(--c{p.color})" style:height="calc({(p.hours / top) * 100}% - 2px)"
                  use:tip={() => ({ title: p.name, color: `var(--c${p.color})`, lines: [`${b.title}: ${hoursText(p.hours)} ${p.done ? "done" : "pencilled"}`, ...of(p)] })}></div>
              {/each}
            </div>
          {/each}
        </div>
      </div>
      <div></div>
      <div class="labels" aria-hidden="true">{#each time.list as b, i (b.key)}<span>{i % every === 0 ? b.label : ""}</span>{/each}</div>
    </div>
  </section>

  <section aria-label="Did I do what I pencilled?">
    <h2>Did I do what I pencilled?</h2>
    <p>days gone by; solid is done, outlined stayed pencilled</p>
    {#each rows as r (r.key)}
      <div class="kept" class:fade={fades(r.of)} style:--c="var(--c{r.color})">
        <span class="who">{r.name}</span>
        <div class="line"><div class="all" style:width="{(r.all / most) * 100}%"></div>{#if r.done}<div class="did" style:width="{(r.done / most) * 100}%"></div>{/if}</div>
        <span class="h"><b>{hoursText(r.done).replace(" h", "")}</b> of {hoursText(r.all)}</span>
      </div>
    {:else}
      <p class="none">No days gone by yet.</p>
    {/each}
  </section>
</div>

<style>
  .stats{height:100%; overflow-y:auto; scrollbar-width:thin; scrollbar-color:var(--line2) transparent; padding:var(--u) calc(var(--u) * 1.5) calc(var(--u) * 2) 0}
  section{margin-bottom:calc(var(--u) * 3)}
  h2{margin:0; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.6 * var(--fs) * var(--hs)); line-height:calc(var(--u) * 2.2); color:var(--ink)}
  p{margin:0 0 calc(var(--u) * .8); font-size:calc(var(--u) * 1.1 * var(--fs)); line-height:calc(var(--u) * 1.8); color:var(--faint)}
  .fade{opacity:.22}
  .life{position:relative; background:var(--tile); overflow:hidden}
  .box{position:absolute; overflow:hidden; border:1px solid var(--bg); background:color-mix(in srgb, var(--c) var(--box), var(--bg)); padding:calc(var(--u) * .4) calc(var(--u) * .7); color:var(--ink); font-size:calc(var(--u) * 1.1 * var(--fs)); line-height:calc(var(--u) * 1.5)}
  .box:hover,.part:hover{filter:var(--hover)}
  .box b{display:block; font-family:var(--hand); font-weight:600; font-size:calc(var(--u) * 1.25 * var(--fs)); overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  .box span{white-space:nowrap}
  .rest{position:absolute; right:var(--u); bottom:calc(var(--u) * .6); font-size:calc(var(--u) * 1.1 * var(--fs)); line-height:calc(var(--u) * 1.5); color:var(--faint)}
  .time{display:grid; grid-template-columns:calc(var(--u) * 5) minmax(0,1fr); padding-top:calc(var(--u) * .6)}
  .axis{position:relative; height:calc(var(--u) * 16)}
  .axis span{position:absolute; left:0; transform:translateY(50%); font-size:calc(var(--u) * .95 * var(--fs)); line-height:1; color:var(--faint)}
  .plot{position:relative; height:calc(var(--u) * 16)}
  .plot i{position:absolute; left:0; right:0; height:1px; background:color-mix(in srgb, var(--sleep-line) 30%, transparent)}
  .bars,.labels{display:grid; grid-template-columns:repeat(var(--n), minmax(0,1fr))}
  .bars{position:absolute; inset:0}
  .col{display:flex; flex-direction:column-reverse; min-width:0; width:min(72%, calc(var(--u) * 6)); justify-self:center; height:100%}
  .part{flex:none; box-sizing:border-box; border:1.5px solid var(--c); background:color-mix(in srgb, var(--c) 18%, transparent); margin-top:2px}
  .part.done{background:var(--c)}
  .labels{font-size:calc(var(--u) * .95 * var(--fs)); line-height:calc(var(--u) * 2); color:var(--faint); text-align:center; white-space:nowrap}
  .labels span{min-width:0; display:flex; justify-content:center}
  .kept{display:grid; grid-template-columns:calc(var(--u) * 14) minmax(0,1fr) calc(var(--u) * 10); column-gap:var(--u); align-items:center; min-height:calc(var(--u) * 2.4)}
  .who{font-family:var(--hand); font-weight:600; color:var(--ink); overflow:hidden; text-overflow:ellipsis; white-space:nowrap}
  .line{position:relative; height:calc(var(--u) * .9)}
  .all,.did{position:absolute; left:0; top:0; bottom:0}
  .all{border:1.5px solid var(--c); background:color-mix(in srgb, var(--c) 18%, transparent)}
  .did{background:var(--c)}
  .h{text-align:right; color:var(--soft); font-size:calc(var(--u) * 1.15 * var(--fs)); white-space:nowrap}
  .h b{color:var(--ink); font-weight:600}
  .none{color:var(--faint)}
</style>
