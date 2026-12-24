<script lang="ts">
  /** A modal sheet; closes on Escape or a tap outside. */
  import { onMount, type Snippet } from 'svelte';

  interface Props { title: string; wide?: boolean; onclose: () => void; children: Snippet }
  const { title, wide = false, onclose, children }: Props = $props();
  let dialog: HTMLDialogElement;
  onMount(() => dialog.showModal());
</script>

<dialog bind:this={dialog} class={{ wide }} aria-label={title} {onclose} onclick={(e) => { if (e.target === dialog) dialog.close(); }}>
  {@render children()}
</dialog>
