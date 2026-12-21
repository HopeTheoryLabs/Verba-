import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if ('serviceWorker' in navigator) {
  try {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Ignore service worker registration errors in restricted preview sandboxes
      },
    });
  } catch {
    // Non-fatal fallback
  }
}

createRoot(document.getElementById('root')!).render(<App />);
