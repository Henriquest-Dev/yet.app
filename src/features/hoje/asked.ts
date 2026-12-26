import { currentAccount } from '@/data/db'

/** Perguntas já abertas desde que a aplicação arrancou. Mesmo que não haja espaço para guardar a resposta, ninguém fica preso nelas. */
const opened = new Set<string>()
const full = (what: string) => `${currentAccount()}/${what}`
export const wasAsked = (what: string) => opened.has(full(what))
export const markAsked = (what: string) => void opened.add(full(what))
