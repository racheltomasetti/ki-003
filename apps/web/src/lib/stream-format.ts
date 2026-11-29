// Display formatting for the Stream. Everything is in the BROWSER's local
// timezone — the same "calendar day" the person lives in. (cycle_day is
// stamped in the profile timezone by Postgres; they agree whenever the
// browser and profile timezones match.)

import { getLocalYYYYMMDD } from '@ki/utils'

/** Local YYYY-MM-DD of a timestamp — the day-grouping key. */
export function dayKey(iso: string): string {
  return getLocalYYYYMMDD(new Date(iso))
}

function dateFromKey(key: string): Date {
  return new Date(key + 'T00:00:00')
}

/** "Saturday, November 28" (+ year when it isn't this year). */
export function formatDayHeader(key: string): { label: string; sub: string | null } {
  const d = dateFromKey(key)
  const now = new Date()
  const sameYear = d.getFullYear() === now.getFullYear()
  const label = d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
  const today = getLocalYYYYMMDD(now)
  const yesterday = getLocalYYYYMMDD(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  const sub = key === today ? 'Today' : key === yesterday ? 'Yesterday' : null
  return { label, sub }
}

/** "SAT NOV 28" */
export function formatMetaDate(iso: string): string {
  const d = new Date(iso)
  const dow = d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()
  const mon = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()
  return `${dow} ${mon} ${d.getDate()}`
}

/** "4:12 PM" */
export function formatTime(iso: string): string {
  return new Date(iso)
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    .toUpperCase()
}

/** "Nov 20" */
export function formatShortDate(key: string): string {
  return dateFromKey(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** "52m", "4h 28m", "1d 3h" */
export function formatDuration(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60_000))
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ${String(mins % 60).padStart(2, '0')}m`
  const days = Math.floor(hours / 24)
  return `${days}d ${hours % 24}h`
}
