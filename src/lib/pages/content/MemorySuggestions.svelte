<script>
  /** Translation memory for one value: similar default-locale texts of other keys with their translation into this locale. Asked for on demand (one button), never polled. */
  import Empty from '#lib/components/Empty.svelte';
  import ErrorBox from '#lib/components/ErrorBox.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import StatusBadge from '#lib/components/StatusBadge.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import { api } from '#lib/client/api.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ sid: string, source: string, target: string, text: string, self?: string, onuse: (value: string) => void }} `self` is the `namespace/key` being edited, left out of its own suggestions */
  let { sid, source, target, text, self = '', onuse } = $props();
  let open = $state(false);
  let busy = $state(false);
  /** @type {any[]|null} */ let items = $state(null);
  /** @type {unknown} */ let error = $state(null);
  async function ask() {
    open = true; busy = true; error = null;
    try {
      const r = /** @type {any} */ (await api.get(`/services/${sid}/atc-content/tm?${new URLSearchParams({ q: text.trim().slice(0, 500), source, target })}`));
      items = r.items.filter((/** @type {any} */ m) => `${m.namespace}/${m.key}` !== self);
    } catch (e) { error = e; items = null; } finally { busy = false; }
  }
</script>

<div class="stack tm">
  <div class="row" style="gap:8px"><button type="button" class="btn sm" onclick={ask} disabled={busy || !text.trim()}><Icon name="search" size={14} /> {t('ct.tmSuggest')}</button>{#if open}<button type="button" class="btn sm ghost" onclick={() => { open = false; }}>{t('common.close')}</button>{/if}</div>
  {#if open}
    {#if error}<ErrorBox error={error} onretry={ask} />
    {:else if busy}<Skeleton rows={2} />
    {:else if items && !items.length}<Empty icon="languages" title={t('ct.tmNone')} desc={t('ct.tmNoneDesc')} />
    {:else if items}
      <ul class="tm-list">
        {#each items as m (m.namespace + '/' + m.key)}
          <li>
            <div class="row wrap" style="gap:6px"><span class="badge plain">{Math.round(m.score * 100)}%</span><code class="xs">{m.namespace}/{m.key}</code><StatusBadge status={m.targetReview} /><span class="grow"></span><button type="button" class="btn sm" onclick={() => onuse(m.target)}>{t('ct.tmUse')}</button></div>
            <p class="xs faint line">{m.source}</p>
            <p class="small line">{m.target}</p>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</div>

<style>
  .tm-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .tm-list li { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 8px 10px; min-width: 0; }
  .line { margin: 4px 0 0; word-break: break-word; }
</style>
