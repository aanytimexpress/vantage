// Builds one filled icon (shapes from Phosphor Icons, MIT licence, fill weight). One file per icon, so a page only
// downloads the icons it shows.
import type { ComponentType, CSSProperties, SVGProps } from 'react'

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'ref' | 'children'> & { size?: number | string; strokeWidth?: number | string; absoluteStrokeWidth?: boolean; className?: string; style?: CSSProperties; color?: string }
export type LucideIcon = ComponentType<IconProps>
export const icon = (inner: string, name: string): LucideIcon => {
  const C = ({ size = 24, strokeWidth: _s, absoluteStrokeWidth: _a, className, color, ...rest }: IconProps) => {
    void _s; void _a
    return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 256 256" fill={color ?? 'currentColor'} className={`icon icon-${name}${className ? ` ${className}` : ''}`} {...rest} dangerouslySetInnerHTML={{ __html: inner }} />
  }
  C.displayName = name
  return C
}
