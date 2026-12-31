<script>
  /**
   * The console's one number field. Binds `number | null` (null = emptied, NaN = not a number) and
   * shows what is wrong right under the input; the form decides whether it can be saved with the same
   * rules through `NumberField.valid`.
   */
  import { NumberField } from '#lib/client/number-field.js';
  import { t } from '#lib/client/i18n.svelte.js';
  /**
   * @typedef {import('#lib/client/number-field.js').NumberRules & {
   *   value: number|null, id?: string, disabled?: boolean, invalid?: boolean, message?: boolean, class?: string,
   *   placeholder?: string, 'aria-label'?: string, onchange?: (value: number|null) => void
   * }} Props `invalid` marks a problem the form found itself; `message={false}` when the form words it.
   */
  /** @type {Props} */
  let { value = $bindable(), min, max, above, integer = true, optional = false, disabled = false, invalid = false, message = true, class: extra = '', id, onchange, ...rest } = $props();
  const problem = $derived(disabled ? null : NumberField.problem(value, { min, max, above, integer, optional }));
  const text = $derived(problem ? t(problem.key, { n: problem.n ?? '' }) : '');
  const errorId = $derived(id && message ? `${id}-error` : undefined);

  /** @param {Event & { currentTarget: HTMLInputElement }} e */
  function read(e) {
    const next = NumberField.read(e.currentTarget);
    value = next;
    onchange?.(next);
  }
  /** Writes a value that was set from outside; what is being typed is left alone. @param {HTMLInputElement} el */
  function show(el) {
    const next = value;
    if (!Number.isNaN(next) && !Object.is(NumberField.read(el), NumberField.value(next))) el.value = next === null || next === undefined ? '' : String(next);
  }
  /** A form's own submit check must refuse the same values. @param {HTMLInputElement} el */
  const refuse = (el) => el.setCustomValidity(text);
</script>

<input {...rest} {id} class={['input', extra]} type="number" data-own-message {min} {max} step={integer ? 1 : 'any'} required={!optional} {disabled}
  aria-invalid={problem || invalid ? 'true' : undefined} aria-describedby={problem ? errorId : undefined} oninput={read} {@attach show} {@attach refuse} />
{#if problem && message}<span class="error" id={errorId} role="alert">{text}</span>{/if}
