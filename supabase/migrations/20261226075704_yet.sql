-- Yet.: uma tabela por entidade. Cada linha pertence a uma pessoa e só ela a vê.
-- `doc` guarda a entidade tal como a aplicação a usa; `rev` ordena as mudanças para a sincronização.
-- Apagar deixa apenas uma marca sem conteúdo (`doc` nulo), para os outros dispositivos saberem.

create sequence public.yet_rev as bigint;

create function public.yet_before_write() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    -- Um elemento apagado não volta, e uma versão antiga nunca substitui uma mais recente.
    if old.deleted_at is not null or (new.deleted_at is null and new.updated_at < old.updated_at) then
      return null;
    end if;
    new.owner_id := old.owner_id;
    new.id := old.id;
  end if;
  if new.deleted_at is not null then
    new.doc := null;
  elsif new.doc is null then
    raise exception 'doc em falta' using errcode = '23502';
  end if;
  new.rev := nextval('public.yet_rev');
  return new;
end $$;
revoke all on function public.yet_before_write() from public;
grant usage on sequence public.yet_rev to authenticated;

-- As treze tabelas têm a mesma forma e as mesmas regras. Só muda o que cada uma liga ou não deixa repetir.
do $do$
declare
  t record;
begin
  for t in
    select * from (values
      ('profile', '', ''),
      ('goals', '', ''),
      ('plans', 'goal', 'goal_id'),
      ('steps', 'goal', ''),
      ('sessions', 'goal', ''),
      ('records', 'goal', ''),
      ('events', 'goal', 'key'),
      ('reflections', 'goal', ''),
      ('moods', '', 'day'),
      ('skills', '', ''),
      ('ratings', 'skill', ''),
      ('rests', '', ''),
      ('reminders', 'goal', 'goal_id')
    ) as x (name, parent, only_one)
  loop
    execute format($q$
      create table public.%1$I (
        owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
        id text not null check (length(id) between 1 and 100),
        doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
        updated_at timestamptz not null,
        deleted_at timestamptz,
        rev bigint not null default 0,
        primary key (owner_id, id)
      );
      create index %2$I on public.%1$I (owner_id, rev);
      create trigger %3$I before insert or update on public.%1$I for each row execute function public.yet_before_write();
      alter table public.%1$I enable row level security;
      create policy "ver o que é meu" on public.%1$I for select to authenticated using (owner_id = (select auth.uid()));
      create policy "criar o que é meu" on public.%1$I for insert to authenticated with check (owner_id = (select auth.uid()));
      create policy "mudar o que é meu" on public.%1$I for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
      revoke all on public.%1$I from anon, authenticated;
      grant select, insert, update on public.%1$I to authenticated;
    $q$, t.name, t.name || '_rev', t.name || '_before_write');
    if t.parent <> '' then
      execute format(
        'alter table public.%1$I add column %2$I text generated always as (doc ->> %3$L) stored,
           add foreign key (owner_id, %2$I) references public.%4$I (owner_id, id)',
        t.name, t.parent || '_id', t.parent || 'Id', t.parent || 's');
    end if;
    if t.only_one in ('key', 'day') then
      execute format('alter table public.%1$I add column %2$I text generated always as (doc ->> %2$L) stored', t.name, t.only_one);
    end if;
    if t.only_one <> '' then
      execute format('alter table public.%1$I add unique (owner_id, %2$I)', t.name, t.only_one);
    end if;
    if t.parent <> '' and t.only_one <> t.parent || '_id' then
      execute format('create index %1$I on public.%2$I (owner_id, %3$I)', t.name || '_' || t.parent || '_id', t.name, t.parent || '_id');
    end if;
  end loop;
end $do$;
