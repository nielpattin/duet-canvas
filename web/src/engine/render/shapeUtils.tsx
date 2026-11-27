import type { CSSProperties, ReactNode } from 'react'
import { b64Vecs, type TLAsset, type TLBinding, type TLShape } from '@tldraw/tlschema'
import { arrowheadPath, terminalPoint } from '../geometry/arrow.ts'
import type { Box, Point } from '../model/geometry.ts'
import { CAPTION_H } from '../model/mediaCard.ts'
import { RichText } from './RichText.tsx'
import { measureTextHeight } from './measureText.ts'

type Props = Record<string, unknown>

export interface RenderContext {
	byId: Map<string, TLShape>
	bindings: TLBinding[]
	assets: Map<string, TLAsset>
}

export const COLORS: Record<string, string> = {
	black: '#1d1d1d',
	grey: '#868e96',
	'light-violet': '#e085f4',
	violet: '#7048e8',
	blue: '#4465e9',
	'light-blue': '#4dabf7',
	yellow: '#f5d90a',
	orange: '#e8590c',
	green: '#099268',
	'light-green': '#40c057',
	'light-red': '#ff8787',
	red: '#e03131',
	white: '#ffffff',
}

const NOTE_FILL: Record<string, string> = {
	yellow: '#fed49a',
	orange: '#ffc078',
	green: '#b2f2bb',
	blue: '#a5d8ff',
	red: '#ffc9c9',
	violet: '#d0bfff',
	grey: '#dee2e6',
	white: '#ffffff',
}

const GEO_SIZE = { s: 18, m: 22, l: 26 } as const
const TEXT_SIZE = { s: 16, m: 18, l: 22 } as const
const SOLID_FILL: Record<string, string> = {
	black: '#f1f3f5',
	grey: '#f1f3f5',
	'light-violet': '#f5eafa',
	violet: '#f3f0ff',
	blue: '#e7f5ff',
	'light-blue': '#e7f5ff',
	yellow: '#fff9db',
	orange: '#fff4e6',
	green: '#ebfbee',
	'light-green': '#ebfbee',
	'light-red': '#fff5f5',
	red: '#fff5f5',
	white: '#ffffff',
}
const SEMI_FILL = '#fcfffe'
const NOTE_FONT = 22
const NOTE_LINE = 30
const NOTE_SIZE = 200

export function textOf(node: unknown): string {
	if (!node || typeof node !== 'object') return ''
	const rich = node as { type?: string; text?: string; content?: unknown[] }
	if (rich.text !== undefined) return rich.text
	const inner = Array.isArray(rich.content) ? rich.content.map((child) => textOf(child)).join('') : ''
	if (rich.type === 'paragraph' || rich.type === 'heading' || rich.type === 'listItem' || rich.type === 'blockquote') return `${inner}\n`
	if (rich.type === 'hardBreak') return '\n'
	return inner
}

export function absolutePosition(shape: TLShape, byId: Map<string, TLShape>): { x: number; y: number; rotation: number } {
	let x = 0
	let y = 0
	let rotation = 0
	let current: TLShape | undefined = shape
	for (let depth = 0; current && depth < 50; depth++) {
		x += current.x
		y += current.y
		rotation += current.rotation
		current = byId.get(current.parentId)
	}
	return { x, y, rotation }
}

const propsOf = (shape: TLShape) => shape.props as Props
const geoSizeOf = (props: Props) => GEO_SIZE[(props.size as keyof typeof GEO_SIZE) ?? 'm'] ?? GEO_SIZE.m
const textSizeOf = (props: Props) => TEXT_SIZE[(props.size as keyof typeof TEXT_SIZE) ?? 'm'] ?? TEXT_SIZE.m
const fontOf = (props: Props) => (props.font === 'draw' ? "'Shantell Sans', cursive" : "'IBM Plex Sans', sans-serif")

function shapeHeight(shape: TLShape): number {
	const props = propsOf(shape)
	if (shape.type === 'note') return NOTE_SIZE + Number(props.growY ?? 0)
	if (shape.type === 'text') {
		const width = Number(props.w ?? 328) - 32
		const size = textSizeOf(props)
		const lineHeight = Math.round(size * (4 / 3))
		return measureTextHeight({
			text: textOf(props.richText).trimEnd(),
			width,
			fontSize: size,
			fontFamily: fontOf(props),
			lineHeight,
		}) + 32
	}
	if (shape.type === 'media-card') return Number(props.h ?? 0) + CAPTION_H
	return Number(props.h ?? 0)
}

