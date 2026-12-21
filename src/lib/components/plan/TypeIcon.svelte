<script lang="ts">
  // A TYPE'S ICON (lib/icons.ts), as tall as the text around it and in its colour. One it doesn't know is a star.
  import { ICONS } from "$lib/icons";

  let { icon }: { icon: string } = $props();
</script>

<svg viewBox="0 0 24 24" aria-hidden="true">{@html Object.hasOwn(ICONS, icon) ? ICONS[icon] : ICONS.star}</svg>

<style>
  svg{flex:none; width:1em; height:1em; fill:none; stroke:currentColor; stroke-width:2.2; stroke-linecap:round; stroke-linejoin:round}
</style>
