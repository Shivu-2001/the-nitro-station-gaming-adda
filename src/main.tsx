import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import './index.css';

type NitroWindow = Window & {
  __NITRO_APP_MOUNTED__?: boolean;
  __NITRO_FINISH_LOADER__?: () => void;
};

const nitroWin = window as NitroWindow;
nitroWin.__NITRO_APP_MOUNTED__ = true;
document.getElementById('nitro-boot-fallback')?.remove();

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <AppErrorBoundary>
        <App />
      </AppErrorBoundary>
    </StrictMode>
  );
  requestAnimationFrame(() => {
    nitroWin.__NITRO_FINISH_LOADER__?.();
  });
}
