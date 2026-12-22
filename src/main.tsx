import { createRoot } from 'react-dom/client'
import './styles.css'
import App from './App'
import { guardMotion } from './lib/motion'

// Standalone builds may be mounted on any domain. Hosted builds already
// include a canonical link and absolute card URLs in their static HTML.
if (!document.querySelector('link[rel="canonical"]')) {
  const canonical = document.createElement('link')
  canonical.rel = 'canonical'
  canonical.href = new URL('.', location.href).href
  document.head.append(canonical)
  for (const meta of document.querySelectorAll<HTMLMetaElement>(
    'meta[property="og:url"],meta[property="og:image"],meta[name="twitter:image"]',
  )) {
    meta.content = new URL(meta.content, canonical.href).href
  }
}

guardMotion(document.documentElement)
createRoot(document.getElementById('root')!).render(<App />)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () =>
    navigator.serviceWorker
      .register('./sw.js')
      .catch(() => console.warn('Offline cache unavailable.')),
  )
}
