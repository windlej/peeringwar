import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import '@fontsource-variable/host-grotesk';
import './style.css';

// No StrictMode: the Pixi stage is initialised once per mount (async init + double effects don't mix).
createRoot(document.getElementById('root')!).render(<App />);
