<script lang="ts">
  /** Tick what you like doing; the calendar follows at once. */
  import { applyBackup, downloadBackup, type Backup } from './backup';
  import type { Profile } from './db';
  import type { Group } from './engine/catalog';
  import type { Activity } from './engine/types';
  import ImportButton from './ImportButton.svelte';
  import { change } from './session.svelte';

  interface Props { profile: Profile; groups: Group[]; oncreate: () => void; onedit: (activity: Activity) => void; onyaml: () => void }
  const { profile, groups, oncreate, onedit, onyaml }: Props = $props();

  let note = $state('');
  let problem = $state('');

  /** Add a backup's activities and ticks to this profile. */
  function take(backup: Backup) {
    change((p) => applyBackup(p, backup));
    problem = '';
    note = `Imported ${backup.own.length} ${backup.own.length === 1 ? 'activity' : 'activities'} and ${backup.picked.length} ${backup.picked.length === 1 ? 'tick' : 'ticks'}.`;
  }

  const toggle = (id: string, on: boolean) => change((p) => { p.picked = on ? [...p.picked, id] : p.picked.filter((x) => x !== id); });
</script>

<div class="space-y-5">
  <button type="button" class="btn w-full" onclick={oncreate}>+ Create your own</button>
  {#each groups as group (group.name)}
    <fieldset style="--tint: {group.color}">
      <legend class="mb-1.5 flex items-center gap-2 px-1 font-medium"><span class="size-3 rounded-full" style="background: {group.color}"></span>{group.name}</legend>
      <div class="space-y-1">
        {#each group.activities as a (a.id)}
          <div class="flex items-center">
            <label class="tick min-w-0 grow">
              <input type="checkbox" class="sr-only" checked={profile.picked.includes(a.id)} onchange={(e) => toggle(a.id, e.currentTarget.checked)} />
              <span class="text-xl" aria-hidden="true">{a.icon}</span><span class="min-w-0 leading-tight wrap-break-word">{a.name}</span><span class="box" aria-hidden="true">✓</span>
            </label>
            <button type="button" class="grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-[#eef2f0] hover:text-pine" aria-label="Change {a.name}" title="Change" onclick={() => onedit(a)}>
              <svg viewBox="0 0 24 24" class="size-4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z" /></svg>
            </button>
          </div>
        {/each}
      </div>
    </fieldset>
  {/each}
  <div class="space-y-2 border-t border-line pt-4">
    <h2 class="px-1">Backup</h2>
    <div class="grid grid-cols-2 gap-2">
      <button type="button" class="btn-quiet" onclick={() => { note = ''; problem = ''; downloadBackup($state.snapshot(profile) as Profile); }}>Download</button>
      <ImportButton label="Import" onread={take} onproblem={(text) => { note = ''; problem = text; }} />
    </div>
    {#if note}<p class="hint px-1" role="status">{note}</p>{/if}
    {#if problem}<p class="error px-1" role="alert">{problem}</p>{/if}
    <p class="hint px-1">Saved only in this browser. The file holds your activities, ticks and place.</p>
    <button type="button" class="link px-1" onclick={onyaml}>Edit my activities as YAML</button>
  </div>
</div>
