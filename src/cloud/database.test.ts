// @vitest-environment node
import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// As migrações reais, num Postgres verdadeiro, com o mínimo do Supabase à volta.
const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'
let pg: PGlite
const as = async <T>(who: string | null, sql: string, args: unknown[] = []) =>
  pg.transaction(async (t) => {
    await t.query(`select set_config('request.sub', $1, true)`, [who ?? ''])
    await t.exec(`set local role ${who ? 'authenticated' : 'anon'}`)
    return (await t.query<T>(sql, args)).rows
  })
const save = (who: string, table: string, id: string, doc: object | null, at = '2026-01-01T10:00:00Z', owner = who) =>
  as<{ rev: string }>(
    who,
    `insert into public.${table} (owner_id, id, doc, updated_at, deleted_at) values ($1, $2, $3, $4, $5)
     on conflict (owner_id, id) do update set doc = excluded.doc, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at returning rev`,
    [owner, id, doc && JSON.stringify({ id, ...doc }), at, doc ? null : at],
  )

beforeAll(async () => {
  pg = new PGlite()
  await pg.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create schema vault; create table vault.decrypted_secrets (name text, decrypted_secret text);
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.sub', true), '')::uuid $$;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id serial primary key, bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    grant usage on schema public, auth, storage to anon, authenticated;
    grant all on storage.objects to anon, authenticated; grant usage on sequence storage.objects_id_seq to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}');
  `)
  for (const f of readdirSync('supabase/migrations').sort())
    await pg.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'))
}, 40_000)
afterAll(() => pg.close())

describe('base de dados', () => {
  it('protege todas as tabelas', async () => {
    const { rows } = await pg.query<{ n: number }>(
      `select count(*)::int n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relrowsecurity`,
    )
    expect(rows[0]!.n).toBe(16)
  })
  it('uma conta nunca lê nem escreve os dados de outra', async () => {
    await save(A, 'goals', 'g1', { title: 'Só meu' })
    expect(await as(B, 'select * from public.goals')).toHaveLength(0)
    await expect(as(null, 'select * from public.goals')).rejects.toThrow(/permission denied/)
    await expect(save(B, 'goals', 'g2', { title: 'x' }, undefined, A)).rejects.toThrow(/row-level security/)
    expect(await as(B, `update public.goals set doc = '{"id":"g1"}' where id = 'g1' returning id`)).toHaveLength(0)
    await expect(as(A, 'delete from public.goals')).rejects.toThrow(/permission denied/)
    // Nem uma referência atravessa contas.
    await expect(save(B, 'plans', 'p1', { goalId: 'g1' })).rejects.toThrow(/foreign key/)
  })
  it('uma conclusão repetida é recusada pela própria base de dados', async () => {
    await save(A, 'events', 'e1', { goalId: 'g1', key: 'sessao:1' })
    await expect(save(A, 'events', 'e2', { goalId: 'g1', key: 'sessao:1' })).rejects.toThrow(/unique/)
  })
  it('versões antigas não substituem as novas e o apagado não volta', async () => {
    const [one] = await save(A, 'goals', 'g3', { title: 'nova' }, '2026-01-02T10:00:00Z')
    expect(await save(A, 'goals', 'g3', { title: 'velha' }, '2026-01-01T10:00:00Z')).toHaveLength(0)
    const [two] = await save(A, 'goals', 'g3', null, '2026-01-01T00:00:00Z')
    expect(Number(two!.rev)).toBeGreaterThan(Number(one!.rev))
    expect(await save(A, 'goals', 'g3', { title: 'outra' }, '2027-01-01T10:00:00Z')).toHaveLength(0)
    expect(await as(A, `select doc from public.goals where id = 'g3'`)).toEqual([{ doc: null }])
  })
  it('os anexos ficam num espaço privado, por pessoa', async () => {
    const { rows } = await pg.query('select public from storage.buckets')
    expect(rows).toEqual([{ public: false }])
    await as(A, `insert into storage.objects (bucket_id, name) values ('anexos', '${A}/voz')`)
    await expect(as(B, `insert into storage.objects (bucket_id, name) values ('anexos', '${A}/x')`)).rejects.toThrow(
      /row-level security/,
    )
    expect(await as(B, 'select * from storage.objects')).toHaveLength(0)
    expect(await as(null, 'select * from storage.objects')).toHaveLength(0)
  })
  it('o limite do assistente conta por pessoa e só o servidor lhe toca', async () => {
    const take = async (who: string) =>
      (await pg.query<{ ok: boolean }>(`select public.ai_take($1, 'texto', 2) ok`, [who])).rows[0]!.ok
    expect([await take(A), await take(A), await take(A), await take(B)]).toEqual([true, true, false, true])
    await expect(as(A, 'select * from public.ai_usage')).rejects.toThrow(/permission denied/)
    await expect(as(A, `select public.ai_take('${A}', 'texto', 99)`)).rejects.toThrow(/permission denied/)
  })
  it('eliminar a conta leva todas as linhas dela e só dela', async () => {
    await save(B, 'goals', 'b1', { title: 'fica' })
    await pg.exec(`delete from auth.users where id = '${A}'`)
    const { rows } = await pg.query<{ owner_id: string }>('select owner_id from public.goals')
    expect(rows).toEqual([{ owner_id: B }])
  })
})
