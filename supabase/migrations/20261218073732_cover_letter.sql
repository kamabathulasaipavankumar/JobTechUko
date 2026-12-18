-- Like application_email, this is owner-only metadata. The existing
-- updated_at trigger watches only data, title and template_id.
alter table public.resumes
  add column cover_letter jsonb
    constraint resumes_cover_letter_check check (
      cover_letter is null
      or coalesce(
        jsonb_typeof(cover_letter) = 'object'
        and jsonb_typeof(cover_letter -> 'v') = 'number'
        and octet_length(cover_letter::text) <= 16384,
        false
      )
    );

comment on column public.resumes.cover_letter is
  'Draft cover letter for a tailored copy. Metadata validated by CoverLetterSchema.';
