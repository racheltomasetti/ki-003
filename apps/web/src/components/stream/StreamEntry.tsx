'use client'

// The pieces a Stream is made of: day headers, captures, flows, and cycle
// dividers. Presentation only — all data comes from getStream().
//
// Serif = the thinking (capture text); sans = the scaffolding around it.

import { useState } from 'react'
import Link from 'next/link'
import { MdKeyboardVoice } from 'react-icons/md'
import { FaPencil } from 'react-icons/fa6'
import type { Flow, Profile, Pursuit } from '@ki/types'
import type { StreamCapture } from '@ki/services'
import { CycleBadge, EnergyBadge, SentimentBadge } from '@/lib/enrichmentStyles'
import {
  dayKey,
  formatDayHeader,
  formatDuration,
  formatMetaDate,
  formatShortDate,
  formatTime,
} from '@/lib/stream-format'

const COLLAPSE_CHARS = 700
const COLLAPSE_LINES = 9

const META = 'font-sans text-[10px] tracking-[0.08em] uppercase text-charcoal/40 dark:text-[#6b6865]'

// ─── Day header ──────────────────────────────────────────────────────────────

export function DayHeader({ dayKey }: { dayKey: string }) {
  const { label, sub } = formatDayHeader(dayKey)
  return (
    <div className="sticky top-0 z-10 -mx-6 px-6 py-2.5 bg-cream/95 dark:bg-[#0f0e0e]/95 backdrop-blur-sm border-b border-charcoal/[0.06] dark:border-white/[0.05] flex items-baseline gap-2.5">
      <h2 className="font-serif text-[0.9375rem] font-light text-charcoal dark:text-[#f0ede8]">{label}</h2>
      {sub && (
        <span className="font-sans text-[10px] uppercase tracking-[0.08em] text-accent">{sub}</span>
      )}
    </div>
  )
}

// ─── Cycle divider ───────────────────────────────────────────────────────────

export function CycleDivider({ startDate, dayCount }: { startDate: string; dayCount: number }) {
  return (
    <div className="flex items-center gap-3 py-5" aria-label={`Cycle began ${startDate}`}>
      <span className="h-px flex-1 bg-terra/20" />
      <span className="font-sans text-[10px] uppercase tracking-[0.1em] text-terra/75 whitespace-nowrap">
        Day 1 · {formatShortDate(startDate)} · period {dayCount}d
      </span>
      <span className="h-px flex-1 bg-terra/20" />
    </div>
  )
}

// ─── Capture ─────────────────────────────────────────────────────────────────

