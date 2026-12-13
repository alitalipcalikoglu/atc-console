<script>
  /** Network flags of an address (vpn, hosting, tor, proxy) as badges; nothing when the list is empty. */
  import StatusBadge from './StatusBadge.svelte';
  /** @type {{ flags?: string[]|null }} */
  let { flags = [] } = $props();
</script>

{#each flags ?? [] as f (f)}<StatusBadge status={f} />{/each}
