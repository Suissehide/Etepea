import { useToastStore } from '@etepea/ui/useToast'
import {
  MutationCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import './index.css'

import { App } from './App'
import { ApiError } from './api'

// Erreur d'action en toast, sauf si l'écran l'affiche lui-même (meta.inline).
const mutationCache = new MutationCache({
  onError: (error, _v, _c, mutation) => {
    if (!mutation.meta?.inline) {
      useToastStore.getState().addToast({
        severity: 'error',
        title: 'Action impossible',
        message: error.message,
      })
    }
  },
})

const queryClient = new QueryClient({
  mutationCache,
  defaultOptions: {
    queries: {
      retry: (count, error) =>
        !(error instanceof ApiError && error.status < 500) && count < 2,
      staleTime: 30_000,
    },
  },
})

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  )
}

// Aussi en développement : il ne met rien en cache et porte les notifications des rappels.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js')
}
