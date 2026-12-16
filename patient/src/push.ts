// Abonnement web push de cet appareil (Notifications du navigateur, service worker sw.js).
export const pushSupported = () =>
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window

const keyBytes = (base64url: string) => {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

export const currentSubscription = async () =>
  pushSupported()
    ? (await navigator.serviceWorker.ready).pushManager.getSubscription()
    : null

// null : le patient a refusé l'autorisation du navigateur.
export const subscribe = async (
  pushKey: string,
): Promise<PushSubscription | null> => {
  if ((await Notification.requestPermission()) !== 'granted') {
    return null
  }
  const registration = await navigator.serviceWorker.ready
  return (
    (await registration.pushManager.getSubscription()) ??
    registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(pushKey),
    })
  )
}
