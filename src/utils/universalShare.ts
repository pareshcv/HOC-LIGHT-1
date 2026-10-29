export interface UniversalSharePayload {
  title?: string;
  text?: string;
  url?: string;
  files?: File[];
}

let fallbackPanel: HTMLElement | null = null;

const copyFallback = async (payload: UniversalSharePayload) => {
  const copyText = [payload.text, payload.url].filter(Boolean).join('\n');
  if (copyText && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(copyText);
      window.alert('System sharing is unavailable here. Share text was copied.');
      return;
    } catch {
      // Keep the payload visible in the fallback panel if clipboard access is denied.
    }
  }
  showFallbackPanel(payload);
};

function showFallbackPanel(payload: UniversalSharePayload) {
  fallbackPanel?.remove();
  const panel = document.createElement('section');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Share options');
  panel.style.cssText = 'position:fixed;left:16px;right:16px;bottom:24px;z-index:2147483647;background:#0f172a;color:#fff;border:1px solid #475569;border-radius:16px;padding:16px;font:14px system-ui;box-shadow:0 12px 40px #0008;max-width:560px;margin:auto';
  const title = document.createElement('strong');
  title.textContent = payload.title || 'Share';
  title.style.cssText = 'display:block;margin-bottom:8px';
  const content = document.createElement('div');
  content.textContent = [payload.text, payload.url].filter(Boolean).join('\n') || 'This browser cannot open the system share menu for this content.';
  content.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;max-height:120px;overflow:auto;color:#cbd5e1;margin-bottom:12px';
  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;gap:8px;justify-content:flex-end';
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = 'Close';
  close.style.cssText = 'padding:8px 12px;border:0;border-radius:8px;background:#334155;color:white';
  close.onclick = () => { panel.remove(); fallbackPanel = null; };
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Open share menu';
  retry.style.cssText = 'padding:8px 12px;border:0;border-radius:8px;background:#059669;color:white;font-weight:700';
  retry.onclick = () => shareContent(payload);
  actions.append(close, retry);
  panel.append(title, content, actions);
  document.body.append(panel);
  fallbackPanel = panel;
}

export function shareContent(payload: UniversalSharePayload): Promise<boolean> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    void copyFallback(payload);
    return Promise.resolve(false);
  }

  const data: ShareData = {};
  if (payload.title) data.title = payload.title;
  if (payload.text) data.text = payload.text;
  if (payload.url) data.url = payload.url;
  if (payload.files?.length) {
    const fileData: ShareData = { ...data, files: payload.files };
    if (navigator.canShare?.({ files: payload.files })) {
      Object.assign(data, fileData);
    } else if (!payload.text && !payload.url) {
      void copyFallback(payload);
      return Promise.resolve(false);
    }
  }

  try {
    return navigator.share(data).then(() => {
      fallbackPanel?.remove();
      fallbackPanel = null;
      return true;
    }).catch((error: any) => {
      if (error?.name === 'AbortError') return false;
      if (error?.name === 'NotAllowedError' || error?.name === 'InvalidStateError') {
        showFallbackPanel(payload);
        return false;
      }
      void copyFallback(payload);
      return false;
    });
  } catch (error: any) {
    if (error?.name === 'NotAllowedError' || error?.name === 'InvalidStateError') showFallbackPanel(payload);
    else void copyFallback(payload);
    return Promise.resolve(false);
  }
}

export function shareWhatsAppUrl(rawUrl: string, fallbackTitle = 'Share via apps'): Promise<boolean> {
  try {
    const parsed = new URL(rawUrl, window.location.href);
    const text = parsed.searchParams.get('text') || parsed.searchParams.get('body') || '';
    const phone = parsed.searchParams.get('phone') || parsed.pathname.split('/').filter(Boolean).pop() || '';
    if (text) return shareContent({ title: fallbackTitle, text });
    if (phone && /^\\d+$/.test(phone)) {
      return shareContent({ title: fallbackTitle, url: `https://wa.me/${phone}` });
    }
    return shareContent({ title: fallbackTitle, url: parsed.href });
  } catch {
    return shareContent({ title: fallbackTitle, text: rawUrl });
  }
}

export function installUniversalWhatsAppShareInterceptor() {
  if (typeof document === 'undefined') return;
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const anchor = event.target.closest<HTMLAnchorElement>('a[href]');
    if (!anchor || anchor.hasAttribute('download')) return;
    const url = new URL(anchor.href, window.location.href);
    const host = url.hostname.toLowerCase();
    if (!(host === 'wa.me' || host.endsWith('.whatsapp.com') || host === 'whatsapp.com')) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    void shareWhatsAppUrl(url.href, anchor.textContent?.trim() || 'Share via apps');
  }, true);
}