export function shapeBounds(shape: TLShape, ctx: RenderContext): Box {
	const util = getShapeUtil(shape)
	return util ? util.getBounds(shape, ctx) : { x: shape.x, y: shape.y, w: 0, h: 0 }
}

export abstract class ShapeUtil<T extends TLShape = TLShape> {
	abstract readonly type: string
	abstract getBounds(shape: T, ctx: RenderContext): Box
	renderSvg?(shape: T, ctx: RenderContext): ReactNode
	renderHtml?(shape: T, ctx: RenderContext): ReactNode
	hitTest(shape: T, point: Point, ctx: RenderContext, tolerance = 8): boolean {
		const box = this.getBounds(shape, ctx)
		return (
			point.x >= box.x - tolerance &&
			point.x <= box.x + box.w + tolerance &&
			point.y >= box.y - tolerance &&
			point.y <= box.y + box.h + tolerance
		)
	}
}

function distanceToSegment(point: Point, start: Point, end: Point): number {
	const dx = end.x - start.x
	const dy = end.y - start.y
	const lengthSquared = dx * dx + dy * dy
	if (lengthSquared === 0) return Math.hypot(point.x - start.x, point.y - start.y)
	const t = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared))
	return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy))
}

class GeoUtil extends ShapeUtil {
	readonly type = 'geo'

	getBounds(shape: TLShape, ctx: RenderContext): Box {
		const props = propsOf(shape)
		const abs = absolutePosition(shape, ctx.byId)
		return {
			x: abs.x,
			y: abs.y,
			w: Number(props.w ?? 0),
			h: Number(props.h ?? 0),
		}
	}

	hitTest(shape: TLShape, point: Point, ctx: RenderContext, tolerance = 8): boolean {
		const box = this.getBounds(shape, ctx)
		const props = propsOf(shape)
		const cx = box.x + box.w / 2
		const cy = box.y + box.h / 2
		const dx = point.x - cx
		const dy = point.y - cy
		if (props.geo === 'ellipse') return (dx * dx) / ((box.w / 2) ** 2) + (dy * dy) / ((box.h / 2) ** 2) <= 1
		if (props.geo === 'diamond') return Math.abs(dx) / (box.w / 2) + Math.abs(dy) / (box.h / 2) <= 1
		return super.hitTest(shape, point, ctx, tolerance)
	}

	renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
		const props = propsOf(shape)
		const abs = absolutePosition(shape, ctx.byId)
		const w = Number(props.w ?? 0)
		const h = Number(props.h ?? 0)
		const colorName = String(props.color ?? 'black')
		const color = COLORS[colorName] ?? COLORS.black
		const fillMode = String(props.fill ?? 'none')
		const fill =
			fillMode === 'none'
				? 'none'
				: fillMode === 'solid'
					? (SOLID_FILL[colorName] ?? '#ffffff')
					: SEMI_FILL
		const common = { fill, stroke: color, strokeWidth: 2 }
		const geo = String(props.geo ?? 'rectangle')
		let geometry: ReactNode
		if (geo === 'ellipse') geometry = <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} {...common} />
		else if (geo === 'diamond') geometry = <polygon points={`${w / 2},0 ${w},${h / 2} ${w / 2},${h} 0,${h / 2}`} {...common} />
		else if (geo === 'triangle') geometry = <polygon points={`${w / 2},0 ${w},${h} 0,${h}`} {...common} />
		else geometry = <rect width={w} height={h} rx={7} ry={7} {...common} />
		return (
			<g transform={`translate(${abs.x} ${abs.y}) rotate(${abs.rotation} ${w / 2} ${h / 2})`}>
				{geometry}
			</g>
		)
	}

	renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
		const props = propsOf(shape)
		const abs = absolutePosition(shape, ctx.byId)
		const w = Number(props.w ?? 0)
		const h = Number(props.h ?? 0)
		const text = textOf(props.richText)
		if (!text) return null
		const size = geoSizeOf(props)
		const align = String(props.align ?? 'middle')
		const verticalAlign = String(props.verticalAlign ?? 'middle')
		const style: CSSProperties = {
			position: 'absolute',
			left: abs.x,
			top: abs.y,
			width: w,
			height: h,
			padding: 16,
			boxSizing: 'border-box',
			display: 'flex',
			flexDirection: 'column',
			justifyContent: verticalAlign === 'start' ? 'flex-start' : verticalAlign === 'end' ? 'flex-end' : 'center',
			alignItems: align === 'start' ? 'flex-start' : align === 'end' ? 'flex-end' : 'center',
			textAlign: align === 'start' ? 'start' : align === 'end' ? 'end' : 'center',
			fontFamily: fontOf(props),
			fontSize: size,
			lineHeight: `${Math.round(size * (30 / 22))}px`,
			color: COLORS[String(props.labelColor ?? 'black')] ?? COLORS.black,
			whiteSpace: 'pre-wrap',
			overflowWrap: 'break-word',
			transform: `rotate(${abs.rotation}rad)`,
			transformOrigin: `${w / 2}px ${h / 2}px`,
			pointerEvents: 'none',
		}
		return (
			<div key={`${shape.id}:label`} style={style}>
				<RichText value={props.richText} />
			</div>
		)
	}
}

