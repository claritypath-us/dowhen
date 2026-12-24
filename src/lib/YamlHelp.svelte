<script lang="ts">
  /** What can be written in an activity's YAML. */
  import { BODIES, FACTOR_LIST, LIGHTS } from './engine/catalog';
</script>

<details class="hint">
  <summary class="link">What can I write?</summary>
  <dl class="space-y-2">
    <div><dt class="font-medium text-ink">Settings</dt><dd>name, icon, hours (usual length), light ({LIGHTS.join(', ')}), time ([9, 18] means 9 AM to 6 PM), days ([sat, sun]), target ({BODIES.join(', ')} or [right ascension, declination])</dd></div>
    <div><dt class="font-medium text-ink">Each condition</dt><dd>ideal is the perfect range, limit is where it stops being any good, and ~ means no bound. weight is must, matters or nice.</dd></div>
    <div><dt class="font-medium text-ink">Conditions</dt><dd>{FACTOR_LIST.map((f) => `${f.id}${f.unit ? ` (${f.unit})` : ''}`).join(', ')}</dd></div>
  </dl>
</details>
