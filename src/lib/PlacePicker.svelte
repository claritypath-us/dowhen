<script lang="ts">
  /** Use the device's position, or find a place by name. */
  import type { Place } from './engine/types';
  import { message } from './session.svelte';
  import { searchPlaces } from './weather';

  interface Props { onpick: (place: Place) => void }
  const { onpick }: Props = $props();

  let query = $state('');
  let results = $state<Place[] | null>(null);
  let problem = $state('');
  let busy = $state(false);

  async function search(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    problem = '';
    try { results = await searchPlaces(query.trim()); } catch (error) { problem = message(error); }
    busy = false;
  }

  /** Ask the browser where we are. */
  function locate() {
    busy = true;
    problem = '';
    navigator.geolocation.getCurrentPosition(
      // About 1 km is ample for the sky and weather, so nothing finer is kept.
      ({ coords }) => { busy = false; onpick({ name: 'My location', lat: Number(coords.latitude.toFixed(2)), lon: Number(coords.longitude.toFixed(2)) }); },
      () => { busy = false; problem = 'Your location is not available. Search for a town instead.'; },
      { timeout: 15_000, maximumAge: 600_000 },
    );
  }
</script>

<div class="space-y-4">
  <button type="button" class="btn w-full" disabled={busy} onclick={locate}>📍 Use my location</button>
  <form class="flex gap-2" onsubmit={search}>
    <input type="search" aria-label="Town or park" placeholder="Or type a town or park" bind:value={query} required minlength="2" />
    <button class="btn-quiet" disabled={busy}>Search</button>
  </form>
  {#if problem}<p class="error" role="alert">{problem}</p>{/if}
  {#if results}
    <ul aria-label="Places found">
      {#each results as place (`${place.lat},${place.lon}`)}
        <li><button type="button" class="min-h-11 w-full rounded-xl px-3 py-2 text-left hover:bg-mint" onclick={() => onpick(place)}>{place.name}</button></li>
      {:else}<li class="hint">No place found with that name.</li>{/each}
    </ul>
  {/if}
</div>
