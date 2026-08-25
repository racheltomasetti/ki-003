'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getActivePursuits, getPursuit } from '@ki/services'
import type { Pursuit } from '@ki/types'
import { createClient } from '@/lib/supabase/client'
import {
  activePursuitsQueryKey,
  notifyPursuitsChanged,
  patchActivePursuit,
  prependActivePursuit,
  pursuitQueryKey,
  removeActivePursuit,
} from '@/lib/pursuits-query'

export function useActivePursuits(userId: string | null, initialData: Pursuit[]) {
  const { data } = useQuery({
    queryKey: activePursuitsQueryKey(userId ?? 'anon'),
    enabled: Boolean(userId),
    initialData,
    staleTime: 0,
    queryFn: async () => {
      const supabase = createClient()
      const { data: rows, error } = await getActivePursuits(supabase, userId!)
      if (error) throw error
      return (rows ?? []) as Pursuit[]
    },
  })

  return data ?? initialData
}

export function usePursuitsRealtime(userId: string | null) {
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!userId) return
    const supabase = createClient()
    const channel = supabase
      .channel(`pursuits-live:${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pursuits',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          void queryClient.invalidateQueries({ queryKey: activePursuitsQueryKey(userId) })
          void queryClient.invalidateQueries({ queryKey: ['explore-pursuits'] })
          const record = (payload.new ?? payload.old) as { id?: string } | undefined
          if (record?.id) {
            void queryClient.invalidateQueries({ queryKey: pursuitQueryKey(record.id) })
          }
        },
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [userId, queryClient])
}

export function useLivePursuit(initial: Pursuit) {
  const { data } = useQuery({
    queryKey: pursuitQueryKey(initial.id),
    initialData: initial,
    staleTime: 0,
    queryFn: async () => {
      const supabase = createClient()
      const { data: row, error } = await getPursuit(supabase, initial.id)
      if (error) throw error
      return row as Pursuit
    },
  })

  return data ?? initial
}

export function useSyncPursuit() {
  const queryClient = useQueryClient()
  const router = useRouter()

  return {
    patch(userId: string, pursuitId: string, patch: Partial<Pursuit>) {
      patchActivePursuit(queryClient, userId, pursuitId, patch)
      notifyPursuitsChanged(queryClient, userId, pursuitId)
      router.refresh()
    },
    remove(userId: string, pursuitId: string) {
      removeActivePursuit(queryClient, userId, pursuitId)
      notifyPursuitsChanged(queryClient, userId, pursuitId)
      router.refresh()
    },
    created(userId: string, pursuit: Pursuit) {
      prependActivePursuit(queryClient, userId, pursuit)
      notifyPursuitsChanged(queryClient, userId, pursuit.id)
      router.refresh()
    },
  }
}
