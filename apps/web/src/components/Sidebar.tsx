'use client'

import { useEffect, useRef, useState, type ComponentType, type DragEvent, type MouseEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useTheme } from 'next-themes'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { LuLibrary, LuLink, LuWaves } from 'react-icons/lu'
import { HiMiniHome } from 'react-icons/hi2'
import { IoCompassOutline, IoMoon } from 'react-icons/io5'
import { MdChecklist, MdLightMode, MdOutlineInsights } from 'react-icons/md'
import { getCurrentCycleInfo, reorderPursuits } from '@ki/services'
import { createClient } from '@/lib/supabase/client'
import { useActivePursuits, usePursuitsRealtime } from '@/hooks/usePursuitsLive'
import { activePursuitsQueryKey } from '@/lib/pursuits-query'
import type { Pursuit, Profile } from '@ki/types'

// ─── Cycle day badge ────────────────────────────────────────────────────────
// Footer only, next to the avatar — just "Day N", no phase. Nothing if not
// tracking, nothing if tracking but no period logged yet.

function CycleDayBadge({ profile }: { profile: Profile }) {
  const supabase = createClient()
  const { data } = useQuery({
    queryKey: ['cycle-info', profile.id],
    queryFn: () => getCurrentCycleInfo(supabase, profile.id),
    enabled: profile.cycle_type === 'menstrual',
    staleTime: 5 * 60_000,
  })

  if (!data?.cycleDay) return null

  return (
    <Link
      href="/profile"
      title={`Day ${data.cycleDay} of your cycle`}
      className="shrink-0 whitespace-nowrap inline-flex items-center justify-center h-[1.5rem] rounded-full border border-accent/25 bg-accent/10 px-2.5 font-sans text-[0.625rem] font-medium text-accent hover:bg-accent/15 transition-colors"
    >
      Day {data.cycleDay}
    </Link>
  )
}

interface SidebarProps {
  pursuits: Pursuit[]
  profile: Profile | null
  userEmail: string | null
  userId: string | null
}

const NAV: { href: string; label: string; Icon: ComponentType<{ className?: string }> }[] = [
  { href: '/home', label: 'Home', Icon: HiMiniHome },
  { href: '/library', label: 'Corpus', Icon: LuLibrary },
  { href: '/stream', label: 'Stream', Icon: LuWaves },
  { href: '/explore', label: 'Explore', Icon: IoCompassOutline },
  { href: '/patterns', label: 'Patterns', Icon: MdOutlineInsights },
  { href: '/todos', label: 'Todos', Icon: MdChecklist },
]

