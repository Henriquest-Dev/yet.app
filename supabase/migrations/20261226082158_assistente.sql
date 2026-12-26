-- Tarefas soltas e memórias do assistente, com as mesmas regras das outras tabelas.
create table public.notes (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 20000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  primary key (owner_id, id)
);
create index notes_rev on public.notes (owner_id, rev);
create trigger notes_before_write before insert or update on public.notes for each row execute function public.yet_before_write();
alter table public.notes enable row level security;
create policy "ver o que é meu" on public.notes for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.notes for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.notes for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.notes from anon, authenticated;
grant select, insert, update on public.notes to authenticated;

-- Quantos pedidos fez cada pessoa por dia. Só o servidor lê e escreve; nunca guarda conversas.
create table public.ai_usage (
  owner_id uuid not null references auth.users (id) on delete cascade,
  day date not null default (now() at time zone 'utc')::date,
  kind text not null check (kind in ('texto', 'voz')),
  n integer not null default 1,
  primary key (owner_id, day, kind)
);
alter table public.ai_usage enable row level security;
create policy "ninguém pela aplicação" on public.ai_usage for all to anon, authenticated using (false) with check (false);
revoke all on public.ai_usage from anon, authenticated;
grant select, insert, update on public.ai_usage to service_role;

-- Conta um pedido e diz se ainda cabe no limite do dia. Uma só instrução: pedidos simultâneos não passam à frente.
create function public.ai_take(p_owner uuid, p_kind text, p_max integer) returns boolean
language sql set search_path = '' as $$
  with t as (
    insert into public.ai_usage as u (owner_id, kind) values (p_owner, p_kind)
    on conflict (owner_id, day, kind) do update set n = u.n + 1 where u.n < p_max
    returning 1
  )
  select exists (select 1 from t)
$$;
revoke all on function public.ai_take(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.ai_take(uuid, text, integer) to service_role;
