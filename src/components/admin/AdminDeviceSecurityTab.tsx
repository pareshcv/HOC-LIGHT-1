import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, 
  Smartphone, 
  Monitor, 
  RefreshCw, 
  Unlink, 
  Search, 
  AlertTriangle, 
  CheckCircle2, 
  MapPin, 
  Globe, 
  Clock, 
  UserCheck, 
  ShieldCheck, 
  XCircle, 
  Trash2,
  SlidersHorizontal,
  Info
} from 'lucide-react';

interface ActiveDeviceSession {
  sessionId: string;
  sessionToken: string;
  userId: string;
  role: string;
  name: string;
  identifier: string;
  createdAt: number;
  lastActive: number;
  deviceId: string;
  deviceType: 'mobile' | 'desktop';
  deviceInfo: {
    browser?: string;
    os?: string;
    screen?: string;
    timezone?: string;
    userAgent?: string;
  };
  clientIp: string;
  location: string;
}

interface DeviceViolation {
  id: string;
  userId: string;
  userName: string;
  userRole: string;
  attemptedAt: string;
  attemptedDeviceType: 'mobile' | 'desktop';
  attemptedDeviceId: string;
  attemptedDeviceInfo: {
    browser?: string;
    os?: string;
    screen?: string;
  };
  clientIp: string;
  location: string;
  reason: 'CONCURRENT_MOBILE_ATTEMPT' | 'CONCURRENT_DESKTOP_ATTEMPT' | 'BLOCKED_CREDENTIAL_SHARING';
  status: 'active' | 'dismissed';
}

interface OverviewSummary {
  totalActiveDevices: number;
  activeMobileDevices: number;
  activeDesktopDevices: number;
  uniqueUsersLoggedIn: number;
  totalViolations: number;
  activeViolations: number;
}

