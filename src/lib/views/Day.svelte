<script lang="ts">
  /** One day as an hour-by-hour schedule. Tap an hour to plan it. */
  import { onMount } from 'svelte';
  import { HOUR, placeLanes } from '../engine/score';
  import { clock, hourLabel } from '../engine/time';
  import type { Window } from '../engine/types';
  import type { Choice, DayPlan } from '../day';
  import { skyColor } from '../sky';

  interface Props { day: DayPlan; dayStart: number; timeZone: string; added: Choice[]; onpick: (choice: Choice) => void }
  const { day, dayStart, timeZone, added, onpick }: Props = $props();

  const HOUR_PX = 56;
  const placed = $derived(placeLanes(day.windows));
  const lanes = $derived(Math.max(1, ...placed.map((p) => p.lanes)));
  const done = $derived(added.filter((c) => day.windows.some((w) => w.activity.id === c.window.activity.id && c.start >= w.start && c.start < w.end)));

  /** The activity's usual length from the tapped hour, held inside the window. */
  function choose(window: Window, hour: number) {
    const length = window.activity.hours * HOUR;
    const start = Math.min(window.start + hour * HOUR, window.end - length);
    onpick({ window, start, end: start + length });
  }
  const isAdded = (w: Window, hour: number): boolean => done.some((c) => c.window.activity.id === w.activity.id && w.start + hour * HOUR >= c.start && w.start + hour * HOUR < c.end);

  let grid: HTMLDivElement;
  onMount(() => {
    const first = Math.min(...day.windows.map((w) => w.from));
    // Skip an empty morning, but leave the page alone when the day starts with something.
    if (Number.isFinite(first) && first > 3) window.scrollTo({ top: grid.getBoundingClientRect().top + scrollY + (first - 1.5) * HOUR_PX - 80 });
  });
</script>

<div class="panel overflow-x-auto p-3 md:p-5">
  <div bind:this={grid} class="relative" style="height: {24 * HOUR_PX}px; min-width: calc(5.2rem + {lanes} * 4.6rem)">
    {#each Array.from({ length: 24 }, (_, i) => i) as i}
      <div class="absolute inset-x-0 flex" style="top: {i * HOUR_PX}px; height: {HOUR_PX}px" aria-hidden="true">
        <span class="hint w-15 shrink-0 pr-2 text-right text-sm!">{hourLabel((i + dayStart) % 24)}</span>
        <span class={['w-3 shrink-0', i === 0 && 'rounded-t-full', i === 23 && 'rounded-b-full']} style="background: linear-gradient({skyColor(((day.heights[i - 1] ?? day.heights[i] ?? 0) + (day.heights[i] ?? 0)) / 2)}, {skyColor(((day.heights[i] ?? 0) + (day.heights[i + 1] ?? day.heights[i] ?? 0)) / 2)})"></span>
        <span class="ml-2 grow border-t border-line {i < day.passed - 1 ? 'bg-page' : ''}"></span>
      </div>
    {/each}
    <div class="absolute inset-y-0 right-0 left-[5.2rem]">
      {#each placed as { window: w, lane, lanes: across } (`${w.activity.id}${w.start}`)}
        <div class="ideal text-left!" style="--tint: {w.activity.color}; top: {w.from * HOUR_PX + 1}px; height: {(w.to - w.from) * HOUR_PX - 2}px; left: calc({(lane / across) * 100}% + 2px); width: calc({100 / across}% - 4px)">
          {#each Array.from({ length: w.to - w.from }, (_, h) => h) as h}
            <button type="button" class="group flex w-full items-center justify-end border-ink/10 px-2 hover:bg-white/45 focus-visible:-outline-offset-3 {h ? 'border-t border-dashed' : ''} {isAdded(w, h) ? 'bg-white/60' : ''}" style="height: {HOUR_PX}px"
              aria-label="Plan {w.activity.name} at {clock(w.start + h * HOUR, timeZone)}" onclick={() => choose(w, h)}>
              <span class="text-lg font-medium text-pine {isAdded(w, h) ? '' : 'opacity-0 group-hover:opacity-100'}">{isAdded(w, h) ? '✓' : '+'}</span>
            </button>
          {/each}
          <div class="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-center gap-x-2 px-2.5 pt-2 leading-tight" aria-hidden="true">
            <span class="text-2xl">{w.activity.icon}</span><span class="text-sm font-medium">{w.activity.name}</span>
          </div>
        </div>
      {/each}
      {#if day.passed > 0 && day.passed < 24}<div class="pointer-events-none absolute inset-x-0 border-t-2 border-alert" style="top: {day.passed * HOUR_PX}px"></div>{/if}
    </div>
  </div>
</div>
