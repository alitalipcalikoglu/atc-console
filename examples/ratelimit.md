# Rate limits from the console

**Rate limits** page (one per configured `atc-ratelimit` service): totals for the last 24 hours (allowed, denied with the deny rate, live counters and database size, and which counter backend runs: SQLite, or memory with its flush caveat) and every policy with its windows (`100/1min`, `20,000/1d`), override count, active subjects and 24-hour decisions. Viewers look; admins manage.

**Create policy** asks for a name (permanent), a description and the windows: each row is "limit / duration unit"; up to five rows with distinct lengths. Two rows with the same length, a negative limit or a zero duration are flagged inline and block saving.

## The policy page

The header shows the description, the windows and who created the policy. Four stats follow: allowed and denied in 24 hours (with the deny rate), active subjects, overrides.

**Decisions (hourly)** draws allowed and denied per hour for the last 24 hours, 3 days or 7 days (the range is kept in the URL). Hover a bar for the hour's numbers.

**Look up a subject**: type an identifier (or click one in *Top consumers* or *Overrides*) to see, per window, what is left, what is used and when the window resets, plus a badge when the subject is blocked or has an override. Admins can **Add override** / **Edit override** for that subject and **Reset usage** (confirmation), which removes the subject's counters so the next request starts from zero.

**Top consumers** lists the subjects with the highest usage right now in one window of the policy (switch windows with the segment control; **Load more** continues the ranking, and the policy list pages the same way).

**Overrides** lists the subjects with custom limits or a block, with note and expiry (expired ones are marked until the service's cleanup removes them). Per row: **Edit override**, **Delete override** (confirmation; the subject returns to the policy limits, its usage is kept).

**Add override** (app bar or lookup panel): subject, kind (**Custom limits** with the same windows editor, prefilled from the policy, or **Block**), note, optional expiry. Saving replaces any existing override for that subject. **Block** asks for confirmation first, and so does a custom limit or capacity of 0, which blocks too.

Actions in the app bar: **Edit** (description and windows; only changed fields are sent), **Add override**, and under ⋯: **Delete policy** (typed confirmation; removes overrides, counters and statistics; services checking the policy get 404 afterwards).

## Recorded in the console log

`atc-ratelimit.policy.create`, `atc-ratelimit.policy.update` (the patch), `atc-ratelimit.policy.delete`, `atc-ratelimit.override.set` (policy and body), `atc-ratelimit.override.delete`, `atc-ratelimit.subject.reset`, `atc-ratelimit.check` (a consuming check run through the console API).

## Algorithms, dry run, blocks and bulk reset (v1.39)

**Algorithm.** The policy form offers sliding windows, token bucket (capacity and refill per second) and leaky bucket (capacity and drain per second). Changing the algorithm of an existing policy forgets its counters and overrides, so it asks for the policy name to be typed. A bucket override sets its own capacity and optional rate; capacity 0 blocks.

**Dry run.** A dry-run policy counts checks and reports `wouldDeny` but never denies. The list shows a "Dry run" badge and a stat of dry-run denials.

**Blocks.** On a policy page, **Block subject** refuses a subject (reason and expiry optional) without counting its checks. Blocking an already blocked subject replaces its reason and expiry. Lifting asks for confirmation. `POST /api/services/:id/atc-ratelimit/policies/:p/blocks` answers 201 for a new block and 200 for a replaced one. **Block subject** and editing a block ask for confirmation before anything is sent.

**Bulk reset.** Under ⋯, **Reset counters in bulk** takes up to 500 subjects (one per line) or every subject, then asks for confirmation. Overrides and blocks stay.

Recorded: `atc-ratelimit.block.create` (with `replaced`), `atc-ratelimit.block.delete`, `atc-ratelimit.subject.reset_bulk` (counts only, never the subject list).

## Subjects

A subject may be any printable text up to 200 characters (an e-mail address, a path, non-ASCII). A subject that is exactly `.` or `..` cannot be addressed in a URL, so the console refuses to look it up, reset it or change its override.
