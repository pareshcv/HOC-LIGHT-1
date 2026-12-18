import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { installSecureFetchInterceptor } from './security/secureFetchInterceptor';
import { installUniversalWhatsAppShareInterceptor } from './utils/universalShare';
import { installDashboardApiCache } from './utils/dashboardApiCache';
import './index.css';
import './theme-ui-fixes.css';
import './operational-review.css';

// Initialize Secure Fetch Interceptor (attaches auth tokens to API requests)
installSecureFetchInterceptor();
installDashboardApiCache();
installUniversalWhatsAppShareInterceptor();

// Patch Node.prototype.removeChild and insertBefore to prevent crashes caused by Google Translate or browser translation extensions.
// When browser auto-translation wraps or replaces text nodes with <font> tags, React reconciliation
// throws NotFoundError: Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node.
if (typeof window !== 'undefined' && typeof Node !== 'undefined' && Node.prototype) {
  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(child: T): T {
    if (child.parentNode !== this) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('DOM mutation safely handled: child is not a direct child of parent.', child);
      }
      return child;
    }
    return originalRemoveChild.apply(this, [child]) as T;
  };

  const originalInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(newNode: T, referenceNode: Node | null): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('DOM mutation safely handled: referenceNode is not a direct child of parent.', referenceNode);
      }
      return newNode;
    }
    return originalInsertBefore.apply(this, [newNode, referenceNode]) as T;
  };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
