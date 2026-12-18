/** Default destination after a successful sign-in, independent of viewport. */
export function getLoginLandingView(role?: string): string {
  switch (String(role || '').trim().toUpperCase()) {
    case 'MAIN_ADMIN':
    case 'ADMIN':
    case 'SUPER_ADMIN': return 'admin-panel';
    case 'SALES_HEAD': return 'sales-head-dashboard';
    case 'SALES_REP':
    case 'SALES_REPRESENTATIVE': return 'rep-dashboard';
    case 'FACTORY_MANAGER': return 'factory-manager';
    case 'STORE_KEEPER_WAREHOUSE': return 'store-keeper';
    case 'PRODUCTION_TEAM': return 'production-manager';
    case 'ACCOUNTING': return 'accounting-dashboard';
    case 'PCB_JOB_WORK_PARTY': return 'mounting-pcb-party-dashboard';
    case 'CUSTOMER':
    default: return 'home';
  }
}

/** Resolve the initial route once per app load. Explicit dashboard and order links remain usable. */
export function getStaffStartupLanding(input: {
  initialView: string;
  adminAuthenticated: boolean;
  memberRole?: string | null;
  repAuthenticated: boolean;
}): string | null {
  const publicViews = new Set(['home', 'products', 'categories', 'about', 'contact', 'privacy', 'terms', 'product-detail', 'auth']);
  if (!publicViews.has(input.initialView)) return null;
  const destination = input.adminAuthenticated ? 'admin-panel'
    : input.memberRole ? getLoginLandingView(input.memberRole)
    : input.repAuthenticated ? 'rep-dashboard' : 'home';
  return destination === 'home' ? null : destination;
}
