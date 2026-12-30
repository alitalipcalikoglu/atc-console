import { goto } from '$app/navigation';

/** Navigation the pages do from code. */
export class Navigation {
  /** The service instance a path belongs to (`/atc-flags/flags-a/…` → `/atc-flags/flags-a`), or the first segment. @param {string} path */
  static instance(path) {
    return path.split(/[?#]/)[0].split('/').slice(0, 3).join('/');
  }

  /**
   * Go on to a page after a change (open what was created, leave what was deleted). The answer may
   * arrive after the user moved to another instance or area; then they stay where they are.
   * @param {string} href
   * @param {string} [from]  where the user is now
   */
  static follow(href, from = location.pathname) {
    if (Navigation.instance(from) !== Navigation.instance(href)) return;
    void goto(href);
  }

  /**
   * Query-string update that preserves the current filesystem route and browser history entry.
   * @param {URL} url
   * @param {Record<string, string|null|undefined>} patch
   */
  static replaceQuery(url, patch) {
    const query = new URLSearchParams(url.searchParams);
    for (const [name, value] of Object.entries(patch)) {
      if (value === null || value === undefined || value === '') query.delete(name);
      else query.set(name, value);
    }
    const serialized = query.toString();
    const next = `${url.pathname}${serialized ? `?${serialized}` : ''}${url.hash}`;
    if (next === `${url.pathname}${url.search}${url.hash}`) return;
    void goto(next, { shallow: true, replace: true });
  }
}