class NoteUtil extends ShapeUtil {
	readonly type = 'note'

	getBounds(shape: TLShape, ctx: RenderContext): Box {
		const abs = absolutePosition(shape, ctx.byId)
		return { x: abs.x, y: abs.y, w: NOTE_SIZE, h: NOTE_SIZE + Number(propsOf(shape).growY ?? 0) }
	}

	renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
		const props = propsOf(shape)
		const abs = absolutePosition(shape, ctx.byId)
		const height = NOTE_SIZE + Number(props.growY ?? 0)
		const style: CSSProperties = {
			position: 'absolute',
			left: abs.x,
			top: abs.y,
			width: NOTE_SIZE,
			height,
			padding: 16,
			boxSizing: 'border-box',
			background: NOTE_FILL[String(props.color ?? 'yellow')] ?? NOTE_FILL.yellow,
			boxShadow:
				'0 4.49273px 5px -5px rgba(15, 23, 31, 0.6), 0 7.55087px 9.55087px -7.0436px rgba(15, 23, 31, 0.35), inset 0 48px 10px -10px rgba(15, 23, 44, 0.03)',
			display: 'flex',
			alignItems: 'center',
			justifyContent: 'center',
			textAlign: 'center',
			fontFamily: "'Shantell Sans', cursive",
			fontWeight: 500,
			fontSize: NOTE_FONT,
			lineHeight: `${NOTE_LINE}px`,
			color: COLORS[String(props.labelColor ?? 'black')] ?? COLORS.black,
			whiteSpace: 'pre-wrap',
			overflowWrap: 'break-word',
			transform: `rotate(${abs.rotation}rad)`,
			transformOrigin: `${NOTE_SIZE / 2}px ${height / 2}px`,
			pointerEvents: 'none',
		}
		return (
			<div key={shape.id} style={style}>
				<RichText value={props.richText} />
			</div>
		)
	}
}

class TextUtil extends ShapeUtil {
	readonly type = 'text'

	getBounds(shape: TLShape, ctx: RenderContext): Box {
		const props = propsOf(shape)
		const abs = absolutePosition(shape, ctx.byId)
		return { x: abs.x, y: abs.y, w: Number(props.w ?? 328), h: shapeHeight(shape) }
	}

	renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
		const props = propsOf(shape)
		const abs = absolutePosition(shape, ctx.byId)
		const width = Number(props.w ?? 328)
		const style: CSSProperties = {
			position: 'absolute',
			left: abs.x,
			top: abs.y,
			width,
			minHeight: shapeHeight(shape),
			padding: 16,
			boxSizing: 'border-box',
			fontFamily: fontOf(props),
			fontSize: textSizeOf(props),
			fontWeight: props.font === 'draw' ? 500 : 400,
			lineHeight: `${Math.round(textSizeOf(props) * (4 / 3))}px`,
			color: COLORS[String(props.color ?? 'black')] ?? COLORS.black,
			textAlign: (String(props.textAlign ?? 'start') as CSSProperties['textAlign']) ?? 'start',
			whiteSpace: 'pre-wrap',
			overflowWrap: 'break-word',
			transform: `rotate(${abs.rotation}rad)`,
			transformOrigin: '0 0',
			pointerEvents: 'none',
		}
		return (
			<div key={shape.id} style={style}>
				<RichText value={props.richText} />
			</div>
		)
	}
}

