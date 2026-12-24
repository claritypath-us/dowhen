<script lang="ts">
  /** All of someone's own activities as one YAML text: add, change, copy or paste. */
  import type { Profile } from '../db';
  import Dialog from '../Dialog.svelte';
  import { listYaml, readListYaml, type RawActivity } from '../engine/catalog';
  import { change, message } from '../session.svelte';
  import YamlHelp from '../YamlHelp.svelte';

  interface Props { profile: Profile; onclose: () => void }
  const { profile, onclose }: Props = $props();

  const EXAMPLE = `- name: Drone flying
  icon: 🚁
  hours: 1
  light: day
  days: [sat, sun]
  when:
    wind: {ideal: [0, 8], limit: [~, 18], weight: must}
    rain: {ideal: [0, 10], limit: [~, 30], weight: must}
    visibility: {ideal: [8, ~], limit: [3, ~], weight: matters}
`;
  // Opened afresh each time, so the first value is the right one.
  // svelte-ignore state_referenced_locally
  let source = $state(listYaml($state.snapshot(profile.own) as RawActivity[]));
  let problem = $state('');

  function save() {
    try {
      const list = readListYaml(source);
      change((p) => {
        // Something new is there to be used, so tick it. Something gone cannot stay ticked, unless it was a changed built-in.
        const before = p.own.map((a) => a.id);
        const kept = list.map((a) => a.id);
        p.picked = [...new Set([...p.picked.filter((id) => !id.startsWith('own-') || kept.includes(id)), ...kept.filter((id) => !before.includes(id))])];
        p.own = list;
      });
      onclose();
    } catch (error) { problem = message(error); }
  }
</script>

<Dialog title="My activities as YAML" wide {onclose}>
  <div class="space-y-4">
    <h1>My activities as YAML</h1>
    <p class="text-muted">Activities you created or changed. Removing a built-in one from here restores the original.</p>
    <textarea class="yaml" aria-label="Activities YAML" rows="16" spellcheck="false" bind:value={source} placeholder={EXAMPLE}></textarea>
    {#if problem}<p class="error" role="alert">{problem}</p>{/if}
    <YamlHelp />
    <div class="flex flex-wrap gap-3">
      <button type="button" class="btn" onclick={save}>Save</button>
      <button type="button" class="btn-quiet" onclick={() => (source = `${source.trimEnd()}${source.trim() ? '\n' : ''}${EXAMPLE}`)}>Insert an example</button>
      <button type="button" class="btn-quiet" onclick={onclose}>Cancel</button>
    </div>
  </div>
</Dialog>
