import { afterEach, expect, test, vi } from 'vitest'
import { deviceOf, fetchApk } from './apk'

test('reconhece Android, iPhone, iPad disfarçado de Mac e computador', () => {
  expect(deviceOf('Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/130 Mobile')).toBe('android')
  expect(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iphone')
  expect(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('iphone')
  expect(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe('computador')
  expect(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('computador')
})

afterEach(() => vi.unstubAllGlobals())
const serve = (bytes: number[]) => vi.stubGlobal('fetch', async () => new Response(new Uint8Array(bytes)))
const get = (bytes: number, seen: number[] = []) =>
  fetchApk({ versao: '1', bytes }, (r) => seen.push(r), new AbortController().signal)

test('só aceita um APK completo', async () => {
  serve([0x50, 0x4b, 3, 4])
  const seen: number[] = []
  await expect(get(4, seen)).resolves.toBeInstanceOf(Blob)
  expect(seen.at(-1)).toBe(1)
  await expect(get(9)).rejects.toThrow()
  serve([...'<!do'].map((c) => c.charCodeAt(0)))
  await expect(get(4)).rejects.toThrow()
})
