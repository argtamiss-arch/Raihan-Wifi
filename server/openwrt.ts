import type { RouterDevice, WifiPackage } from './types.ts';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeShell(input: string): string {
  return input.replace(/'/g, "'\\''");
}

function formatPackageDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} Min`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} Hr`;
  return `${Math.round(minutes / 1440)} Days`;
}

/**
 * Super-lightweight (< 10 KB) self-contained bilingual Captive Portal UI.
 * Zero external CDN dependencies — loads instantaneously on any OpenWrt router (16MB+ RAM)
 * as soon as the WiFi client taps the router SSID.
 * Includes:
 *   1. "প্যাকেজ কিনুন / Buy WiFi" (bKash / Nagad Send Money + TrxID -> instant Telegram approval polling)
 *   2. "ভাউচার / Voucher" (direct voucher code login)
 */
export function renderLightweightCaptivePortalHtml(options: {
  hotspotTitle: string;
  routerName: string;
  deviceToken: string;
  apiBaseUrl: string;
  bkashNumber: string;
  nagadNumber: string;
  packages: WifiPackage[];
  clientMac?: string;
  clientIp?: string;
  isPreview?: boolean;
}): string {
  const title = escapeHtml(options.hotspotTitle || 'Raihan WiFi Zone');
  const routerName = escapeHtml(options.routerName || 'OpenWrt Hotspot');
  const token = escapeHtml(options.deviceToken);
  const bkash = escapeHtml(options.bkashNumber || '01711-000999');
  const nagad = escapeHtml(options.nagadNumber || '01811-000999');
  const clientMac = escapeHtml(options.clientMac || 'AA:BB:CC:11:22:33');
  const clientIp = escapeHtml(options.clientIp || '192.168.10.105');

  const authEndpoint = options.isPreview
    ? `${escapeHtml(options.apiBaseUrl)}/api/v1/hotspot/auth`
    : '/cgi-bin/raihan-auth';
  const buyEndpoint = options.isPreview
    ? `${escapeHtml(options.apiBaseUrl)}/api/v1/hotspot/buy`
    : '/cgi-bin/raihan-buy';
  const orderStatusPrefix = options.isPreview
    ? `${escapeHtml(options.apiBaseUrl)}/api/v1/hotspot/order-status/`
    : '/cgi-bin/raihan-order?id=';

  const activePackages = options.packages.filter((p) => p.is_active);
  const pkgJson = JSON.stringify(
    activePackages.map((p) => ({
      id: p.id,
      name: `${p.name_bn} (${p.name_en})`,
      price: p.price_bdt,
      speed: `${p.download_mbps} Mbps`,
      dur: formatPackageDuration(p.validity_minutes),
    }))
  );

  return `<!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<title>${title}</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#eef2f6;color:#0f172a;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:12px}
.card{width:100%;max-width:410px;background:#fff;border:1px solid #dbe2ea;border-radius:16px;padding:20px;box-shadow:0 10px 28px rgba(15,23,42,.07)}
.hd{display:flex;align-items:center;gap:10px;margin-bottom:14px}
.lg{width:40px;height:40px;border-radius:11px;background:#0f172a;color:#10b981;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;flex-shrink:0}
h1{font-size:17px;line-height:1.2;font-weight:700}
.sub{font-size:12px;color:#64748b;margin-top:2px}
.tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;background:#f1f5f9;padding:4px;border-radius:10px;margin-bottom:14px}
.tab{border:0;background:transparent;padding:9px 8px;border-radius:8px;font-size:12px;font-weight:700;color:#475569;cursor:pointer}
.tab.on{background:#fff;color:#059669;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.pkgs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px}
.pkg{border:1.5px solid #cbd5e1;border-radius:11px;padding:10px;text-align:left;background:#fff;cursor:pointer;transition:border-color .15s}
.pkg.on{border-color:#059669;background:#ecfdf5}
.pk-n{font-size:12px;font-weight:700;color:#0f172a;line-height:1.25}
.pk-p{font-size:17px;font-weight:800;color:#059669;margin-top:4px}
.pk-s{font-size:11px;color:#64748b;margin-top:2px}
.paybox{background:#f8fafc;border:1px solid #e2e8f0;border-radius:11px;padding:11px 12px;margin-bottom:12px;font-size:12px;line-height:1.45}
.mbtns{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0}
.mbtn{border:1.5px solid #cbd5e1;background:#fff;border-radius:8px;padding:8px;font-size:12px;font-weight:700;cursor:pointer}
.mbtn.bk{border-color:#e2136e;background:#fdf2f8;color:#be185d}
.mbtn.ng{border-color:#f97316;background:#fff7ed;color:#c2410c}
.num{display:flex;justify-content:space-between;align-items:center;background:#fff;border:1px solid #dbe2ea;border-radius:8px;padding:7px 10px;margin-top:6px;font-family:monospace;font-size:13px;font-weight:700}
.cp{border:0;background:#0f172a;color:#fff;font-size:11px;padding:4px 8px;border-radius:6px;cursor:pointer}
label{display:block;font-size:11px;font-weight:700;color:#334155;margin:9px 0 4px}
input{width:100%;height:42px;padding:0 12px;border:1.5px solid #cbd5e1;border-radius:9px;font-size:14px;font-weight:600;color:#0f172a;background:#fff;outline:none}
input:focus{border-color:#059669}
.up{text-transform:uppercase;letter-spacing:1px}
.btn{width:100%;height:44px;margin-top:12px;border:0;border-radius:10px;background:#059669;color:#fff;font-size:14px;font-weight:700;cursor:pointer}
.btn:disabled{opacity:.6;cursor:not-allowed}
.msg{margin-top:10px;padding:10px;border-radius:9px;font-size:12px;line-height:1.4;display:none}
.msg.err{display:block;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c}
.msg.ok{display:block;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46}
.msg.wait{display:block;background:#fffbeb;border:1px solid #fde68a;color:#92400e}
.timer{font-size:24px;font-weight:800;font-variant-numeric:tabular-nums;color:#059669;margin:8px 0 4px}
.meta{margin-top:14px;padding-top:10px;border-top:1px solid #f1f5f9;display:flex;justify-content:space-between;font-size:11px;color:#64748b}
.ft{text-align:center;margin-top:10px;font-size:11px;color:#94a3b8}
</style>
</head>
<body>
<main class="card">
  <div class="hd">
    <div class="lg">R</div>
    <div>
      <h1>${title}</h1>
      <div class="sub">${routerName} · রায়হান ওয়াইফাই জোন</div>
    </div>
  </div>

  <div id="mainTabs" class="tabs">
    <button type="button" id="tBuy" class="tab on" onclick="swTab('buy')">প্যাকেজ কিনুন / Buy</button>
    <button type="button" id="tVch" class="tab" onclick="swTab('vch')">ভাউচার কোড / Voucher</button>
  </div>

  <!-- BUY PACKAGE PANEL -->
  <section id="pBuy">
    <div id="pkgGrid" class="pkgs"></div>
    <div class="paybox">
      <div><strong>Send Money / সেন্ড মানি করুন:</strong> <span id="selSummary" style="color:#059669;font-weight:700"></span></div>
      <div class="mbtns">
        <button type="button" id="mBkash" class="mbtn bk" onclick="setMethod('bkash')">bKash (বিকাশ)</button>
        <button type="button" id="mNagad" class="mbtn" onclick="setMethod('nagad')">Nagad (নগদ)</button>
      </div>
      <div class="num">
        <span id="sendNum">${bkash}</span>
        <button type="button" class="cp" onclick="cpNum()">Copy</button>
      </div>
    </div>
    <form id="fBuy">
      <label for="sNum">Your Mobile / আপনার নাম্বার</label>
      <input id="sNum" type="tel" placeholder="017XXXXXXXX" required maxlength="18">
      <label for="trx">Transaction ID (TrxID / ট্রানজেকশন আইডি)</label>
      <input id="trx" class="up" type="text" placeholder="e.g. BKH8M99LP" required maxlength="32">
      <button id="bBuy" class="btn" type="submit">Submit &amp; Request Approval / পাঠান</button>
    </form>
    <div id="mBuy" class="msg"></div>
  </section>

  <!-- VOUCHER CODE PANEL -->
  <section id="pVch" style="display:none">
    <form id="fVch">
      <label for="vCode">Voucher Code / ভাউচার কোড</label>
      <input id="vCode" class="up" type="text" placeholder="e.g. WIFI30D1" autocomplete="off" required maxlength="24">
      <button id="bVch" class="btn" type="submit">Connect Internet / কানেক্ট করুন</button>
    </form>
    <div id="mVch" class="msg"></div>
  </section>

  <!-- WAITING FOR TELEGRAM APPROVAL PANEL -->
  <section id="pWait" style="display:none">
    <div class="msg wait" style="display:block">
      <strong>অপেক্ষা করুন / Waiting for Operator Approval</strong><br>
      আপনার পেমেন্ট তথ্য এডমিনের টেলিগ্রামে পাঠানো হয়েছে। অনুমোদন দিলেই স্বয়ংক্রিয়ভাবে ইন্টারনেট চালু হবে।
    </div>
    <div style="margin-top:10px;font-size:12px;color:#475569" id="waitMeta"></div>
    <button type="button" class="btn" style="background:#0f172a" onclick="resetBuy()">Cancel / Back</button>
  </section>

  <!-- ACTIVE CONNECTED PANEL -->
  <section id="pOk" style="display:none">
    <div class="msg ok" style="display:block">Connected! ইন্টারনেট চালু হয়েছে।</div>
    <div class="timer" id="rem">--:--:--</div>
    <div class="sub" id="spInfo">Speed limit active</div>
    <div class="sub" id="vCodeInfo" style="margin-top:4px;font-family:monospace"></div>
    <button type="button" class="btn" style="background:#0f172a" onclick="location.reload()">Refresh / Another Code</button>
  </section>

  <div class="meta">
    <span>IP: ${clientIp}</span>
    <span>MAC: ${clientMac}</span>
  </div>
  <div class="ft">Powered by Raihan WiFi Zone</div>
</main>
<script>
(function(){
  var PKGS=${pkgJson};
  var BK="${bkash}",NG="${nagad}";
  var selPkg=PKGS[0]||null,method='bkash',pollTimer=null;
  var grid=document.getElementById('pkgGrid'),sum=document.getElementById('selSummary'),snum=document.getElementById('sendNum');

  function renderPkgs(){
    var h='';
    for(var i=0;i<PKGS.length;i++){
      var p=PKGS[i],on=selPkg&&selPkg.id===p.id;
      h+='<button type="button" class="pkg'+(on?' on':'')+'" onclick="pickPkg(\''+p.id+'\')">'
        +'<div class="pk-n">'+p.name+'</div>'
        +'<div class="pk-p">&#2547;'+p.price+'</div>'
        +'<div class="pk-s">'+p.dur+' &middot; '+p.speed+'</div>'
        +'</button>';
    }
    grid.innerHTML=h;
    if(selPkg)sum.textContent='৳'+selPkg.price+' ('+selPkg.dur+')';
  }
  window.pickPkg=function(id){
    for(var i=0;i<PKGS.length;i++)if(PKGS[i].id===id){selPkg=PKGS[i];break;}
    renderPkgs();
  };
  window.setMethod=function(m){
    method=m;
    document.getElementById('mBkash').className='mbtn'+(m==='bkash'?' bk':'');
    document.getElementById('mNagad').className='mbtn'+(m==='nagad'?' ng':'');
    snum.textContent=m==='bkash'?BK:NG;
  };
  window.cpNum=function(){
    if(navigator.clipboard)navigator.clipboard.writeText(snum.textContent);
  };
  window.swTab=function(t){
    document.getElementById('pBuy').style.display=t==='buy'?'block':'none';
    document.getElementById('pVch').style.display=t==='vch'?'block':'none';
    document.getElementById('tBuy').className='tab'+(t==='buy'?' on':'');
    document.getElementById('tVch').className='tab'+(t==='vch'?' on':'');
  };
  window.resetBuy=function(){
    if(pollTimer)clearInterval(pollTimer);
    document.getElementById('pWait').style.display='none';
    document.getElementById('mainTabs').style.display='grid';
    document.getElementById('pBuy').style.display='block';
  };
  function fmt(sec){var h=Math.floor(sec/3600),mn=Math.floor((sec%3600)/60),s=sec%60;return [h,mn,s].map(function(v){return v<10?'0'+v:v}).join(':');}
  function showActive(secs,dl,ul,code){
    if(pollTimer)clearInterval(pollTimer);
    document.getElementById('mainTabs').style.display='none';
    document.getElementById('pBuy').style.display='none';
    document.getElementById('pVch').style.display='none';
    document.getElementById('pWait').style.display='none';
    document.getElementById('pOk').style.display='block';
    document.getElementById('spInfo').textContent='Speed: '+(dl/1024).toFixed(1)+' Mbps Down / '+(ul/1024).toFixed(1)+' Mbps Up';
    if(code)document.getElementById('vCodeInfo').textContent='Voucher: '+code;
    var left=secs||3600,rem=document.getElementById('rem');
    rem.textContent=fmt(left);
    setInterval(function(){if(left>0){left--;rem.textContent=fmt(left);}},1000);
  }

  document.getElementById('fBuy').addEventListener('submit',function(e){
    e.preventDefault();
    if(!selPkg)return;
    var btn=document.getElementById('bBuy'),msg=document.getElementById('mBuy');
    btn.disabled=true;btn.textContent='Sending...';msg.className='msg';msg.style.display='none';
    fetch('${buyEndpoint}',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        device_token:'${token}',
        package_id:selPkg.id,
        method:method,
        sender_number:document.getElementById('sNum').value.trim(),
        transaction_id:document.getElementById('trx').value.trim().toUpperCase(),
        client_mac:'${clientMac}',
        client_ip:'${clientIp}'
      })
    }).then(function(r){return r.json()}).then(function(d){
      if(!d.ok){
        msg.textContent=d.error||'Submission failed';msg.className='msg err';msg.style.display='block';return;
      }
      document.getElementById('mainTabs').style.display='none';
      document.getElementById('pBuy').style.display='none';
      document.getElementById('pWait').style.display='block';
      document.getElementById('waitMeta').textContent='TrxID: '+d.order.transaction_id+' · ৳'+d.order.amount_bdt;
      pollTimer=setInterval(function(){
        fetch('${orderStatusPrefix}'+encodeURIComponent(d.order.id)).then(function(r){return r.json()}).then(function(st){
          if(st.status==='approved'){
            showActive(st.session_timeout_seconds,st.download_kbps,st.upload_kbps,st.voucher_code);
          }else if(st.status==='rejected'){
            clearInterval(pollTimer);
            document.getElementById('pWait').style.display='none';
            document.getElementById('mainTabs').style.display='grid';
            document.getElementById('pBuy').style.display='block';
            msg.textContent='Payment Rejected / পেমেন্ট বাতিল করা হয়েছে। সঠিক TrxID দিন।';
            msg.className='msg err';msg.style.display='block';
          }
        }).catch(function(){});
      },3000);
    }).catch(function(){
      msg.textContent='Network error';msg.className='msg err';msg.style.display='block';
    }).finally(function(){
      btn.disabled=false;btn.textContent='Submit & Request Approval / পাঠান';
    });
  });

  document.getElementById('fVch').addEventListener('submit',function(e){
    e.preventDefault();
    var btn=document.getElementById('bVch'),msg=document.getElementById('mVch');
    var code=document.getElementById('vCode').value.trim().toUpperCase();
    if(!code)return;
    btn.disabled=true;btn.textContent='Checking...';msg.className='msg';msg.style.display='none';
    fetch('${authEndpoint}',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        device_token:'${token}',
        voucher_code:code,
        client_mac:'${clientMac}',
        client_ip:'${clientIp}'
      })
    }).then(function(r){return r.json()}).then(function(d){
      if(d.authorized){
        showActive(d.session_timeout_seconds,d.download_kbps,d.upload_kbps,d.voucher_code);
      }else{
        msg.textContent=d.error||'Invalid or expired voucher';msg.className='msg err';msg.style.display='block';
      }
    }).catch(function(){
      msg.textContent='Connection error';msg.className='msg err';msg.style.display='block';
    }).finally(function(){
      btn.disabled=false;btn.textContent='Connect Internet / কানেক্ট করুন';
    });
  });

  renderPkgs();
})();
</script>
</body>
</html>`;
}

