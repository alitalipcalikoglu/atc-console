<script>
  /** Search tuning of one index: typo tolerance, synonyms, stop-words and the content sync state. */
  import Panel from '#lib/components/Panel.svelte';
  import HelpTip from '#lib/components/HelpTip.svelte';
  import Switch from '#lib/components/Switch.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Time from '#lib/components/Time.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { Fmt } from '#lib/client/format.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  /** @type {{ index: any, admin: boolean, busy?: boolean, ontypo: (next: boolean) => void, onedit: (kind: 'synonyms'|'stopwords') => void }} */
  let { index, admin, busy = false, ontypo, onedit } = $props();
  const fmt = $derived(new Fmt(i18n.lang));
  const sync = $derived(index.sync);
</script>

<Panel title={t('se.tuning')}>
  <dl class="kv">
    <dt>{t('se.typoTolerance')}<HelpTip text={t('help.se.typoTolerance')} /></dt>
    <dd class="row"><Switch checked={index.typoTolerance === true} label={t('se.typoTolerance')} disabled={!admin} {busy} onchange={ontypo} /><StatusBadge status={index.typoTolerance ? 'on' : 'off'} /></dd>
    <dt>{t('se.synonyms')}<HelpTip text={t('help.se.synonymsRow')} /></dt>
    <dd class="row wrap"><span>{t('se.synonymsN', { n: fmt.int(index.synonyms.length) })}</span>{#if admin}<button class="btn sm" onclick={() => onedit('synonyms')} disabled={busy}><Icon name="settings" size={14} /> {t('common.edit')}</button>{/if}</dd>
    <dt>{t('se.stopwords')}<HelpTip text={t('help.se.stopwordsRow')} /></dt>
    <dd class="row wrap"><span>{t('se.stopwordsN', { n: fmt.int(index.stopwords.length) })}</span>{#if admin}<button class="btn sm" onclick={() => onedit('stopwords')} disabled={busy}><Icon name="settings" size={14} /> {t('common.edit')}</button>{/if}</dd>
    <dt>{t('se.sync')}<HelpTip text={t('help.se.sync')} /></dt>
    <dd>
      {#if sync}
        <span class="row wrap" style="gap:6px"><span class="mono">{t('se.syncRelease', { n: sync.release })}</span><span class="small muted"><Time value={sync.syncedAt} /></span>{#if sync.lagSeconds !== null}<span class="badge plain" title={t('se.syncLagHint')}>{t('se.syncLag', { d: fmt.duration(sync.lagSeconds) })}</span>{/if}</span>
      {:else}<span class="faint">{t('se.syncNone')}</span>{/if}
    </dd>
  </dl>
</Panel>
