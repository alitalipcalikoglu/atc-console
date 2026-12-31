# Content from the console

**Content** page (one per configured `atc-content` service): five stats (namespaces with the locale count, keys, missing translations, values that block publishing, last publish with namespace and release) and the namespace list (name, locales, keys, missing, latest release with an *Unpublished changes* badge, publish time). **New namespace** (app bar, admin) asks for the name (permanent), the default locale and a description, then opens the namespace.

## The namespace page

The header card shows whether bundles serve the draft (*Up to date*), an older state (*Unpublished changes*) or nothing yet (*Not published*), the latest release, and how many values block publishing.

**Locales** lists every locale with its lookup chain (`tr-CY → tr → en`) and missing count; clicking the count filters the key table to that locale. Per row (admin, not the default): **Fallback** (pick another locale or none; cycles are refused by the service), **Make default** (confirmation: keys without a value in the new default then block publishing) and **Delete locale** (typed confirmation; refused while another locale falls back to it).

**Keys** has a search box and a *Missing in …* filter (both kept in the URL), a status badge per key (*complete*, *n/m locales*, *placeholder mismatch*) and paging. Clicking a key opens the editor: description and one field per locale, default first, with the default value's `{placeholders}` listed. Only changed fields are sent; an empty field removes that locale's value. A save that leaves other locales with different placeholders is accepted with a notice naming them; a translation with the wrong placeholders is refused with the service's message. **Delete key** (typed confirmation) is in the editor footer. **Add key** creates one. A key somebody else changed while it was open is marked field by field, with the stored text and a button to take it; saving reads the key again first, and **Add key** refuses a name that already exists.

**Review**: the locale table counts values pending review per locale (and rejected ones); clicking a count filters the key table. The key table also has a *Pending review in …* / *Rejected in …* filter. In the key editor each value shows its review state, who reviewed it and the note; **Approve** and **Reject** (admin) act on the value as shown, so a value someone changed meanwhile is skipped with a message. Whoever wrote a value cannot review it: the console sends the signed-in admin's name, so two admins review each other. With `PUBLISH_REQUIRES_REVIEW=true` on the service, publishing waits until every value is approved.

Values may use ICU messages (`{count, plural, one {# item} other {# items}}`); the service checks the plural categories of each locale and the editor lists the argument names of the default value.

**Releases** lists releases newest first (note, key count, who and when, *rollback of #n*). Per older release (admin): **Roll back to this release** (confirmation; publishes that content as a new release and keeps the draft) and **Roll back and restore draft** (danger confirmation; also replaces the draft, unpublished edits are lost).

## History, comments and review assignment (v1.40)

Opening a key shows **History** (value changes newest first with actor and reason: edit, import, removal, restore, machine translation; filter by locale; **Load more**) and **Comments** (a note and an optional media id of a screenshot; delete asks for confirmation and is allowed for the author or an admin key). Each locale in the review block has an **Assignee** field; clearing it removes the assignment. **Suggestions** under a translation asks the translation memory for similar default texts and their translations (on demand, nothing polls) and **Use** copies one into the field. When the service lists the `machine-translation` capability a **Machine translate** button appears per non-default locale (confirmation; the answer is stored as pending review with the origin shown as a badge).

The **Reviews** page (app bar of the namespace list) lists review items of all namespaces and filters by assignee, state and namespace; a row opens the review to assign it.

**Compare releases** (Releases panel) picks two releases and lists added, removed and changed values; a notice says when the service cut the result short.

Console log: `atc-content.comment.create`, `atc-content.comment.delete`, `atc-content.review.assign`, `atc-content.translation.mt`.

**Import** has a mode: *merge* keeps keys missing from the file, *replace* removes them. **Preview** runs the import as a dry run and lists the keys a replace would remove; the real replace needs the namespace name typed.

## App bar

- **Publish** (admin, confirmation naming the next release number). When placeholders drifted the service refuses with `UNPUBLISHABLE`; the toast says how many values must be fixed and the *placeholder mismatch* badges in the key table show which.
- **Import** (admin): pick a locale, paste or choose a JSON file (flat or nested). After the import the dialog shows added / updated / unchanged / invalid and the first invalid entries with reasons. The console accepts imports up to 2 MiB per request (other console requests stay at 64 KiB); import larger files directly against the service.
- **Export**: locale, *Draft* or *Published*, *Flat* or *Nested*; **Load** shows the JSON with copy and download.
- ⋯ (admin): **Edit namespace** (description, default locale) and **Delete namespace** (typed confirmation; deletes every release, bundles answer 404 at once).

## Recorded in the console log

`atc-content.namespace.create`, `atc-content.namespace.update` (the patch), `atc-content.namespace.delete`, `atc-content.locale.upsert` (locale, fallback), `atc-content.locale.delete`, `atc-content.key.upsert` (changed locales; never the text), `atc-content.key.delete`, `atc-content.translations.import` (locale and counts), `atc-content.release.publish` (release), `atc-content.release.rollback` (new release, source release, restoreDraft), `atc-content.value.review` (decision, updated, skipped).
