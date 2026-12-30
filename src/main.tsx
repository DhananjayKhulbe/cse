import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource-variable/jetbrains-mono';
import 'katex/dist/katex.min.css';
import './index.css';
import App from './App';
import { loadState, useStore } from './store';
import { initPwa, requestPersistence } from './pwa';

void loadState().then(() => {
  // Ask once there is something worth keeping; browsers grant this more readily after real use.
  const ask = () => { if (useStore.getState().attempts.length) { void requestPersistence(); return true; } return false; };
  if (!ask()) { const off = useStore.subscribe(() => { if (ask()) off(); }); }
});
void initPwa();
createRoot(document.getElementById('root')!).render(<App />);
