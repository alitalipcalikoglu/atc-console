<script>
  import { Suppression } from '#lib/client/suppression.js';
  import { DialogError } from '#lib/client/dialog-error.svelte.js';
  /** Notify's suppression list: who gets no mail and why; add an address, allow one again. */
  import { Paged } from '#lib/client/paged.svelte.js';
  import RefreshButton from '#lib/components/RefreshButton.svelte';
  import Page from '#lib/components/Page.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import LoadMore from '#lib/components/LoadMore.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import Confirm from '#lib/components/Confirm.svelte';
  import { api } from '#lib/client/api.js';
  import { useSession } from '#lib/client/session.svelte.js';
  import { Fmt } from '#lib/client/format.js';
  import { FilterTimer } from '#lib/client/filter-timer.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  import { toasts } from '#lib/client/toast.svelte.js';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  const failure = new DialogError();
  const session = useSession();
  const fmt = $derived(new Fmt(i18n.lang));
  const REASONS = ['hard_bounce', 'complaint', 'soft_bounce', 'unsubscribe', 'manual'];
  const base = $derived(`/services/${sid}/atc-notify/suppressions`);
  let q = $state('');
  const query = () => `${base}?limit=50${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`;
  const list = new Paged(query, (url, cursor) => api.get(`${url}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`));
  const counts = $derived(/** @type {Record<string, number>} */ (/** @type {any} */ (list.data)?.counts ?? {}));
  const timer = new FilterTimer(250);
  $effect(() => { q; timer.schedule(() => list.load()); return () => timer.cancel(); });
  let addOpen = $state(false);
  let email = $state('');
  let note = $state('');
  let busy = $state(false);
  const emailOk = $derived(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()));
  let asking = $state(false);
  async function add() {
    busy = true;
    try { await api.post(base, { email: email.trim(), ...(note.trim() ? { note: note.trim() } : {}) }); toasts.ok(t('notify.supAdded')); addOpen = false; await list.load(); } catch (e) { failure.show(e); } finally { busy = false; asking = false; }
  }
  /** @type {any} */ let removing = $state(null);
  const under = $derived(removing ? Suppression.underneath(removing) : null);
  async function remove() {
    if (!removing) return;
    busy = true;
    const kept = under;
    try {
      await api.delete(`${base}/${encodeURIComponent(removing.email)}`);
      if (kept) toasts.info(t('notify.supOptOutLeft', { email: removing.email })); else toasts.ok(t('notify.supRemoved'));
      removing = null;
      await list.load();
    } catch (e) { failure.show(e); } finally { busy = false; }
  }
</script>

<Page help={t('help.page.notifySuppressions')} docs={sid} title={t('notify.suppressions')} desc={t('notify.supDesc')} back="/atc-notify/{sid}">
  {#snippet actions()}
    {#if session.isAdmin}<button class="btn primary" onclick={() => { email = ''; note = ''; addOpen = true; }} aria-label={t('notify.supAdd')} title={t('notify.supAdd')}><Icon name="plus" size={16} /><span class="hide-m"> {t('notify.supAdd')}</span></button>{/if}
    <RefreshButton onclick={() => list.load()} />
  {/snippet}
  <div class="grid stat-grid dense">
    {#each REASONS as r (r)}<Stat label={t(`notify.reason.${r}`)} value={fmt.int(counts[r] ?? 0)} />{/each}
  </div>
  <div class="row toolbar"><input id="sup-search" class="input grow" type="search" placeholder={t('notify.supSearch')} aria-label={t('notify.supSearch')} bind:value={q} /><HelpTip text={t('help.notify.supSearch')} for="sup-search" /></div>
  <Panel title={t('notify.suppressions')} flush>
    {#if list.error}<ErrorBox error={list.error} onretry={() => list.load()} />
    {:else if !list.data}<Skeleton rows={5} />
    {:else if !list.items.length}<Empty icon="mail" title={t('notify.supEmpty')} desc={t('notify.supEmptyDesc')} />
    {:else}
      <div class="table-wrap"><table class="table">
        <thead><tr><th>{t('notify.address')}</th><th>{t('notify.reason')}</th><th class="hide-m">{t('notify.source')}</th><th class="hide-m">{t('notify.note')}</th><th>{t('common.created')}</th><th></th></tr></thead>
        <tbody>{#each list.items as s (s.email)}<tr>
          <td class="mono small truncate cap-xl" title={s.email}>{s.email}</td>
          <td><StatusBadge status={s.reason} label={t(`notify.reason.${s.reason}`)} />{#if Suppression.underneath(s)} <span class="badge warn" title={t('notify.supOptOutHint', { reason: t(`notify.reason.${s.optOut.reason}`) })}>{t('notify.supOptOut')}</span>{/if}</td>
          <td class="mono xs hide-m nowrap">{s.source}</td>
          <td class="small muted truncate hide-m cap-l" title={s.note ?? ''}>{s.note ?? '–'}</td>
          <td class="nowrap"><Time value={s.createdAt} /></td>
          <td>{#if session.isAdmin}<button class="btn sm" onclick={() => { removing = s; }} disabled={busy}>{t('notify.supRemove')}</button>{/if}</td>
        </tr>{/each}</tbody>
      </table></div>
      <LoadMore {list} />
    {/if}
  </Panel>
</Page>

<Dialog {failure} help={t('help.dialog.notifySupAdd')} open={addOpen} title={t('notify.supAdd')} onclose={() => { addOpen = false; }}>
  <div class="stack">
    <div class="field"><FieldLabel for="sup-email" help={t('help.notify.supEmail')}>{t('notify.address')}</FieldLabel><input id="sup-email" class="input" type="email" autocomplete="off" bind:value={email} aria-invalid={email && !emailOk ? 'true' : undefined} /></div>
    <div class="field"><FieldLabel for="sup-note" help={t('help.notify.supNote')}>{t('notify.note')}</FieldLabel><input id="sup-note" class="input" maxlength="500" bind:value={note} /></div>
  </div>
  {#snippet footer()}<button class="btn" onclick={() => { addOpen = false; }} disabled={busy}>{t('common.cancel')}</button><button class="btn primary" onclick={() => { asking = true; }} disabled={busy || !emailOk}>{t('notify.supAdd')}</button>{/snippet}
</Dialog>
<Confirm {failure} open={removing !== null} title={t('notify.supRemove')} message={under ? t('notify.supRemoveOverOptOut', { email: removing.email, reason: t(`notify.reason.${removing.reason}`), optOut: t(`notify.reason.${under.reason}`) }) : t('notify.supRemoveDesc')} irreversible={false} confirmLabel={t('notify.supRemove')} {busy} onconfirm={remove} oncancel={() => { removing = null; }} />
<Confirm {failure} open={asking} title={t('notify.supAdd')} message={t('notify.supAddConfirm', { email: email.trim() })} danger irreversible={false} confirmLabel={t('notify.supAdd')} {busy} onconfirm={add} oncancel={() => { asking = false; }} />
