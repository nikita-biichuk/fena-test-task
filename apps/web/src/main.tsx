import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app';
import { initTheme } from '@/shared/lib/theme';
import '@/app/styles/index.css';

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root not found');

initTheme();

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