export function CaptureEntry({
  capture,
  flow,
  pursuitsById,
  profile,
  showRead,
}: {
  capture: StreamCapture
  flow: Flow | null
  pursuitsById: Record<string, Pursuit>
  profile: Profile | null
  showRead: boolean
}) {
  const [expanded, setExpanded] = useState(false)

  const body = capture.body ?? ''
  const long = body.length > COLLAPSE_CHARS || body.split('\n').length > COLLAPSE_LINES
  const enrichment = capture.enrichments
  const isDistilled = capture.source_type === 'distilled'
  const isVoice = capture.source_type === 'voice'
  const title = capture.title?.trim()
  const showTitle = !!title && !body.trimStart().startsWith(title)

  const pursuits = capture.capture_pursuits
    .map(cp => pursuitsById[cp.pursuit_id])
    .filter((p): p is Pursuit => !!p)
  const tags = capture.capture_tags
    .map(ct => ct.tags)
    .filter((t): t is { id: string; name: string } => !!t)

  return (
    <article id={`stream-${capture.id}`} className="group py-5 border-b border-charcoal/[0.06] dark:border-white/[0.05]">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mb-2.5">
        <span className={META}>
          {formatMetaDate(capture.captured_at)} · {formatTime(capture.captured_at)}
        </span>
        <CycleBadge
          cycleDay={enrichment?.cycle_day}
          averageCycleLength={profile?.average_cycle_length}
          averagePeriodLength={profile?.average_period_length}
        />
        <span className="inline-flex items-center gap-1 font-sans text-[10px] text-charcoal/35 dark:text-[#6b6865]">
          {isDistilled ? '◈' : isVoice ? <MdKeyboardVoice className="text-[12px]" /> : <FaPencil className="text-[9px]" />}
          {isDistilled ? 'distilled' : isVoice ? 'voice' : 'text'}
        </span>
        {flow && (
          <span className="inline-block font-sans text-[9px] px-[7px] py-[2px] rounded-full border border-pacific/25 bg-pacific/10 text-pacific whitespace-nowrap">
            during {flow.label}
          </span>
        )}
        {capture.is_starred && <span className="text-ray text-[12px]">★</span>}
        <Link
          href={`/library?captureId=${capture.id}`}
          className="ml-auto font-sans text-[10px] text-charcoal/30 dark:text-[#5c5a57] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-accent transition-all"
        >
          Open in Corpus →
        </Link>
      </header>

      {showTitle && (
        <h3 className="font-sans text-[0.8125rem] font-medium text-charcoal dark:text-[#f0ede8] mb-1.5">{title}</h3>
      )}

      <p
        className={[
          'font-serif text-[0.9375rem] leading-[1.75] font-light text-charcoal/90 dark:text-[#e6e2dc] whitespace-pre-wrap break-words',
          long && !expanded ? 'line-clamp-9' : '',
        ].join(' ')}
      >
        {body}
      </p>
      {long && (
        <button
          onClick={() => setExpanded(v => !v)}
          className="mt-1.5 font-sans text-[11px] text-accent hover:opacity-80 cursor-pointer"
        >
          {expanded ? 'Show less' : 'Read more'}
        </button>
      )}

      {(pursuits.length > 0 || tags.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mt-3">
          {pursuits.map(p => (
            <span key={p.id} className="inline-flex items-center gap-1.5 font-sans text-[10px] text-charcoal/50 dark:text-[#9e9b96]">
              <span className="size-[0.375rem] rounded-full shrink-0" style={{ backgroundColor: p.color ?? '#9e2a2b' }} />
              {p.name}
            </span>
          ))}
          {tags.map(t => (
            <span key={t.id} className="font-sans text-[10px] text-charcoal/35 dark:text-[#6b6865]">#{t.name}</span>
          ))}
        </div>
      )}

      {showRead && enrichment?.enrichment_status === 'complete' && (
        <div className="mt-3 pl-3 border-l-2 border-accent/25 space-y-1.5">
          {enrichment.summary && (
            <p className="font-serif text-[0.8125rem] font-light italic text-charcoal/55 dark:text-[#9e9b96]">
              {enrichment.summary}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <SentimentBadge value={enrichment.sentiment} />
            <EnergyBadge value={enrichment.energy_level} />
            {(enrichment.mood_tags ?? []).map(m => (
              <span key={m} className="font-sans text-[10px] text-charcoal/40 dark:text-[#6b6865]">{m}</span>
            ))}
            {(enrichment.themes ?? []).map(t => (
              <span key={t} className="font-sans text-[10px] text-accent/70">{t}</span>
            ))}
          </div>
        </div>
      )}
      {showRead && enrichment?.enrichment_status === 'pending' && (
        <p className="mt-3 font-sans text-[10px] italic text-charcoal/30 dark:text-[#5c5a57]">Ki is reading this…</p>
      )}
    </article>
  )
}

// ─── Flow ────────────────────────────────────────────────────────────────────

export function FlowEntry({ flow, profile }: { flow: Flow; profile: Profile | null }) {
  const running = !flow.ended_at
  const duration = flow.ended_at
    ? formatDuration(Date.parse(flow.ended_at) - Date.parse(flow.started_at))
    : null
  // A fast that runs overnight ends on another day — say which, or "9:16 PM → 1:20 PM" is ambiguous.
  const endsOnAnotherDay = !!flow.ended_at && dayKey(flow.ended_at) !== dayKey(flow.started_at)

  return (
    <article className="my-3 rounded-[12px] border border-charcoal/10 dark:border-white/[0.08] bg-charcoal/[0.025] dark:bg-white/[0.025] px-4 py-3.5 border-l-[3px] border-l-pacific/60">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mb-1.5">
        <span className="font-sans text-[10px] tracking-[0.1em] uppercase text-pacific">Flow</span>
        <span className={META}>
          {formatMetaDate(flow.started_at)} · {formatTime(flow.started_at)}
          {flow.ended_at
            ? ` → ${endsOnAnotherDay ? `${formatMetaDate(flow.ended_at)} · ` : ''}${formatTime(flow.ended_at)}`
            : ''}
        </span>
        {duration && <span className="font-sans text-[10px] text-charcoal/45 dark:text-[#9e9b96]">{duration}</span>}
        {running && (
          <span className="inline-block font-sans text-[9px] px-[7px] py-[2px] rounded-full border border-accent/30 bg-accent/10 text-accent">
            running
          </span>
        )}
        <CycleBadge
          cycleDay={flow.cycle_day}
          averageCycleLength={profile?.average_cycle_length}
          averagePeriodLength={profile?.average_period_length}
        />
      </header>

      <div className="flex items-center gap-3">
        <h3 className="font-serif text-[1rem] font-normal text-charcoal dark:text-[#f0ede8]">{flow.label}</h3>
        {flow.energy_after != null && (
          <span
            className="inline-flex items-center gap-[3px]"
            title={`Energy after: ${flow.energy_after} of 5`}
            aria-label={`Energy after: ${flow.energy_after} of 5`}
          >
            {[1, 2, 3, 4, 5].map(n => (
              <span
                key={n}
                className={[
                  'size-[0.3125rem] rounded-full',
                  n <= flow.energy_after! ? 'bg-ray' : 'bg-charcoal/10 dark:bg-white/[0.1]',
                ].join(' ')}
              />
            ))}
          </span>
        )}
      </div>

      {flow.debrief && (
        <p className="mt-1.5 font-serif text-[0.875rem] leading-[1.65] font-light italic text-charcoal/65 dark:text-[#b5b1ab] whitespace-pre-wrap break-words">
          {flow.debrief}
        </p>
      )}
    </article>
  )
}
