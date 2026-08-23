// Ki — pursuits service
//
// Pursuits are lightweight buckets — something the user is carrying,
// directing energy toward. Can be anything. No cap on how many. A core
// question is optional, not required — it's the antenna a pursuit can
// grow once it has one, not a gate to using the bucket at all.
// See docs/PURSUIT_MODEL.md for full spec.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Pursuit, PursuitStatus } from '@ki/types'

export async function getPursuit(client: SupabaseClient, pursuitId: string) {
  return client
    .from('pursuits')
    .select('*')
    .eq('id', pursuitId)
    .single()
}

export async function getActivePursuits(client: SupabaseClient, userId: string) {
  return client
    .from('pursuits')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('created_at', { ascending: true })
}

export async function getArchivedPursuits(client: SupabaseClient, userId: string) {
  return client
    .from('pursuits')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'archived')
    .order('updated_at', { ascending: false })
}

export async function createPursuit(
  client: SupabaseClient,
  userId: string,
  data: {
    name: string
    description?: string
    color?: string
    status?: PursuitStatus
    core_question?: string
    pursuit_mode?: string
    what?: string
    why?: string
    success_looks_like?: string
    open_question?: string
  }
): Promise<Pursuit> {
  const { data: pursuit, error } = await client
    .from('pursuits')
    .insert({
      user_id: userId,
      name: data.name.trim(),
      description: data.description ?? null,
      color: data.color ?? null,
      status: data.status ?? 'active',
      core_question: data.core_question ?? null,
      pursuit_mode: data.pursuit_mode ?? null,
      what: data.what ?? null,
      why: data.why ?? null,
      success_looks_like: data.success_looks_like ?? null,
      open_question: data.open_question ?? null,
    })
    .select()
    .single()
  if (error) throw error
  return pursuit as Pursuit
}

export async function updatePursuit(
  client: SupabaseClient,
  pursuitId: string,
  data: Partial<{
    name: string
    description: string | null
    color: string | null
    pursuit_mode: string | null
    core_question: string | null
    what: string | null
    why: string | null
    success_looks_like: string | null
    open_question: string | null
  }>
) {
  return client
    .from('pursuits')
    .update(data)
    .eq('id', pursuitId)
    .select()
    .single()
}

export async function archivePursuit(client: SupabaseClient, pursuitId: string) {
  return client
    .from('pursuits')
    .update({ status: 'archived' })
    .eq('id', pursuitId)
}

export async function deletePursuit(client: SupabaseClient, pursuitId: string) {
  return client
    .from('pursuits')
    .delete()
    .eq('id', pursuitId)
}

export async function addCaptureToPursuit(
  client: SupabaseClient,
  captureId: string,
  pursuitId: string,
  userId: string
) {
  return client
    .from('capture_pursuits')
    .upsert(
      { capture_id: captureId, pursuit_id: pursuitId, user_id: userId },
      { onConflict: 'capture_id,pursuit_id' }
    )
}

export async function removeCaptureFromPursuit(
  client: SupabaseClient,
  captureId: string,
  pursuitId: string
) {
  return client
    .from('capture_pursuits')
    .delete()
    .eq('capture_id', captureId)
    .eq('pursuit_id', pursuitId)
}

export async function getPursuitCaptures(client: SupabaseClient, pursuitId: string) {
  return client
    .from('capture_pursuits')
    .select(`
      capture_id,
      captures (
        *,
        enrichments (*),
        capture_tags ( tag_id, tags (id, name) )
      )
    `)
    .eq('pursuit_id', pursuitId)
    .order('created_at', { ascending: false })
}
