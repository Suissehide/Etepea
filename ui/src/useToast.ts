import type React from 'react'
import { useCallback } from 'react'
import { create } from 'zustand'
import { devtools } from 'zustand/middleware'

import type { ToastActionElement, ToastProps } from './toast'

export type ToastSeverity = 'success' | 'error' | 'warning' | 'info'

const TOAST_LIMIT = 5
const TOAST_REMOVE_DELAY = 5000

export type ToasterToast = ToastProps & {
  id: string
  title?: React.ReactNode
  message?: React.ReactNode
  severity?: ToastSeverity
  action?: ToastActionElement
  duration?: number
}

type ToastState = {
  toasts: ToasterToast[]
  addToast: (toast: Omit<ToasterToast, 'id'>) => string
  removeToast: (id?: string) => void
}

let count = 0
function genId() {
  count = (count + 1) % Number.MAX_VALUE
  return count.toString()
}

export const useToastStore = create<ToastState>()(
  devtools(
    (set) => ({
      toasts: [],

      addToast: (toastData) => {
        const id = genId()

        const newToast: ToasterToast = {
          ...toastData,
          id,
          duration: toastData.duration ?? TOAST_REMOVE_DELAY,
        }

        set((state) => ({
          toasts: [newToast, ...state.toasts].slice(0, TOAST_LIMIT),
        }))

        return id
      },

      removeToast: (id) => {
        set((state) => ({
          toasts: id ? state.toasts.filter((t) => t.id !== id) : [],
        }))
      },
    }),
    {
      name: 'toast-store',
    },
  ),
)

type Toast = Omit<ToasterToast, 'id'>

export function useToast() {
  const toasts = useToastStore((state) => state.toasts)
  const addToast = useToastStore((state) => state.addToast)
  const removeToast = useToastStore((state) => state.removeToast)

  const toast = useCallback(
    (props: Toast) => {
      const id = addToast(props)
      return {
        id,
        dismiss: () => removeToast(id),
      }
    },
    [addToast, removeToast],
  )

  return { toasts, toast }
}