function arrayMove<T>(list: T[], from: number, to: number): T[] {
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

function PursuitsCard({
  pursuits,
  collapsed,
  pathname,
  userId,
}: {
  pursuits: Pursuit[]
  collapsed: boolean
  pathname: string
  userId: string | null
}) {
  const supabase = createClient()
  const queryClient = useQueryClient()
  const [dragItems, setDragItems] = useState<Pursuit[] | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const dragId = useRef<string | null>(null)
  const didDrag = useRef(false)
  const persisted = useRef(false)
  const items = dragItems ?? pursuits
  const itemsRef = useRef(items)
  itemsRef.current = items
  const beforeDragRef = useRef(pursuits)

  const persistOrder = (next: Pursuit[]) => {
    if (!userId) return
    queryClient.setQueryData(activePursuitsQueryKey(userId), next)
    void reorderPursuits(supabase, userId, next.map(p => p.id)).catch(err => {
      console.error('reorder pursuits error:', err)
      queryClient.setQueryData(activePursuitsQueryKey(userId), beforeDragRef.current)
    })
  }

  const onDragStart = (id: string) => (e: DragEvent<HTMLElement>) => {
    dragId.current = id
    didDrag.current = false
    persisted.current = false
    beforeDragRef.current = itemsRef.current
    setDragItems(itemsRef.current)
    setDraggingId(id)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', id)
  }

  const onDragOver = (id: string) => (e: DragEvent<HTMLElement>) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    const fromId = dragId.current
    if (!fromId || fromId === id) return
    didDrag.current = true
    setDragItems(prev => {
      const list = prev ?? itemsRef.current
      const from = list.findIndex(p => p.id === fromId)
      const to = list.findIndex(p => p.id === id)
      if (from < 0 || to < 0 || from === to) return list
      return arrayMove(list, from, to)
    })
  }

  const finishDrag = () => {
    if (didDrag.current && !persisted.current) {
      persistOrder(itemsRef.current)
      persisted.current = true
    }
    dragId.current = null
    setDraggingId(null)
    setDragItems(null)
  }

  const onDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault()
    finishDrag()
  }

  const onDragEnd = () => {
    finishDrag()
  }

  const onPursuitClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!didDrag.current) return
    e.preventDefault()
    didDrag.current = false
  }

  return (
    <div
      className={[
        'mt-4 flex-1 min-h-0 flex flex-col',
        collapsed ? 'mx-2' : 'mx-3.5',
      ].join(' ')}
    >
      <div className="flex-1 min-h-0 flex flex-col rounded-[0.75rem] border border-charcoal/10 dark:border-white/[0.08] bg-charcoal/[0.03] dark:bg-white/[0.035] overflow-hidden">
        <div className={collapsed ? 'flex-1 min-h-0 overflow-y-auto flex flex-col items-center gap-1 py-1' : 'flex-1 min-h-0 overflow-y-auto flex flex-col gap-2 px-2 pt-2 pb-2'}>
          {items.map((pursuit) => {
            const active = pathname.startsWith(`/pursuits/${pursuit.id}`)
            const color = pursuit.color ?? '#9e2a2b'
            const isDragging = draggingId === pursuit.id

            if (collapsed) {
              return (
                <Link
                  key={pursuit.id}
                  href={`/pursuits/${pursuit.id}`}
                  title={pursuit.name}
                  draggable
                  onDragStart={onDragStart(pursuit.id)}
                  onDragOver={onDragOver(pursuit.id)}
                  onDrop={onDrop}
                  onDragEnd={onDragEnd}
                  onClick={onPursuitClick}
                  className={[
                    'flex items-center justify-center py-[0.3125rem] cursor-grab active:cursor-grabbing',
                    isDragging ? 'opacity-40' : '',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'size-[0.375rem] rounded-full shrink-0 ring-offset-1 dark:ring-offset-[#161514]',
                      active ? 'ring-1 ring-accent/60' : '',
                    ].join(' ')}
                    style={{ backgroundColor: color }}
                  />
                </Link>
              )
            }

            return (
              <Link
                key={pursuit.id}
                href={`/pursuits/${pursuit.id}`}
                draggable
                onDragStart={onDragStart(pursuit.id)}
                onDragOver={onDragOver(pursuit.id)}
                onDrop={onDrop}
                onDragEnd={onDragEnd}
                onClick={onPursuitClick}
                className={[
                  'flex items-center gap-1 rounded-[0.625rem] px-2.5 py-2.5 cursor-grab active:cursor-grabbing',
                  'transition-[transform,box-shadow,border-color] duration-150 ease-out',
                  isDragging ? 'opacity-40' : 'hover:-translate-y-px',
                  active
                    ? 'border-[1.5px] bg-cream dark:bg-[#1d1b1a] shadow-[0_1px_5px_rgba(0,0,0,0.1)] dark:shadow-[0_1px_6px_rgba(0,0,0,0.5)]'
                    : 'border bg-cream dark:bg-[#1a1918] border-charcoal/14 dark:border-white/[0.12] shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.35)] hover:border-charcoal/24 dark:hover:border-white/[0.2] hover:shadow-[0_3px_8px_rgba(0,0,0,0.09)] dark:hover:shadow-[0_3px_10px_rgba(0,0,0,0.42)]',
                ].join(' ')}
                style={active ? { borderColor: `color-mix(in srgb, ${color} 85%, transparent)` } : undefined}
              >
                <span className="font-serif text-[0.8125rem] font-light text-charcoal dark:text-[#f0ede8] truncate leading-tight min-w-0 flex-1 text-left">
                  {pursuit.name}
                </span>
                {pursuit.link_url && (
                  <button
                    type="button"
                    title={pursuit.link_title || pursuit.link_url}
                    aria-label={pursuit.link_title || 'Open attached link'}
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      window.open(pursuit.link_url!, '_blank', 'noopener,noreferrer')
                    }}
                    className="flex items-center justify-center size-4 rounded shrink-0 text-charcoal/30 dark:text-[#5c5a57] hover:text-accent transition-colors cursor-pointer"
                  >
                    <LuLink className="size-[0.6875rem]" aria-hidden />
                  </button>
                )}
              </Link>
            )
          })}
        </div>

        {!collapsed && (
          <div className="shrink-0 p-2 pt-0">
            <Link
              href="/pursuits/new"
              className={[
                'flex items-center justify-center rounded-[0.625rem] px-2.5 py-2.5',
                'border border-dashed border-charcoal/15 dark:border-white/[0.1]',
                'font-sans text-[0.6875rem] text-charcoal/35 dark:text-[#5c5a57]',
                'hover:border-accent/40 hover:text-accent transition-colors',
              ].join(' ')}
            >
              + new pursuit
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}

export function Sidebar({
  pursuits: initialPursuits,
  profile,
  userEmail,
  userId,
}: SidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const pursuits = useActivePursuits(userId, initialPursuits)
  usePursuitsRealtime(userId)
  const { resolvedTheme, setTheme } = useTheme()
  const [collapsed, setCollapsed] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const displayName = profile?.display_name ?? userEmail?.split('@')[0] ?? 'You'
  const avatarLetter = displayName.charAt(0).toUpperCase()
  const isDark = mounted && resolvedTheme === 'dark'

  return (
    <aside
      className={[
        'h-screen flex flex-col shrink-0 overflow-hidden',
        'bg-cream dark:bg-[#161514] border-r border-charcoal/10 dark:border-white/[0.07]',
        'transition-[width] duration-200 ease-in-out',
        collapsed ? 'w-15' : 'w-[13.75rem]',
      ].join(' ')}
    >

      {/* Logo — acts as collapse/expand toggle */}
      <div
        className={[
          'h-14 box-border border-b border-charcoal/10 dark:border-white/[0.07] shrink-0 flex items-center',
          collapsed ? 'justify-center px-2' : 'justify-start px-5',
        ].join(' ')}
      >
        <button
          onClick={() => setCollapsed(v => !v)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="relative h-8 w-[1.875rem] shrink-0 opacity-80 hover:opacity-100 transition-opacity"
        >
          <Image
            src="/logo-light.png"
            alt="Ki"
            width={320}
            height={96}
            priority
            className="dark:hidden block h-full w-full object-contain"
          />
          <Image
            src="/logo-dark.png"
            alt="Ki"
            width={320}
            height={96}
            priority
            className="hidden dark:block h-full w-full object-contain"
          />
        </button>

        {!collapsed && (
          <div className="flex-1 min-w-0 flex justify-start ml-3">
            <span className="font-serif text-[0.975rem] font-light text-charcoal dark:text-[#f0ede8] truncate">
              Ki
            </span>
          </div>
        )}
      </div>

      {/* Nav + pursuits */}
      <div className="flex-1 min-h-0 flex flex-col py-[0.625rem]">

        <div className={collapsed ? 'flex flex-col items-center gap-0.5 px-2 shrink-0' : 'mx-3.5 flex flex-col gap-0.5 shrink-0'}>
          {NAV.map(({ href, label, Icon }) => {
            const active = href === '/home'
              ? pathname === '/home' || pathname === '/'
              : pathname.startsWith(href)
            return (
              <Link
                key={href}
                href={href}
                title={collapsed ? label : undefined}
                className={[
                  'rounded-[0.625rem] transition-all duration-150',
                  collapsed
                    ? 'flex items-center justify-center size-9'
                    : 'relative overflow-hidden flex items-center h-9 px-2.5 text-[0.84375rem] text-left',
                  active
                    ? collapsed
                      ? 'bg-charcoal/[0.06] dark:bg-white/[0.06]'
                      : 'text-charcoal dark:text-[#f0ede8] bg-charcoal/[0.06] dark:bg-white/[0.06] font-medium before:absolute before:inset-y-0 before:left-0 before:w-[3.5px] before:bg-accent before:content-[""]'
                    : collapsed
                      ? 'text-charcoal/50 dark:text-[#9e9b96] hover:text-charcoal dark:hover:text-[#f0ede8] hover:bg-charcoal/[0.03] dark:hover:bg-white/[0.03]'
                      : 'text-charcoal/50 dark:text-[#9e9b96] hover:text-charcoal dark:hover:text-[#f0ede8] hover:bg-charcoal/[0.03] dark:hover:bg-white/[0.03]',
                ].join(' ')}
              >
                <span className={active ? 'text-accent' : 'opacity-70'}>
                  <Icon className="block size-[1.125rem]" />
                </span>
                {!collapsed && (
                  <span className="ml-2.5 truncate">{label}</span>
                )}
              </Link>
            )
          })}
        </div>

        <PursuitsCard
          pursuits={pursuits}
          collapsed={collapsed}
          pathname={pathname}
          userId={userId}
        />

      </div>

      {/* Footer — profile + theme */}
      <div className="h-[4rem] box-border px-[0.875rem] border-t border-charcoal/8 dark:border-white/[0.07] shrink-0 flex items-center">
        {collapsed ? (
          <button
            onClick={() => router.push('/profile')}
            title={displayName}
            className="w-full flex items-center justify-center py-[0.375rem] rounded-[0.625rem] hover:bg-charcoal/5 dark:hover:bg-[#1d1b1a] transition-colors cursor-pointer"
          >
            <div className="w-7 h-7 rounded-full bg-accent/10 border border-accent flex items-center justify-center text-[0.6875rem] font-semibold text-accent shrink-0">
              {avatarLetter}
            </div>
          </button>
        ) : (
          <div className="w-full flex items-center gap-2 px-1.5 py-[0.375rem] rounded-[0.625rem] hover:bg-charcoal/5 dark:hover:bg-[#1d1b1a] transition-colors">
            <button
              onClick={() => router.push('/profile')}
              title={displayName}
              className="shrink-0 cursor-pointer"
            >
              <div className="w-7 h-7 rounded-full bg-accent/10 border border-accent flex items-center justify-center text-[0.6875rem] font-semibold text-accent shrink-0">
                {avatarLetter}
              </div>
            </button>

            {profile && (
              <div className="flex-1 min-w-0 flex justify-center">
                <CycleDayBadge profile={profile} />
              </div>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={isDark}
              onClick={() => setTheme(isDark ? 'light' : 'dark')}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className={[
                'relative ml-auto shrink-0 w-[2.875rem] h-[1.5rem] rounded-full cursor-pointer transition-colors',
                'border border-charcoal/10 dark:border-white/[0.1]',
                'bg-charcoal/[0.06] dark:bg-white/[0.08]',
              ].join(' ')}
            >
              <span className="absolute inset-0 flex items-center justify-between px-[0.3125rem] pointer-events-none">
                <MdLightMode
                  className={[
                    'text-[0.6875rem] transition-colors',
                    mounted && !isDark ? 'text-accent' : 'text-charcoal/30 dark:text-[#5c5a57]',
                  ].join(' ')}
                />
                <IoMoon
                  className={[
                    'text-[0.6875rem] transition-colors',
                    mounted && isDark ? 'text-accent' : 'text-charcoal/30 dark:text-[#5c5a57]',
                  ].join(' ')}
                />
              </span>
              <span
                className={[
                  'absolute top-[0.125rem] left-[0.125rem] size-[1.125rem] rounded-full bg-cream dark:bg-[#2a2826]',
                  'border border-charcoal/10 dark:border-white/[0.12] shadow-sm',
                  'transition-transform duration-200 ease-out',
                  mounted && isDark ? 'translate-x-[1.375rem]' : 'translate-x-0',
                ].join(' ')}
              />
            </button>
          </div>
        )}
      </div>

    </aside>
  )
}
