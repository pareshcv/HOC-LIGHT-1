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
