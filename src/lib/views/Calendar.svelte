<script lang="ts">
  /** The checklist beside the week, or one day of it. */
  import { onMount } from 'svelte';
  import Checklist from '../Checklist.svelte';
  import { config } from '../config';
  import type { Choice, DayPlan } from '../day';
  import type { Profile } from '../db';
  import Dialog from '../Dialog.svelte';
  import { blankActivity, groupsWith } from '../engine/catalog';
  import { findWindows, HOUR, layHours } from '../engine/score';
  import { addDays, dayLabel } from '../engine/time';
  import type { Activity, Forecast, Place } from '../engine/types';
  import { accountOf, message } from '../session.svelte';
  import { loadForecast } from '../weather';
  import AddSheet from './AddSheet.svelte';
  import ActivityEditor from './ActivityEditor.svelte';
  import Day from './Day.svelte';
  import Week from './Week.svelte';
  import YamlSheet from './YamlSheet.svelte';

  interface Props { profile: Profile; place: Place; route: string }
  const { profile, place, route }: Props = $props();
  const { day_starts_at: dayStart, ideal_from: idealFrom } = config.calendar;

  let now = $state(Date.now() / 1000);
  let forecast = $state.raw<Forecast | null>(null);
  let problem = $state('');
  let week = $state(0);
  let picking = $state(false);
  let editing = $state.raw<Activity | null>(null);
  let listing = $state(false);
  let choice = $state.raw<Choice | null>(null);
  let added = $state.raw<Choice[]>([]);

  $effect(() => {
    void now;
    loadForecast(place).then((f) => { forecast = f; problem = ''; }).catch((error: unknown) => (problem = `The forecast did not load. ${message(error)}`));
  });
  onMount(() => {
    const tick = () => { if (!document.hidden) now = Date.now() / 1000; };
    const timer = setInterval(tick, 5 * 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  });

  const hours = $derived(forecast ? layHours(place, forecast, dayStart) : []);
  const groups = $derived(groupsWith(profile.own));
  const picked = $derived(groups.flatMap((g) => g.activities).filter((a) => profile.picked.includes(a.id)));
  const windows = $derived.by(() => {
    const f = forecast;
    return f ? picked.flatMap((a) => findWindows(a, place, f, hours, dayStart, idealFrom, now)) : [];
  });
  const today = $derived(hours.find((h) => h.time + HOUR > now)?.day ?? '');

  /** When a draft would be ideal, for the editor's preview. */
  const preview = (a: Activity) => (forecast ? findWindows(a, place, forecast, hours, dayStart, idealFrom, now) : []);

  /** Everything needed to draw a date. */
  function plan(date: string): DayPlan {
    const own = hours.filter((h) => h.day === date);
    const start = own[0]?.time ?? 0;
    return {
      date, windows: windows.filter((w) => w.day === date), heights: own.map((h) => h.sunHeight),
      passed: Math.min(24, Math.max(0, (now - start) / HOUR)), evening: start + 15 * HOUR,
    };
  }
  /** Two whole weeks; the last forecast days are too short to fill a third. */
  const dates = $derived(today ? Array.from({ length: 14 }, (_, i) => addDays(today, i)) : []);
  const shown = $derived(dates.slice(week * 7, week * 7 + 7).map(plan));
  const open = $derived(dates.find((d) => route === `#/day/${d}`));
  const at = $derived(open ? dates.indexOf(open) : -1);
  const none = $derived(picked.filter((a) => !(open ? [plan(open)] : shown).some((d) => d.windows.some((w) => w.activity.id === a.id))));
</script>

{#snippet list()}
  <Checklist {profile} {groups} oncreate={() => (editing = blankActivity())} onedit={(a) => (editing = a)} onyaml={() => (listing = true)} />
{/snippet}

<div class="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
  <aside class="panel sticky top-6 hidden max-h-[calc(100dvh-3rem)] self-start overflow-y-auto p-4 lg:block" aria-label="My activities">{@render list()}</aside>

  <section class="min-w-0 space-y-5">
    <div class="flex flex-wrap items-center gap-2">
      {#if open}
        <a class="btn-quiet" href="#/">← Week</a>
        <h1 class="order-last w-full md:order-none md:ml-3 md:w-auto">{open === today ? 'Today' : dayLabel(open)}</h1>
      {:else}
        <h1 class="order-last w-full text-xl! md:order-none md:w-auto md:text-3xl!">{shown[0] ? `${dayLabel(shown[0].date)} to ${dayLabel(shown.at(-1)?.date ?? '')}` : 'Your week'}</h1>
        <button type="button" class="btn-quiet lg:hidden" onclick={() => (picking = true)}>My activities ({picked.length})</button>
      {/if}
      <div class="ml-auto flex gap-2">
        {#if open}
          {#each [[at - 1, '←', 'Previous day'], [at + 1, '→', 'Next day']] as const as [i, arrow, label]}
            <a class={['btn-quiet', !dates[i] && 'invisible']} href="#/day/{dates[i]}" aria-label={label}>{arrow}</a>
          {/each}
        {:else}
          <button type="button" class="btn-quiet" aria-label="This week" disabled={week === 0} onclick={() => (week = 0)}>←</button>
          <button type="button" class="btn-quiet" aria-label="Next week" disabled={week === 1} onclick={() => (week = 1)}>→</button>
        {/if}
      </div>
    </div>

    {#if problem}<p class="error" role="alert">{problem}</p>{/if}
    {#if !picked.length}
      <div class="panel flex flex-wrap items-center gap-4 p-5">
        <p class="grow">Tick what you like doing and its ideal times appear here.</p>
        <button type="button" class="btn lg:hidden" onclick={() => (picking = true)}>Choose activities</button>
      </div>
    {:else if forecast && none.length}
      <p class="hint">No ideal time {open ? 'this day' : week ? 'that week' : 'this week'}: {none.map((a) => `${a.icon} ${a.name}`).join(', ')}</p>
    {/if}

    {#if !forecast}
      {#if !problem}<div class="panel grid h-96 place-items-center text-muted" role="status">Reading the sky…</div>{/if}
    {:else if open}
      {#key open}<Day day={plan(open)} {dayStart} timeZone={forecast.timeZone} {added} onpick={(c) => (choice = c)} />{/key}
    {:else}
      <Week days={shown} {today} {dayStart} timeZone={forecast.timeZone} />
    {/if}
  </section>
</div>

{#if picking}
  <Dialog title="My activities" onclose={() => (picking = false)}>
    {@render list()}
    <form method="dialog" class="sticky -bottom-6 -mx-6 mt-4 -mb-6 border-t border-line bg-panel px-6 pt-3 pb-6"><button class="btn w-full">Show my calendar</button></form>
  </Dialog>
{/if}
{#if editing}
  <ActivityEditor activity={editing} {profile} {groups} {preview} timeZone={forecast?.timeZone ?? 'UTC'} onclose={() => (editing = null)} />
{/if}
{#if listing}<YamlSheet {profile} onclose={() => (listing = false)} />{/if}
{#if choice && forecast}
  {#key choice}
    <AddSheet {choice} {place} timeZone={forecast.timeZone} account={accountOf(profile)} calendar={profile.calendar} onadded={() => { if (choice) added = [...added, choice]; }} onclose={() => (choice = null)} />
  {/key}
{/if}
