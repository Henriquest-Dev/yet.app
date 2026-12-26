import { supabase } from './client'
import type { Entity } from '@/domain/types'
import type { SyncedTable } from '@/data/db'

export interface RemoteRow {
  id: string
  doc: Entity | null
  updated_at: string
  deleted_at: string | null
  rev: number
}
/** Contrato mínimo com o servidor. Nos testes há uma versão em memória com as mesmas regras. */
export interface Remote {
  pull(table: SyncedTable, after: number): Promise<RemoteRow[]>
  /** `false` quando o servidor já tinha uma versão mais recente ou apagada. */
  push(
    table: SyncedTable,
    row: { id: string; doc: Entity | null; updated_at: string; deleted_at: string | null },
  ): Promise<boolean>
  upload(fileId: string, data: Blob): Promise<void>
  download(fileId: string): Promise<Blob | null>
  removeFile(fileId: string): Promise<void>
}

const PAGE = 500
const BUCKET = 'anexos'
export const supabaseRemote = (userId: string): Remote => {
  const files = () => supabase().storage.from(BUCKET)
  return {
    async pull(table, after) {
      const { data, error } = await supabase()
        .from(table)
        .select('id,doc,updated_at,deleted_at,rev')
        .gt('rev', after)
        .order('rev')
        .limit(PAGE)
      if (error) throw error
      return data as RemoteRow[]
    },
    async push(table, row) {
      const { data, error } = await supabase()
        .from(table)
        .upsert({ owner_id: userId, ...row }, { onConflict: 'owner_id,id' })
        .select('id')
      if (error) throw error
      return data.length > 0
    },
    async upload(fileId, data) {
      const { error } = await files().upload(`${userId}/${fileId}`, data, { contentType: data.type, upsert: false })
      if (error && !/exist|duplicate/i.test(error.message)) throw error
    },
    async download(fileId) {
      const { data, error } = await files().download(`${userId}/${fileId}`)
      if (error) return null
      return data
    },
    async removeFile(fileId) {
      const { error } = await files().remove([`${userId}/${fileId}`])
      if (error) throw error
    },
  }
}
