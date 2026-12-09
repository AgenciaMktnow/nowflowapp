import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { reloadOnceForChunkError } from './utils/chunkRecovery'

window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnceForChunkError()) {
    event.preventDefault()
  }
})

createRoot(document.getElementById('root')!).render(
  <App />
)
