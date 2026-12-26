-- Trava a criação de contas em massa. Só o servidor lê e escreve aqui.
create table public.signup_usage (
  key text not null check (length(key) <= 64),
  hour timestamptz not null default date_trunc('hour', now()),
  n integer not null default 1,
  primary key (key, hour)
);
alter table public.signup_usage enable row level security;
create policy "ninguém pela aplicação" on public.signup_usage for all to anon, authenticated using (false) with check (false);
revoke all on public.signup_usage from anon, authenticated;
grant select, insert, update, delete on public.signup_usage to service_role;

create function public.signup_take(p_key text, p_max integer) returns boolean
language sql set search_path = '' as $$
  delete from public.signup_usage where hour < now() - interval '1 day';
  with t as (
    insert into public.signup_usage as u (key) values (p_key)
    on conflict (key, hour) do update set n = u.n + 1 where u.n < p_max
    returning 1
  )
  select exists (select 1 from t)
$$;
revoke all on function public.signup_take(text, integer) from public, anon, authenticated;
grant execute on function public.signup_take(text, integer) to service_role;
