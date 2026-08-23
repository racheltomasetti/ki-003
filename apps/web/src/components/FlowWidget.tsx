'use client'

import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase/client'
import { getRunningFlow, startFlow, endFlow } from '@ki/services'

const ENERGY_LEVELS = [1, 2, 3, 4, 5]

function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`
}

/** Home-page flow widget — start/stop a flow and watch its live timer.
 * Elapsed time is always derived from the flow's started_at, never
 * accumulated client-side, so it survives a backgrounded/reloaded tab
 * without losing accuracy. */
export function FlowWidget({ userId }: { userId: string }) {
  const supabase = createClient()
  const queryClient = useQueryClient()
  const queryKey = ['running-flow', userId]

  const { data: flow } = useQuery({
    queryKey,
    queryFn: () => getRunningFlow(supabase, userId),
  })

  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [ending, setEnding] = useState(false)
  const [debriefDraft, setDebriefDraft] = useState('')
  const [energyDraft, setEnergyDraft] = useState<number | null>(null)

  const [, forceTick] = useState(0)
  useEffect(() => {
    if (!flow) return
    const id = setInterval(() => forceTick(t => t + 1), 1000)
    return () => clearInterval(id)
  }, [flow?.id])

  const invalidate = () => queryClient.invalidateQueries({ queryKey })

  const handleStart = async () => {
    const trimmed = label.trim()
    if (!trimmed) return
    setBusy(true)
    setError(null)
    try {
      await startFlow(supabase, userId, trimmed)
      setLabel('')
      invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start flow.')
      invalidate()
    } finally {
      setBusy(false)
    }
  }

  const handleDone = async () => {
    if (!flow) return
    setBusy(true)
    try {
      await endFlow(supabase, userId, flow.id, {
        debrief: debriefDraft.trim() || undefined,
        energy_after: energyDraft ?? undefined,
      })
      setEnding(false)
      setDebriefDraft('')
      setEnergyDraft(null)
      invalidate()
    } finally {
      setBusy(false)
    }
  }

  const cardClasses = 'bg-charcoal/[0.03] dark:bg-[#161514] border border-charcoal/8 dark:border-white/[0.07] rounded-[14px] px-5 py-4'

  if (!flow) {
    return (
      <div className={cardClasses}>
        <div className="flex items-center gap-3">
          <input
            value={label}
            onChange={e => setLabel(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleStart()}
            placeholder="what are you doing?"
            disabled={busy}
            className="flex-1 min-w-0 bg-transparent font-serif text-[13px] font-light text-charcoal dark:text-[#f0ede8] placeholder:text-charcoal/30 dark:placeholder:text-[#5c5a57] placeholder:italic outline-none"
          />
          <button
            onClick={handleStart}
            disabled={busy || !label.trim()}
            className="shrink-0 px-4 py-[7px] rounded-[10px] font-sans text-[11.5px] font-medium bg-accent text-on-accent hover:opacity-90 disabled:opacity-40 cursor-pointer shadow-sm"
          >
            Start Flow
          </button>
        </div>
        {error && (
          <div className="mt-2 font-sans text-[11px] text-terra">{error}</div>
        )}
      </div>
    )
  }

  if (ending) {
    return (
      <div className={cardClasses}>
        <div className="font-sans text-[13px] font-medium text-charcoal dark:text-[#f0ede8]">
          {flow.label}
        </div>
        <div className="mt-3 pt-3 border-t border-charcoal/8 dark:border-white/[0.07] space-y-3">
          <input
            value={debriefDraft}
            onChange={e => setDebriefDraft(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleDone()}
            placeholder="how'd it go? (optional)"
            disabled={busy}
            className="w-full bg-transparent font-serif text-[13px] font-light text-charcoal dark:text-[#f0ede8] placeholder:text-charcoal/30 dark:placeholder:text-[#5c5a57] placeholder:italic outline-none"
          />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              {ENERGY_LEVELS.map(n => (
                <button
                  key={n}
                  onClick={() => setEnergyDraft(d => (d === n ? null : n))}
                  disabled={busy}
                  className={[
                    'size-6 rounded-full font-sans text-[10px] border transition-colors cursor-pointer',
                    energyDraft === n
                      ? 'bg-accent text-on-accent border-accent'
                      : 'border-charcoal/15 dark:border-white/[0.1] text-charcoal/40 dark:text-[#9e9b96] hover:border-accent/40',
                  ].join(' ')}
                >
                  {n}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setEnding(false)}
                disabled={busy}
                className="px-2 py-[7px] font-sans text-[11.5px] text-charcoal/45 dark:text-[#5c5a57] hover:text-charcoal dark:hover:text-[#f0ede8] cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleDone}
                disabled={busy}
                className="px-3.5 py-[7px] rounded-[10px] font-sans text-[11.5px] font-medium bg-accent text-on-accent hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {busy ? 'Saving…' : 'Done'}
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const elapsedMs = Date.now() - new Date(flow.started_at).getTime()

  return (
    <div className={cardClasses}>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="font-sans text-[13px] font-medium text-charcoal dark:text-[#f0ede8] truncate mb-[3px]">
            {flow.label}
          </div>
          <div className="font-mono text-[20px] font-light text-accent tabular-nums leading-none">
            {formatElapsed(elapsedMs)}
          </div>
        </div>
        <button
          onClick={() => setEnding(true)}
          className="shrink-0 px-4 py-[7px] rounded-[10px] font-sans text-[11.5px] font-medium bg-charcoal/[0.06] dark:bg-white/[0.08] text-charcoal dark:text-[#f0ede8] hover:bg-charcoal/10 dark:hover:bg-white/[0.12] transition-all cursor-pointer shadow-sm"
        >
          End
        </button>
      </div>
    </div>
  )
}
