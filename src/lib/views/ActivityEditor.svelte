<script lang="ts">
  /** Create or change an activity, as a form or as its YAML. Nothing is kept until saved. */
  import type { Profile } from '../db';
  import Dialog from '../Dialog.svelte';
  import { activityYaml, BODIES, FACTOR_LIST, isBuiltIn, lightCondition, lightOf, read, readActivityYaml, toRaw, type Factor, type Group } from '../engine/catalog';
  import { clock, dayLabel, hourLabel, localTime } from '../engine/time';
  import type { Activity, Condition, Weight, Window } from '../engine/types';
  import { change, message } from '../session.svelte';
  import YamlHelp from '../YamlHelp.svelte';

  interface Props { activity: Activity; profile: Profile; groups: Group[]; preview: (activity: Activity) => Window[]; timeZone: string; onclose: () => void }
  const { activity, profile, groups, preview, timeZone, onclose }: Props = $props();

  // svelte-ignore state_referenced_locally
  const isNew = !isBuiltIn(activity.id) && !profile.own.some((a) => a.id === activity.id);
  // Opened afresh each time, so the first value is the right one.
  // svelte-ignore state_referenced_locally
  let draft = $state<Activity>(structuredClone({ ...activity, name: isNew ? '' : activity.name }));
  let mode = $state<'form' | 'yaml'>('form');
  let source = $state('');
  let problem = $state('');

  const ICONS = ['⭐', '🚁', '🏖️', '🏕️', '🎨', '🛠️', '🧘', '🐕', '🛹', '⛵', '🎿', '⚽', '🏀', '🧗', '🐝', '🔥', '🎸', '☕', '🔭', '☄️'];
  const LIGHT_NAMES = [['', 'Any time'], ['day', 'Daylight'], ['golden', 'Golden hour'], ['dusk', 'After sunset'], ['dark', 'Fully dark']] as const;
  const WEIGHTS: [Weight, string][] = [['must', 'Must have'], ['matters', 'Matters'], ['nice', 'Nice to have']];

  const all = $derived(groups.flatMap((g) => g.activities));
  const light = $derived(lightOf(draft));
  const shown = $derived(draft.conditions.flatMap((c) => { const f = FACTOR_LIST.find((x) => x.id === c.factor); return f ? [{ c, f }] : []; }));
  const unused = $derived(FACTOR_LIST.filter((f) => !draft.conditions.some((c) => c.factor === f.id) && (!f.target || draft.target)));
  const aim = $derived(!draft.target ? '' : 'body' in draft.target ? draft.target.body : all.find((a) => a.target && 'ra' in a.target && draft.target && 'ra' in draft.target && a.target.ra === draft.target.ra && a.target.dec === draft.target.dec && a.id !== draft.id)?.id ?? 'own');

  /** The draft as it stands, checked; or what is wrong with it. */
  const checked = $derived.by((): { activity: Activity } | { problem: string } => {
    try {
      const raw = mode === 'yaml' ? readActivityYaml(source, draft.id) : toRaw({ ...draft, name: draft.name.trim() || 'New activity' });
      return { activity: read(raw, { name: draft.group, color: draft.color }) };
    } catch (error) { return { problem: message(error) }; }
  });
  const found = $derived('activity' in checked ? preview(checked.activity) : []);

  /** The numbers a condition asks for: label, which range, which end. */
  const ends = (f: Factor, c: Condition): [string, 'ideal' | 'limit', 0 | 1][] => {
    const low = f.ends !== 'low' || (c.ideal[0] ?? 0) !== 0 || (c.limit[0] ?? 0) !== 0;
    const high = f.ends !== 'high' || c.ideal[1] !== null || c.limit[1] !== null;
    return [...(low ? [['Not below', 'limit', 0], ['Ideal from', 'ideal', 0]] : []), ...(high ? [['Ideal to', 'ideal', 1], ['Not above', 'limit', 1]] : [])] as [string, 'ideal' | 'limit', 0 | 1][];
  };
  const setLight = (name: string) => { draft.conditions = [...(name ? [lightCondition(name)] : []), ...draft.conditions.filter((c) => c.factor !== 'sun_height')]; };
  const addCondition = (id: string) => { const f = FACTOR_LIST.find((x) => x.id === id); if (f) draft.conditions.push({ factor: f.id, ideal: [...f.ideal], limit: [...f.limit], weight: 'matters' }); };

  function setTarget(id: string) {
    const listed = all.find((a) => a.id === id)?.target;
    draft.target = !id ? null : BODIES.includes(id) ? { body: id } : listed ? { ...listed } : { ra: 0, dec: 0 };
    const targeted = FACTOR_LIST.filter((f) => f.target);
    if (!draft.target) draft.conditions = draft.conditions.filter((c) => !targeted.some((f) => f.id === c.factor));
    // A target that is below the horizon is no use, so its height always counts.
    else if (!draft.conditions.some((c) => c.factor === 'target_height')) { addCondition('target_height'); const c = draft.conditions.at(-1); if (c) c.weight = 'must'; }
  }

  /** Take everything but the name and icon from another activity. */
  function copyFrom(id: string) {
    const from = all.find((a) => a.id === id);
    if (from) draft = { ...structuredClone(from), id: draft.id, name: draft.name, icon: draft.icon === '⭐' ? from.icon : draft.icon, group: draft.group, color: draft.color };
  }

  /** Move between form and YAML, carrying the edits across. */
  function show(next: 'form' | 'yaml') {
    problem = '';
    if (next === mode) return;
    if (next === 'yaml') source = activityYaml(toRaw($state.snapshot(draft) as Activity));
    else {
      if ('problem' in checked) { problem = checked.problem; return; }
      draft = structuredClone(checked.activity);
    }
    mode = next;
  }

  function save(event: SubmitEvent) {
    event.preventDefault();
    if ('problem' in checked) { problem = checked.problem; return; }
    const raw = toRaw(checked.activity);
    change((p) => {
      p.own = p.own.some((a) => a.id === raw.id) ? p.own.map((a) => (a.id === raw.id ? raw : a)) : [...p.own, raw];
      if (isNew) p.picked = [...p.picked, raw.id];
    });
    onclose();
  }

  /** Delete one's own activity, or put a built-in back as it was. */
  function remove() {
    const { id } = activity;
    const builtIn = isBuiltIn(id);
    if (!confirm(builtIn ? `Put "${activity.name}" back to the original?` : `Delete "${activity.name}"?`)) return;
    change((p) => {
      p.own = p.own.filter((a) => a.id !== id);
      if (!builtIn) p.picked = p.picked.filter((x) => x !== id);
    });
    onclose();
  }
