-- Dashboard (PR C): what a resume card needs without reading `data`, the page
-- breaks the editor measured, and the dismissible getting-started strip.
--
-- resumes.card: a small summary written by the server on every write (save,
-- create, duplicate, import): a version number, the strength score and hints,
-- the placeholder count, the template, and a trimmed copy of page 1 for the
-- thumbnail. Derived from `data` (same owner, same RLS); the app recomputes a
-- card that is missing or older than its current version, and validates it on
-- read, so a row written directly with the public key can only confuse its own
-- owner's dashboard.
--
-- resumes.page_breaks: { key, breaks } where key is the layout hash of the
-- document the breaks were measured on (the server computes it from `data`
-- itself) and breaks the block indexes that start pages 2, 3, ... ([] = one
-- page). The PDF route uses them only when the key still matches; its
-- overflow guard still applies.
--
-- Both are metadata: the resumes_set_updated_at trigger (content columns
-- only) is unchanged, so writing them never bumps updated_at.

-- CHECK constraints pass on NULL, and `jsonb_typeof(x -> 'missing')` is NULL,
-- so every condition below tests presence explicitly (`?`) and the whole
-- expression is wrapped in coalesce(..., false): a missing field is refused,
-- never waved through. `case` guarantees jsonb_array_length only ever sees an
-- array (AND doesn't promise evaluation order).

alter table public.resumes
  add column card jsonb
    check (
      card is null
      or coalesce(
        jsonb_typeof(card) = 'object'
        and card ? 'v'
        and jsonb_typeof(card -> 'v') = 'number'
        and octet_length(card::text) <= 16384,
        false
      )
    ),
  add column page_breaks jsonb
    check (
      page_breaks is null
      or coalesce(
        case
          when jsonb_typeof(page_breaks) = 'object'
            and page_breaks ? 'key'
            and page_breaks ? 'breaks'
            and jsonb_typeof(page_breaks -> 'key') = 'string'
            and jsonb_typeof(page_breaks -> 'breaks') = 'array'
          then jsonb_array_length(page_breaks -> 'breaks') <= 50
            and octet_length(page_breaks::text) <= 1024
          else false
        end,
        false
      )
    );

-- The getting-started strip stays dismissed on every device. Users may write
-- only this new column (plus the three they could already write); plan_id,
-- credits and the consent columns stay server-only.
alter table public.profiles
  add column getting_started_dismissed_at timestamptz;

grant update (getting_started_dismissed_at) on table public.profiles to authenticated;
