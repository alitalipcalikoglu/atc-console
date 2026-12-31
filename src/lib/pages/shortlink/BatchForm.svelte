<script>
  import { untrack } from 'svelte';
  import { FormValidation } from '#lib/client/validation.js';
  /** Create many links at once: one destination per line (optionally followed by a code), every other setting shared by all lines like the single create dialog; shows the per-line outcome. */
  import Dialog from '#lib/components/Dialog.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import LinkSettingsFields from './LinkSettingsFields.svelte';
  import { LinkSettings } from '#lib/client/link-settings.js';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, sid: string, busy?: boolean, onsubmit: (body: { links: object[] }) => Promise<any>, onclose: () => void }} */
  let { open, sid, busy = false, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  let text = $state('');
  let v = $state(LinkSettings.from());
  let dateError = $state('');
  /** @type {{ created: number, failed: number, results: any[] }|null} */ let outcome = $state(null);
  $effect(() => { if (open) untrack(() => { text = ''; v = LinkSettings.from(); dateError = ''; outcome = null; }); });
  const lines = $derived(text.split('\n').map((l) => l.trim()).filter(Boolean));
  const built = $derived(LinkSettings.toBody(v));
  const links = $derived(lines.map((line) => { const [url, slug] = line.split(/\s+/); return { url, ...(slug ? { slug } : {}), ...('body' in built ? built.body : {}) }; }));
  const tooMany = $derived(links.length > 500);
  async function submit() {
    if (!links.length || tooMany || LinkSettings.problems(v).any) return;
    if ('error' in built) { dateError = t('sl.invalidDate'); return; }
    outcome = await onsubmit({ links });
  }
  /** @param {number} i */
  const resultOf = (i) => outcome?.results.find((r) => r.index === i);
</script>

<Dialog {open} {failure} title={t('sl.batch')} help={t('help.dialog.shortlinkBatch')} {onclose} wide>
  {#if outcome}
    <p class="small no-margin">{t('sl.batchDone', { created: outcome.created, failed: outcome.failed })}</p>
    <div class="table-wrap follows"><table class="table">
      <thead><tr><th>#</th><th>{t('sl.url')}</th><th>{t('sl.slug')}</th></tr></thead>
      <tbody>{#each links as l, i (i)}{const r = $derived(resultOf(i))}<tr>
        <td class="num">{i + 1}</td>
        <td class="truncate small cap-3xl" title={l.url}>{l.url}</td>
        <td>{#if r?.link}<a href="/atc-shortlink/{sid}/links/{r.link.code}"><code>{r.link.code}</code></a>{:else if r?.error}<StatusBadge status="failed" label={r.error.message ?? r.error.code} />{:else}–{/if}</td>
      </tr>{/each}</tbody>
    </table></div>
  {:else}
    <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); submit(); }}>
      <div class="field"><FieldLabel for="sb-lines" help={t('help.sl.batchLines')}>{t('sl.batchLines')}</FieldLabel><textarea id="sb-lines" class="textarea mono" rows="10" placeholder="https://example.com/spring-sale&#10;https://example.com/docs docs" bind:value={text} spellcheck="false" aria-invalid={tooMany ? 'true' : undefined}></textarea>{#if tooMany}<span class="error">{t('sl.batchTooMany')}</span>{:else}<span class="xs faint">{t('sl.batchCount', { n: links.length })}</span>{/if}</div>
      <LinkSettingsFields bind:v {sid} p="sb" {dateError} />
    </form>
  {/if}
  {#snippet footer()}
    <button class="btn" type="button" onclick={onclose} disabled={busy}>{outcome ? t('common.close') : t('common.cancel')}</button>
    {#if !outcome}<button class="btn primary" type="button" onclick={() => formEl?.requestSubmit()} disabled={busy || !links.length || tooMany || LinkSettings.problems(v).any}>{t('sl.batchCreate', { n: links.length })}</button>{/if}
  {/snippet}
</Dialog>

<style>
  .no-margin { margin: 0; }
</style>
