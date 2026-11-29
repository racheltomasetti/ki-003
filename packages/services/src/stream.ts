// Ki — stream service
//
// The stream is ONE chronological feed over what already exists — no new
// tables, nothing written here. It merges three sources:
//
//   captures     — every active, top-level capture, with its enrichment read,
//                  tags and pursuit links
//   flows        — start/stop timers (fasts, movement, deep work…)
//   cycle starts — one divider per period, derived from period_logs
//
// Everything is loaded at once (paged only to get around the API's per-request
// row cap) so filtering and search in the UI are instant. Revisit with real
// paging if a corpus ever reaches the tens of thousands.
//
// Deliberately NOT select('*') on enrichments: that column set includes the
// 1536-float embedding vector, which is ~30 KB per capture and useless to a
// feed. The stream selects only what it renders.

import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  CaptureType,
  EnergyLevel,
  EnrichmentStatus,
  Flow,
  Sentiment,
  SourceType,
} from '@ki/types'
import { getPeriodInstances } from './cycle'

// ─── Types ───────────────────────────────────────────────────────────────────

export interface StreamEnrichment {
  summary: string | null
  themes: string[] | null
  sentiment: Sentiment | null
  mood_tags: string[] | null
  energy_level: EnergyLevel | null
  enrichment_status: EnrichmentStatus
  cycle_day: number | null
  cycle_start_date: string | null
}

export interface StreamCapture {
  id: string
  type: CaptureType
  source_type: SourceType
  title: string | null
  body: string | null
  flow_id: string | null
  is_starred: boolean
  captured_at: string
  enrichments: StreamEnrichment | null
  capture_tags: { tag_id: string; tags: { id: string; name: string } | null }[]
  capture_pursuits: { pursuit_id: string }[]
}

export type StreamItem =
  | { kind: 'capture'; key: string; at: string; capture: StreamCapture }
  | { kind: 'flow'; key: string; at: string; flow: Flow }
  | { kind: 'cycle_start'; key: string; at: string; startDate: string; dayCount: number }

export interface StreamData {
  /** Newest first. The UI reverses for oldest-first. */
  items: StreamItem[]
  /** flows by id, so a capture's flow_id can be shown as "during <label>". */
  flowsById: Record<string, Flow>
}

// ─── Loading ─────────────────────────────────────────────────────────────────

const PAGE_SIZE = 500
const MAX_CAPTURES = 10_000
const MAX_FLOWS = 5_000
const MAX_PERIODS = 500

const CAPTURE_SELECT = `
  id, type, source_type, title, body, flow_id, is_starred, captured_at,
  enrichments (
    summary, themes, sentiment, mood_tags, energy_level,
    enrichment_status, cycle_day, cycle_start_date
  ),
  capture_tags ( tag_id, tags ( id, name ) ),
  capture_pursuits ( pursuit_id )
`

async function getAllStreamCaptures(
  client: SupabaseClient,
  userId: string,
): Promise<StreamCapture[]> {
  const all: StreamCapture[] = []
  for (let offset = 0; offset < MAX_CAPTURES; offset += PAGE_SIZE) {
    const { data, error } = await client
      .from('captures')
      .select(CAPTURE_SELECT)
      .eq('user_id', userId)
      .eq('status', 'active')
      .is('parent_id', null)
      .order('captured_at', { ascending: false })
      .order('id', { ascending: false }) // stable paging when timestamps tie
      .range(offset, offset + PAGE_SIZE - 1)
    if (error) throw error
    const rows = (data ?? []) as unknown as StreamCapture[]
    all.push(...rows)
    if (rows.length < PAGE_SIZE) break
  }
  return all
}

// Paged for the same reason as captures: flows.ts getFlows() has no offset,
// so it would silently stop at the API's per-request row cap.
async function getAllStreamFlows(client: SupabaseClient, userId: string): Promise<Flow[]> {
  const all: Flow[] = []
  for (let offset = 0; offset < MAX_FLOWS; offset += PAGE_SIZE) {
    const { data, error } = await client
      .from('flows')
      .select('*')
      .eq('user_id', userId)
      .order('started_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1)
    if (error) throw error
    const rows = (data ?? []) as Flow[]
    all.push(...rows)
    if (rows.length < PAGE_SIZE) break
  }
  return all
}

/** Local midnight of a YYYY-MM-DD date, as ISO — a cycle-start divider sorts
 * below everything that happened on its day. */
function localMidnightISO(date: string): string {
  return new Date(date + 'T00:00:00').toISOString()
}

/** Newest first; ties broken by key so order never flickers between renders. */
export function compareStreamItems(a: StreamItem, b: StreamItem): number {
  const diff = Date.parse(b.at) - Date.parse(a.at)
  return diff !== 0 ? diff : b.key.localeCompare(a.key)
}

export async function getStream(client: SupabaseClient, userId: string): Promise<StreamData> {
  const [captures, flows, periods] = await Promise.all([
    getAllStreamCaptures(client, userId),
    getAllStreamFlows(client, userId),
    getPeriodInstances(client, userId, MAX_PERIODS),
  ])

  const items: StreamItem[] = [
    ...captures.map((capture): StreamItem => ({
      kind: 'capture',
      key: `capture:${capture.id}`,
      at: capture.captured_at,
      capture,
    })),
    ...flows.map((flow): StreamItem => ({
      kind: 'flow',
      key: `flow:${flow.id}`,
      at: flow.started_at,
      flow,
    })),
    ...periods.map((p): StreamItem => ({
      kind: 'cycle_start',
      key: `cycle:${p.startDate}`,
      at: localMidnightISO(p.startDate),
      startDate: p.startDate,
      dayCount: p.dayCount,
    })),
  ]

  items.sort(compareStreamItems)

  const flowsById: Record<string, Flow> = {}
  for (const f of flows) flowsById[f.id] = f

  return { items, flowsById }
}
