<script lang="ts">
  /** Start, or open a profile kept on this device or in a backup file. */
  import { onMount } from 'svelte';
  import { applyBackup, type Backup } from '../backup';
  import { listProfiles, newProfile, type Profile } from '../db';
  import { googleReady, signIn } from '../google';
  import ImportButton from '../ImportButton.svelte';
  import { message, open, openAccount } from '../session.svelte';
  import { skyGradient } from '../sky';

  let profiles = $state<Profile[]>([]);
  let problem = $state('');
  let busy = $state(false);

  onMount(() => { listProfiles().then((all) => (profiles = all)).catch((e: unknown) => (problem = message(e))); });

  /** Run a step, showing its error here. */
  async function attempt(step: () => Promise<void>) {
    busy = true;
    problem = '';
    try { await step(); } catch (error) { problem = message(error); }
    busy = false;
  }
  /** Start a profile from a backup file. */
  async function begin(backup: Backup) {
    const profile = newProfile('This device');
    applyBackup(profile, backup);
    await open(profile);
  }
  /** A decorative day, dawn to dawn. */
  const heights = Array.from({ length: 24 }, (_, i) => 45 * Math.sin((i / 24) * 2 * Math.PI));
</script>

<div class="panel mx-auto mt-6 max-w-md overflow-hidden md:mt-14">
  <div class="relative h-56" style="background: {skyGradient(heights)}" aria-hidden="true">
    {#each [['🥾', 10, 14, 90, '#a9dcc0'], ['🚗', 32, 26, 64, '#f7d794'], ['🪐', 54, 118, 70, '#f3bfa5'], ['🌌', 76, 128, 82, '#c9bcf5']] as [icon, left, top, height, tint]}
      <span class="ideal w-14" style="--tint: {tint}; left: {left}%; top: {top}px; height: {height}px"><span class="icon">{icon}</span></span>
    {/each}
  </div>
  <div class="space-y-5 p-7">
    <div class="space-y-2">
      <h1>The right time for everything you love</h1>
      <p class="text-muted">Tick your hobbies and chores. See when the weather and sky are ideal for each.</p>
    </div>
    {#if problem}<p class="error" role="alert">{problem}</p>{/if}
    <div class="space-y-3">
      {#if googleReady}<button type="button" class="btn w-full" disabled={busy} onclick={() => attempt(async () => openAccount(await signIn()))}>Sign in with Google</button>{/if}
      {#each profiles as p (p.id)}
        <button type="button" class="btn-quiet w-full" disabled={busy} onclick={() => attempt(() => open(p))}>{p.email ? `Continue as ${p.name}` : 'Continue on this device'}</button>
      {/each}
      {#if !profiles.some((p) => p.kind === 'device')}
        <button type="button" class="{googleReady ? 'btn-quiet' : 'btn'} w-full" disabled={busy} onclick={() => attempt(() => open(newProfile('This device')))}>{googleReady ? 'Use without signing in' : 'Get started'}</button>
        <ImportButton label="Import a backup" class="btn-quiet w-full" onread={begin} onproblem={(text) => (problem = text)} />
      {/if}
    </div>
  </div>
</div>
