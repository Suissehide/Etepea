// Service worker minimal : rend l'application installable et affiche les rappels. Aucune donnée mise en cache.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) =>
  event.waitUntil(self.clients.claim()),
)
self.addEventListener('fetch', () => {})

// Texte neutre fixé par le serveur ; l'icône seule, sans nom de service.
self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {}
  event.waitUntil(
    self.registration.showNotification(data.title || 'Etepea', {
      body: data.body || '',
      icon: '/icon.svg',
      data: { url: data.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = event.notification.data?.url || '/'
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((list) => {
        const open = list.find((c) => 'focus' in c)
        if (open) {
          open.navigate(url)
          return open.focus()
        }
        return self.clients.openWindow(url)
      }),
  )
})
