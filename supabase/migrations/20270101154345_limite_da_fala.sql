-- A voz natural tem o seu próprio limite diário.
alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check check (kind in ('texto', 'voz', 'fala'));
