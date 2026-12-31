<script>
  /**
   * One shared component at a time, mounted for `verify-components.mjs`. Its props start from `initial`,
   * can be changed from the test, and every callback is recorded in `events`.
   */
  import Confirm from '../../src/lib/components/Confirm.svelte';
  import CopyButton from '../../src/lib/components/CopyButton.svelte';
  import Dialog from '../../src/lib/components/Dialog.svelte';
  import LimitsEditor from '../../src/lib/components/LimitsEditor.svelte';
  import LoadMore from '../../src/lib/components/LoadMore.svelte';
  import RowMenu from '../../src/lib/components/RowMenu.svelte';
  import Switch from '../../src/lib/components/Switch.svelte';
  import Tags from '../../src/lib/components/Tags.svelte';
  import PolicyForm from '../../src/lib/pages/ratelimit/PolicyForm.svelte';
  import OverrideForm from '../../src/lib/pages/ratelimit/OverrideForm.svelte';
  import LinkForm from '../../src/lib/pages/shortlink/LinkForm.svelte';
  import SubscriptionForm from '../../src/lib/pages/webhook/SubscriptionForm.svelte';
  import JobForm from '../../src/lib/pages/scheduler/JobForm.svelte';
  import QueueForm from '../../src/lib/pages/queue/QueueForm.svelte';
  import MonitorForm from '../../src/lib/pages/status/MonitorForm.svelte';
  import FlagForm from '../../src/lib/pages/flags/FlagForm.svelte';

  /** @type {Record<string, any>} */
  const FORMS = { PolicyForm, OverrideForm, LinkForm, SubscriptionForm, JobForm, QueueForm, MonitorForm, FlagForm };
  /** @type {{ name: string, initial: Record<string, any>, events: any[][] }} */
  let { name, initial, events } = $props();
  // svelte-ignore state_referenced_locally
  let props = $state(initial);

  /** @param {Record<string, any>} next */
  export function set(next) { Object.assign(props, next); }
  export function get() { return $state.snapshot(props); }
  /** @param {string} event @param {...any} args */
  const note = (event, ...args) => { events.push([event, ...args]); };
  const items = (/** @type {string} */ menu) => [
    { label: `${menu} edit`, run: () => note('run', `${menu} edit`, document.activeElement?.getAttribute('aria-label')) },
    { label: `${menu} off`, disabled: true, run: () => note('run', `${menu} off`) },
  ];
</script>

{#if name === 'dialog'}
  <button id="opener" onclick={() => { props.open = true; }}>Open</button>
  <Dialog open={props.open} title="First" wide={props.wide} onclose={() => { note('close', 'first'); props.open = false; }}>
    <input id="first-input" />
    <button id="second-opener" onclick={() => { props.second = true; }}>More</button>
    {#snippet footer()}<button id="last">Last</button>{/snippet}
  </Dialog>
  <Dialog open={props.second} title="Second" onclose={() => { note('close', 'second'); props.second = false; }}>
    <input id="inner-input" />
  </Dialog>
{:else if name === 'confirm'}
  <Confirm open={props.open} title="Delete" message="Gone for good" typeWord={props.typeWord} danger={props.danger} busy={props.busy} reasonLabel={props.reasonLabel} onconfirm={(/** @type {string|undefined} */ reason) => note('confirm', ...(reason === undefined ? [] : [reason]))} oncancel={() => { note('cancel'); props.open = false; }} />
{:else if name === 'rowmenu'}
  <div id="outside" style:height="40px">outside</div>
  <div style:position="fixed" style:right="0" style:bottom="0"><RowMenu label="corner" items={items('corner')} /></div>
  <RowMenu label="row" items={items('row')} />
  <RowMenu label="bar">
    <button id="own" onclick={() => note('own')}>Own</button>
    <RowMenu label="nested" items={items('nested')} />
  </RowMenu>
{:else if name === 'loadmore'}
  <LoadMore list={{ cursor: props.cursor, more: props.more, loading: props.loading, loadMore: async () => { note('load'); if (props.fails) throw new Error('page not loaded'); } }} />
{:else if name === 'switch'}
  <Switch checked={props.checked} disabled={props.disabled} busy={props.busy} label="Live" onchange={(next) => note('change', next)} />
{:else if name === 'copy'}
  <CopyButton text="s3cr3t-id" label={props.label} />
{:else if name === 'tags'}
  <div role="presentation" onclick={() => note('row')}>
    <Tags bind:tags={props.tags} id={props.id} onchange={() => note('change')} onpick={props.pick ? (tag) => note('pick', tag) : undefined} />
  </div>
  <button id="elsewhere">Elsewhere</button>
{:else if name === 'limits'}
  <LimitsEditor bind:rows={props.rows} max={props.max} disabled={props.disabled} />
{:else if FORMS[name]}
  {const Form = $derived(FORMS[name])}
  <Form open {...props} onsubmit={(/** @type {any[]} */ ...args) => note('submit', ...$state.snapshot(args))} onclose={() => note('close')} />
{/if}
