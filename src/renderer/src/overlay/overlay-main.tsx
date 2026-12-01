import { createRoot } from 'react-dom/client'
import '../styles.css'
import { OverlayPill } from './overlay-pill'

createRoot(document.getElementById('root') as HTMLElement).render(<OverlayPill />)
