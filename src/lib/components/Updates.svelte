<script lang="ts">
  // THE VERSION, AND UPDATES ON REQUEST: "<name> <version>" and a Check for updates button. Nothing goes online until
  // it's clicked (lib/updates.ts). Found: the new version and Install and restart. Facts only: no nagging, no badge.
  import { getVersion } from "@tauri-apps/api/app";
  import { NAME } from "$lib/brand";
  import { findUpdate, installUpdate, type Update } from "$lib/updates";

  type State = { at: "idle" } | { at: "checking" } | { at: "newest" } | { at: "found"; update: Update } | { at: "installing"; done: number | null } | { at: "failed"; what: string };
  let version = $state(""), now = $state<State>({ at: "idle" });
  getVersion().then((v) => (version = v), () => {});

  async function look() {
    now = { at: "checking" };
    try {
      const update = await findUpdate();
      now = update ? { at: "found", update } : { at: "newest" };
    } catch {
      now = { at: "failed", what: "Couldn't check for updates: offline, or GitHub didn't answer." };
    }
  }
  async function install(update: Update) {
    now = { at: "installing", done: null };
    try {
      await installUpdate(update, (done) => (now = { at: "installing", done }));
    } catch (e) {
      now = { at: "failed", what: `The update didn't install: ${e instanceof Error ? e.message : e}` };
    }
  }
</script>

{#if version}
  <div class="updates" aria-live="polite">
    <span class="v">{NAME} {version}</span>
    {#if now.at === "idle"}<button type="button" onclick={look}>Check for updates</button>
    {:else if now.at === "checking"}<span>Checking…</span>
    {:else if now.at === "newest"}<span>This is the newest version.</span>
    {:else if now.at === "found"}{@const update = now.update}<span>{NAME} {update.version} is ready.</span><button type="button" onclick={() => install(update)}>Install and restart</button>
    {:else if now.at === "installing"}<span>{now.done === null ? "Downloading…" : `Downloading… ${Math.round(now.done * 100)}%`}</span>
    {:else}<span>{now.what}</span><button type="button" onclick={look}>Try again</button>
    {/if}
  </div>
{/if}

<style>
  .updates{display:flex; flex-wrap:wrap; justify-content:flex-end; align-items:center; gap:.3em .8em; color:var(--faint); font:inherit}
  .v{margin-right:auto}
  button{border:1px solid var(--line2); background:transparent; color:var(--text); padding:0 .7em; min-height:24px; cursor:pointer; font:inherit}
  button:hover{border-color:var(--soft)}
</style>
