/**
 * Client-Side Device Fingerprinting & Context Collector
 * 
 * Provides:
 * 1. Persistent Unique Device ID (per physical browser / profile)
 * 2. Accurate Device Classification: 'mobile' vs 'desktop'
 * 3. Browser, OS, Screen, and Timezone context
 */

export type DeviceType = 'mobile' | 'desktop';

export interface DeviceContext {
  deviceId: string;
  deviceType: DeviceType;
  deviceInfo: {
    browser: string;
    os: string;
    screen: string;
    timezone: string;
    userAgent: string;
  };
}

const STORAGE_KEY_DEVICE_ID = 'hoc_secure_device_id';

/**
 * Generates or retrieves a persistent unique device ID
 */
export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server-env';

  let deviceId = localStorage.getItem(STORAGE_KEY_DEVICE_ID);
  if (!deviceId) {
    const randomHex = Math.random().toString(36).substring(2, 10) + Math.random().toString(36).substring(2, 10);
    const timestamp = Date.now().toString(36);
    deviceId = `dev-${timestamp}-${randomHex}`;
    try {
      localStorage.setItem(STORAGE_KEY_DEVICE_ID, deviceId);
      sessionStorage.setItem(STORAGE_KEY_DEVICE_ID, deviceId);
    } catch (e) {
      /* ignore */
    }
  }
  return deviceId;
}

/**
 * Classifies current client device as 'mobile' or 'desktop'
 */
export function detectDeviceType(): DeviceType {
  if (typeof window === 'undefined') return 'desktop';

  const ua = navigator.userAgent || '';
  const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|mobile/i.test(ua);
  
  // Also check screen width and touch capability
  const isSmallScreen = window.innerWidth <= 768;
  const hasTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

  // iPad / tablet checking: if mobile UA or small screen with touch, classify as mobile
  if (isMobileUA || (isSmallScreen && hasTouch)) {
    return 'mobile';
  }

  return 'desktop';
}

/**
 * Detects browser brand and version
 */
function detectBrowser(): string {
  if (typeof window === 'undefined') return 'Unknown Browser';
  const ua = navigator.userAgent;

  if (/Edg\//i.test(ua)) return 'Microsoft Edge';
  if (/Chrome\//i.test(ua) && !/Chromium\//i.test(ua)) return 'Google Chrome';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Apple Safari';
  if (/Firefox\//i.test(ua)) return 'Mozilla Firefox';
  if (/Opera|OPR\//i.test(ua)) return 'Opera';
  return 'Web Browser';
}

/**
 * Detects operating system
 */
function detectOS(): string {
  if (typeof window === 'undefined') return 'Unknown OS';
  const ua = navigator.userAgent;
  const platform = (navigator as any).userAgentData?.platform || navigator.platform || '';

  if (/Win/i.test(platform) || /Windows/i.test(ua)) return 'Windows';
  if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) return 'macOS';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Android/i.test(ua)) return 'Android';
  if (/Linux/i.test(platform) || /Linux/i.test(ua)) return 'Linux';
  return 'Unknown OS';
}

/**
 * Returns comprehensive device context to be sent with auth requests
 */
export function getDeviceContext(): DeviceContext {
  const deviceId = getOrCreateDeviceId();
  const deviceType = detectDeviceType();
  const browser = detectBrowser();
  const os = detectOS();
  const screen = typeof window !== 'undefined' ? `${window.screen?.width || 0}x${window.screen?.height || 0}` : '0x0';
  const timezone = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'Asia/Kolkata';

  return {
    deviceId,
    deviceType,
    deviceInfo: {
      browser,
      os,
      screen,
      timezone,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : ''
    }
  };
}
