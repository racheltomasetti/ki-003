'use client'

// Stream — everything in Ki as one running, chronological feed.
//
// Read side: getStream() loads captures + flows + cycle starts at once, so
// every filter below is instant and client-side. Write side: the composer at
// the top files a whole train of thought as one capture.
//
// Existing surfaces (Corpus, Home, QuickCapture) are untouched — entries link
// out to Corpus for starring / pursuits / deleting.

import { Fragment, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { MdOutlineSearch } from 'react-icons/md'
import { createClient } from '@/lib/supabase/client'
import { getStream, type StreamCapture, type StreamData, type StreamItem } from '@ki/services'
import { MENSTRUAL_LABELS, resolveCyclePhase, type CyclePhase } from '@ki/utils'
import type { Profile, Pursuit, Tag } from '@ki/types'
import { dayKey } from '@/lib/stream-format'
import { StreamComposer } from './StreamComposer'
import { CaptureEntry, CycleDivider, DayHeader, FlowEntry } from './StreamEntry'

type Kind = 'voice' | 'text' | 'distilled' | 'flow'

const ALL_KINDS: Kind[] = ['voice', 'text', 'distilled', 'flow']
const KIND_LABELS: Record<Kind, string> = { voice: 'Voice', text: 'Text', distilled: 'Distilled', flow: 'Flows' }
const PHASES: CyclePhase[] = ['rest', 'build', 'peak', 'release']

// Stop polling for Ki's read after this many 4-second checks (~2 minutes).
const MAX_PENDING_POLLS = 30

function captureKind(c: StreamCapture): Kind {
  if (c.source_type === 'distilled') return 'distilled'
  if (c.source_type === 'voice') return 'voice'
  return 'text'
}

const chipClass = (active: boolean, color: 'accent' | 'ray' = 'accent') =>
  [
    'px-3 py-[5px] rounded-[8px] font-sans text-[11px] font-medium transition-all border whitespace-nowrap cursor-pointer',
    active
      ? color === 'ray'
        ? 'border-ray text-ray bg-ray/10'
        : 'border-accent text-accent bg-accent/10'
      : 'border-charcoal/10 dark:border-white/[0.07] text-charcoal/45 dark:text-[#5c5a57] hover:border-charcoal/18 dark:hover:border-white/[0.12] hover:text-charcoal/65 dark:hover:text-[#9e9b96]',
  ].join(' ')

const selectClass =
  'bg-charcoal/[0.03] dark:bg-[#161514] border border-charcoal/8 dark:border-white/[0.07] rounded-[8px] px-3 py-[6px] font-sans text-[11px] text-charcoal dark:text-[#f0ede8] outline-none cursor-pointer max-w-[11rem]'

export function StreamClient({
  userId,
  profile,
  pursuits,
  tags,
}: {
  userId: string
  profile: Profile | null
  pursuits: Pursuit[]
  tags: Tag[]
}) {
  const supabase = createClient()
  const pollsRef = useRef(0)

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['stream', userId],
    queryFn: () => getStream(supabase, userId),
    staleTime: 30_000,
    // While Ki is still reading a fresh capture, check back until it lands.
    refetchInterval: query => {
      const d = query.state.data as StreamData | undefined
      const pending = !!d?.items.some(
        i => i.kind === 'capture' && i.capture.enrichments?.enrichment_status === 'pending',
      )
      if (!pending) {
        pollsRef.current = 0
        return false
      }
      pollsRef.current += 1
      return pollsRef.current <= MAX_PENDING_POLLS ? 4000 : false
    },
  })

  // ─── Filter state ────────────────────────────────────────────────────────
  const [search, setSearch] = useState('')
  const [kinds, setKinds] = useState<Set<Kind>>(new Set(ALL_KINDS))
  const [pursuitFilter, setPursuitFilter] = useState('')
  const [tagFilter, setTagFilter] = useState('')
  const [starredOnly, setStarredOnly] = useState(false)
  const [phases, setPhases] = useState<Set<CyclePhase>>(new Set())
  const [newestFirst, setNewestFirst] = useState(true)
  const [showRead, setShowRead] = useState(false)

  const tracksCycle = profile?.cycle_type === 'menstrual'
  const query = search.trim().toLowerCase()
  const isFiltered =
    query !== '' ||
    kinds.size < ALL_KINDS.length ||
    pursuitFilter !== '' ||
    tagFilter !== '' ||
    starredOnly ||
    phases.size > 0

  const clearFilters = () => {
    setSearch('')
    setKinds(new Set(ALL_KINDS))
    setPursuitFilter('')
    setTagFilter('')
    setStarredOnly(false)
    setPhases(new Set())
  }

  const toggle = <T,>(set: Set<T>, value: T, apply: (next: Set<T>) => void) => {
    const next = new Set(set)
    if (next.has(value)) next.delete(value)
    else next.add(value)
    apply(next)
  }

  const pursuitsById = useMemo(() => {
    const map: Record<string, Pursuit> = {}
    for (const p of pursuits) map[p.id] = p
    return map
  }, [pursuits])

  // Only offer tags that actually appear on a capture.
  const tagOptions = useMemo(() => {
    const used = new Set<string>()
    for (const item of data?.items ?? []) {
      if (item.kind === 'capture') for (const ct of item.capture.capture_tags) used.add(ct.tag_id)
    }
    return tags.filter(t => used.has(t.id))
  }, [data, tags])

  // ─── Filtering ───────────────────────────────────────────────────────────
  const phaseOf = (cycleDay: number | null | undefined): CyclePhase | null =>
    cycleDay
      ? resolveCyclePhase(cycleDay, {
          averageCycleLength: profile?.average_cycle_length,
          averagePeriodLength: profile?.average_period_length,
        }).phase
      : null

  const matches = (item: StreamItem): boolean => {
    if (item.kind === 'cycle_start') return !isFiltered // dividers are context, not content

    if (item.kind === 'flow') {
      const f = item.flow
      if (!kinds.has('flow')) return false
      if (pursuitFilter || tagFilter || starredOnly) return false // flows have none of these
      if (phases.size > 0) {
        const p = phaseOf(f.cycle_day)
        if (!p || !phases.has(p)) return false
      }
      if (query && !`${f.label} ${f.debrief ?? ''}`.toLowerCase().includes(query)) return false
      return true
    }

    const c = item.capture
    if (!kinds.has(captureKind(c))) return false
    if (starredOnly && !c.is_starred) return false
    if (pursuitFilter && !c.capture_pursuits.some(cp => cp.pursuit_id === pursuitFilter)) return false
    if (tagFilter && !c.capture_tags.some(ct => ct.tag_id === tagFilter)) return false
    if (phases.size > 0) {
      const p = phaseOf(c.enrichments?.cycle_day)
      if (!p || !phases.has(p)) return false
    }
    if (query) {
      const e = c.enrichments
      const haystack = [
        c.title,
        c.body,
        e?.summary,
        ...(e?.themes ?? []),
        ...(e?.mood_tags ?? []),
        ...c.capture_tags.map(ct => ct.tags?.name),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(query)) return false
    }
    return true
  }

  const visible = useMemo(() => {
    const items = (data?.items ?? []).filter(matches)
    return newestFirst ? items : [...items].reverse()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, query, kinds, pursuitFilter, tagFilter, starredOnly, phases, newestFirst, profile])

  const totalEntries = (data?.items ?? []).filter(i => i.kind !== 'cycle_start').length
  const shownEntries = visible.filter(i => i.kind !== 'cycle_start').length

  // ─── Render ──────────────────────────────────────────────────────────────
  let lastDay = ''

  return (
    <div className="flex flex-col h-full overflow-hidden bg-cream dark:bg-[#0f0e0e]">
      {/* Filters */}
      <div className="shrink-0 border-b border-charcoal/8 dark:border-white/[0.07] px-6 pt-4 pb-3">
        <div className="max-w-[44rem] mx-auto w-full space-y-[10px]">
          <div className="flex items-center gap-2.5">
            <div className="flex-1 flex items-center gap-2 bg-charcoal/[0.03] dark:bg-[#161514] border border-charcoal/8 dark:border-white/[0.07] rounded-[10px] px-3 py-[7px] focus-within:border-charcoal/15 dark:focus-within:border-white/[0.13] transition-colors">
              <MdOutlineSearch className="text-charcoal/30 dark:text-[#5c5a57] text-[18px] shrink-0" />
              <input
                className="flex-1 bg-transparent border-none outline-none font-sans text-[13px] text-charcoal dark:text-[#f0ede8] placeholder:text-charcoal/30 dark:placeholder:text-[#5c5a57]"
                placeholder="Search your stream…"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <button onClick={() => setNewestFirst(v => !v)} className={chipClass(false)} title="Flip the order of the stream">
              {newestFirst ? 'Newest first ↓' : 'Oldest first ↑'}
            </button>
            <button
              onClick={() => setShowRead(v => !v)}
              className={chipClass(showRead)}
              aria-pressed={showRead}
              title="Show Ki's summary, themes and mood under each capture"
            >
              Ki&apos;s read
            </button>
          </div>

          <div className="flex items-center gap-[6px] flex-wrap">
            {ALL_KINDS.map(k => (
              <button key={k} onClick={() => toggle(kinds, k, setKinds)} className={chipClass(kinds.has(k))}>
                {KIND_LABELS[k]}
              </button>
            ))}
            <button onClick={() => setStarredOnly(v => !v)} className={chipClass(starredOnly, 'ray')} aria-label="Starred only">
              ★
            </button>
            {tracksCycle && (
              <>
                <span className="w-px h-4 bg-charcoal/10 dark:bg-white/[0.08] mx-1" />
                {PHASES.map(p => (
                  <button key={p} onClick={() => toggle(phases, p, setPhases)} className={chipClass(phases.has(p))}>
                    {MENSTRUAL_LABELS[p]}
                  </button>
                ))}
              </>
            )}
          </div>

          <div className="flex items-center gap-[6px] flex-wrap">
            <select value={pursuitFilter} onChange={e => setPursuitFilter(e.target.value)} className={selectClass} aria-label="Filter by pursuit">
              <option value="">All pursuits</option>
              {pursuits.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            {tagOptions.length > 0 && (
              <select value={tagFilter} onChange={e => setTagFilter(e.target.value)} className={selectClass} aria-label="Filter by tag">
                <option value="">All tags</option>
                {tagOptions.map(t => (
                  <option key={t.id} value={t.id}>#{t.name}</option>
                ))}
              </select>
            )}
            <span className="ml-auto flex items-center gap-3 font-sans text-[10px] text-charcoal/35 dark:text-[#5c5a57]">
              {data && (isFiltered ? `${shownEntries} of ${totalEntries} entries` : `${totalEntries} entries`)}
              {isFiltered && (
                <button onClick={clearFilters} className="text-accent hover:opacity-80 cursor-pointer">
                  Clear
                </button>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Feed */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-[44rem] mx-auto px-6 pt-6 pb-24">
          <StreamComposer userId={userId} profile={profile} />

          <div className="mt-6">
            {isLoading && (
              <p className="py-10 text-center font-serif text-[0.875rem] italic text-charcoal/35 dark:text-[#5c5a57]">
                Gathering your stream…
              </p>
            )}
            {isError && (
              <p className="py-10 text-center font-sans text-[12px] text-terra">
                Couldn&apos;t load your stream.{' '}
                <button onClick={() => refetch()} className="underline cursor-pointer">Try again</button>
              </p>
            )}
            {data && visible.length === 0 && (
              <p className="py-10 text-center font-serif text-[0.875rem] italic text-charcoal/35 dark:text-[#5c5a57]">
                {isFiltered ? 'Nothing in your stream matches these filters.' : 'Nothing here yet — write your first note above.'}
              </p>
            )}

            {data &&
              visible.map(item => {
                const key = dayKey(item.at)
                const header = key !== lastDay
                lastDay = key
                return (
                  <Fragment key={item.key}>
                    {header && <DayHeader dayKey={key} />}
                    {item.kind === 'capture' && (
                      <CaptureEntry
                        capture={item.capture}
                        flow={item.capture.flow_id ? data.flowsById[item.capture.flow_id] ?? null : null}
                        pursuitsById={pursuitsById}
                        profile={profile}
                        showRead={showRead}
                      />
                    )}
                    {item.kind === 'flow' && <FlowEntry flow={item.flow} profile={profile} />}
                    {item.kind === 'cycle_start' && (
                      <CycleDivider startDate={item.startDate} dayCount={item.dayCount} />
                    )}
                  </Fragment>
                )
              })}
          </div>
        </div>
      </div>
    </div>
  )
}
