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

-- profile
create table public.profile (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  primary key (owner_id, id)
);
create index profile_rev on public.profile (owner_id, rev);
create trigger profile_before_write before insert or update on public.profile for each row execute function public.yet_before_write();
alter table public.profile enable row level security;
create policy "ver o que é meu" on public.profile for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.profile for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.profile for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.profile from anon, authenticated;
grant select, insert, update on public.profile to authenticated;

-- goals
create table public.goals (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  primary key (owner_id, id)
);
create index goals_rev on public.goals (owner_id, rev);
create trigger goals_before_write before insert or update on public.goals for each row execute function public.yet_before_write();
alter table public.goals enable row level security;
create policy "ver o que é meu" on public.goals for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.goals for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.goals for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.goals from anon, authenticated;
grant select, insert, update on public.goals to authenticated;

-- plans
create table public.plans (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  goal_id text generated always as (doc ->> 'goalId') stored,
  primary key (owner_id, id),
  foreign key (owner_id, goal_id) references public.goals (owner_id, id),
  unique (owner_id, goal_id)
);
create index plans_rev on public.plans (owner_id, rev);
create trigger plans_before_write before insert or update on public.plans for each row execute function public.yet_before_write();
alter table public.plans enable row level security;
create policy "ver o que é meu" on public.plans for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.plans for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.plans for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.plans from anon, authenticated;
grant select, insert, update on public.plans to authenticated;

-- steps
create table public.steps (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  goal_id text generated always as (doc ->> 'goalId') stored,
  primary key (owner_id, id),
  foreign key (owner_id, goal_id) references public.goals (owner_id, id)
);
create index steps_rev on public.steps (owner_id, rev);
create index steps_goal_id on public.steps (owner_id, goal_id);
create trigger steps_before_write before insert or update on public.steps for each row execute function public.yet_before_write();
alter table public.steps enable row level security;
create policy "ver o que é meu" on public.steps for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.steps for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.steps for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.steps from anon, authenticated;
grant select, insert, update on public.steps to authenticated;

-- sessions
create table public.sessions (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  goal_id text generated always as (doc ->> 'goalId') stored,
  primary key (owner_id, id),
  foreign key (owner_id, goal_id) references public.goals (owner_id, id)
);
create index sessions_rev on public.sessions (owner_id, rev);
create index sessions_goal_id on public.sessions (owner_id, goal_id);
create trigger sessions_before_write before insert or update on public.sessions for each row execute function public.yet_before_write();
alter table public.sessions enable row level security;
create policy "ver o que é meu" on public.sessions for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.sessions for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.sessions for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.sessions from anon, authenticated;
grant select, insert, update on public.sessions to authenticated;

-- records
create table public.records (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  goal_id text generated always as (doc ->> 'goalId') stored,
  primary key (owner_id, id),
  foreign key (owner_id, goal_id) references public.goals (owner_id, id)
);
create index records_rev on public.records (owner_id, rev);
create index records_goal_id on public.records (owner_id, goal_id);
create trigger records_before_write before insert or update on public.records for each row execute function public.yet_before_write();
alter table public.records enable row level security;
create policy "ver o que é meu" on public.records for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.records for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.records for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.records from anon, authenticated;
grant select, insert, update on public.records to authenticated;

-- events
create table public.events (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  goal_id text generated always as (doc ->> 'goalId') stored,
  key text generated always as (doc ->> 'key') stored,
  primary key (owner_id, id),
  foreign key (owner_id, goal_id) references public.goals (owner_id, id),
  unique (owner_id, key)
);
create index events_rev on public.events (owner_id, rev);
create index events_goal_id on public.events (owner_id, goal_id);
create trigger events_before_write before insert or update on public.events for each row execute function public.yet_before_write();
alter table public.events enable row level security;
create policy "ver o que é meu" on public.events for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.events for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.events for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.events from anon, authenticated;
grant select, insert, update on public.events to authenticated;

-- reflections
create table public.reflections (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  goal_id text generated always as (doc ->> 'goalId') stored,
  primary key (owner_id, id),
  foreign key (owner_id, goal_id) references public.goals (owner_id, id)
);
create index reflections_rev on public.reflections (owner_id, rev);
create index reflections_goal_id on public.reflections (owner_id, goal_id);
create trigger reflections_before_write before insert or update on public.reflections for each row execute function public.yet_before_write();
alter table public.reflections enable row level security;
create policy "ver o que é meu" on public.reflections for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.reflections for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.reflections for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.reflections from anon, authenticated;
grant select, insert, update on public.reflections to authenticated;

-- moods
create table public.moods (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  day text generated always as (doc ->> 'day') stored,
  primary key (owner_id, id),
  unique (owner_id, day)
);
create index moods_rev on public.moods (owner_id, rev);
create trigger moods_before_write before insert or update on public.moods for each row execute function public.yet_before_write();
alter table public.moods enable row level security;
create policy "ver o que é meu" on public.moods for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.moods for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.moods for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.moods from anon, authenticated;
grant select, insert, update on public.moods to authenticated;

-- skills
create table public.skills (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  primary key (owner_id, id)
);
create index skills_rev on public.skills (owner_id, rev);
create trigger skills_before_write before insert or update on public.skills for each row execute function public.yet_before_write();
alter table public.skills enable row level security;
create policy "ver o que é meu" on public.skills for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.skills for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.skills for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.skills from anon, authenticated;
grant select, insert, update on public.skills to authenticated;

-- ratings
create table public.ratings (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  skill_id text generated always as (doc ->> 'skillId') stored,
  primary key (owner_id, id),
  foreign key (owner_id, skill_id) references public.skills (owner_id, id)
);
create index ratings_rev on public.ratings (owner_id, rev);
create index ratings_skill_id on public.ratings (owner_id, skill_id);
create trigger ratings_before_write before insert or update on public.ratings for each row execute function public.yet_before_write();
alter table public.ratings enable row level security;
create policy "ver o que é meu" on public.ratings for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.ratings for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.ratings for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.ratings from anon, authenticated;
grant select, insert, update on public.ratings to authenticated;

-- rests
create table public.rests (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  primary key (owner_id, id)
);
create index rests_rev on public.rests (owner_id, rev);
create trigger rests_before_write before insert or update on public.rests for each row execute function public.yet_before_write();
alter table public.rests enable row level security;
create policy "ver o que é meu" on public.rests for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.rests for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.rests for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.rests from anon, authenticated;
grant select, insert, update on public.rests to authenticated;

-- reminders
create table public.reminders (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 100),
  doc jsonb check (doc is null or (jsonb_typeof(doc) = 'object' and doc ->> 'id' = id and pg_column_size(doc) < 500000)),
  updated_at timestamptz not null,
  deleted_at timestamptz,
  rev bigint not null default 0,
  goal_id text generated always as (doc ->> 'goalId') stored,
  primary key (owner_id, id),
  foreign key (owner_id, goal_id) references public.goals (owner_id, id),
  unique (owner_id, goal_id)
);
create index reminders_rev on public.reminders (owner_id, rev);
create trigger reminders_before_write before insert or update on public.reminders for each row execute function public.yet_before_write();
alter table public.reminders enable row level security;
create policy "ver o que é meu" on public.reminders for select to authenticated using (owner_id = (select auth.uid()));
create policy "criar o que é meu" on public.reminders for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "mudar o que é meu" on public.reminders for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.reminders from anon, authenticated;
grant select, insert, update on public.reminders to authenticated;