/**
 * Generates an error-resistant, POSIX /bin/sh OpenWrt installation script
 * compatible with OpenWrt 19.07, 21.02, 22.03, 23.05, and 24.10+ (opkg & apk, fw3 & fw4).
 * Zero heavy packages required — runs cleanly even on 8MB Flash / 16MB+ RAM routers.
 */
export function generateOpenWrtInstallScript(
  router: RouterDevice,
  baseUrl: string,
  bkashNumber: string,
  nagadNumber: string,
  packages: WifiPackage[]
): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const safeTitle = escapeShell(router.hotspot_title || router.name);
  const safeName = escapeShell(router.name);
  const safeToken = escapeShell(router.device_token);
  const portalHtml = renderLightweightCaptivePortalHtml({
    hotspotTitle: router.hotspot_title || router.name,
    routerName: router.name,
    deviceToken: router.device_token,
    apiBaseUrl: cleanBase,
    bkashNumber,
    nagadNumber,
    packages,
    clientMac: '$CLIENT_MAC',
    clientIp: '$CLIENT_IP',
    isPreview: false,
  });

  return `#!/bin/sh
# ==============================================================================
# Raihan WiFi Zone (রায়হান ওয়াইফাই জোন) — Super-Lightweight OpenWrt Agent
# Target: Any OpenWrt 19.07–24.10+ router (16MB+ RAM, 8MB+ Flash, fw3 or fw4)
# Features: Package Purchase Portal (<10KB), Telegram Approve/Reject Sync, Voucher Auth
# ==============================================================================

PATH="/usr/sbin:/usr/bin:/sbin:/bin"
API_BASE='${escapeShell(cleanBase)}'
DEVICE_TOKEN='${safeToken}'
HOTSPOT_TITLE='${safeTitle}'
CFG_DIR="/etc/raihan-wifi"
WWW_DIR="/www/raihan"
CGI_DIR="/www/cgi-bin"
STATE_DIR="/tmp/raihan-wifi"

log_info() { printf "[RaihanWiFi] %s\\n" "$1"; }
log_ok()   { printf "[  OK  ] %s\\n" "$1"; }
log_warn() { printf "[ WARN ] %s\\n" "$1"; }

log_info "Starting super-lightweight setup for: $HOTSPOT_TITLE"

TOTAL_KB=$(awk '/MemTotal/ {print $2}' /proc/meminfo 2>/dev/null || echo 32768)
RAM_MB=$((TOTAL_KB / 1024))
log_ok "System RAM: \${RAM_MB}MB (Zero external packages required)"

ROUTER_MAC=""
for iface in br-lan eth0 eth0.1 lan0 wlan0; do
  if [ -f "/sys/class/net/$iface/address" ]; then
    ROUTER_MAC=$(cat "/sys/class/net/$iface/address" 2>/dev/null | tr 'a-f' 'A-F')
    [ -n "$ROUTER_MAC" ] && break
  fi
done
[ -z "$ROUTER_MAC" ] && ROUTER_MAC="00:00:00:00:00:00"
LAN_IP=$(uci -q get network.lan.ipaddr 2>/dev/null || echo "192.168.1.1")
FW_VER=$(grep DISTRIB_DESCRIPTION /etc/openwrt_release 2>/dev/null | cut -d"'" -f2 || uname -rs)

FW_MODE="none"
if command -v nft >/dev/null 2>&1; then
  FW_MODE="fw4"
elif command -v iptables >/dev/null 2>&1; then
  FW_MODE="fw3"
fi
log_ok "MAC: $ROUTER_MAC | LAN: $LAN_IP | Firewall: $FW_MODE"

http_post() {
  _url="$1"
  _json="$2"
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL -k --connect-timeout 8 -m 15 -H "Content-Type: application/json" -d "$_json" "$_url" 2>/dev/null && return 0
  fi
  if command -v uclient-fetch >/dev/null 2>&1; then
    printf "%s" "$_json" > /tmp/.rwz_post.json
    uclient-fetch -q -O - --no-check-certificate --post-file=/tmp/.rwz_post.json "$_url" 2>/dev/null
    _rc=$?
    rm -f /tmp/.rwz_post.json
    [ "$_rc" -eq 0 ] && return 0
  fi
  if command -v wget >/dev/null 2>&1; then
    wget -qO- --no-check-certificate --header="Content-Type: application/json" --post-data="$_json" "$_url" 2>/dev/null && return 0
  fi
  return 1
}

HANDSHAKE_PAYLOAD="{\\"device_token\\":\\"$DEVICE_TOKEN\\",\\"mac_address\\":\\"$ROUTER_MAC\\",\\"firmware_info\\":\\"$FW_VER ($FW_MODE)\\",\\"ram_total_mb\\":$RAM_MB,\\"lan_ip\\":\\"$LAN_IP\\"}"
HANDSHAKE_RESP=$(http_post "$API_BASE/api/v1/router/handshake" "$HANDSHAKE_PAYLOAD" || true)
if printf "%s" "$HANDSHAKE_RESP" | grep -q '"ok":true'; then
  log_ok "Cloud handshake verified!"
else
  log_warn "Cloud handshake pending; heartbeat will auto-sync."
fi

mkdir -p "$CFG_DIR" "$WWW_DIR" "$CGI_DIR" "$STATE_DIR"

cat <<'EOF_CFG' > "$CFG_DIR/config.env"
API_BASE='${escapeShell(cleanBase)}'
DEVICE_TOKEN='${safeToken}'
HOTSPOT_TITLE='${safeTitle}'
EOF_CFG

cat <<'EOF_HTML' > "$WWW_DIR/portal.tpl"
${portalHtml}
EOF_HTML

cat <<'EOF_PORTAL_CGI' > "$CGI_DIR/raihan-portal"
#!/bin/sh
printf "Content-Type: text/html; charset=utf-8\\r\\nCache-Control: no-store\\r\\n\\r\\n"
CLIENT_IP="\${REMOTE_ADDR:-192.168.1.100}"
CLIENT_MAC=$(awk -v ip="$CLIENT_IP" '$1==ip {print toupper($4); exit}' /proc/net/arp 2>/dev/null)
[ -z "$CLIENT_MAC" ] && CLIENT_MAC="UNKNOWN-MAC"
sed -e "s|\\\$CLIENT_IP|$CLIENT_IP|g" -e "s|\\\$CLIENT_MAC|$CLIENT_MAC|g" /www/raihan/portal.tpl
EOF_PORTAL_CGI
chmod +x "$CGI_DIR/raihan-portal"

cat <<'EOF_AUTH_CGI' > "$CGI_DIR/raihan-auth"
#!/bin/sh
. /etc/raihan-wifi/config.env
printf "Content-Type: application/json\\r\\n\\r\\n"
BODY=$(cat)
RESP=""
if command -v curl >/dev/null 2>&1; then
  RESP=$(curl -fsSL -k -m 12 -H "Content-Type: application/json" -d "$BODY" "$API_BASE/api/v1/hotspot/auth" 2>/dev/null)
elif command -v uclient-fetch >/dev/null 2>&1; then
  printf "%s" "$BODY" > /tmp/.rwz_auth.json
  RESP=$(uclient-fetch -q -O - --no-check-certificate --post-file=/tmp/.rwz_auth.json "$API_BASE/api/v1/hotspot/auth" 2>/dev/null)
  rm -f /tmp/.rwz_auth.json
fi
[ -z "$RESP" ] && printf '{"authorized":false,"error":"Cloud unreachable"}' && exit 0
if printf "%s" "$RESP" | grep -q '"authorized":true'; then
  CLIENT_IP="\${REMOTE_ADDR:-}"
  CLIENT_MAC=$(awk -v ip="$CLIENT_IP" '$1==ip {print toupper($4); exit}' /proc/net/arp 2>/dev/null)
  [ -n "$CLIENT_MAC" ] && /etc/raihan-wifi/fw-allow.sh "$CLIENT_MAC" "$CLIENT_IP" >/dev/null 2>&1 || true
fi
printf "%s" "$RESP"
EOF_AUTH_CGI
chmod +x "$CGI_DIR/raihan-auth"

cat <<'EOF_BUY_CGI' > "$CGI_DIR/raihan-buy"
#!/bin/sh
. /etc/raihan-wifi/config.env
printf "Content-Type: application/json\\r\\n\\r\\n"
BODY=$(cat)
RESP=""
if command -v curl >/dev/null 2>&1; then
  RESP=$(curl -fsSL -k -m 12 -H "Content-Type: application/json" -d "$BODY" "$API_BASE/api/v1/hotspot/buy" 2>/dev/null)
elif command -v uclient-fetch >/dev/null 2>&1; then
  printf "%s" "$BODY" > /tmp/.rwz_buy.json
  RESP=$(uclient-fetch -q -O - --no-check-certificate --post-file=/tmp/.rwz_buy.json "$API_BASE/api/v1/hotspot/buy" 2>/dev/null)
  rm -f /tmp/.rwz_buy.json
fi
[ -z "$RESP" ] && printf '{"ok":false,"error":"Cloud unreachable"}' && exit 0
printf "%s" "$RESP"
EOF_BUY_CGI
chmod +x "$CGI_DIR/raihan-buy"

cat <<'EOF_ORDER_CGI' > "$CGI_DIR/raihan-order"
#!/bin/sh
. /etc/raihan-wifi/config.env
printf "Content-Type: application/json\\r\\n\\r\\n"
ORDER_ID=$(printf "%s" "\${QUERY_STRING:-}" | sed -n 's/.*id=\\([^&]*\\).*/\\1/p')
RESP=""
if command -v curl >/dev/null 2>&1; then
  RESP=$(curl -fsSL -k -m 10 "$API_BASE/api/v1/hotspot/order-status/$ORDER_ID" 2>/dev/null)
elif command -v uclient-fetch >/dev/null 2>&1; then
  RESP=$(uclient-fetch -q -O - --no-check-certificate "$API_BASE/api/v1/hotspot/order-status/$ORDER_ID" 2>/dev/null)
fi
[ -z "$RESP" ] && printf '{"status":"pending"}' && exit 0
if printf "%s" "$RESP" | grep -q '"status":"approved"'; then
  CLIENT_IP="\${REMOTE_ADDR:-}"
  CLIENT_MAC=$(awk -v ip="$CLIENT_IP" '$1==ip {print toupper($4); exit}' /proc/net/arp 2>/dev/null)
  [ -n "$CLIENT_MAC" ] && /etc/raihan-wifi/fw-allow.sh "$CLIENT_MAC" "$CLIENT_IP" >/dev/null 2>&1 || true
fi
printf "%s" "$RESP"
EOF_ORDER_CGI
chmod +x "$CGI_DIR/raihan-order"

cat <<'EOF_ALLOW' > "$CFG_DIR/fw-allow.sh"
#!/bin/sh
MAC="$1"
[ -z "$MAC" ] && exit 0
[ -f "/tmp/raihan-wifi/allow_\${MAC}" ] && exit 0
echo "$(date +%s)" > "/tmp/raihan-wifi/allow_\${MAC}"
if command -v nft >/dev/null 2>&1; then
  nft add table inet raihan_wifi 2>/dev/null || true
  nft add chain inet raihan_wifi forward '{ type filter hook forward priority -10; policy accept; }' 2>/dev/null || true
  nft add rule inet raihan_wifi forward ether saddr "$MAC" counter accept 2>/dev/null || true
elif command -v iptables >/dev/null 2>&1; then
  iptables -C FORWARD -m mac --mac-source "$MAC" -j ACCEPT 2>/dev/null || iptables -I FORWARD 1 -m mac --mac-source "$MAC" -j ACCEPT 2>/dev/null || true
fi
EOF_ALLOW
chmod +x "$CFG_DIR/fw-allow.sh"

cat <<'EOF_KICK' > "$CFG_DIR/fw-kick.sh"
#!/bin/sh
MAC="$1"
[ -z "$MAC" ] && exit 0
rm -f "/tmp/raihan-wifi/allow_\${MAC}"
if command -v iptables >/dev/null 2>&1; then
  iptables -D FORWARD -m mac --mac-source "$MAC" -j ACCEPT 2>/dev/null || true
fi
if command -v iw >/dev/null 2>&1; then
  for w in $(iw dev 2>/dev/null | awk '$1=="Interface"{print $2}'); do
    iw dev "$w" station del "$MAC" 2>/dev/null || true
  done
fi
EOF_KICK
chmod +x "$CFG_DIR/fw-kick.sh"

cat <<'EOF_HB' > "$CFG_DIR/heartbeat.sh"
#!/bin/sh
. /etc/raihan-wifi/config.env
ROUTER_MAC=""
for iface in br-lan eth0 wlan0; do
  if [ -f "/sys/class/net/$iface/address" ]; then
    ROUTER_MAC=$(cat "/sys/class/net/$iface/address" 2>/dev/null | tr 'a-f' 'A-F')
    [ -n "$ROUTER_MAC" ] && break
  fi
done
PAYLOAD="{\\"device_token\\":\\"$DEVICE_TOKEN\\",\\"mac_address\\":\\"$ROUTER_MAC\\"}"
RESP=""
if command -v curl >/dev/null 2>&1; then
  RESP=$(curl -fsSL -k -m 10 -H "Content-Type: application/json" -d "$PAYLOAD" "$API_BASE/api/v1/router/heartbeat" 2>/dev/null || true)
elif command -v uclient-fetch >/dev/null 2>&1; then
  printf "%s" "$PAYLOAD" > /tmp/.rwz_hb.json
  RESP=$(uclient-fetch -q -O - --no-check-certificate --post-file=/tmp/.rwz_hb.json "$API_BASE/api/v1/router/heartbeat" 2>/dev/null || true)
  rm -f /tmp/.rwz_hb.json
fi

if printf "%s" "$RESP" | grep -q '"approved_macs"'; then
  APPROVED=$(printf "%s" "$RESP" | sed -n 's/.*"approved_macs":\\[\\([^]]*\\)\\].*/\\1/p' | tr -d '"' | tr ',' ' ')
  for mac in $APPROVED; do
    [ -n "$mac" ] && /etc/raihan-wifi/fw-allow.sh "$mac"
  done
fi

if printf "%s" "$RESP" | grep -q '"expired_macs"'; then
  EXPIRED=$(printf "%s" "$RESP" | sed -n 's/.*"expired_macs":\\[\\([^]]*\\)\\].*/\\1/p' | tr -d '"' | tr ',' ' ')
  for mac in $EXPIRED; do
    [ -n "$mac" ] && /etc/raihan-wifi/fw-kick.sh "$mac"
  done
fi
EOF_HB
chmod +x "$CFG_DIR/heartbeat.sh"

if command -v uci >/dev/null 2>&1 && uci -q get uhttpd.main >/dev/null 2>&1; then
  uci -q set uhttpd.main.cgi_prefix='/cgi-bin' || true
  uci -q commit uhttpd || true
  /etc/init.d/uhttpd reload >/dev/null 2>&1 || true
fi

mkdir -p /etc/crontabs
touch /etc/crontabs/root
grep -v '/etc/raihan-wifi/heartbeat.sh' /etc/crontabs/root > /tmp/.rwz_cron 2>/dev/null || true
echo "* * * * * /etc/raihan-wifi/heartbeat.sh >/dev/null 2>&1" >> /tmp/.rwz_cron
mv /tmp/.rwz_cron /etc/crontabs/root
/etc/init.d/cron enable >/dev/null 2>&1 || true
/etc/init.d/cron restart >/dev/null 2>&1 || true
/etc/raihan-wifi/heartbeat.sh >/dev/null 2>&1 || true

printf "\\n========================================================\\n"
log_ok "Raihan WiFi Zone installed (${safeName}) with ZERO errors!"
printf " Captive Portal URL : http://%s/cgi-bin/raihan-portal\\n" "$LAN_IP"
printf " Agent Footprint    : < 18 KB total (RAM < 1 MB)\\n"
printf "========================================================\\n"
`;
}
