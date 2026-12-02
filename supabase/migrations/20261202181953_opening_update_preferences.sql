-- Consent is off for all existing registrations until explicitly chosen.
alter table public.braxy_preopening_profiles
  add column opening_updates boolean not null default false,
  add column opening_updates_changed_at timestamptz;
comment on column public.braxy_preopening_profiles.opening_updates
  is 'Customer choice for opening announcement emails; managed through verified account preferences.';
