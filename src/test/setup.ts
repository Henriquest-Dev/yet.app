import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { Blob as NodeBlob, File as NodeFile } from 'node:buffer'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

afterEach(cleanup)
// O Blob do jsdom não sobrevive à cópia que o IndexedDB faz.
globalThis.Blob = NodeBlob as never
globalThis.File = NodeFile as never
// O jsdom ainda não implementa <dialog> nem estas APIs do navegador.
if (typeof window !== 'undefined') {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as never
  window.scrollTo = vi.fn() as never
  URL.createObjectURL ??= () => 'blob:teste'
  URL.revokeObjectURL ??= () => {}
}
