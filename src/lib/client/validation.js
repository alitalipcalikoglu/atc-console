import { t } from './i18n.svelte.js';

/**
 * Inline validation for the console's forms. Attached to a `<form>` it turns the browser's native
 * bubbles off and, when the form is submitted with invalid controls, blocks the submit, marks each
 * invalid control (`aria-invalid`), writes a translated message under it inside its `.field` and
 * moves focus to the first one. A marked control is re-checked on every input and the message leaves
 * as soon as the value is valid. The constraints themselves stay on the controls (`required`,
 * `pattern`, `minlength`, `min`, `max`, `type`), so the rules live in the markup and the texts in the
 * dictionary. Nothing happens for a valid form: the page's own `onsubmit` runs as before.
 */
export class FormValidation {
  /** Marker on the message element so a field's own hints are never touched. */
  static MARK = 'data-validation';

  /**
   * Svelte attachment: `<form {@attach FormValidation.attach}>`.
   * @param {HTMLFormElement} form
   */
  static attach(form) {
    form.noValidate = true;
    /** @param {SubmitEvent} e */
    const onSubmit = (e) => {
      if (form.checkValidity()) { FormValidation.clear(form); return; }
      e.preventDefault();
      e.stopImmediatePropagation();
      FormValidation.mark(form)[0]?.focus();
    };
    /** @param {Event} e */
    const onInput = (e) => {
      const control = /** @type {HTMLElement} */ (e.target);
      if (FormValidation.isControl(control) && control.getAttribute('aria-invalid') === 'true') FormValidation.show(control);
    };
    form.addEventListener('submit', onSubmit, true);
    form.addEventListener('input', onInput, true);
    form.addEventListener('change', onInput, true);
    return () => {
      form.removeEventListener('submit', onSubmit, true);
      form.removeEventListener('input', onInput, true);
      form.removeEventListener('change', onInput, true);
    };
  }

  /**
   * @param {EventTarget|null} node
   * @returns {node is HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement}
   */
  static isControl(node) {
    return node instanceof HTMLInputElement || node instanceof HTMLSelectElement || node instanceof HTMLTextAreaElement;
  }

  /**
   * Shows or clears the message of every control; returns the invalid ones in document order.
   * @param {HTMLFormElement} form
   */
  static mark(form) {
    /** @type {(HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement)[]} */
    const invalid = [];
    for (const control of form.elements) {
      if (!FormValidation.isControl(control) || !control.willValidate) continue;
      FormValidation.show(control);
      if (!control.validity.valid) invalid.push(control);
    }
    return invalid;
  }

  /** @param {HTMLFormElement} form */
  static clear(form) {
    for (const control of form.elements) if (FormValidation.isControl(control) && control.getAttribute('aria-invalid') === 'true') FormValidation.show(control);
  }

  /**
   * Writes the control's current message under it, or removes it when the value is valid.
   * @param {HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement} control
   */
  static show(control) {
    // A component that words its own message (NumberInput) is left to it.
    if (control.dataset.ownMessage !== undefined) return;
    const field = control.closest('.field') ?? control.parentElement;
    const id = `${control.id || control.name || 'control'}-error`;
    let message = field?.querySelector(`[${FormValidation.MARK}]`);
    if (control.validity.valid) {
      control.removeAttribute('aria-invalid');
      if (message) { message.remove(); if (control.getAttribute('aria-describedby') === id) control.removeAttribute('aria-describedby'); }
      return;
    }
    control.setAttribute('aria-invalid', 'true');
    if (!message) {
      message = document.createElement('p');
      message.className = 'error';
      message.id = id;
      message.setAttribute(FormValidation.MARK, '');
      message.setAttribute('role', 'alert');
      (field ?? control.parentElement)?.append(message);
      control.setAttribute('aria-describedby', id);
    }
    message.textContent = FormValidation.message(control);
  }

  /**
   * The translated text for the first failing constraint. A `title` on the control wins for a
   * pattern mismatch, so a form can describe the expected format in its own words.
   * @param {HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement} control
   */
  static message(control) {
    const v = control.validity;
    const n = (/** @type {string|number} */ x) => ({ n: String(x) });
    if (v.valueMissing) return t('form.required');
    if (v.tooShort && 'minLength' in control) return t('form.tooShort', n(control.minLength));
    if (v.tooLong && 'maxLength' in control) return t('form.tooLong', n(control.maxLength));
    if (v.patternMismatch) return control.title || t('form.pattern');
    if (v.typeMismatch || v.badInput) return t('form.type');
    if (v.rangeUnderflow && 'min' in control) return t('form.min', n(control.min));
    if (v.rangeOverflow && 'max' in control) return t('form.max', n(control.max));
    if (v.stepMismatch) return t('form.step');
    return t('form.invalid');
  }
}
