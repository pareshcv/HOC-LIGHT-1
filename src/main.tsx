import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { installSecureFetchInterceptor } from './security/secureFetchInterceptor';
import { installUniversalWhatsAppShareInterceptor } from './utils/universalShare';
import { installDashboardApiCache } from './utils/dashboardApiCache';

installSecureFetchInterceptor();
installDashboardApiCache();
installUniversalWhatsAppShareInterceptor();

type WebsiteViewMode = 'old' | 'new' | 'gemini';
const resolveWebsiteView = (value: unknown): WebsiteViewMode =>
  value === 'old' ? 'old' : value === 'gemini' ? 'gemini' : 'new';

// Keep the original application tree intact beside the redesigned tree. The
// server-backed setting selects one complete app before React paints anything.
async function startApplication() {
  let websiteView: WebsiteViewMode = 'new';
  try {
    const response = await fetch('/api/settings', { cache: 'no-store' });
    if (response.ok) {
      const settings = await response.json();
      websiteView = resolveWebsiteView(settings?.websiteView);
    }
  } catch (error) {
    console.warn('[Website View] Could not read global view setting; using New View.', error);
  }

  if (typeof document !== 'undefined') {
    document.documentElement.dataset.uiView = websiteView;
  }

  let App: React.ComponentType;
  if (websiteView === 'old') {
    await import('../src-legacy/index.css');
    await import('../src-legacy/theme-ui-fixes.css');
    await import('./pending-blocker-theme.css');
     await import('./desktop-dashboard-scroll.css');
    const legacy = await import('../src-legacy/App.tsx');
    App = legacy.default;
  } else {
    await import('./index.css');
    await import('./theme-ui-fixes.css');
    await import('./pending-blocker-theme.css');
    await import('./desktop-dashboard-scroll.css');
    await import('./operational-review.css');
    if (websiteView === 'gemini') {
      await import('./theme/gemini-view.css');
    }
    const redesigned = await import('./App.tsx');
    App = redesigned.default;
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>,
  );

  // Existing open sessions follow the global choice after the next poll.
  window.setInterval(async () => {
    try {
      const response = await fetch('/api/settings', { cache: 'no-store' });
      if (!response.ok) return;
      const settings = await response.json();
      const latest = resolveWebsiteView(settings?.websiteView);
      if (latest !== websiteView) window.location.reload();
    } catch {
      // A temporary network failure must not interrupt the active application.
    }
  }, 30000);
}

// Guard React from browser translation extensions mutating nodes during render.
if (typeof window !== 'undefined' && typeof Node !== 'undefined' && Node.prototype) {
  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(child: T): T {
    if (child.parentNode !== this) {
      if (typeof console !== 'undefined' && console.warn) console.warn('DOM mutation safely handled: child is not a direct child of parent.', child);
      return child;
    }
    return originalRemoveChild.apply(this, [child]) as T;
  };
  const originalInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(newNode: T, referenceNode: Node | null): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      if (typeof console !== 'undefined' && console.warn) console.warn('DOM mutation safely handled: referenceNode is not a direct child of parent.', referenceNode);
      return newNode;
    }
    return originalInsertBefore.apply(this, [newNode, referenceNode]) as T;
  };
}

void startApplication();
