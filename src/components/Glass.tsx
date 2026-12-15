import { useEffect, useRef, type ComponentPropsWithoutRef, type ElementType } from 'react'
import { liquify } from '../lib/liquid'

type Props<T extends ElementType> = { as?: T; accent?: boolean } & Omit<ComponentPropsWithoutRef<T>, 'as'>

/**
 * Vidro líquido (classe `gl-el`). No Chrome/Edge/Brave, liquid.ts aplica uma lente que refrata o que
 * está atrás, com dispersão de cor na borda; brilhos e aro vêm do CSS. Nos outros navegadores fica
 * um vidro só de CSS. `accent`: vidro tingido pela cor de destaque.
 */
export function Glass<T extends ElementType = 'div'>({ as, accent, className, ...props }: Props<T>) {
  const Tag = (as ?? 'div') as ElementType
  const ref = useRef<HTMLElement>(null)
  useEffect(() => (ref.current ? liquify(ref.current) : undefined), [])
  return <Tag ref={ref} className={`gl-el${accent ? ' accent' : ''}${className ? ` ${className}` : ''}`} {...props} />
}