class MediaCardUtil extends ShapeUtil {
	readonly type = 'media-card'

	getBounds(shape: TLShape, ctx: RenderContext): Box {
		const props = propsOf(shape)
		const abs = absolutePosition(shape, ctx.byId)
		return { x: abs.x, y: abs.y, w: Number(props.w ?? 0), h: Number(props.h ?? 0) + CAPTION_H }
	}

	renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
		const props = propsOf(shape)
		const abs = absolutePosition(shape, ctx.byId)
		const w = Number(props.w ?? 0)
		const h = Number(props.h ?? 0)
		const mediaStyle: CSSProperties = { display: 'block', width: w, height: h, objectFit: 'cover' }
		return (
			<div
				key={shape.id}
				style={{
					position: 'absolute',
					left: abs.x,
					top: abs.y,
					width: w,
					transform: `rotate(${abs.rotation}rad)`,
					transformOrigin: '0 0',
					pointerEvents: 'none',
				}}
			>
				{props.kind === 'video' ? (
					<video src={String(props.src ?? '')} style={mediaStyle} muted />
				) : (
					<img src={String(props.src ?? '')} alt={String(props.caption ?? '')} style={mediaStyle} />
				)}
				<div
					style={{
						height: CAPTION_H,
						display: 'flex',
						alignItems: 'center',
						gap: 6,
						fontFamily: "'IBM Plex Sans', sans-serif",
						fontSize: 15,
						color: '#1d1d1d',
						overflow: 'hidden',
						textOverflow: 'ellipsis',
						whiteSpace: 'nowrap',
					}}
				>
					<span style={{ color: '#7048e8', fontSize: 13 }}>✦</span>
					{String(props.caption ?? '')}
				</div>
			</div>
		)
	}
}


class DrawUtil extends ShapeUtil {
	readonly type = 'draw'

	private points(shape: TLShape) {
		const props = propsOf(shape)
		const segments = Array.isArray(props.segments) ? (props.segments as Array<{ path?: string }>) : []
		return segments.flatMap((segment) => {
			if (!segment.path) return []
			try {
				return b64Vecs.decodePoints(segment.path)
			} catch {
				return []
			}
		})
	}

	getBounds(shape: TLShape, ctx: RenderContext): Box {
		const abs = absolutePosition(shape, ctx.byId)
		const points = this.points(shape)
		if (points.length === 0) return { x: abs.x, y: abs.y, w: 0, h: 0 }
		const xs = points.map((point) => point.x)
		const ys = points.map((point) => point.y)
		const minX = Math.min(...xs)
		const minY = Math.min(...ys)
		return {
			x: abs.x + minX,
			y: abs.y + minY,
			w: Math.max(1, Math.max(...xs) - minX),
			h: Math.max(1, Math.max(...ys) - minY),
		}
	}

	hitTest(shape: TLShape, point: Point, ctx: RenderContext, tolerance = 8): boolean {
		const abs = absolutePosition(shape, ctx.byId)
		const points = this.points(shape)
		for (let index = 1; index < points.length; index++) {
			const start = { x: points[index - 1]!.x + abs.x, y: points[index - 1]!.y + abs.y }
			const end = { x: points[index]!.x + abs.x, y: points[index]!.y + abs.y }
			if (distanceToSegment(point, start, end) <= tolerance) return true
		}
		return false
	}

	renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
		const props = propsOf(shape)
		const abs = absolutePosition(shape, ctx.byId)
		const points = this.points(shape)
		if (points.length < 2) return null
		const d = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')
		const color = COLORS[String(props.color ?? 'black')] ?? COLORS.black
		return (
			<g key={shape.id} transform={`translate(${abs.x} ${abs.y}) rotate(${abs.rotation})`}>
				<path d={d} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
			</g>
		)
	}
}


