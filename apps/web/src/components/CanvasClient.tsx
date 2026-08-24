'use client'

import { useRef, useCallback, useEffect, useState, useMemo } from 'react'
import { useTheme } from 'next-themes'
import {
  Tldraw,
  Editor,
  TLShape,
  TLGeoShape,
  TLArrowShape,
  TLImageShape,
  TLShapeId,
  TLAssetId,
  TLAssetStore,
  TLRichText,
  TLGeoShapeGeoStyle,
  NoteShapeUtil,
  getArrowBindings,
  renderPlaintextFromRichText,
  toRichText,
} from 'tldraw'
import 'tldraw/tldraw.css'
import { createClient } from '@/lib/supabase/client'
import {
  upsertCanvasNode,
  upsertCanvasEdge,
  deleteCanvasNode,
  deleteCanvasEdge,
  deleteEdgesForNode,
  uploadMedia,
  getSignedUrl,
  deleteMedia,
} from '@ki/services'
import type { CanvasNode, CanvasEdge, CanvasNodeInsert, CanvasEdgeInsert } from '@ki/types'

const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24

// tldraw notes default to resizeMode: 'none' — no drag-resize at all, only
// auto-grow height from typed text. 'scale' turns on real resize handles;
// it's uniform/locked-aspect (tldraw doesn't support independent width vs.
// height on notes), but it's the real fix available without a custom shape.
class ResizableNoteShapeUtil extends NoteShapeUtil {
  override options = { resizeMode: 'scale' as const }
}

const SHAPE_UTILS = [ResizableNoteShapeUtil]

// ─── Type mapping helpers ──────────────────────────────────────────────────────

function getNodeType(shape: TLShape): string | null {
  if (shape.type === 'text') return 'text'
  if (shape.type === 'note') return 'sticky'
  if (shape.type === 'image') return 'image'
  if (shape.type === 'geo') {
    const geo = (shape as TLGeoShape).props.geo
    if (geo === 'ellipse') return 'circle'
    if (geo === 'diamond') return 'diamond'
    return 'box'
  }
  return null
}

function extractText(editor: Editor, shape: TLShape): string {
  const richText = (shape.props as Record<string, unknown>).richText as TLRichText | undefined
  if (!richText) return ''
  return renderPlaintextFromRichText(editor, richText)
}

function shapeToNodeInsert(
  editor: Editor,
  shape: TLShape,
  projectId: string,
  userId: string,
): CanvasNodeInsert | null {
  const nodeType = getNodeType(shape)
  if (!nodeType) return null

  const props = shape.props as Record<string, unknown>
  const meta = (shape.meta ?? {}) as Record<string, unknown>

  if (shape.type === 'image') {
    const img = shape as TLImageShape
    const asset = img.props.assetId ? editor.getAsset(img.props.assetId) : undefined
    const storagePath = typeof asset?.meta?.storagePath === 'string' ? asset.meta.storagePath : null
    // Don't persist until the file has actually landed in storage — otherwise
    // refresh rehydrates a broken image (or nothing).
    if (!storagePath || !img.props.assetId) return null
    const assetProps = asset?.type === 'image' ? asset.props : null

    return {
      project_id: projectId,
      user_id: userId,
      node_id: shape.id,
      type: 'image',
      title: (meta.ki_title as string | null) ?? null,
      body: null,
      url: null,
      url_title: null,
      media_paths: [storagePath],
      position_x: shape.x,
      position_y: shape.y,
      width: img.props.w,
      height: img.props.h,
      style: {
        assetId: img.props.assetId,
        mimeType: assetProps?.mimeType ?? null,
        name: assetProps?.name ?? 'image',
        isAnimated: assetProps?.isAnimated ?? false,
        assetW: assetProps?.w ?? img.props.w,
        assetH: assetProps?.h ?? img.props.h,
        crop: img.props.crop,
        flipX: img.props.flipX,
        flipY: img.props.flipY,
        altText: img.props.altText,
      },
      created_by: 'user',
      status: 'accepted',
    }
  }

  return {
    project_id: projectId,
    user_id: userId,
    node_id: shape.id,
    type: nodeType,
    title: (meta.ki_title as string | null) ?? null,
    body: extractText(editor, shape) || null,
    url: (meta.ki_url as string | null) ?? null,
    url_title: (meta.ki_url_title as string | null) ?? null,
    media_paths: null,
    position_x: shape.x,
    position_y: shape.y,
    width: typeof props.w === 'number' ? props.w : null,
    height: typeof props.h === 'number' ? props.h : null,
    style: {
      ...(typeof props.color === 'string' ? { color: props.color } : {}),
      ...(typeof props.labelColor === 'string' ? { labelColor: props.labelColor } : {}),
    },
    created_by: 'user',
    status: 'accepted',
  }
}

