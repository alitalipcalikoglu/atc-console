/**
 * Text form of a subscription's payload filter, one rule per line: `path op value`. Shared by the
 * form (parse) and the detail page (render). Values are JSON-ish scalars: numbers, true/false/null,
 * anything else a string; `in` takes a comma list; `exists` takes no value.
 */
export class WebhookFilter {
  /** @typedef {{ path: string, op: 'eq'|'neq'|'in'|'exists', value?: unknown }} Rule */
  static OPS = ['eq', 'neq', 'in', 'exists'];
  /** @param {string} raw */
  static scalar(raw) {
    const s = raw.trim();
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (s === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
    return s.replace(/^"(.*)"$/, '$1');
  }
  /** @param {unknown} v */
  static text(v) { return typeof v === 'string' ? (/^(true|false|null|-?\d+(\.\d+)?)$/.test(v) || v.includes(',') ? `"${v}"` : v) : JSON.stringify(v); }
  /**
   * @param {string} text
   * @returns {{ value: Rule[] } | { error: string }} the rules, or the first line that does not parse
   */
  static parse(text) {
    /** @type {Rule[]} */ const out = [];
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      const m = /^(\S+)\s+(eq|neq|in|exists)(?:\s+(.+))?$/.exec(line);
      if (!m || !/^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)*$/.test(m[1])) return { error: line };
      const op = /** @type {Rule['op']} */ (m[2]);
      if (op === 'exists') { if (m[3]) return { error: line }; out.push({ path: m[1], op }); continue; }
      if (!m[3]) return { error: line };
      out.push({ path: m[1], op, value: op === 'in' ? m[3].split(',').map((x) => WebhookFilter.scalar(x)) : WebhookFilter.scalar(m[3]) });
    }
    return { value: out };
  }
  /** @param {Rule[]|undefined} rules */
  static render(rules) {
    return (rules ?? []).map((r) => (r.op === 'exists' ? `${r.path} exists` : `${r.path} ${r.op} ${Array.isArray(r.value) ? r.value.map((v) => WebhookFilter.text(v)).join(',') : WebhookFilter.text(r.value)}`)).join('\n');
  }
}
