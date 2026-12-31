<script>
  import { Changes } from '#lib/client/changes.js';
  import { FormValidation } from '#lib/client/validation.js';
  /**
   * Plan a maintenance window or change one that has not ended. The same fields both ways; an edit sends
   * only what changed. datetime-local inputs are the viewer's local time. A repeating window repeats
   * every day, week or month; it may not last longer than its period.
   */
  import { untrack } from 'svelte';
  import FieldLabel from '#lib/components/FieldLabel.svelte';
  import NumberInput from '#lib/components/NumberInput.svelte';
  import { NumberField } from '#lib/client/number-field.js';
  import Dialog from '#lib/components/Dialog.svelte';
  import Notice from '#lib/components/Notice.svelte';
  import { t } from '#lib/client/i18n.svelte.js';
  /** @type {{ failure?: import('#lib/client/dialog-error.svelte.js').DialogError, open: boolean, initial?: any, busy?: boolean, onsubmit: (body: Record<string, unknown>) => void, onclose: () => void }} */
  let { open, initial = null, busy = false, onsubmit, onclose, failure = undefined } = $props();
  /** @type {HTMLFormElement|undefined} */
  let formEl = $state();
  /** Period in days of each repeat: a window may not be longer than this. */
  const PERIOD_DAYS = { day: 1, week: 7, month: 28 };
  /** Empty = repeats without a count limit. */
  const COUNT = { min: 2, max: 1000, optional: true };
  const local = (/** @type {Date} */ d) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  let title = $state('');
  let message = $state('');
  let monitors = $state('');
  let startsAt = $state('');
  let endsAt = $state('');
  /** @type {''|'day'|'week'|'month'} */ let every = $state('');
  /** @type {number|null} */ let count = $state(null);
  let until = $state('');
  /** The window's fields as the dialog showed them when it opened. @type {Record<string, unknown>} */
  let opened = $state.raw({});
  const shown = () => ({ title: title.trim(), message: message.trim(), monitors: monitors.split(',').map((m) => m.trim()).filter(Boolean), startsAt, endsAt, every, count: NumberField.value(count), until });
  $effect(() => {
    if (!open) return;
    untrack(() => {
      if (initial) {
        title = initial.title; message = initial.message ?? ''; monitors = (initial.monitors ?? []).join(', ');
        startsAt = local(new Date(initial.startsAt)); endsAt = local(new Date(initial.endsAt));
        every = initial.recurrence?.every ?? ''; count = initial.recurrence?.count ?? null; until = initial.recurrence?.until ? local(new Date(initial.recurrence.until)) : '';
      } else {
        const start = new Date(Date.now() + 3_600_000); start.setMinutes(0, 0, 0);
        title = ''; message = ''; monitors = ''; startsAt = local(start); endsAt = local(new Date(start.getTime() + 3_600_000)); every = ''; count = null; until = '';
      }
      opened = shown();
    });
  });
  const active = $derived(initial?.state === 'active');
  /** The service applies new times of a running window of a series to this occurrence only. */
  const onceOnly = $derived(active && Boolean(initial?.recurrence));
  const monitorList = $derived(monitors.split(',').map((m) => m.trim()).filter(Boolean));
  const monitorsOk = $derived(monitorList.every((m) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(m)));
  const lengthMs = $derived(new Date(endsAt).getTime() - new Date(startsAt).getTime());
  const timesOk = $derived(Boolean(startsAt && endsAt) && lengthMs > 0 && lengthMs <= 30 * 86_400_000 && new Date(endsAt) > new Date());
  const periodOk = $derived(!every || lengthMs <= PERIOD_DAYS[every] * 86_400_000);
  const countOk = $derived(!every || NumberField.valid(count, COUNT));
  const untilOk = $derived(!until || new Date(until) > new Date(startsAt));
  const recurrence = $derived(every ? { every, ...(NumberField.empty(count) ? {} : { count: Number(count) }), ...(until ? { until: new Date(until).toISOString() } : {}) } : null);
  /** The fields that differ from the window being edited (all of them when planning). */
  const body = $derived.by(() => {
    /** @type {Record<string, unknown>} */
    const b = {};
    const monitorsValue = monitorList.length ? monitorList : null;
    if (!initial) {
      Object.assign(b, { title: title.trim(), monitors: monitorsValue, startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString() });
      if (message.trim()) b.message = message.trim();
      if (recurrence) b.recurrence = recurrence;
      return b;
    }
    const changed = Changes.of(shown(), opened);
    if ('title' in changed) b.title = title.trim();
    if ('message' in changed) b.message = message.trim();
    if ('monitors' in changed) b.monitors = monitorsValue;
    if (!active && 'startsAt' in changed) b.startsAt = new Date(startsAt).toISOString();
    if ('endsAt' in changed) b.endsAt = new Date(endsAt).toISOString();
    if ('every' in changed || 'count' in changed || 'until' in changed) b.recurrence = recurrence;
    return b;
  });
  const valid = $derived(title.trim().length > 0 && timesOk && periodOk && monitorsOk && countOk && untilOk && Object.keys(body).length > 0);