export const AdminDeviceSecurityTab: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'sessions' | 'violations'>('sessions');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [sessions, setSessions] = useState<ActiveDeviceSession[]>([]);
  const [violations, setViolations] = useState<DeviceViolation[]>([]);
  const [summary, setSummary] = useState<OverviewSummary>({
    totalActiveDevices: 0,
    activeMobileDevices: 0,
    activeDesktopDevices: 0,
    uniqueUsersLoggedIn: 0,
    totalViolations: 0,
    activeViolations: 0
  });

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [deviceFilter, setDeviceFilter] = useState<'all' | 'mobile' | 'desktop'>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [violationStatusFilter, setViolationStatusFilter] = useState<'all' | 'active' | 'dismissed'>('active');

  // Confirmation state for unlinking
  const [unlinkTarget, setUnlinkTarget] = useState<{ userId: string; deviceId: string; name: string; deviceType: string } | null>(null);
  const [unlinkAllTarget, setUnlinkAllTarget] = useState<{ userId: string; name: string } | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/device-security/overview');
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || data.error || 'Failed to fetch device security overview');
      } else {
        setSessions(data.sessions || []);
        setViolations(data.violations || []);
        if (data.summary) {
          setSummary(data.summary);
        }
      }
    } catch (e: any) {
      setError(e.message || 'Network error fetching device security data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
    const interval = setInterval(() => {
      fetchOverview();
    }, 15000); // Auto refresh every 15s
    return () => clearInterval(interval);
  }, []);

  const handleUnlinkSingleDevice = async () => {
    if (!unlinkTarget) return;
    setActionLoading(true);
    try {
      const res = await fetch('/api/admin/device-security/unlink-device', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: unlinkTarget.userId, deviceId: unlinkTarget.deviceId })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to unlink device');
      } else {
        setActionSuccess(`Device unlinked for ${unlinkTarget.name}. User can now register a new ${unlinkTarget.deviceType}.`);
        setTimeout(() => setActionSuccess(null), 5000);
        setUnlinkTarget(null);
        fetchOverview();
      }
    } catch (e: any) {
      setError(e.message || 'Error unlinking device');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnlinkAllDevices = async () => {
    if (!unlinkAllTarget) return;
    setActionLoading(true);
    try {
      const res = await fetch('/api/admin/device-security/unlink-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: unlinkAllTarget.userId })
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to unlink all devices');
      } else {
        setActionSuccess(`All active device sessions unlinked for ${unlinkAllTarget.name}.`);
        setTimeout(() => setActionSuccess(null), 5000);
        setUnlinkAllTarget(null);
        fetchOverview();
      }
    } catch (e: any) {
      setError(e.message || 'Error resetting devices');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDismissViolation = async (violationId: string) => {
    try {
      const res = await fetch('/api/admin/device-security/dismiss-violation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ violationId })
      });
      if (res.ok) {
        fetchOverview();
      }
    } catch (e) {
      /* ignore */
    }
  };

  const handleClearDismissed = async () => {
    try {
      const res = await fetch('/api/admin/device-security/clear-violations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        fetchOverview();
      }
    } catch (e) {
      /* ignore */
    }
  };

  // Filtered Sessions
  const filteredSessions = sessions.filter(s => {
    if (deviceFilter !== 'all' && s.deviceType !== deviceFilter) return false;
    if (roleFilter !== 'all') {
      if (roleFilter === 'customer' && s.role !== 'customer' && s.role !== 'CUSTOMER') return false;
      if (roleFilter === 'staff' && (s.role === 'customer' || s.role === 'CUSTOMER')) return false;
    }

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      s.name.toLowerCase().includes(q) ||
      s.userId.toLowerCase().includes(q) ||
      s.identifier.toLowerCase().includes(q) ||
      s.clientIp.includes(q) ||
      s.location.toLowerCase().includes(q) ||
      s.deviceId.toLowerCase().includes(q) ||
      (s.deviceInfo?.os && s.deviceInfo.os.toLowerCase().includes(q))
    );
  });

  // Filtered Violations
  const filteredViolations = violations.filter(v => {
    if (violationStatusFilter !== 'all' && v.status !== violationStatusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      v.userName.toLowerCase().includes(q) ||
      v.userId.toLowerCase().includes(q) ||
      v.clientIp.includes(q) ||
      v.location.toLowerCase().includes(q) ||
      v.attemptedDeviceId.toLowerCase().includes(q)
    );
  });

  const getRoleBadge = (role: string) => {
    const r = String(role).toUpperCase();
    if (r === 'MAIN_ADMIN' || r === 'ADMIN') return 'bg-purple-100 text-purple-800 border-purple-200';
    if (r === 'CUSTOMER') return 'bg-blue-100 text-blue-800 border-blue-200';
    if (r === 'SALES_REPRESENTATIVE') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (r === 'FACTORY_MANAGER') return 'bg-amber-100 text-amber-800 border-amber-200';
    if (r === 'STORE_KEEPER_WAREHOUSE') return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    if (r === 'ACCOUNTING') return 'bg-teal-100 text-teal-800 border-teal-200';
    return 'bg-slate-100 text-slate-700 border-slate-200';
  };

  return (
    <div className="space-y-6" id="admin-device-security-tab">
      {/* Header Banner */}
      <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-lg border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-amber-400 font-semibold text-xs uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            <span>Dual-Device Security Console (સિક્યુરિટી મોનિટર)</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Single Device Security & Session Management
          </h1>
          <p className="text-sm text-slate-300 max-w-3xl">
            Each customer and factory team member is restricted to <strong className="text-amber-300">1 Mobile Phone</strong> + <strong className="text-amber-300">1 Desktop Computer</strong>. Extra device login attempts are automatically blocked, and incidents are reported below in real-time.
          </p>
        </div>

        <button
          onClick={fetchOverview}
          disabled={loading}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl flex items-center gap-2 text-sm font-medium border border-slate-700 transition-all shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* Action Notifications */}
      {actionSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center gap-3 text-sm font-medium animate-fadeIn">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-800 rounded-xl flex items-center gap-3 text-sm font-medium">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Metric Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Connected */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <Globe className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900">{summary.totalActiveDevices}</div>
            <div className="text-xs text-slate-500 font-medium">Active Connected Devices</div>
            <div className="text-[11px] text-slate-400 mt-0.5">{summary.uniqueUsersLoggedIn} Unique Users Logged In</div>
          </div>
        </div>

        {/* Mobile Phones */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Smartphone className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900">{summary.activeMobileDevices}</div>
            <div className="text-xs text-slate-500 font-medium">Active Mobile Phones</div>
            <div className="text-[11px] text-emerald-600 font-medium mt-0.5">1 Mobile limit per user</div>
          </div>
        </div>

        {/* Desktop Computers */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <Monitor className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900">{summary.activeDesktopDevices}</div>
            <div className="text-xs text-slate-500 font-medium">Active Desktop Computers</div>
            <div className="text-[11px] text-indigo-600 font-medium mt-0.5">1 Desktop limit per user</div>
          </div>
        </div>

        {/* Multi-Device Violations Alert */}
        <div className={`p-5 rounded-2xl border shadow-xs flex items-center gap-4 transition-all ${
          summary.activeViolations > 0 ? 'bg-amber-50 border-amber-300 text-amber-900' : 'bg-white border-slate-200 text-slate-900'
        }`}>
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
            summary.activeViolations > 0 ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-600'
          }`}>
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold">{summary.totalViolations}</div>
            <div className="text-xs font-medium opacity-80">Security Incident Alerts</div>
            <div className="text-[11px] font-semibold mt-0.5 text-amber-700">
              {summary.activeViolations > 0 ? `⚠️ ${summary.activeViolations} Unresolved Incident(s)` : 'All Incidents Reviewed'}
            </div>
          </div>
        </div>
      </div>

      {/* Main Tab Navigation & Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          {/* Tabs */}
          <div className="flex items-center gap-2 bg-slate-200/80 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('sessions')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'sessions'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Active Connected Devices ({sessions.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('violations')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'violations'
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>
                Blocked Attempts & Incidents
                {summary.activeViolations > 0 && (
                  <span className="ml-1.5 px-1.5 py-0.5 text-[10px] bg-white text-amber-700 font-bold rounded-full">
                    {summary.activeViolations}
                  </span>
                )}
              </span>
            </button>
          </div>

          {/* Search Bar */}
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by User Name, Mobile, IP, Location, OS or Device ID..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* TAB 1: ACTIVE SESSIONS */}
        {activeTab === 'sessions' && (
          <div className="p-6 space-y-4">
            {/* Sub-Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-500 flex items-center gap-1">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Filter Devices:
                </span>
                <button
                  onClick={() => setDeviceFilter('all')}
                  className={`px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                    deviceFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  All Types ({sessions.length})
                </button>
                <button
                  onClick={() => setDeviceFilter('mobile')}
                  className={`px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                    deviceFilter === 'mobile' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  📱 Mobile Phones ({sessions.filter(s => s.deviceType === 'mobile').length})
                </button>
                <button
                  onClick={() => setDeviceFilter('desktop')}
                  className={`px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                    deviceFilter === 'desktop' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  🖥️ Desktop Computers ({sessions.filter(s => s.deviceType === 'desktop').length})
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-500">User Role:</span>
                <select
                  value={roleFilter}
                  onChange={e => setRoleFilter(e.target.value)}
                  className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-medium focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Roles</option>
                  <option value="customer">Customers Only</option>
                  <option value="staff">Factory & Sales Staff Only</option>
                </select>
              </div>
            </div>

            {/* Sessions Table */}
            {filteredSessions.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-2xl">
                <Info className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <h3 className="text-sm font-bold text-slate-700">No active device sessions found</h3>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  {searchQuery ? 'Try broadening your search keywords.' : 'Active sessions will appear here as users log in.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100/80 text-slate-600 font-semibold border-b border-slate-200">
                      <th className="p-3">User & Account</th>
                      <th className="p-3">Device Type</th>
                      <th className="p-3">OS & Browser Details</th>
                      <th className="p-3">IP & Location</th>
                      <th className="p-3">Last Active</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {filteredSessions.map((s, idx) => (
                      <tr key={`${s.sessionId}-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                        {/* User */}
                        <td className="p-3">
                          <div className="font-bold text-slate-900 text-sm">{s.name}</div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(s.role)}`}>
                              {s.role}
                            </span>
                            <span className="text-slate-400 font-mono text-[11px]">{s.identifier}</span>
                          </div>
                        </td>

                        {/* Device Type */}
                        <td className="p-3">
                          {s.deviceType === 'mobile' ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-700 font-bold border border-emerald-200 rounded-lg">
                              <Smartphone className="w-4 h-4" />
                              <span>Mobile Phone</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 text-indigo-700 font-bold border border-indigo-200 rounded-lg">
                              <Monitor className="w-4 h-4" />
                              <span>Desktop PC</span>
                            </span>
                          )}
                        </td>

                        {/* OS & Browser */}
                        <td className="p-3 space-y-0.5">
                          <div className="font-semibold text-slate-800">
                            {s.deviceInfo?.os || 'Desktop OS'} • {s.deviceInfo?.browser || 'Browser'}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono truncate max-w-[180px]">
                            ID: {s.deviceId}
                          </div>
                        </td>

                        {/* Network & Location */}
                        <td className="p-3 space-y-0.5">
                          <div className="flex items-center gap-1 text-slate-800 font-medium">
                            <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0" />
                            <span>{s.location || 'Gujarat, India'}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            IP: {s.clientIp}
                          </div>
                        </td>

                        {/* Last Active */}
                        <td className="p-3 text-slate-600">
                          <div className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{s.lastActive ? new Date(s.lastActive).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Active'}</span>
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Logged in {new Date(s.createdAt).toLocaleDateString()}
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setUnlinkTarget({ userId: s.userId, deviceId: s.deviceId, name: s.name, deviceType: s.deviceType })}
                              className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 font-semibold rounded-lg border border-red-200 flex items-center gap-1 text-xs transition-all cursor-pointer"
                              title="Unlink device & revoke session"
                            >
                              <Unlink className="w-3.5 h-3.5" />
                              <span>Unlink Device</span>
                            </button>

                            <button
                              onClick={() => setUnlinkAllTarget({ userId: s.userId, name: s.name })}
                              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                              title="Reset all devices for this user"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: VIOLATION ALERTS */}
        {activeTab === 'violations' && (
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50/70 p-3.5 rounded-xl border border-amber-200 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-bold text-amber-900 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  Incident Filter:
                </span>
                <button
                  onClick={() => setViolationStatusFilter('active')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                    violationStatusFilter === 'active' ? 'bg-amber-600 text-white' : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  ⚠️ Unresolved Alerts ({violations.filter(v => v.status === 'active').length})
                </button>
                <button
                  onClick={() => setViolationStatusFilter('all')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                    violationStatusFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  All History ({violations.length})
                </button>
              </div>

              {violations.some(v => v.status === 'dismissed') && (
                <button
                  onClick={handleClearDismissed}
                  className="px-3 py-1 bg-white hover:bg-slate-100 text-slate-600 rounded-lg border border-slate-200 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Reviewed Incidents</span>
                </button>
              )}
            </div>

            {filteredViolations.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-slate-200 rounded-2xl">
                <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                <h3 className="text-sm font-bold text-slate-700">No multi-device violation attempts recorded</h3>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  All user logins comply with the 1 Mobile + 1 Desktop rule.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredViolations.map(v => (
                  <div 
                    key={v.id}
                    className={`p-4 rounded-xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all ${
                      v.status === 'active' 
                        ? 'bg-amber-50/80 border-amber-300 text-amber-950 shadow-xs' 
                        : 'bg-slate-50 border-slate-200 text-slate-600 opacity-75'
                    }`}
                  >
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 text-base">{v.userName}</span>
                        <span className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadge(v.userRole)}`}>
                          {v.userRole}
                        </span>
                        {v.status === 'active' ? (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-red-600 text-white rounded-full flex items-center gap-1">
                            <XCircle className="w-3 h-3" />
                            <span>LOGIN BLOCKED</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-[10px] bg-slate-200 text-slate-600 rounded-full font-medium">
                            REVIEWED
                          </span>
                        )}
                      </div>

                      <div className="text-xs font-semibold text-amber-900">
                        🚨 Blocked 2nd {v.attemptedDeviceType === 'mobile' ? 'Mobile Phone' : 'Desktop Computer'} Login Attempt
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-1">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-red-500" />
                          {v.location}
                        </span>
                        <span className="font-mono">IP: {v.clientIp}</span>
                        <span>{new Date(v.attemptedAt).toLocaleString()}</span>
                        <span className="font-mono text-[10px]">ID: {v.attemptedDeviceId}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                      <button
                        onClick={() => setUnlinkAllTarget({ userId: v.userId, name: v.userName })}
                        className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Reset User Devices</span>
                      </button>

                      {v.status === 'active' && (
                        <button
                          onClick={() => handleDismissViolation(v.id)}
                          className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-semibold rounded-lg border border-slate-300 text-xs cursor-pointer"
                        >
                          Dismiss
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Confirmation Modal for Single Device Unlink */}
      {unlinkTarget && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <Unlink className="w-6 h-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="text-lg font-bold text-slate-900">Unlink Registered Device?</h3>
              <p className="text-xs text-slate-600">
                Are you sure you want to disconnect and unlink the active <strong className="text-slate-900">{unlinkTarget.deviceType}</strong> for <strong className="text-slate-900">{unlinkTarget.name}</strong>?
              </p>
              <p className="text-[11px] text-emerald-700 font-semibold bg-emerald-50 p-2 rounded-lg border border-emerald-200">
                ✅ Once unlinked, the device slot will immediately open, allowing the user to connect a new {unlinkTarget.deviceType}.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setUnlinkTarget(null)}
                disabled={actionLoading}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleUnlinkSingleDevice}
                disabled={actionLoading}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
              >
                {actionLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Confirm Unlink'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for All Devices Reset */}
      {unlinkAllTarget && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
              <RefreshCw className="w-6 h-6" />
            </div>

            <div className="text-center space-y-2">
              <h3 className="text-lg font-bold text-slate-900">Reset All User Devices?</h3>
              <p className="text-xs text-slate-600">
                This action will unlink <strong className="text-slate-900">both Mobile and Desktop sessions</strong> for <strong className="text-slate-900">{unlinkAllTarget.name}</strong>.
              </p>
              <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-200">
                The user will be required to log in again on their authorized devices.
              </p>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={() => setUnlinkAllTarget(null)}
                disabled={actionLoading}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleUnlinkAllDevices}
                disabled={actionLoading}
                className="flex-1 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
              >
                {actionLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : 'Reset All Slots'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