function arrowToEdgeInsert(
  editor: Editor,
  shape: TLArrowShape,
  projectId: string,
  userId: string,
): CanvasEdgeInsert | null {
  const bindings = getArrowBindings(editor, shape)
  if (!bindings.start?.toId || !bindings.end?.toId) return null

  const meta = (shape.meta ?? {}) as Record<string, unknown>
  const props = shape.props as unknown as Record<string, unknown>

  return {
    project_id: projectId,
    user_id: userId,
    edge_id: shape.id,
    source_id: bindings.start.toId,
    target_id: bindings.end.toId,
    label: (meta.ki_label as string | null) ?? null,
    style: typeof props.color === 'string' ? { color: props.color } : null,
    created_by: 'user',
    status: 'accepted',
  }
}

// ─── DB → tldraw hydration ────────────────────────────────────────────────────

function styleColorProps(style: Record<string, unknown> | null): Record<string, unknown> {
  if (!style) return {}
  const props: Record<string, unknown> = {}
  if (typeof style.color === 'string') props.color = style.color
  if (typeof style.labelColor === 'string') props.labelColor = style.labelColor
  return props
}

function storagePathForImage(
  editor: Editor,
  shape: TLImageShape,
  byAssetId: Map<string, string>,
): string | null {
  const asset = shape.props.assetId ? editor.getAsset(shape.props.assetId) : undefined
  if (typeof asset?.meta?.storagePath === 'string') return asset.meta.storagePath
  if (shape.props.assetId) return byAssetId.get(shape.props.assetId) ?? null
  return null
}

function seedNodeMediaPaths(nodes: CanvasNode[]): Map<string, string> {
  const paths = new Map<string, string>()
  for (const node of nodes) {
    const path = node.media_paths?.[0]
    if (node.type === 'image' && path) paths.set(node.node_id, path)
  }
  return paths
}

async function hydrateCanvas(
  editor: Editor,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  supabase: ReturnType<typeof createClient>,
  storagePaths: Map<string, string>,
) {
  if (nodes.length === 0 && edges.length === 0) return

  const imageSrcs = new Map<string, string>()
  await Promise.all(
    nodes
      .filter(node => node.type === 'image')
      .map(async node => {
        const path = node.media_paths?.[0]
        if (!path) return
        const src = await getSignedUrl(supabase, path, SIGNED_URL_TTL_SECONDS)
        if (src) imageSrcs.set(node.node_id, src)
      }),
  )

  editor.run(() => {
    const assets: Parameters<Editor['createAssets']>[0] = []
    for (const node of nodes) {
      if (node.type !== 'image') continue
      const src = imageSrcs.get(node.node_id)
      const path = node.media_paths?.[0]
      if (!src || !path) continue
      const style = node.style ?? {}
      const assetId = (
        typeof style.assetId === 'string' ? style.assetId : `asset:${node.node_id}`
      ) as TLAssetId
      storagePaths.set(assetId, path)
      assets.push({
        id: assetId,
        typeName: 'asset',
        type: 'image',
        props: {
          w: typeof style.assetW === 'number' ? style.assetW : node.width ?? 400,
          h: typeof style.assetH === 'number' ? style.assetH : node.height ?? 300,
          name: typeof style.name === 'string' ? style.name : 'image',
          isAnimated: Boolean(style.isAnimated),
          mimeType: typeof style.mimeType === 'string' ? style.mimeType : 'image/png',
          src,
        },
        meta: { storagePath: path },
      })
    }
    if (assets.length > 0) editor.createAssets(assets)

    for (const node of nodes) {
      const id = node.node_id as TLShapeId
      const richText = toRichText(node.body ?? '')
      const colorProps = styleColorProps(node.style)

      if (node.type === 'image') {
        const src = imageSrcs.get(node.node_id)
        if (!src) continue
        const style = node.style ?? {}
        const assetId = (
          typeof style.assetId === 'string' ? style.assetId : `asset:${node.node_id}`
        ) as TLAssetId
        editor.createShape({
          id,
          type: 'image',
          x: node.position_x,
          y: node.position_y,
          props: {
            w: node.width ?? 400,
            h: node.height ?? 300,
            playing: true,
            url: '',
            assetId,
            crop: (style.crop as TLImageShape['props']['crop']) ?? null,
            flipX: Boolean(style.flipX),
            flipY: Boolean(style.flipY),
            altText: typeof style.altText === 'string' ? style.altText : '',
          },
        })
        continue
      }

      if (node.type === 'text') {
        editor.createShape({
          id,
          type: 'text',
          x: node.position_x,
          y: node.position_y,
          props: { richText: richText as TLRichText, ...colorProps },
          meta: {
            ki_title: node.title,
            ki_url: node.url,
            ki_url_title: node.url_title,
          },
        })
        continue
      }

      if (node.type === 'sticky') {
        editor.createShape({
          id,
          type: 'note',
          x: node.position_x,
          y: node.position_y,
          props: { richText: richText as TLRichText, ...colorProps },
          meta: {
            ki_title: node.title,
            ki_url: node.url,
            ki_url_title: node.url_title,
          },
        })
        continue
      }

      const geoMap: Record<string, TLGeoShapeGeoStyle> = {
        box: 'rectangle',
        circle: 'ellipse',
        diamond: 'diamond',
      }
      editor.createShape({
        id,
        type: 'geo',
        x: node.position_x,
        y: node.position_y,
        props: {
          geo: geoMap[node.type] ?? ('rectangle' as TLGeoShapeGeoStyle),
          w: node.width ?? 200,
          h: node.height ?? 120,
          richText: richText as TLRichText,
          ...colorProps,
        },
        meta: node.type === 'box' || node.type === 'circle' || node.type === 'diamond'
          ? {
              ki_title: node.title,
              ki_url: node.url,
              ki_url_title: node.url_title,
            }
          : {},
      })
    }

    for (const edge of edges) {
      const arrowId = edge.edge_id as TLShapeId
      const sourceId = edge.source_id as TLShapeId
      const targetId = edge.target_id as TLShapeId

      if (!editor.getShape(sourceId) || !editor.getShape(targetId)) continue

      editor.createShape({
        id: arrowId,
        type: 'arrow',
        x: 0,
        y: 0,
        props: { start: { x: 0, y: 0 }, end: { x: 100, y: 0 }, ...styleColorProps(edge.style) },
        meta: { ki_label: edge.label },
      })

      editor.createBinding({
        type: 'arrow',
        fromId: arrowId,
        toId: sourceId,
        props: {
          terminal: 'start',
          normalizedAnchor: { x: 0.5, y: 0.5 },
          isExact: false,
          isPrecise: false,
          snap: 'none',
        },
      })

      editor.createBinding({
        type: 'arrow',
        fromId: arrowId,
        toId: targetId,
        props: {
          terminal: 'end',
          normalizedAnchor: { x: 0.5, y: 0.5 },
          isExact: false,
          isPrecise: false,
          snap: 'none',
        },
      })
    }
  }, { history: 'ignore' })
}

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
  projectId: string
  userId: string
  initialNodes: CanvasNode[]
  initialEdges: CanvasEdge[]
}