</script>

<Dialog help={t('help.dialog.statusMaintenance')} {open} {failure} title={initial ? t('stx.mntEdit') : t('stx.mntCreate')} {onclose}>
  <form {@attach FormValidation.attach} bind:this={formEl} class="stack" onsubmit={(e) => { e.preventDefault(); if (valid) onsubmit(body); }}>
    <div class="field"><FieldLabel for="mnt-title" help={t('help.stx.mntTitle')}>{t('stx.mntTitle')}</FieldLabel><input id="mnt-title" class="input" maxlength="120" required bind:value={title} /></div>
    <div class="field"><FieldLabel for="mnt-message" help={t('help.stx.mntMessage')}>{t('stx.mntMessage')}</FieldLabel><textarea id="mnt-message" class="input" rows="3" maxlength="1000" bind:value={message}></textarea></div>
    <div class="field"><FieldLabel for="mnt-starts" help={t('help.stx.mntStarts')}>{t('stx.mntStarts')}</FieldLabel><input id="mnt-starts" class="input" type="datetime-local" required disabled={active} bind:value={startsAt} />{#if active}<span class="hint">{t('stx.mntActiveStartHint')}</span>{/if}</div>
    <div class="field"><FieldLabel for="mnt-ends" help={t('help.stx.mntEnds')}>{t('stx.mntEnds')}</FieldLabel><input id="mnt-ends" class="input" type="datetime-local" required bind:value={endsAt} aria-invalid={startsAt && endsAt && !timesOk ? 'true' : undefined} />{#if startsAt && endsAt && !timesOk}<span class="error">{t('stx.mntTimesInvalid')}</span>{:else if active}<span class="hint">{t('stx.mntEndNowHint')}</span>{/if}</div>
    {#if onceOnly}<Notice icon="alert">{t('stx.mntOnceOnly')}</Notice>{/if}
    <div class="field"><FieldLabel for="mnt-monitors" help={t('help.stx.mntMonitors')}>{t('stx.mntMonitors')}</FieldLabel><input id="mnt-monitors" class="input mono" placeholder={t('stx.mntAll')} bind:value={monitors} aria-invalid={monitorsOk ? undefined : 'true'} /></div>
    <div class="grid three-cols">
      <div class="field"><FieldLabel for="mnt-every" help={t('help.stx.mntEvery')}>{t('stx.mntRepeat')}</FieldLabel><select id="mnt-every" class="select" bind:value={every}><option value="">{t('stx.mntRepeatNo')}</option>{#each ['day', 'week', 'month'] as e (e)}<option value={e}>{t(`stx.mntEvery.${e}`)}</option>{/each}</select></div>
      {#if every}
        <div class="field"><FieldLabel for="mnt-count" help={t('help.stx.mntCount')}>{t('stx.mntCount')}</FieldLabel><NumberInput id="mnt-count" {...COUNT} bind:value={count} /></div>
        <div class="field"><FieldLabel for="mnt-until" help={t('help.stx.mntUntil')}>{t('stx.mntUntil')}</FieldLabel><input id="mnt-until" class="input" type="datetime-local" bind:value={until} aria-invalid={untilOk ? undefined : 'true'} /></div>
      {/if}
    </div>
    {#if every && !periodOk}<span class="error">{t('stx.mntPeriodInvalid', { days: PERIOD_DAYS[every] })}</span>{/if}
    <button type="submit" class="sr-only">ok</button>
  </form>
  {#snippet footer()}<button class="btn" onclick={onclose} disabled={busy}>{t('common.cancel')}</button><button class="btn primary" onclick={() => formEl?.requestSubmit()} disabled={busy || !valid}>{initial ? t('common.save') : t('stx.mntCreate')}</button>{/snippet}
</Dialog>

<style>
  .three-cols { grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; }
</style>
