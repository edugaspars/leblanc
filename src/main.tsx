import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { captureLinkPayload } from './lib/ai'
import { initTheme } from './lib/theme'

initTheme()
// guarda as mudanças de um link do Claude antes do login
captureLinkPayload()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
