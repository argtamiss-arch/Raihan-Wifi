import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  LayoutDashboard,
  Router as RouterIcon,
  Ticket,
  Users,
  CreditCard,
  BellRing,
  Code2,
  Package,
  Sun,
  Moon,
  LogOut,
  Copy,
  Check,
  Printer,
  Download,
  Trash2,
  Plus,
  Smartphone,
  Activity,
  CheckCircle2,
  XCircle,
  Send,
  Menu,
  X,
  ArrowLeft,
  ShieldCheck,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { apiFetch, formatRelativeTime, formatValidity, setStoredToken } from '../lib/api';
import {
  auth,
  deleteRouterFromFirestore,
  deleteVoucherFromFirestore,
  deleteWifiPackageFromFirestore,
  googleProvider,
  syncPaymentNumbersToFirestore,
  syncPaymentToFirestore,
  syncRouterToFirestore,
  syncTelegramConfigToFirestore,
  syncVouchersToFirestore,
  syncWifiPackageToFirestore,
  updateRouterStatusInFirestore,
  updateWifiPackageInFirestore,
} from '../firebase';
import type {
  AuthUser,
  LaravelArtifactFile,
  OperatorOverview,
  Payment,
  RouterDevice,
  TelegramConfig,
  Voucher,
  WifiPackage,
} from '../types';
import { CaptivePortalModal } from './CaptivePortalModal';

type TabId =
  | 'overview'
  | 'packages'
  | 'routers'
  | 'vouchers'
  | 'sessions'
  | 'billing'
  | 'telegram'
  | 'code';

interface OperatorDashboardProps {
  user: AuthUser;
  firebaseUid?: string | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onBackToLanding: () => void;
  onSwitchToSuperAdmin?: (adminUser: AuthUser) => void;
  onLogout: () => void;
}

