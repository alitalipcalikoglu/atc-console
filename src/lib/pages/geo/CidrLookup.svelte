<script>
  import { FormValidation } from '#lib/client/validation.js';
  /** Look up up to 100 networks at once: the record that answers each (`matchedNetwork`), whether the range is wider than it, flags and location. */
  import Panel from '#lib/components/Panel.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import IpFlags from '#lib/components/IpFlags.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import { api } from '#lib/client/api.js';
  import { t, i18n } from '#lib/client/i18n.svelte.js';
  const MAX = 100;
  const EXAMPLE = '81.5.0.0/16\n2a02:6b8::/32\n203.0.113.9';
  /** @type {{ sid: string }} */
  let { sid } = $props();
  let text = $state('');
  /** @type {any} */ let result = $state(null);
  /** @type {unknown} */ let error = $state(null);
  let busy = $state(false);
  const cidrs = $derived([...new Set(text.split('\n').map((s) => s.trim()).filter(Boolean))]);
  const valid = $derived(cidrs.length > 0 && cidrs.length <= MAX && cidrs.every((c) => c.length >= 2 && c.length <= 64));
  async function lookup() {
    if (!valid) return;
    busy = true;
    try { result = await api.post(`/services/${sid}/atc-geo/ip/cidr`, { cidrs, lang: i18n.lang }); error = null; } catch (e) { error = e; result = null; } finally { busy = false; }
  }
  /** @param {any} r */
  const place = (r) => [r?.city?.name, r?.region?.name, r?.country?.code].filter(Boolean).join(', ');
</script>

<Panel title={t('ge.cidr')} bodyClass="stack">
  <form {@attach FormValidation.attach} class="stack" onsubmit={(e) => { e.preventDefault(); lookup(); }}>
    <div class="field">
      <FieldLabel for="ge-cidr" help={t('help.ge.cidr')}>{t('ge.cidrLabel')}</FieldLabel>
      <textarea id="ge-cidr" class="textarea mono" rows="4" bind:value={text} placeholder={EXAMPLE} required></textarea>
      {#if cidrs.length > MAX}<span class="error">{t('ge.cidrTooMany', { n: MAX })}</span>{:else}<span class="hint">{t('ge.cidrCount', { n: cidrs.length, max: MAX })}</span>{/if}
    </div>
    <div><button type="submit" class="btn" disabled={!valid || busy}><Icon name="search" size={16} /> {t('ge.lookup')}</button></div>
  </form>
  {#if error}<ErrorBox error={error} onretry={lookup} />
  {:else if result}
    <div class="table-wrap"><table class="table">
      <thead><tr><th>{t('ge.network')}</th><th>{t('ge.matched')}</th><th>{t('ge.location')}</th><th>{t('ge.flags')}</th></tr></thead>
      <tbody>
        {#each result.items as it, i (i)}
          <tr>
            <td class="mono small">{it.ok ? it.result.network : it.cidr}</td>
            {#if it.ok}
              <td class="mono small">{it.result.matchedNetwork ?? '–'}{#if it.result.spansMultiple} <span class="badge warn" title={t('ge.spansHint')}>{t('ge.spans')}</span>{/if}</td>
              <td class="small">{place(it.result.lookup) || (it.result.lookup.found ? '–' : t('ge.notFound'))}</td>
              <td><span class="row wrap" style="gap:4px"><IpFlags flags={it.result.lookup.flags} />{#if !it.result.lookup.flags?.length}<span class="faint">–</span>{/if}</span></td>
            {:else}
              <td colspan="3"><StatusBadge status="invalid" label={it.error.code} /> <span class="small faint">{it.error.message}</span></td>
            {/if}
          </tr>
        {/each}
      </tbody>
    </table></div>
  {:else}<p class="small faint" style="margin:0">{t('ge.cidrHint')}</p>{/if}
</Panel>
