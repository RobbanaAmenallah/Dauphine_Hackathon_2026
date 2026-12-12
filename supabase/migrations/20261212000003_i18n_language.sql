-- Language metadata for generated, human-readable content (French / Arabic).
-- * educational_recommendations.language: language of the `explanation` text (requester's interface language).
-- * adapted_variants keep their content language inside `content->>'language'`; it is also part of the cache key,
--   so an Arabic request never reuses a cached French variant.
alter table public.educational_recommendations
  add column if not exists language text not null default 'fr' check (language in ('fr', 'ar'));

create index if not exists adapted_variants_content_language_idx
  on public.adapted_variants ((content->>'language'));
