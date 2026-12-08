import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './store/styles/index.css'
import Root from './Root.jsx'
import { watchForNewBuild } from './shared/freshBuild.js'

watchForNewBuild()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
