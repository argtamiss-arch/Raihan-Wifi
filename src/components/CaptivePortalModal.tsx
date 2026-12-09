import { useEffect, useState } from 'react';
import { X, ExternalLink, Smartphone } from 'lucide-react';

interface CaptivePortalModalProps {
  isOpen: boolean;
  deviceToken: string;
  routerName: string;
  onClose: () => void;
}

const STATIC_PORTAL_PREVIEW_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<style>
*{box-sizing:border-box;margin:0;padding:0;font-family:system-ui,-apple-system,sans-serif}
body{background:#f1f5f9;color:#0f172a;padding:14px}
.card{max-width:400px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:16px}
.hdr{text-align:center;padding-bottom:12px;border-bottom:1px solid #e2e8f0}
.hdr h1{font-size:17px;font-weight:700;color:#065f46}
.hdr p{font-size:12px;color:#64748b;margin-top:3px}
.tabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#f1f5f9;padding:4px;border-radius:10px;margin:12px 0}
.tab{border:0;background:transparent;padding:8px;border-radius:8px;font-size:12px;font-weight:600;color:#475569;cursor:pointer}
.tab.active{background:#fff;color:#0f172a;box-shadow:0 1px 2px rgba(0,0,0,.08)}
.pkgs{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.pkg{border:1px solid #cbd5e1;border-radius:10px;padding:10px;text-align:left;background:#f8fafc;cursor:pointer}
.pkg.sel{border-color:#059669;background:#ecfdf5}
.pkg .bn{font-size:12px;font-weight:700;color:#0f172a}
.pkg .en{font-size:11px;color:#64748b}
.pkg .pr{font-size:15px;font-weight:800;color:#059669;margin-top:4px}
.box{margin-top:12px;padding:10px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;font-size:12px}
label{display:block;font-size:11px;font-weight:600;margin:10px 0 4px;color:#334155}
input,select{width:100%;height:36px;padding:0 10px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px}
.btn{width:100%;margin-top:12px;height:40px;border:0;border-radius:9px;background:#059669;color:#fff;font-size:13px;font-weight:700;cursor:pointer}
.msg{margin-top:10px;padding:9px;border-radius:8px;font-size:12px;display:none;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0}
</style>
</head>
<body>
<div class="card">
  <div class="hdr">
    <h1>Raihan WiFi Zone · রায়হান ওয়াইফাই জোন</h1>
    <p>Super-Lightweight Router Portal (&lt; 15 KB)</p>
  </div>
  <div class="tabs">
    <button class="tab active" onclick="showTab('buy',this)">প্যাকেজ কিনুন / Buy</button>
    <button class="tab" onclick="showTab('vch',this)">ভাউচার / Voucher</button>
  </div>
  <div id="buy">
    <div class="pkgs">
      <button class="pkg sel" onclick="pick(this,'১ দিন · 10 Mbps',10)"><div class="bn">১ দিন আনলিমিটেড</div><div class="en">1 Day · 10 Mbps</div><div class="pr">৳10</div></button>
      <button class="pkg" onclick="pick(this,'৩ দিন · 10 Mbps',20)"><div class="bn">৩ দিন সুপার স্পিড</div><div class="en">3 Days · 10 Mbps</div><div class="pr">৳20</div></button>
      <button class="pkg" onclick="pick(this,'৭ দিন · 12 Mbps',50)"><div class="bn">৭ দিন সাপ্তাহিক</div><div class="en">7 Days · 12 Mbps</div><div class="pr">৳50</div></button>
      <button class="pkg" onclick="pick(this,'১৫ দিন · 15 Mbps',80)"><div class="bn">১৫ দিন প্যাক</div><div class="en">15 Days · 15 Mbps</div><div class="pr">৳80</div></button>
      <button class="pkg" style="grid-column:span 2" onclick="pick(this,'৩০ দিন · 20 Mbps',100)"><div class="bn">৩০ দিন মাসিক আনলিমিটেড (2 Devices)</div><div class="en">30 Days · 20 Mbps</div><div class="pr">৳100</div></button>
    </div>
    <div class="box">Send Money (<strong id="amt">৳10</strong>): bKash <b>01711-223344</b> · Nagad <b>01811-223344</b></div>
    <label>Method / পেমেন্ট মাধ্যম</label>
    <select><option>bKash Send Money</option><option>Nagad Send Money</option></select>
    <label>আপনার মোবাইল নম্বর / Sender Number</label>
    <input id="num" placeholder="017XXXXXXXX"/>
    <label>Transaction ID (TrxID)</label>
    <input id="trx" placeholder="e.g. BKH8A92C1"/>
    <button class="btn" onclick="submitDemo()">Submit &amp; Request Telegram Approval</button>
    <div id="msg" class="msg"></div>
  </div>
  <div id="vch" style="display:none">
    <label>ভাউচার কোড লিখুন / Enter Voucher Code</label>
    <input id="code" placeholder="WIFI30D1" value="WIFI30D1"/>
    <button class="btn" onclick="activateVoucher()">Connect Internet</button>
    <div id="vmsg" class="msg"></div>
  </div>
</div>
<script>
function showTab(id,el){
  document.getElementById('buy').style.display=id==='buy'?'block':'none';
  document.getElementById('vch').style.display=id==='vch'?'block':'none';
  document.querySelectorAll('.tab').forEach(function(t){t.classList.remove('active')});
  el.classList.add('active');
}
function pick(el,label,price){
  document.querySelectorAll('.pkg').forEach(function(p){p.classList.remove('sel')});
  el.classList.add('sel');
  document.getElementById('amt').textContent='৳'+price+' ('+label+')';
}
function submitDemo(){
  var m=document.getElementById('msg');
  m.style.display='block';
  m.textContent='Static Preview: Order queued for Telegram 1-Tap Approve/Reject when connected to the Node server.';
}
function activateVoucher(){
  var m=document.getElementById('vmsg');
  m.style.display='block';
  m.textContent='Static Preview: Voucher '+(document.getElementById('code').value||'WIFI30D1')+' validated in preview mode.';
}
</script>
</body>
</html>`;

export function CaptivePortalModal({
  isOpen,
  deviceToken,
  routerName,
  onClose,
}: CaptivePortalModalProps) {
  const [useStaticPreview, setUseStaticPreview] = useState(false);
  const portalUrl = `portal/${encodeURIComponent(deviceToken)}?mac=AA:BB:CC:44:55:66&ip=192.168.10.140`;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch(`api/health`)
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        if (active) {
          setUseStaticPreview(!res.ok || !ct.includes('application/json'));
        }
      })
      .catch(() => {
        if (active) setUseStaticPreview(true);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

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
            {!useStaticPreview && (
              <a
                href={`/${portalUrl}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Open Tab
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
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
          {useStaticPreview ? (
            <iframe
              title="Captive Portal Static Preview"
              srcDoc={STATIC_PORTAL_PREVIEW_HTML}
              className="w-full h-[580px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
            />
          ) : (
            <iframe
              title="Captive Portal Preview"
              src={`/${portalUrl}`}
              className="w-full h-[580px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
            />
          )}
        </div>
      </div>
    </div>
  );
}
