<script>
  /** Inline banner for a state the operator must notice (service paused, credential dropped). `actions` renders on the right. */
  import Icon from './Icon.svelte';
  /** @type {{ tone?: 'info'|'warn'|'danger', icon?: string, children: import('svelte').Snippet, actions?: import('svelte').Snippet }} */
  let { tone = 'info', icon = 'info', children, actions } = $props();
</script>

<div class="notice {tone}" role="status">
  <Icon name={icon} size={18} />
  <div class="text">{@render children()}</div>
  {#if actions}<div class="actions">{@render actions()}</div>{/if}
</div>

<style>
  .notice { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: var(--radius-sm); border: 1px solid var(--border); font-size: .9rem; min-width: 0; flex-wrap: wrap; }
  .notice.info { background: var(--info-soft); color: var(--info); }
  .notice.warn { background: var(--warn-soft); color: var(--warn); }
  .notice.danger { background: var(--danger-soft); color: var(--danger); }
  .text { flex: 1 1 200px; min-width: 0; }
  .actions { display: flex; gap: 6px; flex: none; }
</style>
