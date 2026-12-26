import { createRoot } from 'react-dom/client';
import { native } from './storage/share.ts';
import { App } from './ui/App.tsx';
import { apply } from './ui/store.ts';
import './ui/style.css';

apply();
createRoot(document.getElementById('root')!).render(<App />);
if ('serviceWorker' in navigator && !native && import.meta.env.PROD) addEventListener('load', () => { void navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then((r) => setTimeout(() => r.active?.postMessage('warm'), 4000)); });
