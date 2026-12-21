<script lang="ts">
  // A LIST'S ORDER: a quiet dropdown beside its heading. The choice is kept in the core (project-order.ts).
  import { setOrder, type Order, type Orders } from "$lib/domain/project-order";
  import { tauriDb } from "$lib/tauri-db";

  let { orders, order, save }: { orders: Orders; order: Order; save: (work: () => Promise<unknown>, said: string) => Promise<void> } = $props();
  function pick(e: Event) {
    const [id, name] = orders.choices[(e.currentTarget as HTMLSelectElement).selectedIndex];
    save(() => setOrder(tauriDb, orders, id), `${orders.title}: ${name}`);
  }
</script>

<select aria-label="Order of {orders.title}" value={order} onchange={pick}>
  {#each orders.choices as [id, name]}<option value={id}>{name}</option>{/each}
</select>

<style>
  select{border:0; padding:0; background:var(--bg); color:var(--soft); font-size:calc(var(--u) * 1.1 * var(--fs)); text-align:right; cursor:pointer}
  select:hover{color:var(--ink)}
</style>
