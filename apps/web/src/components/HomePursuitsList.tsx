'use client'

import Link from 'next/link'
import type { Pursuit } from '@ki/types'
import { useActivePursuits } from '@/hooks/usePursuitsLive'

const MODE_COLORS: Record<string, string> = {
  building: '#9e2a2b',
  exploring: '#58a4b0',
  becoming: '#efcb68',
  figuring_out: '#67934d',
}

const MODE_LABELS: Record<string, string> = {
  building: 'building',
  exploring: 'exploring',
  becoming: 'becoming',
  figuring_out: 'figuring out',
}

function PursuitCard({ pursuit }: { pursuit: Pursuit }) {
  const color = pursuit.color ?? '#9e9b96'
  const mode = pursuit.pursuit_mode
  const modeColor = mode ? MODE_COLORS[mode] : null
  const modeLabel = mode ? MODE_LABELS[mode] : null

  return (
    <Link
      href={`/pursuits/${pursuit.id}`}
      className="block bg-charcoal/[0.03] dark:bg-[#161514] border border-charcoal/8 dark:border-white/[0.07] rounded-[14px] px-[18px] py-4 hover:border-charcoal/15 dark:hover:border-white/[0.13] hover:bg-charcoal/[0.05] dark:hover:bg-[#1d1b1a] transition-all"
    >
      <div className="flex items-center gap-2 mb-[6px] flex-wrap">
        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="text-[14px] font-medium text-charcoal dark:text-[#f0ede8]">{pursuit.name}</span>
        {modeLabel && modeColor && (
          <span
            className="text-[9px] font-medium px-2 py-[2px] rounded-full uppercase tracking-[0.06em]"
            style={{ background: `${modeColor}20`, color: modeColor }}
          >
            {modeLabel}
          </span>
        )}
      </div>
      {pursuit.description && (
        <p className="font-serif text-[12px] font-light italic text-charcoal/50 dark:text-[#9e9b96] leading-relaxed line-clamp-2 ml-[14px]">
          {pursuit.description}
        </p>
      )}
    </Link>
  )
}

export function HomePursuitsList({
  userId,
  initialPursuits,
}: {
  userId: string
  initialPursuits: Pursuit[]
}) {
  const pursuits = useActivePursuits(userId, initialPursuits)

  return (
    <div className="space-y-2">
      {pursuits.map(p => <PursuitCard key={p.id} pursuit={p} />)}
      <div className="rounded-[12px] border border-dashed border-charcoal/10 dark:border-white/[0.06] px-[18px] py-[14px] flex items-center justify-center min-h-[58px]">
        <Link
          href="/pursuits/new"
          className={pursuits.length === 0 ? 'text-[12px] text-accent hover:text-[#b83333] transition-colors' : 'text-[11px] text-charcoal/25 dark:text-[#5c5a57] hover:text-accent transition-colors'}
        >
          {pursuits.length === 0 ? '+ start your first pursuit' : '+ add pursuit'}
        </Link>
      </div>
    </div>
  )
}
