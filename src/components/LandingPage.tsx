import { useMemo, useState } from 'react';
import {
  Wifi,
  Search,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  ArrowRight,
  Sun,
  Moon,
  Terminal,
  Smartphone,
} from 'lucide-react';
import type { AuthUser, Plan, RouterModel, WifiPackage } from '../types';
import { CaptivePortalModal } from './CaptivePortalModal';
import heroWifiImg from '../assets/images/hero_wifi_hotspot_1796805475160.jpg';
import cafeHotspotImg from '../assets/images/operator_cafe_hotspot_1796805476295.jpg';
import routerHardwareImg from '../assets/images/router_openwrt_hardware_1796805476569.jpg';

interface LandingPageProps {
  plans: Plan[];
  routerModels: RouterModel[];
  defaultPackages: WifiPackage[];
  user: AuthUser | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onEnterConsole: () => void;
}

export function LandingPage({
  plans,
  routerModels,
  defaultPackages,
  user,
  darkMode,
  onToggleDarkMode,
  onOpenAuth,
  onEnterConsole,
}: LandingPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('All');
  const [heroImgError, setHeroImgError] = useState(false);
  const [cafeImgError, setCafeImgError] = useState(false);
  const [routerImgError, setRouterImgError] = useState(false);
  const [portalPreviewOpen, setPortalPreviewOpen] = useState(false);

  const brands = useMemo(() => {
    const unique = Array.from(new Set(routerModels.map((m) => m.brand)));
    return ['All', ...unique];
  }, [routerModels]);

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return routerModels.filter((m) => {
      const matchesBrand = selectedBrand === 'All' || m.brand === selectedBrand;
      const matchesQuery =
        !q ||
        m.brand.toLowerCase().includes(q) ||
        m.model_name.toLowerCase().includes(q) ||
        m.hardware_version.toLowerCase().includes(q) ||
        m.architecture.toLowerCase().includes(q);
      return matchesBrand && matchesQuery;
    });
  }, [routerModels, searchQuery, selectedBrand]);

  const fallbackPackages: WifiPackage[] =
    defaultPackages.length > 0
      ? defaultPackages
      : [
          { id: '1', user_id: '', name_en: '1 Day Pass', name_bn: '১ দিন আনলিমিটেড', validity_minutes: 1440, price_bdt: 10, download_mbps: 10, upload_mbps: 5, max_devices: 1, is_active: true },
          { id: '2', user_id: '', name_en: '3 Days Pass', name_bn: '৩ দিন সুপার স্পিড', validity_minutes: 4320, price_bdt: 20, download_mbps: 10, upload_mbps: 5, max_devices: 1, is_active: true },
          { id: '3', user_id: '', name_en: '7 Days Weekly', name_bn: '৭ দিন সাপ্তাহিক', validity_minutes: 10080, price_bdt: 50, download_mbps: 12, upload_mbps: 6, max_devices: 1, is_active: true },
          { id: '4', user_id: '', name_en: '15 Days Half-Month', name_bn: '১৫ দিন পনেরো দিনের', validity_minutes: 21600, price_bdt: 80, download_mbps: 15, upload_mbps: 8, max_devices: 2, is_active: true },
          { id: '5', user_id: '', name_en: '30 Days Monthly', name_bn: '৩০ দিন মাসিক প্যাক', validity_minutes: 43200, price_bdt: 100, download_mbps: 20, upload_mbps: 10, max_devices: 2, is_active: true },
        ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            Raihan WiFi Zone
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#wifi-packages"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              WiFi Packages
            </a>
            <a
              href="#setup-guide"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Setup Guide
            </a>
            <a
              href="#router-checker"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Router Checker
            </a>
            <a
              href="#pricing"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Operator Plans
            </a>
          </nav>

          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={onEnterConsole}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Open Console
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Operator Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-3">
                রায়হান ওয়াইফাই জোন · Cloud OpenWrt Hotspot SaaS
              </div>
              <h1
                className="font-display font-bold tracking-tight text-slate-900 dark:text-white text-balance leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)' }}
              >
                Cloud WiFi Hotspot &amp; Instant bKash/Telegram Approvals.
              </h1>
              <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                When guests tap your OpenWrt WiFi signal, they can buy 1, 3, 7, 15, or 30-day packages via bKash or Nagad Send Money—and you approve or reject internet access in one tap directly from Telegram.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => (user ? onEnterConsole() : onOpenAuth('register'))}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  {user ? 'Go to Dashboard' : 'Start Free Hotspot'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPortalPreviewOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <Smartphone className="w-4 h-4 text-emerald-600" />
                  Try WiFi User Portal
                </button>
                <button
                  type="button"
                  onClick={onToggleDarkMode}
                  aria-label="Toggle dark mode"
                  className="inline-flex items-center justify-center w-11 h-11 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
                {!heroImgError ? (
                  <img
                    src={heroWifiImg}
                    alt="OpenWrt dual-band wireless router running Raihan WiFi Zone cloud hotspot"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full min-h-[320px] flex flex-col items-center justify-center p-8 bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-900 dark:to-slate-800">
                    <Wifi className="w-12 h-12 text-emerald-600 mb-3" />
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      OpenWrt Cloud Hotspot Hardware
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4-Column Quantitative Proof Row */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                &lt; 10 KB
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Super-lightweight captive portal HTML
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                16 MB+
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Minimum RAM across OpenWrt 19–24
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                1-Tap
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Telegram Approve / Reject from anywhere
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="font-mono text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                ৳10–৳100
              </div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Ready-made 1 to 30 day WiFi packages
              </div>
            </div>
          </div>
        </section>

        {/* WiFi End-User Package Showcase (Bilingual Bangla + English) */}
        <section
          id="wifi-packages"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                  ওয়াইফাই ইউজার প্যাকেজ সমূহ · Instant WiFi Packages
                </h2>
                <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
                  রাউটারের সিগন্যালে ক্লিক করলেই ইউজাররা এই প্যাকেজগুলো দেখতে পাবে এবং বিকাশ/নগদে সেন্ড মানি করে সাথে সাথেই ইন্টারনেট চালু করতে পারবে।
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPortalPreviewOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Smartphone className="w-4 h-4" />
                Open Live WiFi Portal
              </button>
            </div>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {fallbackPackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-5 flex flex-col justify-between hover:border-emerald-500 transition-colors"
                >
                  <div>
                    <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {pkg.name_en}
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                      {pkg.name_bn}
                    </h3>
                    <div className="mt-4 font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                      ৳{pkg.price_bdt}
                    </div>
                    <div className="mt-2 text-xs text-slate-600 dark:text-slate-400 font-mono">
                      {pkg.download_mbps} Mbps · {pkg.max_devices} Device{pkg.max_devices > 1 ? 's' : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPortalPreviewOpen(true)}
                    className="mt-5 w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-emerald-600 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors"
                  >
                    Buy via bKash / Nagad
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3-Step Setup Guide + Local Proof */}
        <section
          id="setup-guide"
          className="border-t border-slate-200 dark:border-slate-800 py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6 space-y-6">
                <div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                    From Stock OpenWrt to Telegram-Approved WiFi Sales
                  </h2>
                  <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-300">
                    সহজ ৩ ধাপে সেটআপ — কম RAM এর রাউটারেও কোনো এরর ছাড়াই সুপার লাইটওয়েটভাবে চলে।
                  </p>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800 border-y border-slate-200 dark:border-slate-800">
                  <div className="py-5">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      01. Install Ultra-Lightweight Agent on OpenWrt
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Paste the one-line command over SSH. Zero heavy dependencies—fits in &lt;18 KB flash and uses &lt;1 MB RAM.
                    </p>
                    <div className="mt-3 rounded-lg bg-slate-900 text-slate-100 px-3.5 py-2.5 font-mono text-xs overflow-x-auto flex items-center gap-2">
                      <Terminal className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span className="whitespace-nowrap">
                        wget -qO- https://raihanwifi.com/install/rwz_token.sh | sh
                      </span>
                    </div>
                  </div>
                  <div className="py-5">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      02. Guests Select a Package &amp; Send bKash/Nagad TrxID
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      When anyone connects to your WiFi signal, they pick 1, 3, 7, 15, or 30 days, send money to your number, and submit their TrxID.
                    </p>
                  </div>
                  <div className="py-5">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      03. Tap Approve or Reject Directly Inside Telegram
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      Receive instant Telegram alerts with Approve &amp; Reject buttons. Tapping Approve activates their internet immediately from anywhere.
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex flex-col">
                  <div className="flex-1 min-h-[260px]">
                    {!cafeImgError ? (
                      <img
                        src={cafeHotspotImg}
                        alt="Students and cafe guests browsing on cloud-managed OpenWrt hotspot"
                        referrerPolicy="no-referrer"
                        onError={() => setCafeImgError(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full min-h-[260px] flex items-center justify-center bg-slate-200 dark:bg-slate-800">
                        <Wifi className="w-10 h-10 text-emerald-600" />
                      </div>
                    )}
                  </div>
                  <div className="p-5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Built for Cafes, Hostels &amp; Neighborhood ISPs
                    </div>
                    <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                      Accept bKash &amp; Nagad automatically with instant Telegram verification—no physical voucher cards needed unless you want them.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Router Compatibility Checker */}
        <section
          id="router-checker"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-4 space-y-5">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                  OpenWrt Router Compatibility Checker
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  Search your router model before flashing OpenWrt firmware.
                </p>
              </div>

              <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  16MB+ RAM &amp; 8MB+ Flash Rule
                </div>
                <p className="text-xs text-amber-800 dark:text-amber-200/90 leading-relaxed">
                  Avoid legacy 4MB-flash routers (e.g. WR841N v8–v12). Flashing the wrong hardware version can brick your device—always verify the sticker underneath your router.
                </p>
              </div>

              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                {!routerImgError ? (
                  <img
                    src={routerHardwareImg}
                    alt="Quad-antenna wireless router compatible with OpenWrt"
                    referrerPolicy="no-referrer"
                    onError={() => setRouterImgError(true)}
                    className="w-full aspect-[4/3] object-cover"
                  />
                ) : (
                  <div className="aspect-[4/3] flex items-center justify-center bg-slate-100 dark:bg-slate-800">
                    <Wifi className="w-10 h-10 text-slate-400" />
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-8 space-y-4">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search brand, model, version (e.g. Archer C6, Xiaomi 4A, v13)..."
                  className="w-full h-11 pl-10 pr-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {brands.map((brand) => (
                  <button
                    key={brand}
                    type="button"
                    onClick={() => setSelectedBrand(brand)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      selectedBrand === brand
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {brand}
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Router Model</th>
                        <th className="py-3 px-4">RAM / Flash</th>
                        <th className="py-3 px-4">OpenWrt</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Firmware</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                      {filteredModels.map((m) => (
                        <tr
                          key={m.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {m.brand} {m.model_name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              Rev: {m.hardware_version} · {m.architecture}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                            {m.min_ram_mb} MB / {m.flash_mb} MB
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300">
                            {m.openwrt_version}
                          </td>
                          <td className="py-3.5 px-4">
                            {m.is_supported ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Supported
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400 whitespace-nowrap">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Unsupported
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <a
                              href={m.openwrt_firmware_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                            >
                              Firmware
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Operator SaaS Pricing Cards */}
        <section id="pricing" className="border-t border-slate-200 dark:border-slate-800 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                Operator SaaS Plans · অপারেটর সাবস্ক্রিপশন প্ল্যান
              </h2>
              <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-300">
                ফ্রি প্ল্যান দিয়ে শুরু করুন। পরবর্তীতে বিকাশ বা নগদের মাধ্যমে ট্রানজেকশন আইডি (TrxID) দিয়ে আপগ্রেড করুন।
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
              {plans.map((plan) => {
                const isGrowth = plan.slug === 'growth-hotspot';
                return (
                  <div
                    key={plan.id}
                    className={`rounded-xl border p-6 flex flex-col justify-between bg-white dark:bg-slate-900 ${
                      isGrowth
                        ? 'border-emerald-600 dark:border-emerald-500'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {plan.audience}
                      </div>
                      <h3 className="mt-1.5 font-display text-xl font-bold text-slate-900 dark:text-white">
                        {plan.name} · {plan.name_bn}
                      </h3>

                      <div className="mt-4 flex items-baseline gap-1.5">
                        <span className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
                          ৳{plan.price_bdt.toLocaleString()}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          / {plan.duration_days} days
                        </span>
                      </div>

                      <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-3 text-xs">
                        <div>
                          <div className="text-slate-500 dark:text-slate-400">Routers</div>
                          <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                            Up to {plan.max_routers}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500 dark:text-slate-400">Monthly Quota</div>
                          <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-0.5">
                            {plan.monthly_voucher_limit.toLocaleString()} Vouchers
                          </div>
                        </div>
                      </div>

                      <ul className="mt-5 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                        {plan.features.map((feat) => (
                          <li key={feat} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => (user ? onEnterConsole() : onOpenAuth('register'))}
                      className={`mt-7 w-full h-11 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                        isGrowth
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white'
                      }`}
                    >
                      {plan.is_free ? 'Start Free Plan' : `Choose ${plan.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div>
            Raihan WiFi Zone (রায়হান ওয়াইফাই জোন) · Multi-Tenant Cloud OpenWrt Hotspot Platform
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={onToggleDarkMode}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {darkMode ? 'Light Theme' : 'Dark Theme'}
            </button>
            <button
              type="button"
              onClick={() => (user ? onEnterConsole() : onOpenAuth('login'))}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              {user ? 'Open Console' : 'Operator & Admin Login'}
            </button>
          </div>
        </div>
      </footer>

      <CaptivePortalModal
        isOpen={portalPreviewOpen}
        deviceToken="rwz_demo_uttara_c6_8812a"
        routerName="Uttara Cafe Main Router"
        onClose={() => setPortalPreviewOpen(false)}
      />
    </div>
  );
}
