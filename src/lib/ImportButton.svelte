<script lang="ts">
  /** Choose a backup file; hands over its contents once checked. */
  import { readBackup, type Backup } from './backup';
  import { message } from './session.svelte';

  interface Props { label: string; class?: string; onread: (backup: Backup) => void | Promise<void>; onproblem: (text: string) => void }
  const { label, class: look = 'btn-quiet', onread, onproblem }: Props = $props();
  let input: HTMLInputElement;

  /** Read the chosen file, then clear the choice so the same file can be chosen again. */
  async function choose() {
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      // Cleared first: importing may take this button off the page.
      input.value = '';
      await onread(readBackup(text));
    } catch (error) { onproblem(message(error)); }
  }
</script>

<!-- No "accept": Android greys out .yml files when one is given. -->
<input bind:this={input} type="file" class="hidden" aria-label={label} onchange={choose} />
<button type="button" class={look} onclick={() => input.click()}>{label}</button>
