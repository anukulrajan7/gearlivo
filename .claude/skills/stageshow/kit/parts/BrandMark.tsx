import type { CSSProperties } from 'react'
import { useLook } from '../looks'
import './BrandMark.css'

type CommonProps = {
  src?: string
  size?: number
  width?: number
  tile?: boolean
  /** The surface behind the mark. Defaults to the Stage theme. */
  surface?: 'light' | 'dark'
  className?: string
  style?: CSSProperties
}
export type BrandMarkProps = CommonProps & (
  | { brand?: string; name: string }
  | { brand: string; name?: string }
)

/** A neutral placeholder for another product: an initial in a plain rounded
 * tile, or a caller-supplied logo through `src`. No third-party artwork is
 * bundled in Gearlivo's copy. */
export function BrandMark({ brand, name, src, size = 28, width, tile = true, className, style }: BrandMarkProps) {
  const { fidelity } = useLook()
  const label = name ?? brand ?? ''
  return (
    <span className={`ss-brand${className ? ` ${className}` : ''}`} data-tile={tile || undefined} data-brand={brand} style={{ width: width ?? size, height: size, borderRadius: Math.round(size * 0.24), ...style }} role="img" aria-label={label}>
      {src && fidelity !== 'minimal'
        ? <img src={src} alt="" draggable={false} />
        : <span className="ss-brand__initial" style={{ fontSize: Math.round(size * (size < 24 ? 0.5 : 0.42)) }}>{fidelity === 'minimal' ? '' : label.trim()[0]?.toUpperCase()}</span>}
    </span>
  )
}
