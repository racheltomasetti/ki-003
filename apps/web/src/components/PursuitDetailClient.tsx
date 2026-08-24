'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { PanelGroup, Panel, PanelResizeHandle, type ImperativePanelHandle } from 'react-resizable-panels'
import { IoMdSettings } from 'react-icons/io'
import { IoChatbox } from 'react-icons/io5'
import { LuArrowLeft, LuChevronsLeft, LuChevronsRight, LuLibrary } from 'react-icons/lu'
import { createClient } from '@/lib/supabase/client'
import { addPursuitMessage, clearPursuitConversation, saveArtifactCapture } from '@ki/services'
import { CanvasClient } from '@/components/CanvasClient'
import type { Pursuit, CaptureWithEnrichment, PursuitConversation, CanvasNode, CanvasEdge } from '@ki/types'

// ─── Types ────────────────────────────────────────────────────────────────────

interface Citation {
  id: string
  title: string | null
  captured_at: string
  quote?: string
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const TOOLBAR_ICON_BTN =
  'size-8 shrink-0 flex items-center justify-center rounded-[8px] transition-colors cursor-pointer text-charcoal/40 dark:text-[#5c5a57] hover:text-charcoal dark:hover:text-[#9e9b96] hover:bg-charcoal/5 dark:hover:bg-white/5'

function CollapseSideButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Collapse side panel"
      title="Collapse panel"
      className={TOOLBAR_ICON_BTN}
    >
      <LuChevronsRight className="size-4" aria-hidden />
    </button>
  )
}

function ExpandSideButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Expand side panel"
      title="Expand panel"
      className={TOOLBAR_ICON_BTN}
    >
      <LuChevronsLeft className="size-4" aria-hidden />
    </button>
  )
}

const CAPTURE_QUOTE_SERIF =
  'font-serif text-[12px] font-light italic text-charcoal/70 dark:text-[#9e9b96]'

const CAPTURE_QUOTE_BLOCK =
  `${CAPTURE_QUOTE_SERIF} block pl-3 ml-0.5 my-2 border-l-2 border-charcoal/12 dark:border-white/10`

const BOLD_QUOTE_AT_START = /^\*\*("([^"]+)"|\u201C([^\u201D]+)\u201D)\*\*/
/** Ki often wraps verbatim lines as *"…"* (single asterisk italic) */
const ITALIC_QUOTE_AT_START = /^\*("([^"]+)"|\u201C([^\u201D]+)\u201D)\*/
const PLAIN_QUOTE_AT_START = /^("([^"]+)"|\u201C([^\u201D]+)\u201D)/
const BOLD_AT_START = /^\*\*([^*]+)\*\*/
const STANDALONE_ITALIC_QUOTE = /^\s*\*("([^"]+)"|\u201C([^\u201D]+)\u201D)\*\s*$/

const CITATIONS_BLOCK_RE = /<citations>[\s\S]*?<\/citations>/gi

/** Strip leaked model citation XML from message body (safety net for stored messages). */
function stripCitationsBlock(content: string): string {
  return content.replace(CITATIONS_BLOCK_RE, '').replace(/<\/?response>/gi, '').trim()
}

