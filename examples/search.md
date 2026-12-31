# Searching from the console

**Search** page (one per configured `atc-search` service): every index with its document count, facet keys, last indexing time and searches served since the service started. Viewers search; admins manage.

**Create index** asks for a name (permanent), description, the three field weights (title / body / tags, used by BM25 ranking) and the facet keys the search page offers as filter groups.

## The index page

A search box (words, `"exact phrase"`, `-excluded`; the last word matches as a prefix) and a sort selector. Results arrive as you type (250 ms debounce, stale responses discarded) and show the highlighted title, a highlighted body snippet, the id, tags and attributes, and the BM25 score. The query as the service ran it appears in the panel header.

**Filters** on the left (stacked above the results on phones) list the index's facet keys with the values and counts found in the current result set; tick values to narrow (OR within a key, AND across keys). Query, sort and filters live in the URL, so a search can be shared or refreshed. A ticked value that no longer occurs in the results stays listed with a count of 0 so it can be unticked.

Clicking a result opens the document: id with copy button, URL, tags, attributes, body, source key and time. **Delete** removes it from the index (confirmation; the source system may re-add it).

Actions in the app bar: **Edit** (description, weights, facet keys; only changed fields are sent), and under ⋯: **Clear index** (typed confirmation; documents removed, definition kept) and **Delete index** (typed confirmation).

## Tuning an index (v1.40)

The index page has a **Search tuning** panel. The **typo tolerance** switch sets the index default (a search can still override it with the selector next to the sort). **Synonyms** and **Stop-words** open an editor with one entry per line (synonyms: words separated by commas, at least two per group); saving replaces the whole list and asks for confirmation when a list already exists. The **Sync** row shows the content release the index was last built from and how far behind it is.

- A search for `kirmzi` with typo tolerance on is answered as `kirmizi`; the notice above the results says so and offers **Search exactly as typed**.
- Field queries (`title:kot`, `-tags:eski`) go straight into the search box; an unknown field is a 400 shown as a toast.
- Numeric ranges: under the search box pick a field, an operator (`>=`, `<=`, `>`, `<`, between, equals) and a value, then **Add filter** (one help tip at the end of the row explains all three; on phones the row wraps as field, operator, value, Add filter); the chip `price=gte:1000` can be removed again.
- **Browse** (next to Search) lists the matching documents without ranking: newest first, or by id when there is a query. It takes the same query box, facet checkboxes and filter builder as Search (never sort, highlight or typo), shows the matching count and pages with **Load more**; changing the query or a filter starts again from the first page.
- Under ⋯: **Check integrity** (the result shows as a status badge on the index card) and **Optimize** (confirmation; merges the full-text segments). Both need an **admin** console key at the search service (`SEARCH_API_KEYS=atc-console:<key>:admin`); with a lesser key the service answers 403 and the console shows its message.

Console log: `atc-search.index.synonyms`, `atc-search.index.stopwords`, `atc-search.index.optimize`, `atc-search.index.integrity`.

## Syncing content now

**Sync content** (app bar of the search page, admin) mirrors one atc-content namespace into its index without waiting for a release event: enter the namespace, confirm, and the dialog shows the index, the release, how many strings were indexed and how many documents it held before (`POST /api/services/:id/atc-search/sync/content/:namespace`, relayed to `POST /v1/sync/content/{namespace}`). The index then holds exactly the release's strings. A release older than the one already mirrored changes nothing and the dialog says so. Texts whose document is over `MAX_DOC_BYTES` are left out: the dialog then shows how many (`oversizedCount`) and lists their ids (`oversized`, the first 100). `SYNC_DISABLED` means the search service has no `CONTENT_URL`; `NAMESPACE_NOT_FOUND` means atc-content does not know the name.

## Recorded in the console log

`atc-search.index.create`, `atc-search.index.update` (the patch), `atc-search.index.clear` (removed count), `atc-search.index.delete`, `atc-search.documents.upsert` (count), `atc-search.document.delete` (index in meta).

`atc-search.content.sync` records the namespace, the release and the counts.

## Ids and large uploads

The add-documents dialog sends a long list in requests of at most 500 documents and 8 MiB (the service's default `BODY_LIMIT`). A document too large for any request is named and nothing is sent; a request that fails stops the upload and the ones before it stay stored.

An id may be any text up to 200 characters, `/`, `%` and non-ASCII included. The exception is an id that is exactly `.` or `..`: every URL parser resolves it away, so `…/documents/..` would mean the index itself. The console refuses it before sending; manage such a document with a client that sends the path as it is, or clear and reload the index.