class FrameUtil extends ShapeUtil {
	readonly type = 'frame'

	getBounds(shape: TLShape, ctx: RenderContext): Box {
		const abs = absolutePosition(shape, ctx.byId)
		const props = propsOf(shape)
		return { x: abs.x, y: abs.y, w: Number(props.w ?? 0), h: Number(props.h ?? 0) }
	}

	renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
		const abs = absolutePosition(shape, ctx.byId)
		const props = propsOf(shape)
		const w = Number(props.w ?? 0)
		const h = Number(props.h ?? 0)
		const color = COLORS[String(props.color ?? 'black')] ?? COLORS.black
		return (
			<g key={shape.id} transform={`translate(${abs.x} ${abs.y})`}>
				<rect width={w} height={h} rx={4} ry={4} fill="none" stroke={color} strokeWidth={1.5} />
			</g>
		)
	}

	renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
		const abs = absolutePosition(shape, ctx.byId)
		const props = propsOf(shape)
		return (
			<div
				key={`${shape.id}:name`}
				style={{
					position: 'absolute',
					left: abs.x,
					top: abs.y - 24,
					fontFamily: "'IBM Plex Sans', sans-serif",
					fontSize: 12,
					lineHeight: '18px',
					color: COLORS[String(props.color ?? 'black')] ?? COLORS.black,
					whiteSpace: 'nowrap',
					pointerEvents: 'none',
				}}
			>
				{String(props.name ?? 'Frame')}
			</div>
		)
	}
}

class LineUtil extends ShapeUtil {
	readonly type = 'line'

	private points(shape: TLShape): Point[] {
		const props = propsOf(shape)
		const record = (props.points ?? {}) as Record<string, { x: number; y: number; index: string }>
		return Object.values(record)
			.sort((a, b) => (a.index < b.index ? -1 : 1))
			.map((point) => ({ x: point.x, y: point.y }))
	}

	getBounds(shape: TLShape, ctx: RenderContext): Box {
		const abs = absolutePosition(shape, ctx.byId)
		const points = this.points(shape)
		if (points.length === 0) return { x: abs.x, y: abs.y, w: 0, h: 0 }
		const xs = points.map((point) => point.x)
		const ys = points.map((point) => point.y)
		const minX = Math.min(...xs)
		const minY = Math.min(...ys)
		return { x: abs.x + minX, y: abs.y + minY, w: Math.max(1, Math.max(...xs) - minX), h: Math.max(1, Math.max(...ys) - minY) }
	}

	hitTest(shape: TLShape, point: Point, ctx: RenderContext, tolerance = 8): boolean {
		const abs = absolutePosition(shape, ctx.byId)
		const points = this.points(shape)
		for (let index = 1; index < points.length; index++) {
			const start = { x: points[index - 1]!.x + abs.x, y: points[index - 1]!.y + abs.y }
			const end = { x: points[index]!.x + abs.x, y: points[index]!.y + abs.y }
			if (distanceToSegment(point, start, end) <= tolerance) return true
		}
		return false
	}

	renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
		const abs = absolutePosition(shape, ctx.byId)
		const props = propsOf(shape)
		const points = this.points(shape)
		if (points.length < 2) return null
		const d = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')
		const color = COLORS[String(props.color ?? 'black')] ?? COLORS.black
		const width = props.size === 's' ? 1.5 : props.size === 'l' ? 3.5 : 2
		return (
			<g key={shape.id} transform={`translate(${abs.x} ${abs.y}) rotate(${abs.rotation})`}>
				<path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
			</g>
		)
	}
}

class HighlightUtil extends ShapeUtil {
	readonly type = 'highlight'

	private points(shape: TLShape): Point[] {
		const props = propsOf(shape)
		const segments = Array.isArray(props.segments) ? (props.segments as Array<{ path?: string; dim?: 2 | 3 }>) : []
		return segments.flatMap((segment) => {
			if (!segment.path) return []
			try {
				return segment.dim === 2 ? b64Vecs.decodePoints2D(segment.path) : b64Vecs.decodePoints(segment.path)
			} catch {
				return []
			}
		})
	}