/** Recover citation ids/quotes from a leaked block when the structured map is missing. */
function parseCitationsFromContent(
  content: string,
  captures: CaptureWithEnrichment[],
): Citation[] {
  const match = content.match(/<citations>([\s\S]*?)<\/citations>/i)
  if (!match) return []
  try {
    const raw: Array<{ id: string; quote?: string }> = JSON.parse(match[1].trim())
    const byId = new Map(captures.map(c => [c.id, c]))
    const seen = new Set<string>()
    return raw.flatMap(c => {
      if (seen.has(c.id) || !byId.has(c.id)) return []
      seen.add(c.id)
      const cap = byId.get(c.id)!
      return [{
        id: c.id,
        title: cap.title,
        captured_at: cap.captured_at,
        ...(c.quote ? { quote: c.quote } : {}),
      }]
    })
  } catch {
    return []
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function norm(s: string): string {
  return s.trim().toLowerCase()
}

function matchesTitle(inner: string, captureTitles: string[]): boolean {
  const n = norm(inner)
  return captureTitles.some(t => norm(t) === n)
}

function matchesKnownQuote(inner: string, knownQuotes: string[]): boolean {
  const n = norm(inner)
  return knownQuotes.some(q => norm(q) === n || n.includes(norm(q)) || norm(q).includes(n))
}

/** e.g. May 9, "capture title": — quoted label before a colon is a title, not a verbatim quote */
function isTitleReference(inner: string, after: string, captureTitles: string[]): boolean {
  if (matchesTitle(inner, captureTitles)) return true
  const rest = after.trimStart()
  return rest.startsWith(':') && inner.length <= 120
}

function classifyQuoted(inner: string, after: string, knownQuotes: string[], captureTitles: string[]): 'title' | 'quote' {
  if (isTitleReference(inner, after, captureTitles)) return 'title'
  if (matchesKnownQuote(inner, knownQuotes)) return 'quote'
  if (after.trimStart().startsWith(':')) return 'title'
  return 'quote'
}

function preprocessAgentMarkdown(text: string, captureTitles: string[]): string {
  let s = text
  const titles = [...captureTitles].filter(t => t.trim().length > 0).sort((a, b) => b.length - a.length)
  for (const title of titles) {
    const esc = escapeRegExp(title)
    s = s.replace(new RegExp(`\\*\\*"${esc}"\\*\\*`, 'gi'), title)
    s = s.replace(new RegExp(`\\*\\*\u201C${esc}\u201D\\*\\*`, 'gi'), title)
    s = s.replace(new RegExp(`\\*"${esc}"\\*`, 'gi'), title)
    s = s.replace(new RegExp(`\\*\u201C${esc}\u201D\\*`, 'gi'), title)
    s = s.replace(new RegExp(`"${esc}"`, 'g'), title)
    s = s.replace(new RegExp(`\u201C${esc}\u201D`, 'g'), title)
  }
  return s
}

type InlineToken =
  | { kind: 'text'; value: string }
  | { kind: 'bold'; value: string }
  | { kind: 'title'; value: string }
  | { kind: 'quote'; value: string }

function tokenizeInline(
  text: string,
  knownQuotes: string[],
  captureTitles: string[],
): InlineToken[] {
  const tokens: InlineToken[] = []
  const sortedKnown = [...knownQuotes].filter(q => q.trim().length > 0).sort((a, b) => b.length - a.length)
  let i = 0

  while (i < text.length) {
    const rest = text.slice(i)

    let matchedKnown = false
    for (const known of sortedKnown) {
      const variants = [
        `*"${known}"*`,
        `*\u201C${known}\u201D*`,
        `**"${known}"**`,
        `**\u201C${known}\u201D**`,
        `"${known}"`,
        `\u201C${known}\u201D`,
        known,
      ]
      for (const variant of variants.sort((a, b) => b.length - a.length)) {
        if (rest.toLowerCase().startsWith(variant.toLowerCase())) {
          tokens.push({ kind: 'quote', value: known })
          i += variant.length
          matchedKnown = true
          break
        }
      }
      if (matchedKnown) break
    }
    if (matchedKnown) continue

    const italicQuote = rest.match(ITALIC_QUOTE_AT_START)
    if (italicQuote) {
      const inner = italicQuote[1] ?? italicQuote[2] ?? ''
      const after = rest.slice(italicQuote[0].length)
      const kind = classifyQuoted(inner, after, knownQuotes, captureTitles)
      tokens.push({ kind: kind === 'title' ? 'title' : 'quote', value: inner })
      i += italicQuote[0].length
      continue
    }

    const boldQuote = rest.match(BOLD_QUOTE_AT_START)
    if (boldQuote) {
      const inner = boldQuote[1] ?? boldQuote[2] ?? ''
      const after = rest.slice(boldQuote[0].length)
      const kind = classifyQuoted(inner, after, knownQuotes, captureTitles)
      tokens.push({ kind: kind === 'title' ? 'title' : 'quote', value: inner })
      i += boldQuote[0].length
      continue
    }

    const plainQuote = rest.match(PLAIN_QUOTE_AT_START)
    if (plainQuote) {
      const inner = plainQuote[1] ?? plainQuote[2] ?? ''
      const after = rest.slice(plainQuote[0].length)
      const kind = classifyQuoted(inner, after, knownQuotes, captureTitles)
      tokens.push({ kind: kind === 'title' ? 'title' : 'quote', value: inner })
      i += plainQuote[0].length
      continue
    }

    const bold = rest.match(BOLD_AT_START)
    if (bold) {
      tokens.push({ kind: 'bold', value: bold[1] })
      i += bold[0].length
      continue
    }

    const nextSpecial = (() => {
      let singleStar = -1
      for (let j = 0; j < rest.length; j++) {
        if (rest[j] === '*' && rest[j + 1] !== '*' && (j === 0 || rest[j - 1] !== '*')) {
          singleStar = j
          break
        }
      }
      const indices = [
        rest.indexOf('**'),
        singleStar,
        rest.indexOf('"'),
        rest.indexOf('\u201C'),
      ].filter(n => n >= 0)
      return indices.length > 0 ? Math.min(...indices) : rest.length
    })()

    if (nextSpecial === 0) {
      tokens.push({ kind: 'text', value: text[i] })
      i += 1
      continue
    }

    tokens.push({ kind: 'text', value: rest.slice(0, nextSpecial) })
    i += nextSpecial
  }

  return tokens
}

function renderInlineWithQuotes(
  text: string,
  knownQuotes: string[],
  captureTitles: string[],
  keyPrefix: string,
): React.ReactNode {
  const tokens = tokenizeInline(text, knownQuotes, captureTitles)
  return tokens.map((tok, j) => {
    switch (tok.kind) {
      case 'quote':
        return (
          <span key={`${keyPrefix}-q-${j}`} className={CAPTURE_QUOTE_SERIF}>
            {tok.value}
          </span>
        )
      case 'title':
        return (
          <span key={`${keyPrefix}-ttl-${j}`} className={CAPTURE_QUOTE_SERIF}>
            {tok.value}
          </span>
        )
      case 'bold':
        return <strong key={`${keyPrefix}-b-${j}`}>{tok.value}</strong>
      case 'text':
        return <span key={`${keyPrefix}-t-${j}`}>{tok.value}</span>
    }
  })
}

function renderMarkdown(
  text: string,
  citationQuotes: string[] = [],
  captureTitles: string[] = [],
): React.ReactNode {
  const normalized = preprocessAgentMarkdown(text, captureTitles)

  return normalized.split('\n\n').map((para, i) => {
    const trimmed = para.trim()
    const lines = para.split('\n')
    const isBlockquote = lines.length > 0 && lines.every(l => l.trim().startsWith('>'))

    const standaloneItalic = trimmed.match(STANDALONE_ITALIC_QUOTE)
    if (standaloneItalic) {
      const inner = standaloneItalic[1] ?? standaloneItalic[2] ?? ''
      return (
        <blockquote
          key={i}
          className={`${CAPTURE_QUOTE_BLOCK} last:mb-0 whitespace-pre-wrap`}
        >
          {inner}
        </blockquote>
      )
    }

    if (isBlockquote) {
      let quoteBody = lines
        .map(l => l.replace(/^>\s?/, ''))
        .join('\n')
        .trim()
        .replace(/\*\*/g, '')
        .replace(/\*/g, '')
      if (
        (quoteBody.startsWith('"') && quoteBody.endsWith('"')) ||
        (quoteBody.startsWith('\u201C') && quoteBody.endsWith('\u201D'))
      ) {
        quoteBody = quoteBody.slice(1, -1)
      }
      return (
        <blockquote
          key={i}
          className={`${CAPTURE_QUOTE_BLOCK} last:mb-0 whitespace-pre-wrap`}
        >
          {quoteBody}
        </blockquote>
      )
    }

    return (
      <p key={i} className="mb-2 last:mb-0">
        {renderInlineWithQuotes(para, citationQuotes, captureTitles, `p${i}`)}
      </p>
    )
  })
}

function relativeTime(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  const diffHrs = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)
  if (diffMin < 1) return 'just now'
  if (diffMin < 60) return `${diffMin}m ago`
  if (diffHrs < 24) return `${diffHrs}h ago`
  if (diffDays === 1) return 'yesterday'
  if (diffDays < 7) return `${diffDays}d ago`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function highlightText(body: string, quote: string | null): React.ReactNode {
  if (!quote) return body
  const idx = body.toLowerCase().indexOf(quote.toLowerCase())
  if (idx === -1) return body
  return (
    <>
      {body.slice(0, idx)}
      <mark
        id="cited-quote"
        className="bg-accent/40 dark:bg-accent/25 text-charcoal dark:text-[#f0ede8] rounded-sm px-0.5 not-italic"
      >
        {body.slice(idx, idx + quote.length)}
      </mark>
      {body.slice(idx + quote.length)}
    </>
  )
}

// ─── Corpus Panel ─────────────────────────────────────────────────────────────

function CorpusPanel({
  captures,
  selectedId,
  highlightQuote,
  search,
  onSelect,
  onBack,
  onCollapse,
}: {
  captures: CaptureWithEnrichment[]
  selectedId: string | null
  highlightQuote: string | null
  search: string
  onSelect: (id: string, quote?: string) => void
  onBack: () => void
  onCollapse: () => void
}) {
  const selected = captures.find(c => c.id === selectedId) ?? null
  const bodyScrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!selectedId || !highlightQuote) return
    let cancelled = false
    const frame = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (cancelled) return
        const container = bodyScrollRef.current
        const mark = container?.querySelector('#cited-quote')
        if (!container || !mark) return
        const cRect = container.getBoundingClientRect()
        const mRect = mark.getBoundingClientRect()
        const delta = mRect.top - cRect.top - container.clientHeight / 2 + mRect.height / 2
        container.scrollTo({ top: container.scrollTop + delta, behavior: 'smooth' })
      })
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
  }, [selectedId, highlightQuote])

  // Detail view
  if (selected) {
    const enrichment = Array.isArray(selected.enrichments)
      ? selected.enrichments[0]
      : selected.enrichments

    return (
      <div className="flex flex-col h-full bg-cream dark:bg-[#161514]">
        <div className="relative z-10 flex items-center gap-2 h-12 px-3 shrink-0 bg-cream dark:bg-[#161514] shadow-[0_1px_4px_rgba(0,0,0,0.06)] dark:shadow-[0_1px_4px_rgba(0,0,0,0.28)]">
          <button
            onClick={onBack}
            aria-label="Back to corpus"
            className="size-8 flex items-center justify-center rounded-[8px] text-charcoal/45 dark:text-[#5c5a57] hover:text-charcoal dark:hover:text-[#f0ede8] hover:bg-charcoal/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            <LuArrowLeft className="size-4" aria-hidden />
          </button>
          <span className="ml-auto font-sans text-[11px] text-charcoal/40 dark:text-[#5c5a57] truncate text-right">
            {new Date(selected.captured_at).toLocaleString('en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </span>
          <CollapseSideButton onClick={onCollapse} />
        </div>

        <div ref={bodyScrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          <div className="font-serif text-sm text-charcoal dark:text-[#f0ede8] leading-relaxed whitespace-pre-wrap">
            {highlightText(selected.body ?? '', highlightQuote)}
          </div>

          {(enrichment?.summary || (enrichment?.themes && (enrichment.themes as string[]).length > 0)) && (
            <div className="border-t border-charcoal/8 dark:border-white/7 pt-4 space-y-3">
              {enrichment?.summary && (
                <div>
                  <p className="font-sans text-[9px] font-medium uppercase tracking-widest text-charcoal/35 dark:text-[#5c5a57] mb-1.5">
                    Summary
                  </p>
                  <p className="font-sans text-xs text-charcoal/55 dark:text-[#9e9b96] leading-relaxed">
                    {enrichment.summary}
                  </p>
                </div>
              )}
              {enrichment?.themes && (enrichment.themes as string[]).length > 0 && (
                <div>
                  <p className="font-sans text-[9px] font-medium uppercase tracking-widest text-charcoal/35 dark:text-[#5c5a57] mb-1.5">
                    Themes
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(enrichment.themes as string[]).map((t: string) => (
                      <span
                        key={t}
                        className="font-sans text-[10px] px-2 py-0.5 rounded-full bg-charcoal/5 dark:bg-white/5 border border-charcoal/8 dark:border-white/7 text-charcoal/50 dark:text-[#9e9b96]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  // List view
  const filtered = search.trim()
    ? captures.filter(c =>
        (c.title ?? '').toLowerCase().includes(search.toLowerCase()) ||
        (c.body ?? '').toLowerCase().includes(search.toLowerCase())
      )
    : captures

  return (
    <div className="flex flex-col h-full bg-cream dark:bg-[#161514]">
      <div className="flex-1 overflow-y-auto py-2 px-2">
        {filtered.length === 0 ? (
          <p className="font-sans text-xs text-charcoal/35 dark:text-[#5c5a57] text-center py-10 px-4 leading-relaxed">
            {captures.length === 0
              ? 'No captures yet. Record a thought on mobile to get started.'
              : 'No captures match your search.'}
          </p>
        ) : (
          filtered.map(c => {
            const label = c.title ?? (c.body ?? '').slice(0, 60)
            const meta = [
              c.source_type === 'voice' ? 'voice' : c.source_type === 'file' ? 'file' : 'text',
              relativeTime(c.captured_at),
            ].join(' · ')

            return (
              <button
                key={c.id}
                onClick={() => onSelect(c.id)}
                className="w-full text-left px-3 py-2.5 rounded-lg mb-1 border border-transparent bg-charcoal/[0.03] dark:bg-white/[0.04] hover:border-charcoal/10 dark:hover:border-white/10 transition-all duration-150"
              >
                <p className="font-sans text-xs font-medium leading-snug line-clamp-2 mb-0.5 text-charcoal dark:text-[#f0ede8]">
                  {label}{c.is_starred ? ' ★' : ''}
                </p>
                <p className="font-sans text-[10px] text-charcoal/40 dark:text-[#5c5a57]">{meta}</p>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}

// ─── Chat Panel ───────────────────────────────────────────────────────────────

function ChatPanel({
  captures,
  captureCount,
  corpusTitles,
  messages,
  messageCitations,
  isThinking,
  savingMessageId,
  onSendMessage,
  onSaveMessage,
  onCitationClick,
}: {
  captures: CaptureWithEnrichment[]
  captureCount: number
  corpusTitles: string[]
  messages: PursuitConversation[]
  messageCitations: Map<string, Citation[]>
  isThinking: boolean
  savingMessageId: string | null
  onSendMessage: (content: string) => void
  onSaveMessage: (messageId: string, content: string) => void
  onCitationClick: (captureId: string, quote?: string) => void
}) {
  const [input, setInput] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isThinking])

  const send = () => {
    const trimmed = input.trim()
    if (!trimmed || isThinking) return
    onSendMessage(trimmed)
    setInput('')
    if (inputRef.current) inputRef.current.style.height = 'auto'
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value)
    e.target.style.height = 'auto'
    e.target.style.height = `${Math.min(e.target.scrollHeight, 112)}px`
  }

  const suggestions = [
    'what are the key themes here?',
    "what am I missing?",
    'help me distill this',
    'what questions keep coming up?',
  ]

  return (
    <div className="flex flex-col h-full bg-cream dark:bg-[#0f0e0e]">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-4">
        {messages.length === 0 && !isThinking ? (
          <div className="flex-1 flex items-center justify-center px-4">
            <p className="max-w-[260px] text-center font-serif text-sm font-light text-charcoal/50 dark:text-[#9e9b96] leading-relaxed italic">
              {captureCount > 0
                ? `${captureCount} capture${captureCount !== 1 ? 's' : ''} in context. Ask me anything.`
                : 'No captures yet. Add some on mobile, then come back to distill your thinking.'}
            </p>
          </div>
        ) : (
          <>
            {messages.map(msg => {
              if (msg.role === 'hero') {
                return (
                  <div key={msg.id} className="flex flex-col items-end">
                    <div className="max-w-[85%] px-3 py-2.5 rounded-xl rounded-br-sm bg-accent text-on-accent font-sans text-xs leading-relaxed">
                      {msg.content}
                    </div>
                    <span className="font-sans text-[9px] text-charcoal/25 dark:text-[#5c5a57] mt-1 px-1">
                      you · {relativeTime(msg.created_at)}
                    </span>
                  </div>
                )
              }

              const citations =
                messageCitations.get(msg.id) ??
                parseCitationsFromContent(msg.content, captures)
              const displayContent = stripCitationsBlock(msg.content)
              const isSaving = savingMessageId === msg.id

              return (
                <div key={msg.id} className="flex flex-col items-start group">
                  <div className="max-w-[90%] px-3 py-2.5 rounded-xl rounded-bl-sm bg-charcoal/[0.06] dark:bg-white/[0.06] border border-charcoal/8 dark:border-white/7 text-charcoal dark:text-[#f0ede8] font-sans text-xs leading-relaxed">
                    {renderMarkdown(
                      displayContent,
                      citations.map(c => c.quote).filter((q): q is string => Boolean(q)),
                      [
                        ...corpusTitles,
                        ...citations.map(c => c.title).filter((t): t is string => Boolean(t)),
                      ],
                    )}

                    {/* Linked captures — title + quote, opens thought on click */}
                    {citations.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-charcoal/8 dark:border-white/7 flex flex-col gap-1.5">
                        <p className="font-sans text-[9px] font-medium uppercase tracking-widest text-charcoal/30 dark:text-[#5c5a57]">
                          From your captures
                        </p>
                        {citations.map(c => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => onCitationClick(c.id, c.quote)}
                            className="w-full text-left rounded-lg px-2.5 py-2 border border-charcoal/10 dark:border-white/[0.08] bg-cream/60 dark:bg-white/[0.03] hover:border-accent/35 hover:bg-accent/[0.04] transition-colors"
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span className="w-1 h-1 rounded-full bg-accent shrink-0" />
                              <span className="font-sans text-[11px] font-medium text-charcoal dark:text-[#f0ede8] truncate">
                                {c.title ?? relativeTime(c.captured_at)}
                              </span>
                            </span>
                            {c.quote && (
                              <span className={`${CAPTURE_QUOTE_SERIF} block mt-1 pl-2.5 line-clamp-2`}>
                                &ldquo;{c.quote}&rdquo;
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Timestamp + save */}
                  <div className="flex items-center gap-3 mt-1 px-1">
                    <span className="font-sans text-[9px] text-charcoal/25 dark:text-[#5c5a57]">
                      Ki · {relativeTime(msg.created_at)}
                    </span>
                    <button
                      onClick={() => onSaveMessage(msg.id, displayContent)}
                      disabled={isSaving}
                      className="font-sans text-[9px] text-charcoal/30 dark:text-[#5c5a57] hover:text-charcoal dark:hover:text-[#9e9b96] transition-colors opacity-0 group-hover:opacity-100 disabled:opacity-40"
                    >
                      {isSaving ? 'saving…' : 'save to Ki'}
                    </button>
                  </div>
                </div>
              )
            })}

            {isThinking && (
              <div className="flex flex-col items-start">
                <div className="px-3 py-2.5 rounded-xl rounded-bl-sm bg-charcoal/[0.06] dark:bg-white/[0.06] border border-charcoal/8 dark:border-white/7">
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-charcoal/30 dark:bg-white/30 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-charcoal/30 dark:bg-white/30 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-charcoal/30 dark:bg-white/30 animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
                <span className="font-sans text-[9px] text-charcoal/25 dark:text-[#5c5a57] mt-1 px-1">Ki · thinking</span>
              </div>
            )}
          </>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="flex-shrink-0 px-4 pb-4 border-t border-charcoal/8 dark:border-white/7 pt-3">
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2.5">
            {suggestions.map(s => (
              <button
                key={s}
                onClick={() => { setInput(s); inputRef.current?.focus() }}
                className="font-sans text-[10px] px-2.5 py-1 rounded-full border border-charcoal/12 dark:border-white/8 text-charcoal/45 dark:text-[#5c5a57] hover:border-accent/40 hover:text-accent dark:hover:text-accent dark:hover:border-accent/40 transition-all bg-transparent"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2 bg-charcoal/[0.04] dark:bg-white/[0.05] border border-charcoal/10 dark:border-white/8 rounded-xl px-3 py-2 focus-within:border-charcoal/20 dark:focus-within:border-white/15 transition-colors">
          <textarea
            ref={inputRef}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder="What's on your mind?"
            rows={1}
            disabled={isThinking}
            className="flex-1 bg-transparent border-none outline-none font-sans text-xs leading-6 text-charcoal dark:text-[#f0ede8] placeholder:text-charcoal/30 dark:placeholder:text-[#5c5a57] placeholder:italic resize-none disabled:opacity-50"
            style={{ minHeight: '24px', maxHeight: '112px' }}
          />
          <button
            onClick={send}
            disabled={!input.trim() || isThinking}
            className={[
              'flex-shrink-0 w-6 h-6 rounded-lg flex items-center justify-center transition-all',
              input.trim() && !isThinking
                ? 'bg-accent text-on-accent hover:bg-accent/90'
                : 'bg-charcoal/8 dark:bg-white/8 text-charcoal/25 dark:text-[#5c5a57] cursor-not-allowed',
            ].join(' ')}
          >
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 10.5L12 3m0 0l7.5 7.5M12 3v18" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Root ─────────────────────────────────────────────────────────────────────

interface Props {
  pursuit: Pursuit
  captures: CaptureWithEnrichment[]
  messages: PursuitConversation[]
  userId: string
  initialNodes: CanvasNode[]
  initialEdges: CanvasEdge[]
}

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

export function PursuitDetailClient({ pursuit, captures, messages: initialMessages, userId, initialNodes, initialEdges }: Props) {
  const supabase = createClient()

  const [messages, setMessages] = useState<PursuitConversation[]>(initialMessages)
  const [messageCitations, setMessageCitations] = useState<Map<string, Citation[]>>(new Map())
  const [selectedCaptureId, setSelectedCaptureId] = useState<string | null>(null)
  const [highlightQuote, setHighlightQuote] = useState<string | null>(null)
  const [isThinking, setIsThinking] = useState(false)
  const [savingMessageId, setSavingMessageId] = useState<string | null>(null)
  const [sidePanelTab, setSidePanelTab] = useState<'chat' | 'captures'>('chat')
  const [captureSearch, setCaptureSearch] = useState('')
  const [sideCollapsed, setSideCollapsed] = useState(false)
  const sidePanelRef = useRef<ImperativePanelHandle>(null)

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const panel = sidePanelRef.current
      if (panel) setSideCollapsed(panel.isCollapsed())
    })
    return () => cancelAnimationFrame(frame)
  }, [pursuit.id])

  const collapseSidePanel = () => {
    setSideCollapsed(true)
    sidePanelRef.current?.collapse()
  }

  const openSidePanel = (tab: 'chat' | 'captures' = sidePanelTab) => {
    setSidePanelTab(tab)
    setSideCollapsed(false)
    sidePanelRef.current?.expand()
  }

  const handleSelectCapture = (id: string, quote?: string) => {
    setSelectedCaptureId(id)
    setHighlightQuote(quote ?? null)
    openSidePanel('captures')
  }

  const handleBack = () => {
    setSelectedCaptureId(null)
    setHighlightQuote(null)
  }

  const handleSaveMessage = async (messageId: string, content: string) => {
    setSavingMessageId(messageId)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const referencedCaptureIds = messageCitations.get(messageId)?.map(c => c.id) ?? []
      await saveArtifactCapture(supabase, {
        userId: user.id,
        body: content,
        referencedCaptureIds,
        pursuitId: pursuit.id,
      })
    } catch (err) {
      console.error('save message error:', err)
    } finally {
      setSavingMessageId(null)
    }
  }

  const handleClearMessages = async () => {
    try {
      await clearPursuitConversation(supabase, pursuit.id)
      setMessages([])
      setMessageCitations(new Map())
    } catch (err) {
      console.error('clear conversation error:', err)
    }
  }

  const handleSendMessage = async (content: string) => {
    if (isThinking) return
    setIsThinking(true)

    const tempUserMsg: PursuitConversation = {
      id: `temp-user-${Date.now()}`,
      pursuit_id: pursuit.id,
      user_id: '',
      role: 'hero',
      content,
      created_at: new Date().toISOString(),
    }
    setMessages(prev => [...prev, tempUserMsg])

    try {
      const history = messages.map(m => ({ role: m.role, content: m.content }))

      const { data, error: fnError } = await supabase.functions.invoke('pursuit-agent', {
        body: {
          pursuit_id: pursuit.id,
          message: content,
          conversation_history: history,
        },
      })

      if (fnError) throw fnError

      const agentData = data as { response: string; citations?: Citation[] }
      const kiResponse = stripCitationsBlock(
        agentData.response ?? 'Something went wrong. Please try again.',
      )

      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const [savedUser, savedKi] = await Promise.all([
          addPursuitMessage(supabase, pursuit.id, user.id, 'hero', content),
          addPursuitMessage(supabase, pursuit.id, user.id, 'ki', kiResponse),
        ])

        setMessages(prev => [
          ...prev.filter(m => m.id !== tempUserMsg.id),
          savedUser,
          savedKi,
        ])

        if (agentData.citations?.length) {
          setMessageCitations(prev => new Map(prev).set(savedKi.id, agentData.citations!))
        }
      } else {
        const tempKiMsg: PursuitConversation = {
          id: `temp-ki-${Date.now()}`,
          pursuit_id: pursuit.id,
          user_id: '',
          role: 'ki',
          content: kiResponse,
          created_at: new Date().toISOString(),
        }
        setMessages(prev => [...prev, tempKiMsg])

        if (agentData.citations?.length) {
          setMessageCitations(prev => new Map(prev).set(tempKiMsg.id, agentData.citations!))
        }
      }

    } catch (err) {
      console.error('pursuit-agent error:', err)
      setMessages(prev => prev.filter(m => m.id !== tempUserMsg.id))
    } finally {
      setIsThinking(false)
    }
  }

  const color = pursuit.color ?? '#9e9b96'
  const mode = pursuit.pursuit_mode
  const modeColor = mode ? MODE_COLORS[mode] : null
  const modeLabel = mode ? MODE_LABELS[mode] : null

  return (
    <div className="flex flex-col h-full overflow-hidden">

      {/* Header */}
      <div className="flex items-center justify-between h-14 box-border px-5 border-b border-charcoal/8 dark:border-white/7 shrink-0 bg-cream dark:bg-[#161514]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
          <span className="font-serif text-[15px] font-medium text-charcoal dark:text-[#f0ede8] truncate">{pursuit.name}</span>
          {modeLabel && modeColor && (
            <span
              className="text-[9px] font-medium px-2 py-[2px] rounded-full uppercase tracking-[0.06em] shrink-0"
              style={{ background: `${modeColor}20`, color: modeColor }}
            >
              {modeLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <Link
            href={`/pursuits/${pursuit.id}/settings`}
            className="flex items-center justify-center shrink-0 p-1 -m-1 text-charcoal/40 dark:text-[#9e9b96] hover:text-charcoal dark:hover:text-[#f0ede8] transition-colors"
            aria-label="Pursuit settings"
          >
            <IoMdSettings className="size-[18px]" aria-hidden />
          </Link>
        </div>
      </div>

      {/* Resizable panels — canvas as the base interface, chat/captures docked alongside */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0">
        <PanelGroup
          id={`pursuit-workspace-${pursuit.id}`}
          direction="horizontal"
          autoSaveId={`pursuit-workspace-v5-${pursuit.id}`}
          className="h-full"
        >
          <Panel id="canvas" order={1} defaultSize={65} minSize={40} className="overflow-hidden">
            <CanvasClient
              projectId={pursuit.id}
              userId={userId}
              initialNodes={initialNodes}
              initialEdges={initialEdges}
            />
          </Panel>

          <PanelResizeHandle
            disabled={sideCollapsed}
            className={
              sideCollapsed
                ? 'pointer-events-none w-0'
                : 'w-1.5 flex-shrink-0 bg-charcoal/8 dark:bg-white/7 hover:bg-accent/30 data-[resize-handle-active]:bg-accent/50 transition-colors cursor-col-resize'
            }
          />

          <Panel
            id="side"
            order={2}
            collapsible
            collapsedSize={0}
            defaultSize={35}
            minSize={26}
            maxSize={48}
            className="overflow-hidden"
            onCollapse={() => setSideCollapsed(true)}
            onExpand={() => setSideCollapsed(false)}
            ref={sidePanelRef}
          >
            <div className="flex flex-col h-full" aria-hidden={sideCollapsed} inert={sideCollapsed || undefined}>
              {!(sidePanelTab === 'captures' && selectedCaptureId) && (
              <div className="relative z-10 flex items-center gap-1 h-12 px-3 shrink-0 bg-cream dark:bg-[#0f0e0e] shadow-[0_1px_4px_rgba(0,0,0,0.06)] dark:shadow-[0_1px_4px_rgba(0,0,0,0.28)]">
                {([
                  { tab: 'chat' as const, label: 'Chat', Icon: IoChatbox },
                  { tab: 'captures' as const, label: 'Captures', Icon: LuLibrary },
                ]).map(({ tab, label, Icon }) => (
                  <button
                    key={tab}
                    onClick={() => setSidePanelTab(tab)}
                    aria-label={label}
                    title={label}
                    className={[
                      'size-8 flex items-center justify-center rounded-[8px] transition-colors cursor-pointer',
                      sidePanelTab === tab
                        ? 'bg-charcoal/[0.06] dark:bg-white/[0.08] text-charcoal dark:text-[#f0ede8]'
                        : 'text-charcoal/40 dark:text-[#5c5a57] hover:text-charcoal dark:hover:text-[#9e9b96]',
                    ].join(' ')}
                  >
                    <Icon className="block size-[1.125rem]" aria-hidden />
                  </button>
                ))}
                {sidePanelTab === 'chat' && (
                  <button
                    onClick={handleClearMessages}
                    disabled={isThinking || messages.length === 0}
                    className="ml-auto font-sans text-[11px] text-charcoal/35 dark:text-[#5c5a57] hover:text-charcoal dark:hover:text-[#f0ede8] transition-colors px-2 py-1 rounded-[7px] border border-charcoal/10 dark:border-white/[0.07] hover:border-charcoal/20 dark:hover:border-white/[0.13] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                  >
                    clear
                  </button>
                )}
                {sidePanelTab === 'captures' && (
                  <input
                    value={captureSearch}
                    onChange={e => setCaptureSearch(e.target.value)}
                    placeholder="search…"
                    className="ml-1 flex-1 min-w-0 bg-charcoal/5 dark:bg-white/5 rounded-lg px-3 py-1.5 font-sans text-xs text-charcoal dark:text-[#f0ede8] placeholder:text-charcoal/30 dark:placeholder:text-[#5c5a57] outline-none border border-transparent focus:border-charcoal/15 dark:focus:border-white/10 transition-colors"
                  />
                )}
                <CollapseSideButton onClick={collapseSidePanel} />
              </div>
              )}
              <div className="flex-1 min-h-0">
                {sidePanelTab === 'captures' ? (
                  <CorpusPanel
                    captures={captures}
                    selectedId={selectedCaptureId}
                    highlightQuote={highlightQuote}
                    search={captureSearch}
                    onSelect={handleSelectCapture}
                    onBack={handleBack}
                    onCollapse={collapseSidePanel}
                  />
                ) : (
                  <ChatPanel
                    captures={captures}
                    captureCount={captures.length}
                    corpusTitles={captures.map(c => c.title).filter((t): t is string => Boolean(t?.trim()))}
                    messages={messages}
                    messageCitations={messageCitations}
                    isThinking={isThinking}
                    savingMessageId={savingMessageId}
                    onSendMessage={handleSendMessage}
                    onSaveMessage={handleSaveMessage}
                    onCitationClick={handleSelectCapture}
                  />
                )}
              </div>
            </div>
          </Panel>
        </PanelGroup>
        </div>

        {sideCollapsed && (
          <div className="w-12 shrink-0 flex flex-col items-center border-l border-charcoal/8 dark:border-white/7 bg-cream dark:bg-[#0f0e0e]">
            <div className="relative z-10 h-12 w-full flex items-center justify-center shrink-0 shadow-[0_1px_4px_rgba(0,0,0,0.06)] dark:shadow-[0_1px_4px_rgba(0,0,0,0.28)]">
              <ExpandSideButton onClick={() => openSidePanel()} />
            </div>
            <div className="flex flex-col items-center gap-1 px-1.5 pt-2.5 pb-2">
            {([
              { tab: 'chat' as const, label: 'Chat', Icon: IoChatbox },
              { tab: 'captures' as const, label: 'Captures', Icon: LuLibrary },
            ]).map(({ tab, label, Icon }) => (
              <button
                key={tab}
                type="button"
                onClick={() => openSidePanel(tab)}
                aria-label={`Open ${label.toLowerCase()} panel`}
                title={label}
                className={[
                  'size-8 flex items-center justify-center rounded-[8px] transition-colors cursor-pointer',
                  sidePanelTab === tab
                    ? 'bg-charcoal/[0.06] dark:bg-white/[0.08] text-charcoal dark:text-[#f0ede8]'
                    : 'text-charcoal/40 dark:text-[#5c5a57] hover:text-charcoal dark:hover:text-[#9e9b96]',
                ].join(' ')}
              >
                <Icon className="block size-[1.125rem]" aria-hidden />
              </button>
            ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
