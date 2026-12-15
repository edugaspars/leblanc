import { LiquidGlass, type LiquidGlassProps } from '@surdeddd/liquidglass/react'
import { useTheme } from '../lib/useTheme'

/**
 * Vidro com refração (Liquid Glass). No Chrome/Edge usa refração real sobre a página;
 * onde o navegador não suporta, a biblioteca cai para desfoque + tom, nunca quebra.
 * `accent`: tinge o vidro com a cor de destaque escolhida pelo usuário.
 */
export function Glass({ accent, className, ...props }: LiquidGlassProps & { accent?: boolean }) {
  const theme = useTheme()
  const tint = accent ? { tint: theme.accent, tintOpacity: 0.85 } : {}
  return <LiquidGlass preset="clear" specular={0.15} className={`lg${className ? ` ${className}` : ''}`} {...tint} {...props} />
}
