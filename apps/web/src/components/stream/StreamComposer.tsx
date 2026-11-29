'use client'

// The "now" line of the Stream: a blank page you write a whole train of
// thought into. Enter is just a new line. "New note" (or Cmd/Ctrl+Enter) files
// everything as ONE capture and gives you a fresh page.
//
// Rules this honors:
//  - A note is stamped with when you STARTED writing (first keystroke), not
//    when you pressed save. cycle_day is derived from captured_at by Postgres.
//  - Captures are immutable once written, so nothing exists in the database
//    until you save. The draft lives in this browser's localStorage and is
//    restored on return; it will not appear on another device until saved.
//  - The running flow (flow_id) is stamped by Postgres at insert time. The
//    "during …" chip previews what it will link to on save.
//  - Writes go through createCapture — the same path as Home's QuickCapture.

import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import {
  compareStreamItems,
  createCapture,
  getCurrentCycleInfo,
  getRunningFlow,
  type StreamData,
} from '@ki/services'
import { getLocalYYYYMMDD } from '@ki/utils'
import type { Profile } from '@ki/types'
import { CycleBadge } from '@/lib/enrichmentStyles'
import { dayKey, formatMetaDate, formatTime } from '@/lib/stream-format'

const META = 'font-sans text-[10px] tracking-[0.08em] uppercase text-charcoal/40 dark:text-[#6b6865]'

interface Draft {
  body: string
  startedAt: string | null
}

const draftKey = (userId: string) => `ki-stream-draft:${userId}`

function readDraft(userId: string): Draft | null {
  try {
    const raw = localStorage.getItem(draftKey(userId))
    if (!raw) return null
    const d = JSON.parse(raw) as Partial<Draft>
    if (typeof d.body !== 'string') return null
    return { body: d.body, startedAt: typeof d.startedAt === 'string' ? d.startedAt : null }
  } catch {
    return null
  }
}

function writeDraft(userId: string, draft: Draft | null) {
  try {
    if (!draft || !draft.body.trim()) localStorage.removeItem(draftKey(userId))
    else localStorage.setItem(draftKey(userId), JSON.stringify(draft))
  } catch {
    // Storage can be blocked or full — the note still saves; only autosave is lost.
  }
}

