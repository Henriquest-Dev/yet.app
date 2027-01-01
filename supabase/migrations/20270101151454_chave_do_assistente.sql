-- A chave vive encriptada no cofre (Vault). Esta função só responde ao servidor; a chave nunca aparece nas migrações.
create function public.ai_key() returns text
language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'OPENROUTER_API_KEY' limit 1
$$;
revoke all on function public.ai_key() from public, anon, authenticated;
grant execute on function public.ai_key() to service_role;
