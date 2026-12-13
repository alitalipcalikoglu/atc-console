<script>
  /** What changed between two releases of a namespace: pick the older and the newer release, read the added, removed and changed values. */
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import Stat from '#lib/components/Stat.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import Empty from '#lib/components/Empty.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import { api } from '#lib/client/api.js';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ open: boolean, base: string, releases: { number: number }[], onclose: () => void }} */
  let { open, base, releases, onclose } = $props();
  const SHOWN = 200;
  const fmt = $derived(new Fmt(i18n.lang));
  let from = $state('');
  let to = $state('');
  let busy = $state(false);
  /** @type {any} */ let diff = $state(null);
  /** @type {unknown} */ let error = $state(null);
  // The two newest releases by default; a reopened dialog starts clean.
  $effect(() => { if (!open) return; diff = null; error = null; to = String(releases[0]?.number ?? ''); from = String(releases[1]?.number ?? releases[0]?.number ?? ''); });
  async function compare() {
    busy = true; error = null;
    try { diff = await api.get(`${base}/releases/${from}/diff/${to}`); } catch (e) { error = e; diff = null; } finally { busy = false; }
  }
  const same = $derived(from === to);
  const total = $derived(diff ? diff.added.length + diff.removed.length + diff.changed.length : 0);
</script>

<Dialog help={t('help.dialog.ctDiff')} {open} title={t('ct.diff')} {onclose} wide>
  <div class="stack">
    <div class="row wrap" style="gap:10px;align-items:flex-end">
      <div class="field"><FieldLabel for="df-from" help={t('help.ct.diffFrom')}>{t('ct.diffFrom')}</FieldLabel><select id="df-from" class="select" bind:value={from}>{#each releases as r (r.number)}<option value={String(r.number)}>#{r.number}</option>{/each}</select></div>
      <div class="field"><FieldLabel for="df-to" help={t('help.ct.diffTo')}>{t('ct.diffTo')}</FieldLabel><select id="df-to" class="select" bind:value={to}>{#each releases as r (r.number)}<option value={String(r.number)}>#{r.number}</option>{/each}</select></div>
      <button class="btn primary" onclick={compare} disabled={busy || !from || !to || same}>{t('ct.compare')}</button>
    </div>
    {#if same}<p class="xs faint" style="margin:0">{t('ct.diffSame')}</p>{/if}
    {#if error}<ErrorBox error={error} onretry={compare} />
    {:else if busy}<Skeleton rows={4} />
    {:else if diff}
      <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(110px,1fr))">
        <Stat label={t('ct.added')} value={fmt.int(diff.added.length)} />
        <Stat label={t('ct.removedValues')} value={fmt.int(diff.removed.length)} tone={diff.removed.length ? 'warn' : ''} />
        <Stat label={t('ct.changed')} value={fmt.int(diff.changed.length)} />
      </div>
      {#if diff.truncated}<Notice tone="warn" icon="alert">{t('ct.diffTruncated')}</Notice>{/if}
      {#if !total}<Empty icon="check" title={t('ct.diffNone')} desc={t('ct.diffNoneDesc')} />{/if}
      {#each [['added', diff.added], ['removed', diff.removed]] as [kind, rows] (kind)}
        {#if rows.length}
          <h3 class="small" style="margin:0">{t(kind === 'added' ? 'ct.added' : 'ct.removedValues')}</h3>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>{t('ct.key')}</th><th>{t('ct.locale')}</th><th>{t('ct.value')}</th></tr></thead>
            <tbody>{#each rows.slice(0, SHOWN) as r (r.key + '|' + r.locale)}<tr><td><code class="xs">{r.key}</code></td><td><code>{r.locale}</code></td><td class="small val">{r.value}</td></tr>{/each}</tbody>
          </table></div>
          {#if rows.length > SHOWN}<p class="xs faint" style="margin:0">{t('ct.diffShown', { n: SHOWN, m: fmt.int(rows.length) })}</p>{/if}
        {/if}
      {/each}
      {#if diff.changed.length}
        <h3 class="small" style="margin:0">{t('ct.changed')}</h3>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>{t('ct.key')}</th><th>{t('ct.locale')}</th><th>{t('ct.diffBefore')}</th><th>{t('ct.diffAfter')}</th></tr></thead>
          <tbody>{#each diff.changed.slice(0, SHOWN) as r (r.key + '|' + r.locale)}<tr><td><code class="xs">{r.key}</code></td><td><code>{r.locale}</code></td><td class="small val">{r.from}</td><td class="small val">{r.to}</td></tr>{/each}</tbody>
        </table></div>
        {#if diff.changed.length > SHOWN}<p class="xs faint" style="margin:0">{t('ct.diffShown', { n: SHOWN, m: fmt.int(diff.changed.length) })}</p>{/if}
      {/if}
    {/if}
  </div>
  {#snippet footer()}<button class="btn" onclick={onclose}>{t('common.close')}</button>{/snippet}
</Dialog>

<style>
  .val { max-width: 320px; word-break: break-word; }
</style>