export function OperatorDashboard({
  user,
  firebaseUid = null,
  darkMode,
  onToggleDarkMode,
  onBackToLanding,
  onSwitchToSuperAdmin,
  onLogout,
}: OperatorDashboardProps) {
  const [tab, setTab] = useState<TabId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [data, setData] = useState<OperatorOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  // Packages & Send Money numbers
  const [bkashNum, setBkashNum] = useState(user.bkash_number || user.phone || '');
  const [nagadNum, setNagadNum] = useState(user.nagad_number || user.phone || '');
  const [pkgNameEn, setPkgNameEn] = useState('');
  const [pkgNameBn, setPkgNameBn] = useState('');
  const [pkgDays, setPkgDays] = useState(1);
  const [pkgPrice, setPkgPrice] = useState(10);
  const [pkgSpeed, setPkgSpeed] = useState(10);
  const [pkgDevices, setPkgDevices] = useState(1);

  // Router form
  const [routerName, setRouterName] = useState('');
  const [hotspotTitle, setHotspotTitle] = useState(user.business_name || 'Raihan WiFi Zone');
  const [routerModelId, setRouterModelId] = useState('rm_archer_c6_v3');
  const [macAddress, setMacAddress] = useState('');
  const [lanIp, setLanIp] = useState('192.168.1.1');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cmdFlavor, setCmdFlavor] = useState<'wget' | 'curl'>('wget');
  const [portalRouter, setPortalRouter] = useState<RouterDevice | null>(null);
  const [scriptPreview, setScriptPreview] = useState<{ title: string; content: string } | null>(null);

  // Voucher form & filter
  const [vCount, setVCount] = useState(5);
  const [vPrefix, setVPrefix] = useState('RWZ');
  const [vValidityMin, setVValidityMin] = useState(1440);
  const [vDlMbps, setVDlMbps] = useState(10);
  const [vUlMbps, setVUlMbps] = useState(5);
  const [vMaxDev, setVMaxDev] = useState(1);
  const [vPriceBdt, setVPriceBdt] = useState(10);
  const [vRouterId, setVRouterId] = useState('');
  const [voucherFilter, setVoucherFilter] = useState<'all' | 'unused' | 'active' | 'expired'>('all');
  const [voucherSearch, setVoucherSearch] = useState('');
  const [printMode, setPrintMode] = useState<'none' | 'thermal' | 'a4'>('none');
  const [autoDeleteExpired, setAutoDeleteExpired] = useState(Boolean(user.auto_delete_expired_vouchers));
  const [purgingExpired, setPurgingExpired] = useState(false);

  // Super Admin switch modal
  const [saModalOpen, setSaModalOpen] = useState(false);
  const [saUsername, setSaUsername] = useState('');
  const [saGmail, setSaGmail] = useState('');
  const [saError, setSaError] = useState('');
  const [saLoading, setSaLoading] = useState(false);

  // Billing form
  const [payPlanId, setPayPlanId] = useState('plan_growth');
  const [payMethod, setPayMethod] = useState<'bkash' | 'nagad'>('bkash');
  const [senderNumber, setSenderNumber] = useState(user.phone || '');
  const [trxId, setTrxId] = useState('');

  // Telegram form
  const [botToken, setBotToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [notifyOffline, setNotifyOffline] = useState(true);
  const [notifyVoucher, setNotifyVoucher] = useState(true);
  const [notifyExpiry, setNotifyExpiry] = useState(true);
  const [tgActive, setTgActive] = useState(false);
  const [tgTesting, setTgTesting] = useState(false);
  const [tgResult, setTgResult] = useState<{ ok: boolean; msg: string } | null>(null);

  // Laravel bundle
  const [laravelFiles, setLaravelFiles] = useState<LaravelArtifactFile[]>([]);
  const [selectedArtifactId, setSelectedArtifactId] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? '' : prev)), 3200);
  }, []);

  const loadOverview = useCallback(async () => {
    try {
      const res = await apiFetch<OperatorOverview>('/api/operator/overview');
      setData(res);
      setBkashNum(res.bkash_number || '');
      setNagadNum(res.nagad_number || '');
      setAutoDeleteExpired(Boolean(res.auto_delete_expired_vouchers));
      setBotToken(res.telegram.bot_token || '');
      setChatId(res.telegram.chat_id || '');
      setNotifyOffline(res.telegram.notify_router_offline);
      setNotifyVoucher(res.telegram.notify_voucher_used);
      setNotifyExpiry(res.telegram.notify_subscription_expiry);
      setTgActive(res.telegram.is_active);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  // Auto-refresh orders/sessions every 5s on Overview/Packages so Telegram approvals appear live
  useEffect(() => {
    if (tab !== 'overview' && tab !== 'packages' && tab !== 'sessions') return;
    const id = setInterval(() => {
      void loadOverview();
    }, 5000);
    return () => clearInterval(id);
  }, [tab, loadOverview]);

  useEffect(() => {
    if (tab === 'code' && laravelFiles.length === 0) {
      apiFetch<{ files: LaravelArtifactFile[] }>('/api/public/laravel-bundle')
        .then((res) => {
          setLaravelFiles(res.files);
          if (res.files[0]) setSelectedArtifactId(res.files[0].id);
        })
        .catch(() => {});
    }
  }, [tab, laravelFiles.length]);

  function copyText(id: string, text: string) {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      showToast('Copied to clipboard');
      setTimeout(() => setCopiedId((p) => (p === id ? null : p)), 2000);
    });
  }

  function handleAsyncFirestore(task: Promise<void>) {
    task.catch((fsErr) => {
      setFatalError(fsErr instanceof Error ? fsErr : new Error(String(fsErr)));
    });
  }

  async function handleSavePaymentNumbers(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/operator/payment-numbers', {
        method: 'PUT',
        body: JSON.stringify({ bkash_number: bkashNum, nagad_number: nagadNum }),
      });
      if (firebaseUid) {
        handleAsyncFirestore(syncPaymentNumbersToFirestore(firebaseUid, bkashNum, nagadNum));
      }
      showToast('bKash & Nagad receiver numbers updated');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save numbers');
    }
  }

  async function handleAddPackage(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ package: WifiPackage }>('/api/operator/packages', {
        method: 'POST',
        body: JSON.stringify({
          name_en: pkgNameEn,
          name_bn: pkgNameBn,
          validity_minutes: pkgDays * 1440,
          price_bdt: pkgPrice,
          download_mbps: pkgSpeed,
          upload_mbps: Math.max(2, Math.round(pkgSpeed / 2)),
          max_devices: pkgDevices,
        }),
      });
      if (firebaseUid && res.package) {
        handleAsyncFirestore(syncWifiPackageToFirestore(firebaseUid, res.package));
      }
      setPkgNameEn('');
      setPkgNameBn('');
      showToast('WiFi package added to Captive Portal');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add package');
    }
  }

  async function handleTogglePackage(id: string, isActive: boolean) {
    try {
      await apiFetch(`/api/operator/packages/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: !isActive }),
      });
      if (firebaseUid) {
        handleAsyncFirestore(updateWifiPackageInFirestore(firebaseUid, id, { isActive: !isActive }));
      }
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update package');
    }
  }

  async function handleDeletePackage(id: string) {
    try {
      await apiFetch(`/api/operator/packages/${id}`, { method: 'DELETE' });
      if (firebaseUid) {
        handleAsyncFirestore(deleteWifiPackageFromFirestore(firebaseUid, id));
      }
      showToast('Package removed');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove package');
    }
  }

  async function handleOrderDecision(orderId: string, action: 'approve' | 'reject') {
    try {
      await apiFetch(`/api/operator/orders/${orderId}/${action}`, { method: 'POST' });
      showToast(
        action === 'approve'
          ? 'Approved! WiFi access is now active for this client.'
          : 'Order rejected — client remains blocked.'
      );
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed');
    }
  }

  async function handleAddRouter(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ router: RouterDevice }>('/api/operator/routers', {
        method: 'POST',
        body: JSON.stringify({
          name: routerName,
          hotspot_title: hotspotTitle,
          router_model_id: routerModelId,
          mac_address: macAddress,
          lan_ip: lanIp,
        }),
      });
      if (firebaseUid && res.router) {
        handleAsyncFirestore(syncRouterToFirestore(firebaseUid, res.router));
      }
      setRouterName('');
      setMacAddress('');
      showToast('OpenWrt router registered. Copy the install command below.');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add router');
    }
  }

  async function handleSimulateHeartbeat(id: string) {
    try {
      await apiFetch(`/api/operator/routers/${id}/simulate-heartbeat`, { method: 'POST' });
      if (firebaseUid) {
        handleAsyncFirestore(updateRouterStatusInFirestore(firebaseUid, id, 'online'));
      }
      showToast('Heartbeat received — router is now Online');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Heartbeat failed');
    }
  }

  async function handleDeleteRouter(id: string) {
    try {
      await apiFetch(`/api/operator/routers/${id}`, { method: 'DELETE' });
      if (firebaseUid) {
        handleAsyncFirestore(deleteRouterFromFirestore(firebaseUid, id));
      }
      showToast('Router removed');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to remove router');
    }
  }

  async function handleInspectScript(router: RouterDevice) {
    try {
      const res = await fetch(`/install/${router.device_token}.sh`);
      const text = await res.text();
      setScriptPreview({ title: `${router.name} (${router.device_token}.sh)`, content: text });
    } catch {
      showToast('Could not load install script');
    }
  }

  async function handleGenerateVouchers(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ vouchers: Voucher[] }>('/api/operator/vouchers', {
        method: 'POST',
        body: JSON.stringify({
          count: vCount,
          prefix: vPrefix,
          validity_minutes: vValidityMin,
          download_mbps: vDlMbps,
          upload_mbps: vUlMbps,
          max_devices: vMaxDev,
          price_bdt: vPriceBdt,
          router_id: vRouterId || null,
        }),
      });
      if (firebaseUid && res.vouchers?.length) {
        handleAsyncFirestore(syncVouchersToFirestore(firebaseUid, res.vouchers));
      }
      showToast(`Generated ${res.vouchers.length} voucher(s)`);
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate vouchers');
    }
  }

  async function handleDeleteVoucher(id: string) {
    try {
      await apiFetch(`/api/operator/vouchers/${id}`, { method: 'DELETE' });
      if (firebaseUid) {
        handleAsyncFirestore(deleteVoucherFromFirestore(firebaseUid, id));
      }
      showToast('Voucher deleted');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete voucher');
    }
  }

  async function handleToggleAutoDelete(nextValue: boolean) {
    setAutoDeleteExpired(nextValue);
    try {
      const res = await apiFetch<{
        auto_delete_expired_vouchers: boolean;
        deleted_ids: string[];
        deleted_count: number;
      }>('/api/operator/voucher-settings', {
        method: 'PUT',
        body: JSON.stringify({ auto_delete_expired_vouchers: nextValue }),
      });
      if (firebaseUid && res.deleted_ids?.length) {
        for (const vid of res.deleted_ids) {
          handleAsyncFirestore(deleteVoucherFromFirestore(firebaseUid, vid));
        }
      }
      showToast(
        nextValue
          ? `Auto-Delete Expired enabled${res.deleted_count ? ` (${res.deleted_count} expired purged)` : ''}`
          : 'Auto-Delete Expired turned off'
      );
      await loadOverview();
    } catch (err) {
      setAutoDeleteExpired(!nextValue);
      showToast(err instanceof Error ? err.message : 'Could not update auto-delete setting');
    }
  }

  async function handlePurgeExpiredNow() {
    setPurgingExpired(true);
    try {
      const res = await apiFetch<{ deleted_ids: string[]; deleted_count: number }>(
        '/api/operator/vouchers/purge-expired',
        { method: 'POST' }
      );
      if (firebaseUid && res.deleted_ids?.length) {
        for (const vid of res.deleted_ids) {
          handleAsyncFirestore(deleteVoucherFromFirestore(firebaseUid, vid));
        }
      }
      showToast(
        res.deleted_count > 0
          ? `Deleted ${res.deleted_count} expired voucher(s)`
          : 'No expired vouchers to remove'
      );
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to purge expired vouchers');
    } finally {
      setPurgingExpired(false);
    }
  }

  async function handleSwitchSuperAdminSubmit(e: FormEvent) {
    e.preventDefault();
    setSaError('');
    const targetGmail = saGmail.trim().toLowerCase();
    const targetUsername = saUsername.trim();
    if (!targetUsername || !targetGmail) {
      setSaError('Enter both Super Admin Username and Gmail address.');
      return;
    }

    setSaLoading(true);
    try {
      let idToken: string | undefined;
      if (user.email.trim().toLowerCase() !== targetGmail) {
        const cred = await signInWithPopup(auth, googleProvider);
        const googleEmail = (cred.user.email || '').trim().toLowerCase();
        if (googleEmail !== targetGmail) {
          setSaError(`Google account (${googleEmail}) does not match ${targetGmail}.`);
          setSaLoading(false);
          return;
        }
        idToken = await cred.user.getIdToken();
      }

      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/switch-super-admin', {
        method: 'POST',
        body: JSON.stringify({
          username: targetUsername,
          gmail: targetGmail,
          idToken,
        }),
      });
      setStoredToken(res.token);
      setSaModalOpen(false);
      setSaUsername('');
      setSaGmail('');
      onSwitchToSuperAdmin?.(res.user);
    } catch (err) {
      setSaError(err instanceof Error ? err.message : 'Super Admin verification failed');
    } finally {
      setSaLoading(false);
    }
  }

  async function handleDisconnectSession(id: string) {
    try {
      await apiFetch(`/api/operator/sessions/${id}/disconnect`, { method: 'POST' });
      showToast('Client disconnected (will drop on next router heartbeat)');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to disconnect session');
    }
  }

  async function handleSubmitPayment(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ payment: Payment }>('/api/operator/payments', {
        method: 'POST',
        body: JSON.stringify({
          plan_id: payPlanId,
          method: payMethod,
          sender_number: senderNumber,
          transaction_id: trxId,
        }),
      });
      if (firebaseUid && res.payment) {
        handleAsyncFirestore(syncPaymentToFirestore(firebaseUid, res.payment));
      }
      setTrxId('');
      showToast('Payment submitted for Super Admin TrxID verification');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment submission failed');
    }
  }

  async function handleSaveTelegram(e: FormEvent) {
    e.preventDefault();
    setTgResult(null);
    try {
      const res = await apiFetch<{ telegram: TelegramConfig }>('/api/operator/telegram', {
        method: 'PUT',
        body: JSON.stringify({
          bot_token: botToken,
          chat_id: chatId,
          notify_router_offline: notifyOffline,
          notify_voucher_used: notifyVoucher,
          notify_subscription_expiry: notifyExpiry,
          is_active: tgActive,
        }),
      });
      if (firebaseUid && res.telegram) {
        handleAsyncFirestore(syncTelegramConfigToFirestore(firebaseUid, res.telegram));
      }
      showToast('Telegram alert settings saved');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings');
    }
  }

  async function handleTestTelegram() {
    setTgTesting(true);
    setTgResult(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/operator/telegram/test', {
        method: 'POST',
        body: JSON.stringify({ bot_token: botToken, chat_id: chatId }),
      });
      if (firebaseUid && res.ok) {
        handleAsyncFirestore(
          syncTelegramConfigToFirestore(firebaseUid, {
            bot_token: botToken,
            chat_id: chatId,
            notify_router_offline: notifyOffline,
            notify_voucher_used: notifyVoucher,
            notify_subscription_expiry: notifyExpiry,
            is_active: true,
          })
        );
      }
      setTgResult({ ok: res.ok, msg: res.message });
      await loadOverview();
    } catch (err) {
      setTgResult({
        ok: false,
        msg: err instanceof Error ? err.message : 'Telegram test failed',
      });
    } finally {
      setTgTesting(false);
    }
  }

  const filteredVouchers = useMemo(() => {
    if (!data) return [];
    const q = voucherSearch.trim().toLowerCase();
    return data.vouchers.filter((v) => {
      if (voucherFilter !== 'all' && v.status !== voucherFilter) return false;
      if (q && !v.code.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data, voucherFilter, voucherSearch]);

  function exportVouchersCsv() {
    const rows = [
      ['Code', 'Validity', 'Download_Mbps', 'Upload_Mbps', 'Max_Devices', 'Price_BDT', 'Status'],
      ...filteredVouchers.map((v) => [
        v.code,
        formatValidity(v.validity_minutes),
        (v.download_kbps / 1024).toFixed(1),
        (v.upload_kbps / 1024).toFixed(1),
        String(v.max_devices),
        String(v.price_bdt),
        v.status,
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `raihan_wifi_vouchers_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const navItems: { id: TabId; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    {
      id: 'packages',
      label: 'Packages & Orders',
      icon: Package,
      count: data?.kpis.pending_orders || 0,
    },
    { id: 'routers', label: 'OpenWrt Routers', icon: RouterIcon },
    { id: 'vouchers', label: 'Vouchers & Print', icon: Ticket },
    { id: 'sessions', label: 'Live Clients', icon: Users },
    { id: 'billing', label: 'Plan Billing', icon: CreditCard },
    { id: 'telegram', label: 'Telegram Bot', icon: BellRing },
    { id: 'code', label: 'OpenWrt & Laravel', icon: Code2 },
  ];

  const activeTabLabel = navItems.find((n) => n.id === tab)?.label || 'Overview';

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
          Loading Operator Workspace...
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-6 max-w-md space-y-3">
          <div className="text-sm font-semibold text-red-700 dark:text-red-400">{error}</div>
          <button
            type="button"
            onClick={loadOverview}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const supportedModels = data.router_models.filter((m) => m.is_supported);
  const selectedArtifact = laravelFiles.find((f) => f.id === selectedArtifactId) || laravelFiles[0];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Print View Overlay */}
      {printMode !== 'none' && (
        <div className="hidden print:block p-4 bg-white text-black w-full">
          <div className="mb-4 border-b border-black pb-2 flex justify-between items-center">
            <strong>{user.business_name} — WiFi Vouchers</strong>
            <span className="text-xs">{new Date().toLocaleDateString()}</span>
          </div>
          <div className={printMode === 'thermal' ? 'space-y-3 max-w-[220px]' : 'grid grid-cols-3 gap-3'}>
            {filteredVouchers
              .filter((v) => v.status === 'unused')
              .slice(0, 30)
              .map((v) => (
                <div key={v.id} className="border border-dashed border-black p-3 rounded">
                  <div className="text-[11px] font-bold">{user.business_name}</div>
                  <div className="font-mono text-lg font-bold tracking-wider my-1">{v.code}</div>
                  <div className="text-[11px]">
                    Valid: {formatValidity(v.validity_minutes)} · {(v.download_kbps / 1024).toFixed(0)} Mbps
                  </div>
                  <div className="text-[11px] font-semibold mt-0.5">Price: ৳{v.price_bdt}</div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={onBackToLanding}
            className="text-left font-display font-bold text-base tracking-tight text-slate-900 dark:text-white whitespace-nowrap"
          >
            Raihan WiFi Zone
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
                onClick={() => setTab(item.id)}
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
            <div className="font-semibold text-slate-900 dark:text-white truncate">{user.business_name}</div>
            <div className="text-slate-500 dark:text-slate-400 truncate mt-0.5">{user.email}</div>
          </div>
          {onSwitchToSuperAdmin && (
            <button
              type="button"
              onClick={() => {
                setSaError('');
                if (user.role === 'admin') setSaGmail(user.email);
                setSaModalOpen(true);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-slate-700 transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Super Admin
            </button>
          )}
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
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative w-64 max-w-full bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display font-bold text-base">Raihan WiFi Zone</span>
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
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap ${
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
      <div className="no-print flex-1 flex flex-col min-w-0">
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
              Operator <span className="mx-1.5">/</span>
              <span className="font-semibold text-slate-900 dark:text-white">{activeTabLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {onSwitchToSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  setSaError('');
                  if (user.role === 'admin') setSaGmail(user.email);
                  setSaModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Super Admin
              </button>
            )}
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label="Toggle theme"
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        {toast && (
          <div className="mx-4 sm:mx-6 mt-4 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
            {toast}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {/* OVERVIEW TAB */}
          {tab === 'overview' && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Online / Total Routers</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {data.kpis.online_routers}
                    <span className="text-xs font-normal text-slate-400 ml-1.5">
                      / {data.kpis.total_routers}
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Pending WiFi Orders</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                    {data.kpis.pending_orders}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Package Sales</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    ৳{data.kpis.package_sales_bdt.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Connected Clients</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {data.kpis.connected_clients}
                  </div>
                </div>
              </div>

              {/* Pending WiFi Orders Quick Queue on Overview */}
              {data.wifi_orders.some((o) => o.status === 'pending') && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-white dark:bg-slate-900 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        Pending WiFi Client Approvals (অপেক্ষমাণ পেমেন্ট)
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Approve here or tap Approve inside Telegram to unlock internet immediately.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab('packages')}
                      className="text-xs font-semibold text-emerald-600 hover:underline"
                    >
                      View All Orders
                    </button>
                  </div>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {data.wifi_orders
                      .filter((o) => o.status === 'pending')
                      .map((ord) => (
                        <div key={ord.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="text-xs space-y-0.5">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {ord.package_name} · ৳{ord.amount_bdt} ({ord.method.toUpperCase()})
                            </div>
                            <div className="font-mono text-slate-500">
                              TrxID: {ord.transaction_id} · Sender: {ord.sender_number} · MAC: {ord.client_mac}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOrderDecision(ord.id, 'approve')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                            >
                              Approve WiFi
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOrderDecision(ord.id, 'reject')}
                              className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900 text-red-600 text-xs font-semibold"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Your OpenWrt Routers
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('routers')}
                      className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      Manage Routers
                    </button>
                  </div>

                  {data.routers.length === 0 ? (
                    <div className="py-8 text-center text-sm text-slate-500">
                      No OpenWrt routers added yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800">
                      {data.routers.map((r) => (
                        <div key={r.id} className="py-3.5 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                              {r.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                              {r.mac_address} · Last seen {formatRelativeTime(r.last_heartbeat_at)}
                            </div>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            {r.status === 'online' ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Online
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                <XCircle className="w-3.5 h-3.5" />
                                Offline
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setPortalRouter(r)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                              Portal
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Active Subscription
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('billing')}
                      className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      Upgrade Plan
                    </button>
                  </div>
                  <div className="space-y-3">
                    <div>
                      <div className="text-lg font-bold text-slate-900 dark:text-white">
                        {data.plan?.name || 'Free Starter'} ({data.plan?.name_bn})
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Valid until{' '}
                        {data.subscription
                          ? new Date(data.subscription.ends_at).toLocaleDateString()
                          : 'N/A'}
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1.5">
                        <span className="text-slate-600 dark:text-slate-400">Monthly Quota</span>
                        <span className="font-mono font-semibold tabular-nums">
                          {data.subscription?.vouchers_used_this_cycle || 0} /{' '}
                          {data.plan?.monthly_voucher_limit || 50}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-600 rounded-full"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                ((data.subscription?.vouchers_used_this_cycle || 0) /
                                  (data.plan?.monthly_voucher_limit || 50)) *
                                  100
                              )
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => setTab('packages')}
                        className="h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition-colors"
                      >
                        WiFi Packages
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('telegram')}
                        className="h-10 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition-colors"
                      >
                        Telegram Bot
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* PACKAGES & ORDERS TAB */}
          {tab === 'packages' && (
            <div className="space-y-6">
              {/* Send Money Receiver Numbers */}
              <form
                onSubmit={handleSavePaymentNumbers}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Your bKash &amp; Nagad Send Money Numbers (কাস্টমার পেমেন্ট নাম্বার)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    These numbers appear inside your router&apos;s Captive Portal when WiFi guests purchase packages.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      bKash Number (বিকাশ)
                    </label>
                    <input
                      type="text"
                      required
                      value={bkashNum}
                      onChange={(e) => setBkashNum(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Nagad Number (নগদ)
                    </label>
                    <input
                      type="text"
                      required
                      value={nagadNum}
                      onChange={(e) => setNagadNum(e.target.value)}
                      placeholder="018XXXXXXXX"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="w-full h-10 rounded-lg bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                    >
                      Save Payment Numbers
                    </button>
                  </div>
                </div>
              </form>

              {/* Customer WiFi Orders Queue */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      WiFi Client Package Orders (ক্লায়েন্ট প্যাকেজ অর্ডার)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Approve or reject from here or directly inside your Telegram Bot message.
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Package</th>
                        <th className="py-3 px-4">Method &amp; Sender</th>
                        <th className="py-3 px-4">TrxID</th>
                        <th className="py-3 px-4">Client MAC</th>
                        <th className="py-3 px-4">Status / Voucher</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {data.wifi_orders.map((ord) => (
                        <tr key={ord.id}>
                          <td className="py-3 px-4 text-xs">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {ord.package_name}
                            </div>
                            <div className="font-mono text-emerald-600">৳{ord.amount_bdt}</div>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <span className="uppercase font-semibold">{ord.method}</span> · {ord.sender_number}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs font-bold">{ord.transaction_id}</td>
                          <td className="py-3 px-4 font-mono text-xs">{ord.client_mac}</td>
                          <td className="py-3 px-4 text-xs">
                            {ord.status === 'approved' && (
                              <div>
                                <span className="font-semibold text-emerald-600">Approved</span>
                                <div className="font-mono text-[11px] text-slate-500">
                                  {ord.voucher_code} · {ord.approved_by}
                                </div>
                              </div>
                            )}
                            {ord.status === 'pending' && (
                              <span className="font-semibold text-amber-600">Pending Approval</span>
                            )}
                            {ord.status === 'rejected' && (
                              <span className="font-semibold text-red-600">Rejected</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {ord.status === 'pending' ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleOrderDecision(ord.id, 'approve')}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOrderDecision(ord.id, 'reject')}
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
                      {data.wifi_orders.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                            No package orders yet. Preview a router&apos;s Captive Portal and submit a test bKash/Nagad order.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Manage Captive Portal WiFi Packages */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Captive Portal WiFi Packages (প্যাকেজ লিস্ট)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Default 1, 3, 7, 15, and 30-day packages shown to WiFi users. Re-run or inspect router portal to see updates.
                  </p>
                </div>

                <form onSubmit={handleAddPackage} className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  <input
                    type="text"
                    required
                    value={pkgNameEn}
                    onChange={(e) => setPkgNameEn(e.target.value)}
                    placeholder="English Name (e.g. 2 Days)"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={pkgNameBn}
                    onChange={(e) => setPkgNameBn(e.target.value)}
                    placeholder="বাংলা নাম (যেমন: ২ দিন)"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    value={pkgDays}
                    onChange={(e) => setPkgDays(Number(e.target.value))}
                    placeholder="Days"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    value={pkgPrice}
                    onChange={(e) => setPkgPrice(Number(e.target.value))}
                    placeholder="Price ৳"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    value={pkgSpeed}
                    onChange={(e) => setPkgSpeed(Number(e.target.value))}
                    placeholder="Mbps"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    value={pkgDevices}
                    onChange={(e) => setPkgDevices(Number(e.target.value))}
                    placeholder="Devices"
                    className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                  />
                  <button
                    type="submit"
                    className="h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Pack
                  </button>
                </form>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 px-3">Package (EN / BN)</th>
                        <th className="py-2.5 px-3">Duration</th>
                        <th className="py-2.5 px-3">Price</th>
                        <th className="py-2.5 px-3">Speed</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {data.wifi_packages.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 px-3 text-xs font-semibold">
                            {p.name_en} · {p.name_bn}
                          </td>
                          <td className="py-2.5 px-3 text-xs">{formatValidity(p.validity_minutes)}</td>
                          <td className="py-2.5 px-3 font-mono text-xs font-bold tabular-nums">৳{p.price_bdt}</td>
                          <td className="py-2.5 px-3 font-mono text-xs">{p.download_mbps} Mbps</td>
                          <td className="py-2.5 px-3 text-xs">
                            <button
                              type="button"
                              onClick={() => handleTogglePackage(p.id, p.is_active)}
                              className={`font-semibold ${
                                p.is_active ? 'text-emerald-600' : 'text-slate-400'
                              }`}
                            >
                              {p.is_active ? 'Active' : 'Hidden'}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeletePackage(p.id)}
                              className="p-1.5 rounded text-slate-400 hover:text-red-600"
                              aria-label="Delete package"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* OPENWRT ROUTERS TAB */}
          {tab === 'routers' && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddRouter}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Register OpenWrt Router
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    নতুন OpenWrt রাউটার যোগ করে এক লাইনের ইন্সটল কমান্ড নিন (16MB+ RAM সাপোর্টেড)।
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Router Name
                    </label>
                    <input
                      type="text"
                      required
                      value={routerName}
                      onChange={(e) => setRouterName(e.target.value)}
                      placeholder="e.g. Shop Ground Floor"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Portal Brand Title
                    </label>
                    <input
                      type="text"
                      required
                      value={hotspotTitle}
                      onChange={(e) => setHotspotTitle(e.target.value)}
                      placeholder="Raihan WiFi Zone"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Router Model
                    </label>
                    <select
                      value={routerModelId}
                      onChange={(e) => setRouterModelId(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    >
                      {supportedModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.brand} {m.model_name} ({m.min_ram_mb}MB)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Physical MAC Address
                    </label>
                    <input
                      type="text"
                      required
                      value={macAddress}
                      onChange={(e) => setMacAddress(e.target.value)}
                      placeholder="B0:95:75:AA:11:22"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      LAN IP
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={lanIp}
                        onChange={(e) => setLanIp(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                      />
                      <button
                        type="submit"
                        className="px-4 h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              </form>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white">
                    1. MAC দিলে কী হয়?
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    রাউটারের ফিজিক্যাল MAC অ্যাড্রেস দিলে সিস্টেম ওই রাউটারের জন্য ইউনিক <code className="font-mono text-emerald-600 dark:text-emerald-400">device_token</code> ও আলাদা পোর্টাল URL তৈরি করে।
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white">
                    2. রাউটারে URL কীভাবে আসে?
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    OpenWrt SSH-এ কমান্ড চালালে <code className="font-mono">/www/cgi-bin/raihan-portal</code> তৈরি হয় এবং <code className="font-mono">uhttpd</code> যেকোনো ক্যাপটিভ পোর্টাল রিকোয়েস্ট লোকাল URL-এ পাঠায়।
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="font-bold text-slate-900 dark:text-white">
                    3. ওয়াইফাই ক্লিক করলেই পোর্টাল
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    কাস্টমার WiFi কানেক্ট করলেই প্রথমে <strong>ভাউচার কোড</strong> ঘর ও নিচেই <strong>প্যাকেজ/বিকাশ-নগদ</strong> পেজ পায়; Telegram Approve-এ ফায়ারওয়াল MAC আনলক হয়।
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                {data.routers.map((router) => {
                  const wgetCmd = `wget -qO- --no-check-certificate ${data.base_url}/install/${router.device_token}.sh | sh`;
                  const curlCmd = `curl -fsSLk ${data.base_url}/install/${router.device_token}.sh | sh`;
                  const activeCmd = cmdFlavor === 'wget' ? wgetCmd : curlCmd;
                  const localPortalUrl = `http://${router.lan_ip || '192.168.1.1'}/cgi-bin/raihan-portal`;
                  const cloudPortalUrl = `${data.base_url}/portal/${router.device_token}`;

                  return (
                    <div
                      key={router.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-3">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">
                              {router.name}
                            </h3>
                            {router.status === 'online' ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Online
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
                                <XCircle className="w-3.5 h-3.5" />
                                Offline
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
                            MAC: {router.mac_address} · {router.firmware_info} · {router.ram_total_mb}MB RAM · Last heartbeat:{' '}
                            {formatRelativeTime(router.last_heartbeat_at)}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSimulateHeartbeat(router.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Activity className="w-3.5 h-3.5 text-emerald-600" />
                            Test Heartbeat
                          </button>
                          <button
                            type="button"
                            onClick={() => setPortalRouter(router)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Smartphone className="w-3.5 h-3.5" />
                            Preview Portal
                          </button>
                          <button
                            type="button"
                            onClick={() => handleInspectScript(router)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          >
                            <Code2 className="w-3.5 h-3.5" />
                            Inspect .sh
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRouter(router.id)}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                            aria-label="Delete router"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-slate-500">Router Local Portal URL (LAN)</div>
                            <div className="font-mono text-slate-900 dark:text-slate-100 truncate">{localPortalUrl}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText(`local_${router.id}`, localPortalUrl)}
                            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-white dark:hover:bg-slate-800 shrink-0"
                          >
                            {copiedId === `local_${router.id}` ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-slate-500">Cloud Portal URL (Token: {router.device_token})</div>
                            <div className="font-mono text-emerald-700 dark:text-emerald-400 truncate">{cloudPortalUrl}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText(`cloud_${router.id}`, cloudPortalUrl)}
                            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-white dark:hover:bg-slate-800 shrink-0"
                          >
                            {copiedId === `cloud_${router.id}` ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      </div>

                      <div className="rounded-lg bg-slate-950 text-slate-100 p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-slate-400">
                            Paste in OpenWrt SSH terminal (Super-lightweight installer &lt;18 KB, zero errors):
                          </span>
                          <div className="flex items-center gap-1 bg-slate-900 rounded p-0.5">
                            <button
                              type="button"
                              onClick={() => setCmdFlavor('wget')}
                              className={`px-2 py-0.5 text-[11px] font-mono rounded ${
                                cmdFlavor === 'wget' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                              }`}
                            >
                              wget (Default)
                            </button>
                            <button
                              type="button"
                              onClick={() => setCmdFlavor('curl')}
                              className={`px-2 py-0.5 text-[11px] font-mono rounded ${
                                cmdFlavor === 'curl' ? 'bg-emerald-600 text-white' : 'text-slate-400'
                              }`}
                            >
                              curl
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-3">
                          <code className="font-mono text-xs text-emerald-300 overflow-x-auto whitespace-nowrap">
                            {activeCmd}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyText(router.id, activeCmd)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white shrink-0 transition-colors"
                          >
                            {copiedId === router.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* VOUCHERS & PRINT TAB */}
          {tab === 'vouchers' && (
            <div className="space-y-6">
              <form
                onSubmit={handleGenerateVouchers}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Generate Single or Bulk WiFi Vouchers
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    নতুন ভাউচার তৈরি করুন — স্পিড লিমিট ও মেয়াদ সহ।
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Quantity
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={vCount}
                      onChange={(e) => setVCount(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Prefix
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={vPrefix}
                      onChange={(e) => setVPrefix(e.target.value.toUpperCase())}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-2 lg:col-span-1">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Validity
                    </label>
                    <select
                      value={vValidityMin}
                      onChange={(e) => setVValidityMin(Number(e.target.value))}
                      className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    >
                      <option value={1440}>1 Day (24h)</option>
                      <option value={4320}>3 Days</option>
                      <option value={10080}>7 Days</option>
                      <option value={21600}>15 Days</option>
                      <option value={43200}>30 Days</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Down (Mbps)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={vDlMbps}
                      onChange={(e) => setVDlMbps(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Up (Mbps)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={vUlMbps}
                      onChange={(e) => setVUlMbps(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Devices
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={vMaxDev}
                      onChange={(e) => setVMaxDev(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Price (৳)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={vPriceBdt}
                      onChange={(e) => setVPriceBdt(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="w-full h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      Generate
                    </button>
                  </div>
                </div>
              </form>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
                      {(['all', 'unused', 'active', 'expired'] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          onClick={() => setVoucherFilter(status)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors ${
                            voucherFilter === status
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {status}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={voucherSearch}
                        onChange={(e) => setVoucherSearch(e.target.value)}
                        placeholder="Search code..."
                        className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setPrintMode('thermal');
                          setTimeout(() => window.print(), 100);
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        58mm Thermal
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPrintMode('a4');
                          setTimeout(() => window.print(), 100);
                        }}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Print A4
                      </button>
                      <button
                        type="button"
                        onClick={exportVouchersCsv}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        CSV
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={autoDeleteExpired}
                        onChange={(e) => handleToggleAutoDelete(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                      />
                      <span>Auto-Delete Expired Vouchers (মেয়াদ শেষ হলে অটোমেটিক ডিলিট)</span>
                    </label>

                    <button
                      type="button"
                      disabled={purgingExpired}
                      onClick={handlePurgeExpiredNow}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Expired Now ({data.vouchers.filter((v) => v.status === 'expired').length})
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Voucher Code</th>
                        <th className="py-3 px-4">Validity</th>
                        <th className="py-3 px-4">Speed (DL/UL)</th>
                        <th className="py-3 px-4">Devices</th>
                        <th className="py-3 px-4">Price</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {filteredVouchers.map((v) => (
                        <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">
                            <div className="flex items-center gap-2">
                              <span>{v.code}</span>
                              <button
                                type="button"
                                onClick={() => copyText(`v_${v.id}`, v.code)}
                                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                title="Copy code"
                              >
                                {copiedId === `v_${v.id}` ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs">{formatValidity(v.validity_minutes)}</td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums">
                            {(v.download_kbps / 1024).toFixed(0)} / {(v.upload_kbps / 1024).toFixed(0)} Mbps
                          </td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums">{v.max_devices}</td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums">৳{v.price_bdt}</td>
                          <td className="py-3 px-4 text-xs font-semibold capitalize">
                            {v.status === 'active' && (
                              <span className="text-emerald-600 dark:text-emerald-400">Active</span>
                            )}
                            {v.status === 'unused' && (
                              <span className="text-slate-700 dark:text-slate-300">Unused</span>
                            )}
                            {v.status === 'expired' && (
                              <span className="text-red-600 dark:text-red-400">Expired</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteVoucher(v.id)}
                              className="p-1.5 rounded text-slate-400 hover:text-red-600"
                              aria-label="Delete voucher"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* LIVE CLIENTS TAB */}
          {tab === 'sessions' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="p-5 border-b border-slate-200 dark:border-slate-800">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Active Hotspot Client Sessions
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Real-time WiFi devices authenticated across your OpenWrt routers.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Client MAC</th>
                      <th className="py-3 px-4">Client IP</th>
                      <th className="py-3 px-4">Router</th>
                      <th className="py-3 px-4">Voucher</th>
                      <th className="py-3 px-4">Expires</th>
                      <th className="py-3 px-4 text-right">Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                    {data.sessions.map((s) => {
                      const router = data.routers.find((r) => r.id === s.router_id);
                      const voucher = data.vouchers.find((v) => v.id === s.voucher_id);
                      return (
                        <tr key={s.id}>
                          <td className="py-3 px-4 font-mono text-xs font-semibold">{s.client_mac}</td>
                          <td className="py-3 px-4 font-mono text-xs">{s.client_ip}</td>
                          <td className="py-3 px-4 text-xs">{router?.name || 'Router'}</td>
                          <td className="py-3 px-4 font-mono text-xs font-semibold">
                            {voucher?.code || 'N/A'}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs">
                            {new Date(s.expires_at).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleDisconnectSession(s.id)}
                              className="px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                            >
                              Kick User
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {data.sessions.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                          No active hotspot sessions right now.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* BILLING (BKASH / NAGAD) TAB */}
          {tab === 'billing' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Upgrade SaaS Plan via bKash or Nagad
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    প্ল্যান আপগ্রেড করতে Send Money করুন এবং ট্রানজেকশন আইডি (TrxID) সাবমিট করুন।
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-pink-600 dark:text-pink-400">bKash Merchant</span>
                    <span className="font-mono font-bold">01711-000999</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-semibold text-orange-600 dark:text-orange-400">Nagad Personal</span>
                    <span className="font-mono font-bold">01811-000999</span>
                  </div>
                </div>

                <form onSubmit={handleSubmitPayment} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Select Plan
                    </label>
                    <select
                      value={payPlanId}
                      onChange={(e) => setPayPlanId(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                    >
                      {data.plans
                        .filter((p) => !p.is_free)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} — ৳{p.price_bdt} ({p.max_routers} Routers, {p.monthly_voucher_limit} Vouchers)
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Payment Method
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPayMethod('bkash')}
                        className={`h-10 rounded-lg border text-xs font-semibold transition-colors ${
                          payMethod === 'bkash'
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        bKash (বিকাশ)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayMethod('nagad')}
                        className={`h-10 rounded-lg border text-xs font-semibold transition-colors ${
                          payMethod === 'nagad'
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        Nagad (নগদ)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Sender Mobile Number
                    </label>
                    <input
                      type="text"
                      required
                      value={senderNumber}
                      onChange={(e) => setSenderNumber(e.target.value)}
                      placeholder="017XXXXXXXX"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Transaction ID (TrxID)
                    </label>
                    <input
                      type="text"
                      required
                      value={trxId}
                      onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                      placeholder="e.g. BKH8M992LP"
                      className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm uppercase"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full h-11 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
                  >
                    Submit TrxID for Verification
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="p-5 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Plan Payment History
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Method / Sender</th>
                        <th className="py-3 px-4">TrxID</th>
                        <th className="py-3 px-4">Amount</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {data.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 px-4 text-xs">
                            <span className="font-semibold uppercase">{p.method}</span> · {p.sender_number}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs font-semibold">{p.transaction_id}</td>
                          <td className="py-3 px-4 font-mono text-xs tabular-nums">৳{p.amount_bdt}</td>
                          <td className="py-3 px-4 text-xs font-semibold capitalize">
                            {p.status === 'approved' && (
                              <span className="text-emerald-600 dark:text-emerald-400">Approved</span>
                            )}
                            {p.status === 'pending' && (
                              <span className="text-amber-600 dark:text-amber-400">Pending</span>
                            )}
                            {p.status === 'rejected' && (
                              <span className="text-red-600 dark:text-red-400">Rejected</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500">
                            {new Date(p.created_at).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TELEGRAM ALERTS TAB */}
          {tab === 'telegram' && (
            <div className="max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Telegram Bot &amp; Instant 1-Tap WiFi Approval Setup
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Create a bot via @BotFather, paste your Bot Token and Chat ID. Whenever a WiFi user pays via bKash/Nagad on your router, you get Approve/Reject buttons directly in Telegram!
                </p>
              </div>

              <form onSubmit={handleSaveTelegram} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Telegram Bot Token
                  </label>
                  <input
                    type="text"
                    value={botToken}
                    onChange={(e) => setBotToken(e.target.value)}
                    placeholder="1234567890:AAHxxxxxxxxxxxxxxxxxxxxxxxx"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Telegram Chat ID
                  </label>
                  <input
                    type="text"
                    value={chatId}
                    onChange={(e) => setChatId(e.target.value)}
                    placeholder="e.g. 987654321 or -1001234567890"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm"
                  />
                </div>

                <div className="pt-2 space-y-2.5 text-sm">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tgActive}
                      onChange={(e) => setTgActive(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                    />
                    <span>Enable Telegram Alerts &amp; Remote Approvals</span>
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifyOffline}
                      onChange={(e) => setNotifyOffline(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                    />
                    <span>Notify when router goes offline (&gt; 3 minutes without heartbeat)</span>
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifyVoucher}
                      onChange={(e) => setNotifyVoucher(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                    />
                    <span>Notify when a voucher code is activated</span>
                  </label>
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifyExpiry}
                      onChange={(e) => setNotifyExpiry(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                    />
                    <span>Notify before subscription expiry</span>
                  </label>
                </div>

                {tgResult && (
                  <div
                    className={`rounded-lg border px-4 py-3 text-xs ${
                      tgResult.ok
                        ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                        : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200'
                    }`}
                  >
                    {tgResult.msg}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="submit"
                    className="px-5 h-10 rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-xs font-semibold transition-colors"
                  >
                    Save Configuration
                  </button>
                  <button
                    type="button"
                    disabled={tgTesting}
                    onClick={handleTestTelegram}
                    className="inline-flex items-center gap-1.5 px-5 h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {tgTesting ? 'Sending...' : 'Send Test Alert'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* OPENWRT & LARAVEL CODE ARTIFACTS TAB */}
          {tab === 'code' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Laravel 11 (PHP 8.2+) &amp; MySQL Reference Bundle
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Inspect and copy the complete Laravel 11 migrations, Eloquent models, API controllers, and scheduler tasks.
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {laravelFiles.map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => setSelectedArtifactId(file.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        selectedArtifact?.id === file.id
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {file.category}: {file.path.split('/').pop()}
                    </button>
                  ))}
                </div>

                {selectedArtifact && (
                  <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-semibold truncate">{selectedArtifact.path}</div>
                        <div className="text-[11px] text-slate-500">{selectedArtifact.summary}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(selectedArtifact.id, selectedArtifact.code)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy Code
                      </button>
                    </div>
                    <pre className="p-4 bg-slate-950 text-slate-200 font-mono text-xs overflow-x-auto max-h-[520px]">
                      {selectedArtifact.code}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {portalRouter && (
        <CaptivePortalModal
          isOpen={true}
          deviceToken={portalRouter.device_token}
          routerName={portalRouter.name}
          onClose={() => setPortalRouter(null)}
        />
      )}

      {scriptPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <span className="font-mono text-xs font-semibold truncate">{scriptPreview.title}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText('modal_sh', scriptPreview.content)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy Script
                </button>
                <button
                  type="button"
                  onClick={() => setScriptPreview(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <pre className="p-4 bg-slate-950 text-emerald-200 font-mono text-xs overflow-auto flex-1">
              {scriptPreview.content}
            </pre>
          </div>
        </div>
      )}

      {saModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sa-switch-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <h2 id="sa-switch-title" className="text-sm font-bold text-slate-900 dark:text-white">
                  Super Admin Verification
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSaModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSwitchSuperAdminSubmit} className="p-5 space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Enter your authorized Super Admin Username and Gmail address. Only allowlisted Super Admin Gmail accounts can open the Super Admin Console.
              </p>

              {saError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  {saError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Super Admin Username
                </label>
                <input
                  type="text"
                  required
                  value={saUsername}
                  onChange={(e) => setSaUsername(e.target.value)}
                  placeholder="Enter Super Admin username"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Super Admin Gmail Address
                </label>
                <input
                  type="email"
                  required
                  value={saGmail}
                  onChange={(e) => setSaGmail(e.target.value)}
                  placeholder="example@gmail.com"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSaModalOpen(false)}
                  className="h-10 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saLoading}
                  className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-60"
                >
                  {saLoading ? 'Verifying...' : 'Verify & Open Super Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
