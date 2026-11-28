import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import i18n, { loadLanguage } from '@/i18n'
import './index.css'
import { App } from './App'

// render in the user's language, not English first
void loadLanguage(i18n.language).finally(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