	getBounds(shape: TLShape, ctx: RenderContext): Box {
		const abs = absolutePosition(shape, ctx.byId)
		const points = this.points(shape)
		if (points.length === 0) return { x: abs.x, y: abs.y, w: 0, h: 0 }
		const xs = points.map((point) => point.x)
		const ys = points.map((point) => point.y)
		const minX = Math.min(...xs)
		const minY = Math.min(...ys)
		return { x: abs.x + minX, y: abs.y + minY, w: Math.max(1, Math.max(...xs) - minX), h: Math.max(1, Math.max(...ys) - minY) }
	}

	renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
		const abs = absolutePosition(shape, ctx.byId)
		const props = propsOf(shape)
		const points = this.points(shape)
		if (points.length < 2) return null
		const d = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')
		const color = COLORS[String(props.color ?? 'yellow')] ?? COLORS.yellow
		return (
			<g key={shape.id} transform={`translate(${abs.x} ${abs.y}) rotate(${abs.rotation})`}>
				<path d={d} fill="none" stroke={color} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" opacity={0.35} />
			</g>
		)
	}
}

class ImageUtil extends ShapeUtil {
	readonly type = 'image'

	private src(shape: TLShape, ctx: RenderContext): string {
		const props = propsOf(shape)
		const asset = props.assetId ? ctx.assets.get(String(props.assetId)) : undefined
		return String((asset?.props as { src?: string } | undefined)?.src ?? props.url ?? '')
	}

	getBounds(shape: TLShape, ctx: RenderContext): Box {
		const abs = absolutePosition(shape, ctx.byId)
		const props = propsOf(shape)
		return { x: abs.x, y: abs.y, w: Number(props.w ?? 0), h: Number(props.h ?? 0) }
	}

	renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
		const abs = absolutePosition(shape, ctx.byId)
		const props = propsOf(shape)
		const w = Number(props.w ?? 0)
		const h = Number(props.h ?? 0)
		return (
			<img
				key={shape.id}
				src={this.src(shape, ctx)}
				alt={String(props.altText ?? '')}
				style={{
					position: 'absolute',
					left: abs.x,
					top: abs.y,
					width: w,
					height: h,
					objectFit: 'cover',
					transform: `rotate(${abs.rotation}rad)`,
					transformOrigin: '0 0',
					pointerEvents: 'none',
				}}
			/>
		)
	}
}

class VideoUtil extends ShapeUtil {
	readonly type = 'video'

	private src(shape: TLShape, ctx: RenderContext): string {
		const props = propsOf(shape)
		const asset = props.assetId ? ctx.assets.get(String(props.assetId)) : undefined
		return String((asset?.props as { src?: string } | undefined)?.src ?? props.url ?? '')
	}

	getBounds(shape: TLShape, ctx: RenderContext): Box {
		const abs = absolutePosition(shape, ctx.byId)
		const props = propsOf(shape)
		return { x: abs.x, y: abs.y, w: Number(props.w ?? 0), h: Number(props.h ?? 0) }
	}

	renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
		const abs = absolutePosition(shape, ctx.byId)
		const props = propsOf(shape)
		return (
			<video
				key={shape.id}
				src={this.src(shape, ctx)}
				muted={!props.playing}
				style={{
					position: 'absolute',
					left: abs.x,
					top: abs.y,
					width: Number(props.w ?? 0),
					height: Number(props.h ?? 0),
					objectFit: 'cover',
					transform: `rotate(${abs.rotation}rad)`,
					transformOrigin: '0 0',
					pointerEvents: 'none',
				}}
			/>
		)
	}
}

class ExternalUtil extends ShapeUtil {
	readonly type: string = 'embed'

	getBounds(shape: TLShape, ctx: RenderContext): Box {
		const abs = absolutePosition(shape, ctx.byId)
		const props = propsOf(shape)
		return { x: abs.x, y: abs.y, w: Number(props.w ?? 0), h: Number(props.h ?? 0) }
	}

	renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
		const abs = absolutePosition(shape, ctx.byId)
		const props = propsOf(shape)
		return (
			<g key={shape.id} transform={`translate(${abs.x} ${abs.y})`}>
				<rect width={Number(props.w ?? 0)} height={Number(props.h ?? 0)} rx={6} fill="#f8f9fa" stroke="#dee2e6" />
			</g>
		)
	}

	renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
		const abs = absolutePosition(shape, ctx.byId)
		const props = propsOf(shape)
		return (
			<div
				key={`${shape.id}:url`}
				style={{
					position: 'absolute',
					left: abs.x + 12,
					top: abs.y + 12,
					fontFamily: "'IBM Plex Sans', sans-serif",
					fontSize: 13,
					color: '#868e96',
					pointerEvents: 'none',
				}}
			>
				{String(props.url ?? '')}
			</div>
		)
	}
}

class BookmarkUtil extends ExternalUtil {
	readonly type = 'bookmark'
}

const isArrowBinding = (binding: TLBinding) =>
	binding.type === 'arrow' && typeof binding.props === 'object' && binding.props !== null

function bindingFor(shape: TLShape, terminal: 'start' | 'end', ctx: RenderContext): TLBinding | undefined {
	return ctx.bindings.find(
		(binding) => isArrowBinding(binding) && binding.fromId === shape.id && (binding.props as { terminal?: string }).terminal === terminal
	)
}

function centerOf(shape: TLShape, ctx: RenderContext): Point {
	const box = shapeBounds(shape, ctx)
	return { x: box.x + box.w / 2, y: box.y + box.h / 2 }
}

function edgePoint(shape: TLShape, toward: Point, ctx: RenderContext): Point {
	const box = shapeBounds(shape, ctx)
	const props = propsOf(shape)
	const middle = { x: box.x + box.w / 2, y: box.y + box.h / 2 }
	const dx = toward.x - middle.x
	const dy = toward.y - middle.y
	if (dx === 0 && dy === 0) return middle
	if (shape.type === 'geo' && props.geo === 'ellipse') {
		const angle = Math.atan2(dy, dx)
		return { x: middle.x + (box.w / 2) * Math.cos(angle), y: middle.y + (box.h / 2) * Math.sin(angle) }
	}
	const tx = dx === 0 ? Infinity : box.w / 2 / Math.abs(dx)
	const ty = dy === 0 ? Infinity : box.h / 2 / Math.abs(dy)
	const t = Math.min(tx, ty)
	return { x: middle.x + dx * t, y: middle.y + dy * t }
}

function arrowEndpoints(shape: TLShape, ctx: RenderContext): { start: Point; end: Point; elbow: boolean } {
	const props = propsOf(shape)
	const startBinding = bindingFor(shape, 'start', ctx)
	const endBinding = bindingFor(shape, 'end', ctx)
	const source = startBinding ? ctx.byId.get(startBinding.toId) : undefined
	const target = endBinding ? ctx.byId.get(endBinding.toId) : undefined
	const startRaw = props.start as Point | undefined
	const endRaw = props.end as Point | undefined
	const abs = absolutePosition(shape, ctx.byId)
	const sourceCenter = source ? centerOf(source, ctx) : { x: abs.x + (startRaw?.x ?? 0), y: abs.y + (startRaw?.y ?? 0) }
	const targetCenter = target ? centerOf(target, ctx) : { x: abs.x + (endRaw?.x ?? 0), y: abs.y + (endRaw?.y ?? 0) }
	const start = source ? edgePoint(source, targetCenter, ctx) : sourceCenter
	const edge = target ? edgePoint(target, sourceCenter, ctx) : targetCenter
	const end = terminalPoint(edge, start, props.arrowheadEnd !== 'none')
	return { start, end, elbow: props.kind === 'elbow' && Math.abs(end.y - start.y) > 1 }
}


