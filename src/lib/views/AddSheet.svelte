<script lang="ts">
  /** From a chosen hour to an event in the person's own calendar. */
  import { CALENDARS, calendarName, eventLink, type CalendarId, type NewEvent } from '../calendars';
  import type { Choice } from '../day';
  import Dialog from '../Dialog.svelte';
  import { clock, dayLabel, localTime } from '../engine/time';
  import type { Place } from '../engine/types';
  import { addEvent, type Account } from '../google';
  import { change, message } from '../session.svelte';

  interface Props { choice: Choice; place: Place; timeZone: string; account: Account | null; calendar: CalendarId | null; onadded: () => void; onclose: () => void }
  const { choice, place, timeZone, account, calendar, onadded, onclose }: Props = $props();

  let saving = $state(false);
  let problem = $state('');
  let link = $state('');
  let choosing = $state(false);

  const activity = $derived(choice.window.activity);
  const event = $derived<NewEvent>({
    title: `${activity.icon} ${activity.name}`,
    description: 'Planned with DOWHEN: conditions were forecast to be ideal.',
    location: place.name === 'My location' ? `${place.lat}, ${place.lon}` : place.name,
    start: choice.start, end: choice.end, timeZone, activityId: activity.id,
  });

  /** Remember the calendar and close; the link itself opens the page. */
  function leave(id: CalendarId) {
    change((p) => { p.calendar = id; });
    onclose();
  }

  /** Add straight to the signed-in Google account. */
  async function add() {
    if (!account) return;
    saving = true;
    problem = '';
    try { link = await addEvent(account, event); onadded(); } catch (error) { problem = message(error); }
    saving = false;
  }
</script>

<Dialog title="Plan {activity.name}" {onclose}>
  <div class="space-y-5 text-center">
    <span class="mx-auto grid size-20 place-items-center rounded-3xl text-4xl" style="background: {activity.color}" aria-hidden="true">{activity.icon}</span>
    <div>
      <h1>{activity.name}</h1>
      <p class="mt-1 text-lg text-muted">{dayLabel(localTime(choice.start, timeZone).date)}, {clock(choice.start, timeZone)} to {clock(choice.end, timeZone)}</p>
    </div>
    {#if problem}<p class="error" role="alert">{problem}</p>{/if}
    {#if link}
      <p class="font-medium text-pine" role="status">✓ It's in your calendar</p>
      <a class="btn-quiet w-full" href={link} target="_blank" rel="noopener">Open event</a>
    {:else if account}
      <button type="button" class="btn w-full" disabled={saving} onclick={add}>{saving ? 'Adding…' : 'Add to Google Calendar'}</button>
    {:else if calendar && !choosing}
      <div>
        <a class="btn w-full" href={eventLink(calendar, event)} target="_blank" rel="noopener" onclick={() => leave(calendar)}>Add to {calendarName(calendar)}</a>
        <button type="button" class="link mt-2" onclick={() => (choosing = true)}>Use another calendar</button>
      </div>
    {:else}
      <div class="space-y-3">
        <h2>Which calendar do you use?</h2>
        {#each CALENDARS as id (id)}
          <a class="btn-quiet w-full" href={eventLink(id, event)} target="_blank" rel="noopener" onclick={() => leave(id)}>{calendarName(id)}</a>
        {/each}
        <p class="hint">It opens with everything filled in. Press Save there.</p>
      </div>
    {/if}
  </div>
</Dialog>
