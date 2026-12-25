<script lang="ts">
  import { onMount } from 'svelte';
  import Dialog from './lib/Dialog.svelte';
  import type { Place } from './lib/engine/types';
  import { prepareGoogle } from './lib/google';
  import PlacePicker from './lib/PlacePicker.svelte';
  import { change, close, message, restore, session } from './lib/session.svelte';
  import Calendar from './lib/views/Calendar.svelte';
  import Welcome from './lib/views/Welcome.svelte';

  let route = $state(location.hash);
  let ready = $state(false);
  let moving = $state(false);
  const profile = $derived(session.profile);

  const settle = (place: Place) => { moving = false; change((p) => (p.place = place)); };

  onMount(() => {
    restore().catch((error: unknown) => (session.problem = `Storage problem: ${message(error)}`)).finally(() => (ready = true));
    prepareGoogle().catch(() => undefined);
    const follow = () => (route = location.hash);
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  });
</script>

<header class="mx-auto flex max-w-7xl items-center gap-2 px-4 pt-4 md:px-6">
  <a href="#/" class="mr-auto flex items-center gap-3" aria-label="DOWHEN, by ClarityPath">
    <img src="{import.meta.env.BASE_URL}icons/icon-192.png" alt="" class="size-11 rounded-xl" />
    <span class="leading-tight"><span class="block text-xl font-bold tracking-wide text-pine">DOWHEN</span><span class="block text-xs text-muted">by ClarityPath</span></span>
  </a>
  {#if profile}
    {#if profile.place}<button type="button" class="btn-quiet min-w-0! px-3!" aria-label="Change place, now {profile.place.name}" onclick={() => (moving = true)}>📍<span class="max-w-24 truncate md:max-w-48">{profile.place.name.split(',')[0]}</span></button>{/if}
    <button type="button" class="btn-quiet px-3!" onclick={() => close().catch((e: unknown) => (session.problem = message(e)))}>{profile.kind === 'google' ? 'Sign out' : 'Exit'}</button>
  {/if}
</header>

<main class="mx-auto max-w-7xl px-4 py-6 md:px-6">
  {#if session.problem}<p class="error mb-4" role="alert">{session.problem}</p>{/if}
  {#if ready && !profile}<Welcome />
  {:else if profile && !profile.place}
    <div class="panel mx-auto mt-6 max-w-md space-y-5 p-7 md:mt-14">
      <h1>Where are you?</h1>
      <p class="text-muted">The weather and the sky depend on it.</p>
      <PlacePicker onpick={settle} />
    </div>
  {:else if profile?.place}
    {#key `${profile.id}${profile.place.lat},${profile.place.lon}`}<Calendar {profile} place={profile.place} {route} />{/key}
  {/if}
</main>

<footer class="hint px-4 pb-6 text-center">Weather by <a class="underline" href="https://open-meteo.com/">Open-Meteo.com</a></footer>

{#if moving}<Dialog title="Change place" onclose={() => (moving = false)}><h1 class="mb-4">Change place</h1><PlacePicker onpick={settle} /></Dialog>{/if}
