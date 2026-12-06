import React from 'react'
import ReactDOM from 'react-dom/client'
import App, { preloadPrerenderedRoute } from './App.jsx'
import '@fontsource-variable/inter-tight'   // self-hosted display/body font
import './styles/global.css'
import './styles/landing.css'
import './styles/dashboard.css'

const container = document.getElementById('root')
const mount = () => ReactDOM.createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)

// A pre-rendered marketing page already has its HTML in #root (scripts/prerender.mjs). Keep it on
// screen until the page's chunk is loaded; mounting then replaces it with the same content.
if (container.hasChildNodes()) preloadPrerenderedRoute(window.location.pathname).catch(() => {}).then(mount)
else mount()
