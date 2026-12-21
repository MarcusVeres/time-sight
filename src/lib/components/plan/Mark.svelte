<script lang="ts">
  // A PROJECT'S MARK before its name: its type's icon, or a square without one, in its colour (--c). As wide either way,
  // so names stay aligned. The name says the rest, so it's hidden from screen readers.
  import TypeIcon from "./TypeIcon.svelte";

  let { icon }: { icon?: string | null } = $props();
</script>

<span class="mark" aria-hidden="true">{#if icon}<TypeIcon {icon} />{:else}<i></i>{/if}</span>

<style>
  .mark{position:relative; top:calc(var(--u) * -.15); display:inline-flex; align-items:center; width:calc(9px + var(--u)); height:calc(var(--u) * 1.4); vertical-align:middle; color:var(--c); font-size:calc(var(--u) * 1.3)}
  i{width:9px; height:9px; background:var(--c)}
</style>