function roundedPolyline(points: Point[], radius: number): string {
	if (points.length < 2) return ''
	let path = `M ${points[0]!.x} ${points[0]!.y}`
	for (let i = 1; i < points.length - 1; i++) {
		const previous = points[i - 1]!
		const current = points[i]!
		const next = points[i + 1]!
		const inLength = Math.hypot(current.x - previous.x, current.y - previous.y) || 1
		const outLength = Math.hypot(next.x - current.x, next.y - current.y) || 1
		const before = {
			x: current.x - ((current.x - previous.x) / inLength) * Math.min(radius, inLength / 2),
			y: current.y - ((current.y - previous.y) / inLength) * Math.min(radius, inLength / 2),
		}
		const after = {
			x: current.x + ((next.x - current.x) / outLength) * Math.min(radius, outLength / 2),
			y: current.y + ((next.y - current.y) / outLength) * Math.min(radius, outLength / 2),
		}
		path += ` L ${before.x} ${before.y} Q ${current.x} ${current.y} ${after.x} ${after.y}`
	}
	const last = points[points.length - 1]!
	return `${path} L ${last.x} ${last.y}`
}

class ArrowUtil extends ShapeUtil {
	readonly type = 'arrow'

	getBounds(shape: TLShape, ctx: RenderContext): Box {
		const { start, end } = arrowEndpoints(shape, ctx)
		const x = Math.min(start.x, end.x)
		const y = Math.min(start.y, end.y)
		return { x, y, w: Math.max(1, Math.abs(end.x - start.x)), h: Math.max(1, Math.abs(end.y - start.y)) }
	}

	hitTest(shape: TLShape, point: Point, ctx: RenderContext, tolerance = 8): boolean {
		const { start, end, elbow } = arrowEndpoints(shape, ctx)
		if (!elbow) return distanceToSegment(point, start, end) <= tolerance
		const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
		return (
			distanceToSegment(point, start, { x: mid.x, y: start.y }) <= tolerance ||
			distanceToSegment(point, { x: mid.x, y: start.y }, { x: mid.x, y: end.y }) <= tolerance ||
			distanceToSegment(point, { x: mid.x, y: end.y }, end) <= tolerance
		)
	}

	renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
		const props = propsOf(shape)
		const { start, end, elbow } = arrowEndpoints(shape, ctx)
		const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
		const path = elbow
			? roundedPolyline(
					[
						start,
						{ x: mid.x, y: start.y },
						{ x: mid.x, y: end.y },
						end,
					],
					7
				)
			: `M ${start.x} ${start.y} L ${end.x} ${end.y}`
		const color = COLORS[String(props.color ?? 'black')] ?? COLORS.black
		const head = arrowheadPath(end, elbow ? { x: mid.x, y: end.y } : start)
		return (
			<g key={shape.id}>
				<path d={path} fill="none" stroke={color} strokeWidth={3.5} />
				{props.arrowheadEnd !== 'none' && <path d={head} fill="none" stroke={color} strokeWidth={3.5} />}
			</g>
		)
	}

	renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
		const props = propsOf(shape)
		const text = textOf(props.richText).trim()
		if (!text) return null
		const { start, end } = arrowEndpoints(shape, ctx)
		const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
		return (
			<div
				key={`${shape.id}:label`}
				style={{
					position: 'absolute',
					left: mid.x,
					top: mid.y,
					width: 64,
					transform: 'translate(-50%, -50%)',
					fontFamily: "'Shantell Sans', cursive",
					fontWeight: 500,
					fontSize: 20,
					lineHeight: '27px',
					textAlign: 'center',
					color: COLORS[String(props.labelColor ?? 'black')] ?? COLORS.black,
					textShadow:
						'0 -1px 0 #f9fafb, 0 1px 0 #f9fafb, -1px -1px 0 #f9fafb, 1px -1px 0 #f9fafb, 1px 1px 0 #f9fafb, -1px 1px 0 #f9fafb',
					whiteSpace: 'normal',
					pointerEvents: 'none',
				}}
			>
				{text.length > 6 ? (
					<>
						{text.slice(0, 6)}
						<wbr />
						{text.slice(6)}
					</>
				) : (
					text
				)}
			</div>
		)
	}
}

const utils: ShapeUtil[] = [new GeoUtil(), new NoteUtil(), new TextUtil(), new MediaCardUtil(), new ArrowUtil(), new DrawUtil(), new FrameUtil(), new LineUtil(), new HighlightUtil(), new ImageUtil(), new VideoUtil(), new ExternalUtil(), new BookmarkUtil()]

export function getShapeUtil(shape: TLShape): ShapeUtil | undefined {
	return utils.find((util) => util.type === shape.type)
}
