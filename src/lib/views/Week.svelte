<script lang="ts">
  /** Seven skies side by side, shaded where something is ideal. */
  import { moonIcon } from '../engine/astro';
  import { placeLanes } from '../engine/score';
  import { clock, dayLabel, hourLabel } from '../engine/time';
  import type { DayPlan } from '../day';
  import { skyGradient } from '../sky';

  interface Props { days: DayPlan[]; today: string; dayStart: number; timeZone: string }
  const { days, today, dayStart, timeZone }: Props = $props();

  const HOUR_PX = 24;
  const marks = [0, 3, 6, 9, 12, 15, 18, 21];
  const describe = (day: DayPlan): string => `${dayLabel(day.date)}. ${day.windows.map((w) => `${w.activity.name}, ${clock(w.start, timeZone)} to ${clock(w.end, timeZone)}`).join('. ') || 'Nothing ideal'}`;
</script>

<div class="panel overflow-x-auto p-3 md:p-5">
  <div class="grid min-w-max gap-1.5 md:min-w-0 md:gap-2.5" style="grid-template-columns: 2.9rem repeat({days.length}, minmax(5.6rem, 1fr))">
    <div class="sticky left-0 z-10 bg-panel" aria-hidden="true">
      <div class="h-19"></div>
      <div class="relative" style="height: {24 * HOUR_PX}px">
        {#each marks as m}<span class="hint absolute right-1 text-xs! {m ? '-translate-y-1/2' : ''}" style="top: {m * HOUR_PX}px">{hourLabel((m + dayStart) % 24)}</span>{/each}
      </div>
    </div>
    {#each days as day (day.date)}
      <a href="#/day/{day.date}" class="group block rounded-2xl" aria-label={describe(day)}>
        <span class="flex h-19 flex-col items-center justify-center leading-tight {day.date === today ? 'font-bold text-pine' : ''}">
          <span class="text-sm">{day.date === today ? 'Today' : dayLabel(day.date).split(/[,\s]/)[0]}</span>
          <span class="text-2xl">{Number(day.date.slice(8))}</span>
          <span class="text-sm" aria-hidden="true">{moonIcon(day.evening)}</span>
        </span>
        <span class="relative block overflow-hidden rounded-2xl ring-sage ring-offset-2 group-hover:ring-3" style="height: {24 * HOUR_PX}px; background: {skyGradient(day.heights)}">
          {#each marks.slice(1) as m}<span class="absolute inset-x-0 border-t border-white/20" style="top: {m * HOUR_PX}px"></span>{/each}
          {#if day.passed > 0}<span class="absolute inset-x-0 top-0 border-b-2 border-alert bg-page/65" style="height: {day.passed * HOUR_PX}px"></span>{/if}
          {#each placeLanes(day.windows) as { window: w, lane, lanes } (`${w.activity.id}${w.start}`)}
            <span class="ideal" style="--tint: {w.activity.color}; top: {w.from * HOUR_PX}px; height: {(w.to - w.from) * HOUR_PX}px; left: calc({(lane / lanes) * 100}% + 2px); width: calc({100 / lanes}% - 4px)"><span class="icon" style:font-size={w.to - w.from === 1 ? '0.85rem' : undefined} style:padding-top={w.to - w.from === 1 ? '0' : undefined}>{w.activity.icon}</span></span>
          {/each}
        </span>
      </a>
    {/each}
  </div>
</div>
