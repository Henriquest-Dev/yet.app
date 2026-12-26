/* global self, URL */
// Abrir um lembrete leva a Hoje, na janela que já estiver aberta.
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (list) => {
      const open = list[0]
      if (!open) return self.clients.openWindow(new URL('hoje', self.registration.scope).href)
      await open.focus()
      open.postMessage({ yet: 'abrir' })
    }),
  )
})
