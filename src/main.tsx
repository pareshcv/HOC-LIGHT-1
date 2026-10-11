import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { installSecureFetchInterceptor } from './security/secureFetchInterceptor';
import './index.css';

// Initialize Secure Fetch Interceptor (attaches auth tokens to API requests)
installSecureFetchInterceptor();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
