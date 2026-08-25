import type { QueryClient } from '@tanstack/react-query'
import type { Pursuit } from '@ki/types'

export function activePursuitsQueryKey(userId: string) {
  return ['active-pursuits', userId] as const
}

export function pursuitQueryKey(pursuitId: string) {
  return ['pursuit', pursuitId] as const
}

export function patchActivePursuit(
  queryClient: QueryClient,
  userId: string,
  pursuitId: string,
  patch: Partial<Pursuit>,
) {
  queryClient.setQueryData<Pursuit[]>(activePursuitsQueryKey(userId), (old) =>
    old?.map((p) => (p.id === pursuitId ? { ...p, ...patch } : p)),
  )
  queryClient.setQueryData<Pursuit>(pursuitQueryKey(pursuitId), (old) =>
    old ? { ...old, ...patch } : old,
  )
}

export function removeActivePursuit(
  queryClient: QueryClient,
  userId: string,
  pursuitId: string,
) {
  queryClient.setQueryData<Pursuit[]>(activePursuitsQueryKey(userId), (old) =>
    old?.filter((p) => p.id !== pursuitId),
  )
}

export function prependActivePursuit(
  queryClient: QueryClient,
  userId: string,
  pursuit: Pursuit,
) {
  queryClient.setQueryData<Pursuit[]>(activePursuitsQueryKey(userId), (old) => {
    if (!old) return [pursuit]
    if (old.some((p) => p.id === pursuit.id)) return old
    return [...old, pursuit]
  })
  queryClient.setQueryData(pursuitQueryKey(pursuit.id), pursuit)
}

export function notifyPursuitsChanged(
  queryClient: QueryClient,
  userId: string,
  pursuitId?: string,
) {
  void queryClient.invalidateQueries({ queryKey: activePursuitsQueryKey(userId) })
  void queryClient.invalidateQueries({ queryKey: ['explore-pursuits'] })
  if (pursuitId) {
    void queryClient.invalidateQueries({ queryKey: pursuitQueryKey(pursuitId) })
  }
}
