import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getPursuit, getPursuitCaptures, getPursuitConversation, getCanvasNodes, getCanvasEdges } from '@ki/services'
import { PursuitDetailClient } from '@/components/PursuitDetailClient'
import type { Pursuit, CaptureWithEnrichment, PursuitConversation, CanvasNode, CanvasEdge } from '@ki/types'

interface Props {
  params: Promise<{ id: string }>
}

export default async function PursuitDetailPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()

  const [
    { data: { user } },
    { data: pursuit, error },
    { data: captureRows },
    messages,
    { data: canvasNodes },
    { data: canvasEdges },
  ] = await Promise.all([
    supabase.auth.getUser(),
    getPursuit(supabase, id),
    getPursuitCaptures(supabase, id),
    getPursuitConversation(supabase, id).catch(() => [] as PursuitConversation[]),
    getCanvasNodes(supabase, id),
    getCanvasEdges(supabase, id),
  ])

  if (error || !pursuit || !user) notFound()

  const captures = (captureRows ?? [])
    .map((row) => {
      const raw = row.captures
      return (Array.isArray(raw) ? raw[0] : raw) as unknown as CaptureWithEnrichment | undefined
    })
    .filter((c): c is CaptureWithEnrichment => Boolean(c))

  return (
    <PursuitDetailClient
      pursuit={pursuit as Pursuit}
      captures={captures}
      messages={messages}
      userId={user.id}
      initialNodes={(canvasNodes ?? []) as CanvasNode[]}
      initialEdges={(canvasEdges ?? []) as CanvasEdge[]}
    />
  )
}
