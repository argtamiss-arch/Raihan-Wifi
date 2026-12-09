import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  LayoutDashboard,
  ShieldCheck,
  Users,
  CreditCard,
  Package,
  Router as RouterIcon,
  Sliders,
  Sun,
  Moon,
  LogOut,
  CheckCircle2,
  XCircle,
  ArrowLeft,
  Plus,
  Search,
  Menu,
  X,
  KeyRound,
  Trash2,
  Wifi,
} from 'lucide-react';
import { apiFetch, formatRelativeTime } from '../lib/api';
import type { AdminOverview, AuthUser } from '../types';

type AdminTab = 'overview' | 'payments' | 'wifi_orders' | 'operators' | 'models' | 'plans' | 'super_admins';

interface AdminDashboardProps {
  user: AuthUser;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onBackToLanding: () => void;
  onSwitchToOperator: () => void;
  onLogout: () => void;
}

export function AdminDashboard({
  user,
  darkMode,
  onToggleDarkMode,
  onBackToLanding,
  onSwitchToOperator,
  onLogout,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // New router model form
  const [brand, setBrand] = useState('TP-Link');
  const [modelName, setModelName] = useState('');
  const [hwVer, setHwVer] = useState('v1');
  const [minRam, setMinRam] = useState(64);
  const [flashMb, setFlashMb] = useState(8);
  const [arch, setArch] = useState('ramips/mt7621');
  const [fwUrl, setFwUrl] = useState('https://firmware-selector.openwrt.org/');

  // Super Admin allowlist form
  const [newSaEmail, setNewSaEmail] = useState('');
  const [newSaUsername, setNewSaUsername] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((p) => (p === msg ? '' : p)), 3000);
  }, []);

  const loadAdmin = useCallback(async () => {
    try {
      const res = await apiFetch<AdminOverview>('/api/admin/overview');
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load admin overview');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAdmin();
  }, [loadAdmin]);

  async function handleReviewPayment(id: string, decision: 'approved' | 'rejected') {
    try {
      await apiFetch(`/api/admin/payments/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          admin_note: decision === 'approved' ? 'TrxID verified by Super Admin' : 'TrxID not found',
        }),
      });
      showToast(
        decision === 'approved'
          ? 'Subscription payment approved & activated!'
          : 'Payment marked rejected.'
      );
      await loadAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Review action failed');
    }
  }

  async function handleReviewWifiOrder(id: string, decision: 'approved' | 'rejected') {
    try {
      await apiFetch(`/api/admin/orders/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      showToast(
        decision === 'approved'
          ? 'Client WiFi package approved & internet enabled!'
          : 'Client order rejected.'
      );
      await loadAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed');
    }
  }

  async function handleToggleUser(id: string) {
    try {
      await apiFetch(`/api/admin/users/${id}/toggle-status`, { method: 'POST' });
      showToast('Operator account status updated');
      await loadAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update operator');
    }
  }

  async function handleAddModel(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/router-models', {
        method: 'POST',
        body: JSON.stringify({
          brand,
          model_name: modelName,
          hardware_version: hwVer,
          min_ram_mb: minRam,
          flash_mb: flashMb,
          architecture: arch,
          openwrt_firmware_url: fwUrl,
          is_supported: minRam >= 16 && flashMb >= 8,
        }),
      });
      setModelName('');
      showToast('Router model added to compatibility database');
      await loadAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add model');
    }
  }

  async function handleUpdatePlan(id: string, price_bdt: number, max_routers: number, monthly_voucher_limit: number) {
    try {
      await apiFetch(`/api/admin/plans/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ price_bdt, max_routers, monthly_voucher_limit }),
      });
      showToast('Subscription plan limits saved');
      await loadAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Plan update failed');
    }
  }

  async function handleAddSuperAdmin(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/super-admins', {
        method: 'POST',
        body: JSON.stringify({ email: newSaEmail, username: newSaUsername }),
      });
      setNewSaEmail('');
      setNewSaUsername('');
      showToast('Authorized Super Admin Gmail added');
      await loadAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add Super Admin');
    }
  }

  async function handleRemoveSuperAdmin(email: string) {
    try {
      await apiFetch(`/api/admin/super-admins/${encodeURIComponent(email)}`, {
        method: 'DELETE',
      });
      showToast(`Removed ${email} from Super Admin allowlist`);
      await loadAdmin();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove Super Admin');
    }
  }

  const filteredOperators = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.users;
    return data.users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.business_name.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
    );
  }, [data, searchQuery]);

  const filteredWifiOrders = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.wifi_orders;
    return data.wifi_orders.filter(
      (o) =>
        o.transaction_id.toLowerCase().includes(q) ||
        o.sender_number.toLowerCase().includes(q) ||
        o.client_mac.toLowerCase().includes(q) ||
        (o.operator_name || '').toLowerCase().includes(q)
    );
  }, [data, searchQuery]);

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="text-sm text-slate-500">Loading Super Admin Console...</div>
      </div>
    );
  }

  if (!data) return null;

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'overview', label: 'Executive Overview', icon: LayoutDashboard },
    { id: 'payments', label: 'Plan Verifications', icon: CreditCard, count: data.analytics.pending_payments },
    { id: 'wifi_orders', label: 'Client WiFi Orders', icon: Package, count: data.analytics.pending_wifi_orders },
    { id: 'operators', label: 'Operators & Routers', icon: Users },
    { id: 'models', label: 'OpenWrt Hardware', icon: RouterIcon },
    { id: 'plans', label: 'SaaS Plans', icon: Sliders },
    { id: 'super_admins', label: 'Super Admin Access', icon: KeyRound },
  ];

  const activeLabel = navItems.find((n) => n.id === tab)?.label || 'Overview';
  const routerUptimePct = data.analytics.total_routers
    ? Math.round((data.analytics.online_routers / data.analytics.total_routers) * 100)
    : 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
            Admin Console
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setSearchQuery('');
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      active ? 'text-white' : 'text-amber-600 dark:text-amber-400 font-bold'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="text-xs">
            <div className="font-semibold text-slate-900 dark:text-white truncate">{user.name}</div>
            <div className="text-slate-500 dark:text-slate-400 truncate mt-0.5">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={onSwitchToOperator}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white transition-colors"
          >
            <Wifi className="w-3.5 h-3.5" />
            Operator Admin Panel
          </button>
          <button
            type="button"
            onClick={onBackToLanding}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Public Landing
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-64 max-w-full bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display font-bold text-base">Admin Console</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 rounded-lg text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" />
                      {item.label}
                    </span>
                    {typeof item.count === 'number' && item.count > 0 && (
                      <span className="font-mono text-xs font-bold">{item.count}</span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm text-slate-500 dark:text-slate-400 truncate">
              Super Admin <span className="mx-1.5">/</span>
              <span className="font-semibold text-slate-900 dark:text-white">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onSwitchToOperator}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Wifi className="w-3.5 h-3.5" />
              Operator Panel
            </button>
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold hover:bg-slate-800"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {toast && (
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
              {toast}
            </div>
          )}

          {/* OVERVIEW TAB */}
          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Hotspot Operators</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    {data.analytics.total_operators}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {data.analytics.active_sessions} active WiFi clients
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">OpenWrt Fleet Health</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {data.analytics.online_routers}
                    <span className="text-xs font-normal text-slate-400 ml-1.5">
                      / {data.analytics.total_routers} ({routerUptimePct}%)
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">Heartbeat monitored every 60s</div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Pending Verifications</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                    {data.analytics.pending_payments + data.analytics.pending_wifi_orders}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {data.analytics.pending_payments} plans · {data.analytics.pending_wifi_orders} client orders
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Platform + WiFi Volume</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
                    ৳{(data.analytics.total_revenue_bdt + data.analytics.total_package_sales_bdt).toLocaleString()}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    ৳{data.analytics.total_revenue_bdt} SaaS · ৳{data.analytics.total_package_sales_bdt} WiFi sales
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold">Recent Plan &amp; Client Verifications</h2>
                    <button
                      type="button"
                      onClick={() => setTab('payments')}
                      className="text-xs font-semibold text-emerald-600 hover:underline"
                    >
                      Open Queue
                    </button>
                  </div>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {data.payments.slice(0, 4).map((p) => (
                      <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold truncate">
                            {p.user_name} — {p.plan_name}
                          </div>
                          <div className="text-xs text-slate-500 font-mono">
                            {p.method.toUpperCase()} · {p.transaction_id} · ৳{p.amount_bdt}
                          </div>
                        </div>
                        {p.status === 'pending' ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleReviewPayment(p.id, 'approved')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewPayment(p.id, 'rejected')}
                              className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 text-xs font-semibold"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`text-xs font-semibold capitalize ${
                              p.status === 'approved' ? 'text-emerald-600' : 'text-red-600'
                            }`}
                          >
                            {p.status}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold">Operator Distribution</h2>
                    <button
                      type="button"
                      onClick={() => setTab('operators')}
                      className="text-xs font-semibold text-emerald-600 hover:underline"
                    >
                      View All
                    </button>
                  </div>
                  <div className="space-y-3">
                    {data.users
                      .filter((u) => u.role === 'operator')
                      .map((op) => (
                        <div key={op.id} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-semibold truncate">{op.business_name}</span>
                            <span className="font-mono text-slate-500">
                              {op.router_count} routers · {op.voucher_count} codes
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-600 rounded-full"
                              style={{ width: `${Math.min(100, Math.max(12, op.router_count * 25))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* PLAN PAYMENTS VERIFICATION QUEUE */}
          {tab === 'payments' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold">bKash / Nagad SaaS Plan Submissions</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Approving a TrxID immediately activates the operator&apos;s subscription tier.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Operator</th>
                      <th className="py-3 px-4">Plan</th>
                      <th className="py-3 px-4">Method &amp; Sender</th>
                      <th className="py-3 px-4">TrxID</th>
                      <th className="py-3 px-4">Amount</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Verification</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {data.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-xs">{p.user_name}</div>
                          <div className="text-[11px] text-slate-500">{p.user_email}</div>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium">{p.plan_name}</td>
                        <td className="py-3 px-4 text-xs">
                          <span className="uppercase font-semibold">{p.method}</span> · {p.sender_number}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs font-bold">{p.transaction_id}</td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums">৳{p.amount_bdt}</td>
                        <td className="py-3 px-4 text-xs font-semibold capitalize">
                          {p.status === 'approved' && <span className="text-emerald-600">Approved</span>}
                          {p.status === 'pending' && <span className="text-amber-600">Pending</span>}
                          {p.status === 'rejected' && <span className="text-red-600">Rejected</span>}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {p.status === 'pending' ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleReviewPayment(p.id, 'approved')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReviewPayment(p.id, 'rejected')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 text-xs font-semibold"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Reviewed</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* CLIENT WIFI PACKAGE ORDERS */}
          {tab === 'wifi_orders' && (
            <div className="space-y-4">
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search TrxID, sender, MAC, operator..."
                  className="w-full h-10 pl-10 pr-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-500">
                        <th className="py-3 px-4">Zone / Router</th>
                        <th className="py-3 px-4">Package</th>
                        <th className="py-3 px-4">TrxID / Sender</th>
                        <th className="py-3 px-4">Client MAC</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {filteredWifiOrders.map((ord) => (
                        <tr key={ord.id}>
                          <td className="py-3 px-4 text-xs">
                            <div className="font-semibold">{ord.operator_name}</div>
                            <div className="text-slate-500">{ord.router_name}</div>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div>{ord.package_name}</div>
                            <div className="font-mono font-bold text-emerald-600">৳{ord.amount_bdt}</div>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="font-mono font-bold">{ord.transaction_id}</div>
                            <div className="text-slate-500">
                              {ord.method.toUpperCase()} · {ord.sender_number}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs">{ord.client_mac}</td>
                          <td className="py-3 px-4 text-xs font-semibold capitalize">
                            {ord.status === 'approved' && (
                              <span className="text-emerald-600">
                                Approved ({ord.voucher_code})
                              </span>
                            )}
                            {ord.status === 'pending' && <span className="text-amber-600">Pending</span>}
                            {ord.status === 'rejected' && <span className="text-red-600">Rejected</span>}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {ord.status === 'pending' ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleReviewWifiOrder(ord.id, 'approved')}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReviewWifiOrder(ord.id, 'rejected')}
                                  className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 text-xs font-semibold"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">
                                {formatRelativeTime(ord.reviewed_at)}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredWifiOrders.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                            No matching WiFi package orders found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* OPERATORS */}
          {tab === 'operators' && (
            <div className="space-y-4">
              <div className="relative max-w-md">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search operator name, email, business..."
                  className="w-full h-10 pl-10 pr-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Name / Zone</th>
                        <th className="py-3 px-4">Email / Phone</th>
                        <th className="py-3 px-4">Active Plan</th>
                        <th className="py-3 px-4">Routers / Vouchers</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {filteredOperators.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-xs">{u.name}</div>
                            <div className="text-[11px] text-slate-500">{u.business_name}</div>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div>{u.email}</div>
                            <div className="font-mono text-[11px] text-slate-500">{u.phone}</div>
                          </td>
                          <td className="py-3 px-4 text-xs font-medium">{u.plan_name}</td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums">
                            {u.router_count} routers · {u.voucher_count} codes
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold capitalize">
                            {u.status === 'active' ? (
                              <span className="text-emerald-600">Active</span>
                            ) : (
                              <span className="text-red-600">Suspended</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {u.id !== user.id && u.role !== 'admin' ? (
                              <button
                                type="button"
                                onClick={() => handleToggleUser(u.id)}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                {u.status === 'active' ? 'Suspend' : 'Activate'}
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">Admin</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {data.routers && data.routers.length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="p-4 border-b border-slate-200 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Registered OpenWrt Routers &amp; MAC Fleet
                    </h3>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 px-4">Operator / Router</th>
                          <th className="py-2.5 px-4">MAC Address</th>
                          <th className="py-2.5 px-4">LAN IP &amp; Local URL</th>
                          <th className="py-2.5 px-4">Device Token</th>
                          <th className="py-2.5 px-4">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                        {data.routers.map((r) => (
                          <tr key={r.id}>
                            <td className="py-2.5 px-4">
                              <div className="font-semibold">{r.name}</div>
                              <div className="text-[11px] text-slate-500">{r.operator_name}</div>
                            </td>
                            <td className="py-2.5 px-4 font-mono">{r.mac_address}</td>
                            <td className="py-2.5 px-4 font-mono">
                              http://{r.lan_ip}/cgi-bin/raihan-portal
                            </td>
                            <td className="py-2.5 px-4 font-mono text-emerald-700 dark:text-emerald-400">
                              {r.device_token}
                            </td>
                            <td className="py-2.5 px-4 font-semibold capitalize">
                              {r.status === 'online' ? (
                                <span className="text-emerald-600">Online</span>
                              ) : (
                                <span className="text-slate-500">Offline</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ROUTER MODELS */}
          {tab === 'models' && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddModel}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <h2 className="text-base font-bold">Add Supported OpenWrt Router Model</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  <input
                    type="text"
                    required
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="Brand"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    placeholder="Model (e.g. Archer AX23)"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                  <input
                    type="text"
                    value={hwVer}
                    onChange={(e) => setHwVer(e.target.value)}
                    placeholder="HW Ver"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                  <input
                    type="number"
                    value={minRam}
                    onChange={(e) => setMinRam(Number(e.target.value))}
                    placeholder="RAM MB"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                  />
                  <input
                    type="number"
                    value={flashMb}
                    onChange={(e) => setFlashMb(Number(e.target.value))}
                    placeholder="Flash MB"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                  />
                  <input
                    type="text"
                    value={arch}
                    onChange={(e) => setArch(e.target.value)}
                    placeholder="Arch"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                  />
                  <button
                    type="submit"
                    className="h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Model
                  </button>
                </div>
                <input
                  type="url"
                  value={fwUrl}
                  onChange={(e) => setFwUrl(e.target.value)}
                  placeholder="OpenWrt Firmware Selector URL"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                />
              </form>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-500">
                        <th className="py-3 px-4">Brand &amp; Model</th>
                        <th className="py-3 px-4">RAM / Flash</th>
                        <th className="py-3 px-4">Architecture</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {data.router_models.map((m) => (
                        <tr key={m.id}>
                          <td className="py-3 px-4 text-xs font-semibold">
                            {m.brand} {m.model_name} ({m.hardware_version})
                          </td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums">
                            {m.min_ram_mb} MB / {m.flash_mb} MB
                          </td>
                          <td className="py-3 px-4 font-mono text-xs">{m.architecture}</td>
                          <td className="py-3 px-4 text-xs font-semibold">
                            {m.is_supported ? (
                              <span className="text-emerald-600">Supported</span>
                            ) : (
                              <span className="text-red-600">Unsupported</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* PLANS EDITOR */}
          {tab === 'plans' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {data.plans.map((p) => (
                <PlanEditorCard key={p.id} plan={p} onSave={handleUpdatePlan} />
              ))}
            </div>
          )}

          {/* SUPER ADMIN GMAIL ALLOWLIST */}
          {tab === 'super_admins' && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddSuperAdmin}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Super Admin Gmail Allowlist &amp; Username Credentials
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Only Gmail accounts listed below can access the Super Admin Console or switch from the Operator Panel using their Username + Gmail.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="email"
                    required
                    value={newSaEmail}
                    onChange={(e) => setNewSaEmail(e.target.value)}
                    placeholder="Authorized Gmail (e.g. partner@gmail.com)"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={newSaUsername}
                    onChange={(e) => setNewSaUsername(e.target.value)}
                    placeholder="Username (e.g. partner_admin)"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                  />
                  <button
                    type="submit"
                    className="h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Super Admin Gmail
                  </button>
                </div>
              </form>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-500">
                        <th className="py-3 px-4">Gmail Address</th>
                        <th className="py-3 px-4">Username (Panel Switch)</th>
                        <th className="py-3 px-4">Added By</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {(data.super_admins || []).map((sa) => {
                        const isPrimary = sa.email.toLowerCase() === 'argtamiss@gmail.com';
                        return (
                          <tr key={sa.email}>
                            <td className="py-3 px-4 font-semibold text-xs">{sa.email}</td>
                            <td className="py-3 px-4 font-mono text-xs text-emerald-700 dark:text-emerald-400">
                              {sa.username}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-500">{sa.added_by}</td>
                            <td className="py-3 px-4 text-right">
                              {isPrimary ? (
                                <span className="text-xs font-semibold text-emerald-600">
                                  Primary Owner (Protected)
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSuperAdmin(sa.email)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-900 text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Remove
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function PlanEditorCard({
  plan,
  onSave,
}: {
  plan: AdminOverview['plans'][number];
  onSave: (id: string, price: number, routers: number, vouchers: number) => void;
}) {
  const [price, setPrice] = useState(plan.price_bdt);
  const [routers, setRouters] = useState(plan.max_routers);
  const [vouchers, setVouchers] = useState(plan.monthly_voucher_limit);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div>
        <h3 className="text-base font-bold">{plan.name}</h3>
        <div className="text-xs text-slate-500">{plan.name_bn}</div>
      </div>
      <div className="space-y-3 text-xs">
        <div>
          <label className="block text-slate-500 mb-1">Price (BDT)</label>
          <input
            type="number"
            value={price}
            onChange={(e) => setPrice(Number(e.target.value))}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
          />
        </div>
        <div>
          <label className="block text-slate-500 mb-1">Max Routers</label>
          <input
            type="number"
            value={routers}
            onChange={(e) => setRouters(Number(e.target.value))}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
          />
        </div>
        <div>
          <label className="block text-slate-500 mb-1">Monthly Voucher Limit</label>
          <input
            type="number"
            value={vouchers}
            onChange={(e) => setVouchers(Number(e.target.value))}
            className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
          />
        </div>
      </div>
      <button
        type="button"
        onClick={() => onSave(plan.id, price, routers, vouchers)}
        className="w-full h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
      >
        Save Plan Limits
      </button>
    </div>
  );
}
