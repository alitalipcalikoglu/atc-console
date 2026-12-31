<script>
  import { untrack } from 'svelte';
  import { FormValidation } from '#lib/client/validation.js';
  /** The review of one value: what it is, who wrote it, and who is assigned to review it; assign or clear the assignee. */
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, sid: string, item: any, admin: boolean, busy?: boolean, onsubmit: (assignee: string|null) => void, onclose: () => void }} */
  let { open, sid, item, admin, busy = false, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let assignee = $state('');
  $effect(() => { if (open) untrack(() => { assignee = item?.assignee ?? ''; }); });
  const next = $derived(assignee.trim() || null);
  const changed = $derived(next !== (item?.assignee ?? null));
</script>

<Dialog help={t('help.dialog.ctReview')} {open} {failure} title={item ? `${item.key} · ${item.locale}` : t('ct.review')} {onclose}>
  {#if item}
    <dl class="kv">
      <dt>{t('ct.namespace')}</dt><dd><a href="/atc-content/{sid}/namespaces/{item.namespace}?q={encodeURIComponent(item.key)}"><code>{item.namespace}</code></a></dd>
      <dt>{t('common.status')}</dt><dd class="row wrap tight"><StatusBadge status={item.state} />{#if item.origin === 'mt'}<StatusBadge status="mt" />{/if}</dd>
      <dt>{t('ct.updatedBy')}</dt><dd class="small"><span class="mono">{item.updatedBy}</span> · <Time value={item.updatedAt} /></dd>
      {#if item.reviewedBy}<dt>{t('ct.reviewedBy')}</dt><dd class="small"><span class="mono">{item.reviewedBy}</span>{#if item.reviewedAt} · <Time value={item.reviewedAt} />{/if}{#if item.note} · {item.note}{/if}</dd>{/if}
      {#if item.assignedBy}<dt>{t('ct.assignedBy')}</dt><dd class="small"><span class="mono">{item.assignedBy}</span>{#if item.assignedAt} · <Time value={item.assignedAt} />{/if}</dd>{/if}
    </dl>
    {#if admin}
      <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); if (changed) onsubmit(next); }}>
        <div class="field"><FieldLabel for="rv-assignee" help={t('help.ct.assignee')}>{t('ct.assignee')}</FieldLabel><input id="rv-assignee" class="input" bind:value={assignee} maxlength="64" pattern={'[A-Za-z0-9][A-Za-z0-9._@\\-]{0,63}'} placeholder="ayse" /><span class="hint">{t('ct.assigneeHint')}</span></div>
        <button type="submit" class="sr-only">ok</button>
      </form>
    {/if}
  {/if}
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={busy}>{t('common.close')}</button>
    {#if admin}<button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !changed}>{next ? t('ct.assign') : t('ct.unassign')}</button>{/if}
  {/snippet}
</Dialog>