</script>

<Dialog title={isNew ? 'Create an activity' : `Change ${activity.name}`} wide {onclose}>
  <form class="space-y-6" onsubmit={save}>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1>{isNew ? 'Create an activity' : `Change ${activity.name}`}</h1>
      <div class="flex gap-2">
        {#each [['form', 'Form'], ['yaml', 'YAML']] as const as [id, label]}
          <label class="chip"><input type="radio" class="sr-only" name="mode" checked={mode === id} onclick={(e) => { if (mode !== id) { show(id); if (mode !== id) e.preventDefault(); } }} />{label}</label>
        {/each}
      </div>
    </div>

    {#if mode === 'yaml'}
      <textarea class="yaml" aria-label="Activity YAML" rows="14" spellcheck="false" bind:value={source}></textarea>
      <YamlHelp />
    {:else}
      {#if isNew}
        <label class="field block"><span>Start from</span>
          <select onchange={(e) => copyFrom(e.currentTarget.value)}>
            <option value="">A blank activity</option>
            {#each groups as g (g.name)}<optgroup label={g.name}>{#each g.activities as a (a.id)}<option value={a.id}>{a.icon} {a.name}</option>{/each}</optgroup>{/each}
          </select>
        </label>
      {/if}
      <div class="flex gap-3">
        <label class="field w-20 shrink-0"><span>Icon</span><input class="text-center text-xl" bind:value={draft.icon} maxlength="8" /></label>
        <label class="field grow"><span>Name</span><input bind:value={draft.name} required maxlength="60" placeholder="Drone flying" autocomplete="off" /></label>
      </div>
      <div class="flex flex-wrap gap-1.5" role="group" aria-label="Suggested icons">
        {#each ICONS as icon}<button type="button" class="chip text-xl" aria-label="Use {icon}" onclick={() => (draft.icon = icon)}>{icon}</button>{/each}
      </div>

      <div class="grid gap-4 sm:grid-cols-3">
        <label class="field"><span>Usual length</span>
          <select bind:value={draft.hours}>{#each Array.from({ length: 12 }, (_, i) => i + 1) as n}<option value={n}>{n} {n === 1 ? 'hour' : 'hours'}</option>{/each}</select>
        </label>
        <label class="field"><span>Light</span>
          <select value={light} onchange={(e) => setLight(e.currentTarget.value)}>{#each LIGHT_NAMES as [id, label]}<option value={id}>{label}</option>{/each}{#if light === 'own'}<option value="own">Set in YAML</option>{/if}</select>
        </label>
        <label class="field"><span>Target in the sky</span>
          <select value={aim} onchange={(e) => setTarget(e.currentTarget.value)}>
            <option value="">None</option>
            <option value="own">My own coordinates</option>
            {#each BODIES as b}<option value={b}>{b}</option>{/each}
            {#each all.filter((a) => a.target && 'ra' in a.target && a.id !== draft.id) as a (a.id)}<option value={a.id}>{a.name}</option>{/each}
          </select>
        </label>
      </div>
      {#if draft.target && 'ra' in draft.target && aim === 'own'}
        <div class="grid grid-cols-2 gap-4">
          <label class="field"><span>Right ascension (hours)</span><input type="number" step="any" min="0" max="24" required bind:value={draft.target.ra} /></label>
          <label class="field"><span>Declination (degrees)</span><input type="number" step="any" min="-90" max="90" required bind:value={draft.target.dec} /></label>
        </div>
      {/if}

      <fieldset>
        <legend class="mb-1.5 font-medium">Days</legend>
        <div class="flex flex-wrap gap-1.5">
          {#each ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as label, i}
            <label class="chip"><input type="checkbox" class="sr-only" checked={!draft.days || draft.days.includes(i)} onchange={(e) => { const now = draft.days ?? [0, 1, 2, 3, 4, 5, 6]; const next = e.currentTarget.checked ? [...now, i].sort() : now.filter((d) => d !== i); draft.days = next.length === 7 ? null : next; }} />{label}</label>
          {/each}
        </div>
      </fieldset>
      <div class="flex flex-wrap items-center gap-3">
        <label class="flex min-h-11 items-center gap-3"><input type="checkbox" class="size-5 accent-pine" checked={draft.time !== null} onchange={(e) => (draft.time = e.currentTarget.checked ? [9, 18] : null)} />Only between</label>
        {#if draft.time}
          {#each [0, 1] as side}<select class="w-28!" aria-label={side ? 'Until' : 'From'} bind:value={draft.time[side]}>{#each Array.from({ length: 24 }, (_, h) => h) as h}<option value={h}>{hourLabel(h)}</option>{/each}</select>{/each}
        {:else}<span class="hint">certain hours</span>{/if}
      </div>

      <div class="space-y-3">
        <h2>Ideal conditions</h2>
        {#each shown as { c, f } (c.factor)}
          <fieldset class="rounded-2xl border border-line p-4" aria-label={f.label}>
            <div class="mb-2 flex flex-wrap items-center gap-x-3">
              <p class="mr-auto font-medium">{f.label} {#if f.unit}<span class="hint font-normal">{f.unit}</span>{/if}</p>
              <select class="w-36!" aria-label="How much {f.label.toLowerCase()} matters" bind:value={c.weight}>{#each WEIGHTS as [id, label]}<option value={id}>{label}</option>{/each}</select>
              <button type="button" class="grid size-11 place-items-center text-xl text-muted hover:text-alert" aria-label="Remove {f.label}" onclick={() => (draft.conditions = draft.conditions.filter((x) => x.factor !== f.id))}>×</button>
            </div>
            {#if f.note}<p class="hint mb-2">{f.note}</p>{/if}
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {#each ends(f, c) as [label, which, side] (label)}
                <label class="hint"><span>{label}</span><input type="number" step="any" class="text-ink" placeholder="any" bind:value={c[which][side]} /></label>
              {/each}
            </div>
          </fieldset>
        {/each}
        {#if unused.length}
          <select aria-label="Add a condition" value="" onchange={(e) => { addCondition(e.currentTarget.value); e.currentTarget.value = ''; }}>
            <option value="">+ Add a condition</option>
            {#each unused as f (f.id)}<option value={f.id}>{f.label}</option>{/each}
          </select>
        {/if}
      </div>
    {/if}

    <div class="sticky -bottom-6 -mx-6 -mb-6 space-y-3 border-t border-line bg-panel px-6 pt-3 pb-6">
      <p class={problem ? 'error' : 'hint'} role="status">
        {#if problem}{problem}
        {:else if 'problem' in checked}{checked.problem}
        {:else if found[0]}Ideal {found.length === 1 ? 'once' : `${found.length} times`} in the forecast. Next: {dayLabel(localTime(found[0].start, timeZone).date)}, {clock(found[0].start, timeZone)} to {clock(found[0].end, timeZone)}.
        {:else}Never ideal in the current forecast. Wider ranges give more results.{/if}
      </p>
      <div class="flex flex-wrap items-center gap-3">
        <button class="btn">Save</button>
        <button type="button" class="btn-quiet" onclick={onclose}>Cancel</button>
        {#if profile.own.some((a) => a.id === activity.id)}<button type="button" class="link error ml-auto" onclick={remove}>{isBuiltIn(activity.id) ? 'Restore original' : 'Delete'}</button>{/if}
      </div>
    </div>
  </form>
</Dialog>
