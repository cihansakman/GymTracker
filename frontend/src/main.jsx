import '@fontsource-variable/gabarito'
import '@fontsource-variable/onest'
import './index.css'
import { createRoot } from 'react-dom/client'
import App from './App'
import { applyStoredTheme } from './lib/themes'

applyStoredTheme()

createRoot(document.getElementById('root')).render(<App />)
