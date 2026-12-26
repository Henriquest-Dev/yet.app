import { NATIVE } from './native'
import { isInstalled } from './install'

const KEY = 'yet:permissoes'
/** Na aplicação instalada, a primeira abertura mostra uma vez a página das permissões. */
export function shouldOfferPermissions() {
  try {
    return (NATIVE || isInstalled()) && !localStorage.getItem(KEY)
  } catch {
    return false
  }
}
export function permissionsOffered() {
  try {
    localStorage.setItem(KEY, '1')
  } catch {
    // Sem localStorage a pergunta pode repetir-se; não impede nada.
  }
}
