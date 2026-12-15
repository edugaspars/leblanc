import type { ComponentPropsWithoutRef, ElementType } from 'react'

type Props<T extends ElementType> = { as?: T; accent?: boolean } & Omit<ComponentPropsWithoutRef<T>, 'as'>

/**
 * Vidro. A refração é desenhada pelo GlassCanvas (WebGL) atrás do elemento, que fica transparente
 * (classe `gl-el`). `accent`: tinge o vidro com a cor de destaque. Sem WebGL vira vidro fosco em CSS.
 */
export function Glass<T extends ElementType = 'div'>({ as, accent, className, ...props }: Props<T>) {
  const Tag = (as ?? 'div') as ElementType
  return <Tag className={`gl-el${accent ? ' accent' : ''}${className ? ` ${className}` : ''}`} {...props} />
}