export function StreamComposer({ userId, profile }: { userId: string; profile: Profile | null }) {
  const supabase = createClient()
  const queryClient = useQueryClient()
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const [body, setBody] = useState('')
  const [startedAt, setStartedAt] = useState<string | null>(null)
  const [hydrated, setHydrated] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [justSaved, setJustSaved] = useState(false)
  const [isMac, setIsMac] = useState(false)

  // Latest values for handlers that outlive a render (save, beforeunload).
  const bodyRef = useRef(body)
  const startedAtRef = useRef(startedAt)
  const savingRef = useRef(false)
  bodyRef.current = body
  startedAtRef.current = startedAt

  // Restore a saved draft once, client-side only (avoids a hydration mismatch).
  useEffect(() => {
    const draft = readDraft(userId)
    if (draft) {
      setBody(draft.body)
      setStartedAt(draft.startedAt)
    }
    setIsMac(/Mac|iPhone|iPad/.test(navigator.platform))
    setHydrated(true)
  }, [userId])

  // Autosave on every change — but never before the restore above has run,
  // or the empty initial state would erase the saved draft.
  useEffect(() => {
    if (hydrated) writeDraft(userId, { body, startedAt })
  }, [body, startedAt, hydrated, userId])

  // Warn before closing the tab with an unsaved note.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (bodyRef.current.trim()) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  // Auto-grow the page as you write.
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 480)}px`
  }, [body, hydrated])

  // Live context — what this note will be stamped with.
  const { data: cycleInfo } = useQuery({
    queryKey: ['cycle-info', userId],
    queryFn: () => getCurrentCycleInfo(supabase, userId),
    enabled: profile?.cycle_type === 'menstrual',
    staleTime: 5 * 60_000,
  })
  const { data: runningFlow } = useQuery({
    queryKey: ['running-flow', userId],
    queryFn: () => getRunningFlow(supabase, userId),
    staleTime: 15_000,
    refetchInterval: 60_000,
  })

  const onChange = (value: string) => {
    setBody(value)
    if (!value.trim()) setStartedAt(null)
    else if (!startedAtRef.current) setStartedAt(new Date().toISOString())
  }

  const save = async () => {
    const text = bodyRef.current.trim()
    if (!text || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    setError(null)
    try {
      const capture = await createCapture(supabase, {
        user_id: userId,
        type: 'text',
        source_type: 'text',
        enrichment_profile: 'personal',
        body: text,
        captured_at: startedAtRef.current ?? new Date().toISOString(),
      })

      writeDraft(userId, null)
      setBody('')
      setStartedAt(null)

      // Show it instantly (in its true chronological spot); the refetch below
      // replaces this with server truth, including cycle day and Ki's read.
      queryClient.setQueryData<StreamData>(['stream', userId], prev =>
        prev
          ? {
              ...prev,
              items: [
                {
                  kind: 'capture' as const,
                  key: `capture:${capture.id}`,
                  at: capture.captured_at,
                  capture: {
                    id: capture.id,
                    type: capture.type,
                    source_type: capture.source_type,
                    title: capture.title,
                    body: capture.body,
                    flow_id: capture.flow_id,
                    is_starred: capture.is_starred,
                    captured_at: capture.captured_at,
                    enrichments: null,
                    capture_tags: [],
                    capture_pursuits: [],
                  },
                },
                ...prev.items,
              ].sort(compareStreamItems),
            }
          : prev,
      )
      void queryClient.invalidateQueries({ queryKey: ['stream', userId] })

      setJustSaved(true)
      setTimeout(() => setJustSaved(false), 2500)
      textareaRef.current?.focus()
    } catch {
      setError('Could not save that. Your note is still here.')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const hasText = body.trim().length > 0
  // The stamp is derived from when the note started; only preview today's
  // cycle day if the note started today (or hasn't started yet).
  const showCycle = !startedAt || dayKey(startedAt) === getLocalYYYYMMDD()

  return (
    <section className="rounded-[14px] border border-charcoal/10 dark:border-white/[0.08] bg-charcoal/[0.02] dark:bg-[#161514] px-5 pt-4 pb-3 focus-within:border-accent/35 transition-colors">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 mb-2 min-h-[1.25rem]">
        <span className={META}>
          {startedAt ? `${formatMetaDate(startedAt)} · ${formatTime(startedAt)}` : 'New note'}
        </span>
        {showCycle && (
          <CycleBadge
            cycleDay={cycleInfo?.cycleDay}
            averageCycleLength={profile?.average_cycle_length}
            averagePeriodLength={profile?.average_period_length}
          />
        )}
        {runningFlow && (
          <span className="inline-block font-sans text-[9px] px-[7px] py-[2px] rounded-full border border-pacific/25 bg-pacific/10 text-pacific whitespace-nowrap">
            during {runningFlow.label}
          </span>
        )}
      </div>

      <textarea
        ref={textareaRef}
        value={body}
        rows={3}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => {
          if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
            e.preventDefault()
            void save()
          }
        }}
        placeholder="What's on your mind?"
        aria-label="New note"
        className="w-full resize-none bg-transparent border-none outline-none font-serif text-[0.9375rem] leading-[1.75] font-light text-charcoal dark:text-[#f0ede8] placeholder:text-charcoal/30 dark:placeholder:text-[#5c5a57]"
      />

      <div className="flex items-center justify-between gap-3 mt-2">
        <span className="font-sans text-[10px] min-w-0 truncate">
          {error ? (
            <span className="text-terra">{error}</span>
          ) : justSaved ? (
            <span className="text-sage">Saved ✓</span>
          ) : hasText ? (
            <span className="text-charcoal/35 dark:text-[#5c5a57]">Draft kept on this device until you save</span>
          ) : null}
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden sm:inline font-sans text-[10px] text-charcoal/30 dark:text-[#5c5a57]">
            {isMac ? '⌘' : 'Ctrl'} ↵
          </span>
          <button
            onClick={() => void save()}
            disabled={saving || !hasText}
            className="px-4 py-[7px] rounded-[10px] font-sans text-[11.5px] font-medium bg-accent text-on-accent hover:opacity-90 cursor-pointer shadow-sm disabled:opacity-40 disabled:cursor-default"
          >
            {saving ? 'Saving…' : 'New note'}
          </button>
        </div>
      </div>
    </section>
  )
}
