import { X, ExternalLink, Smartphone } from 'lucide-react';

interface CaptivePortalModalProps {
  isOpen: boolean;
  deviceToken: string;
  routerName: string;
  onClose: () => void;
}

export function CaptivePortalModal({
  isOpen,
  deviceToken,
  routerName,
  onClose,
}: CaptivePortalModalProps) {
  if (!isOpen) return null;

  const portalUrl = `/portal/${encodeURIComponent(deviceToken)}?mac=AA:BB:CC:44:55:66&ip=192.168.10.140`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="OpenWrt Captive Portal Preview"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <Smartphone className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              Router Portal · {routerName}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={portalUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Open Tab
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Close portal preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Super-lightweight (&lt; 10 KB) router captive portal. Buy a package with bKash/Nagad (triggers instant Telegram Approve/Reject) or test voucher{' '}
          <span className="font-mono font-semibold text-slate-900 dark:text-white">WIFI30D1</span>.
        </div>

        <div className="bg-slate-100 dark:bg-slate-950 p-3">
          <iframe
            title="Captive Portal Preview"
            src={portalUrl}
            className="w-full h-[580px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
          />
        </div>
      </div>
    </div>
  );
}
