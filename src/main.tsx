import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { initializeAntiTamperShield } from './security/antiTamperShield';
import { installSecureFetchInterceptor } from './security/secureFetchInterceptor';
import { SecurityLockoutModal } from './security/SecurityLockoutModal';
import './index.css';

// Initialize Enterprise Anti-Tampering Shield & Secure Fetch Interceptor
initializeAntiTamperShield();
installSecureFetchInterceptor();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
      <SecurityLockoutModal />
    </ErrorBoundary>
  </StrictMode>,
);
