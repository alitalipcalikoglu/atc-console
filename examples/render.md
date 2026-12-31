# Render templates from the console

**Render** page (one per configured `atc-render` service): five stats (templates; renders in the last 24 hours with how many went to media; failures in the last 24 hours; average render time; pages and bytes in the last 24 hours) and the template list (name, description, latest version, last change). **New template** (app bar, admin) asks for a name (permanent) and a description and creates version 1 from a small starter layout, then opens the template.

## The template page

Two panels side by side (stacked on phones):

**Layout editor.** The layout JSON (filled with the latest version when the page opens) and a sample data JSON. Both are checked as you type; invalid JSON is shown under the field and disables the buttons. **Load into editor** on any version replaces the editor content with that version, after a confirmation when the editor holds unpublished changes.

**Versions.** Every version, newest first, with its note, author and time.

App bar:

- **Preview PDF** (admin): sends the editor layout and sample data to the render service and downloads the PDF through the console's relay (`POST /api/services/<sid>/atc-render/preview`): an attachment named `<template>-preview.pdf`, sandboxed and never cached; nothing is saved. When the service rejects the layout, a box under the editor lists each problem with its path (for example `/layout/blocks/3/level must be one of the allowed values`, or `blocks[2].rows` for data that does not fit the layout).
- **Publish as new version** (admin, confirmation naming the next number): the editor content, with the optional note, becomes the new latest version. Callers that do not pin a version use it at once.
- ⋯ (admin): **Edit description** and **Delete template** (typed confirmation with the template name; every version goes, callers get 404, PDFs already stored in media stay).

Layouts, sample data and render data go through the console up to 4 MiB, the service's default `BODY_LIMIT` (other console requests stay at 64 KiB); the service's own `MAX_LAYOUT_BYTES` still applies to a layout. The PDF download has no total time limit, only a limit on pauses, and `atc-render.job.download` records that it started, not that it completed.

## Render jobs

**Render jobs** (app bar of the Render page) lists the background renders the console queued, newest first, with a status filter (queued, running, succeeded, failed, cancelled) and load more. Only jobs queued with the console's own key appear; applications see their own through the API.

From a template page, ⋯ → **Queue render** opens a dialog: file name (optional), whether the PDF goes to atc-media as a private file, and the data JSON (pre-filled with the editor's sample data). The job is queued with the template's latest version pinned and its page opens.

The job page shows state, pages, size, where the PDF lives, template and version, times, the completion-event delivery (`Event`: sent, failed, pending or off) and the error of a failed job. The job list shows the same badge. App bar: **Download PDF** (admin; streamed through `GET /api/services/<sid>/atc-render/renders/<id>/pdf`, an attachment, sandboxed, never cached), **Open PDF** for jobs whose PDF is stored in media (admin; signs a fresh short-lived link through `GET /api/services/<sid>/atc-render/renders/<id>/url`, recorded as `atc-render.job.url`, and opens it in a new tab; the link in the job view itself expires), **Cancel job** (admin, confirmation) while the job is still queued; a running job finishes. **Audit** opens the audit events about the job.

## Cancel, PDF/A, sample data and page numbers (v1.40)

- A **queued or running** render job can be cancelled from its page (confirmation); a running render is stopped at once and no file is stored.
- The render form has a **PDF/A** switch; the job page shows a PDF/A badge.
- Every published version can carry **sample data**: the data editor of the template page is filled from the loaded version, and **Save data as sample** stores the editor content with the next version. **Preview stored version** (⋯) renders the stored version with its sample data through the console without storing anything.
- Console log: `atc-render.job.cancel`, `atc-render.template.preview`.
- **Page numbers** (⋯) edits the layout's `pageNumbers`: style (digits, roman, letters), first number, a format with `{n}` and `{total}`, capitals. It only changes the layout text until the version is published.

## Fonts

The Render page lists the font families the service loaded from `FONTS_DIR` plus the built-in default (`dejavu`); a layout names one in `page.font`. Adding a family means dropping a TrueType file on the render host; the console only shows what is there.

## Recorded in the console log

`atc-render.template.create`, `atc-render.template.update`, `atc-render.template.delete`, `atc-render.version.create` (version), `atc-render.document.preview` (block count; never the data), `atc-render.job.create` (template, version, store), `atc-render.job.cancel`, `atc-render.job.download`.