export function CanvasClient({
  projectId,
  userId,
  initialNodes,
  initialEdges,
}: Props) {
  const [supabase] = useState(() => createClient())
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const savedNodeIds = useRef<Set<string>>(new Set(initialNodes.map((n) => n.node_id)))
  const savedEdgeIds = useRef<Set<string>>(new Set(initialEdges.map((e) => e.edge_id)))
  const isHydrating = useRef(false)
  const storagePathsRef = useRef<Map<string, string>>(new Map())
  const nodeMediaPathsRef = useRef<Map<string, string>>(seedNodeMediaPaths(initialNodes))
  const [editor, setEditor] = useState<Editor | null>(null)
  const { resolvedTheme } = useTheme()

  // tldraw's own dark mode is independent of the site's next-themes toggle —
  // keep it in sync so the canvas follows manual theme switches, not just OS pref.
  useEffect(() => {
    if (!editor || !resolvedTheme) return
    editor.user.updateUserPreferences({ colorScheme: resolvedTheme === 'dark' ? 'dark' : 'light' })
  }, [editor, resolvedTheme])

  const assets = useMemo<TLAssetStore>(() => ({
    async upload(asset, file) {
      const client = createClient()
      const mime = (file.type || 'image/png').split(';')[0].trim() || 'image/png'
      const body = file instanceof Blob ? file : new Blob([file], { type: mime })

      const uploaded = await uploadMedia(client, userId, body, mime)
      if (uploaded) {
        const src = await getSignedUrl(client, uploaded.path, SIGNED_URL_TTL_SECONDS)
        if (src) {
          storagePathsRef.current.set(asset.id, uploaded.path)
          return { src, meta: { storagePath: uploaded.path } }
        }
        console.error('canvas image: signed URL failed for', uploaded.path)
      }

      // Storage isn't available yet (missing bucket/RLS). Keep the image on
      // the canvas for this session via a data URL — tldraw rejects blob: srcs.
      const src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error ?? new Error('Failed to read image'))
        reader.readAsDataURL(body)
      })
      return { src }
    },
    async resolve(asset) {
      const path = typeof asset.meta?.storagePath === 'string'
        ? asset.meta.storagePath
        : storagePathsRef.current.get(asset.id)
      if (path) return getSignedUrl(supabase, path, SIGNED_URL_TTL_SECONDS)
      return asset.props.src
    },
    async remove(assetIds) {
      const paths = assetIds.flatMap(id => {
        const path = storagePathsRef.current.get(id)
        storagePathsRef.current.delete(id)
        return path ? [path] : []
      })
      await Promise.all(paths.map(path => deleteMedia(supabase, path)))
    },
  }), [supabase, userId])

  const syncToDb = useCallback(
    (editor: Editor) => {
      const shapes = editor.getCurrentPageShapes()
      const currentNodeIds = new Set<string>()
      const currentEdgeIds = new Set<string>()
      const usedAssetIds = new Set<string>()
      const usedMediaPaths = new Set<string>()

      const nodeUpserts: Promise<unknown>[] = []
      const edgeUpserts: Promise<unknown>[] = []

      for (const shape of shapes) {
        if (shape.type === 'arrow') {
          const edgeInsert = arrowToEdgeInsert(editor, shape as TLArrowShape, projectId, userId)
          if (edgeInsert) {
            currentEdgeIds.add(shape.id)
            edgeUpserts.push(upsertCanvasEdge(supabase, edgeInsert))
          }
          continue
        }

        if (shape.type === 'image') {
          const img = shape as TLImageShape
          if (img.props.assetId) usedAssetIds.add(img.props.assetId)
          const path = storagePathForImage(editor, img, storagePathsRef.current)
          if (path) {
            usedMediaPaths.add(path)
            nodeMediaPathsRef.current.set(shape.id, path)
            if (img.props.assetId) storagePathsRef.current.set(img.props.assetId, path)
          }
        }

        const nodeInsert = shapeToNodeInsert(editor, shape, projectId, userId)
        if (nodeInsert) {
          currentNodeIds.add(shape.id)
          nodeUpserts.push(upsertCanvasNode(supabase, nodeInsert))
        }
      }

      // Delete nodes that were removed
      const deletedNodeIds = [...savedNodeIds.current].filter((id) => !currentNodeIds.has(id))
      const nodeDeletes = deletedNodeIds.flatMap((nodeId) => [
        deleteEdgesForNode(supabase, projectId, nodeId),
        deleteCanvasNode(supabase, projectId, nodeId),
      ])

      // Delete edges that were removed
      const deletedEdgeIds = [...savedEdgeIds.current].filter((id) => !currentEdgeIds.has(id))
      const edgeDeletes = deletedEdgeIds.map((edgeId) =>
        deleteCanvasEdge(supabase, projectId, edgeId),
      )

      const orphanedPaths = new Set<string>()
      for (const nodeId of deletedNodeIds) {
        const path = nodeMediaPathsRef.current.get(nodeId)
        nodeMediaPathsRef.current.delete(nodeId)
        if (path && !usedMediaPaths.has(path)) orphanedPaths.add(path)
      }
      for (const [assetId, path] of [...storagePathsRef.current]) {
        if (usedAssetIds.has(assetId)) continue
        storagePathsRef.current.delete(assetId)
        if (!usedMediaPaths.has(path)) orphanedPaths.add(path)
      }

      const mediaDeletes = [...orphanedPaths].map(async path => {
        const { error } = await deleteMedia(supabase, path)
        if (error) console.error('canvas image: failed to delete', path, error.message)
      })

      void Promise.all([...nodeUpserts, ...edgeUpserts, ...nodeDeletes, ...edgeDeletes, ...mediaDeletes])

      savedNodeIds.current = currentNodeIds
      savedEdgeIds.current = currentEdgeIds
    },
    [projectId, userId, supabase],
  )

  const handleMount = useCallback(
    (editor: Editor) => {
      setEditor(editor)

      isHydrating.current = true
      void hydrateCanvas(editor, initialNodes, initialEdges, supabase, storagePathsRef.current)
        .catch(err => {
          console.error('canvas hydrate error:', err)
        })
        .finally(() => {
          isHydrating.current = false
        })

      editor.store.listen(
        () => {
          if (isHydrating.current) return
          if (debounceRef.current) clearTimeout(debounceRef.current)
          debounceRef.current = setTimeout(() => syncToDb(editor), 500)
        },
        { scope: 'document' },
      )
    },
    [initialNodes, initialEdges, syncToDb, supabase],
  )

  return (
    <div className="ki-canvas relative h-full w-full overflow-hidden">
      <Tldraw
        assets={assets}
        onMount={handleMount}
        components={{ PageMenu: null }}
        shapeUtils={SHAPE_UTILS}
      />
    </div>
  )
}
