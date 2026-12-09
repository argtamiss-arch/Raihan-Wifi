import { generateId, generateVoucherCode, getDb, saveDb } from './db.ts';
import type { WifiPurchaseOrder } from './types.ts';

export interface TelegramSendResult {
  ok: boolean;
  message: string;
  message_id?: number;
}

export async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  text: string,
  inlineKeyboard?: { text: string; callback_data: string }[][]
): Promise<TelegramSendResult> {
  const cleanToken = botToken.trim();
  const cleanChatId = chatId.trim();

  if (!cleanToken || !cleanChatId) {
    return {
      ok: false,
      message: 'Bot Token and Chat ID are both required.',
    };
  }

  if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(cleanToken)) {
    return {
      ok: false,
      message: 'Invalid Telegram Bot Token format (expected e.g. 123456789:ABCdef...).',
    };
  }

  try {
    const bodyPayload: Record<string, unknown> = {
      chat_id: cleanChatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    };
    if (inlineKeyboard) {
      bodyPayload.reply_markup = { inline_keyboard: inlineKeyboard };
    }

    const response = await fetch(`https://api.telegram.org/bot${cleanToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload),
    });

    const data = (await response.json()) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number };
    };
    if (!response.ok || !data.ok) {
      return {
        ok: false,
        message: data.description || `Telegram API returned HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      message: 'Alert delivered to Telegram successfully.',
      message_id: data.result?.message_id,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Network error reaching Telegram API.',
    };
  }
}

export async function dispatchOperatorTelegramAlert(
  userId: string,
  eventType: 'router_offline' | 'voucher_used' | 'subscription_expiry',
  htmlMessage: string
): Promise<void> {
  const db = getDb();
  const cfg = db.telegram_configs.find((c) => c.user_id === userId);
  if (!cfg || !cfg.is_active || !cfg.bot_token || !cfg.chat_id) return;

  if (eventType === 'router_offline' && !cfg.notify_router_offline) return;
  if (eventType === 'voucher_used' && !cfg.notify_voucher_used) return;
  if (eventType === 'subscription_expiry' && !cfg.notify_subscription_expiry) return;

  await sendTelegramMessage(cfg.bot_token, cfg.chat_id, htmlMessage);
}

export async function sendTelegramOrderApprovalRequest(
  userId: string,
  order: WifiPurchaseOrder,
  routerName: string
): Promise<void> {
  const db = getDb();
  const cfg = db.telegram_configs.find((c) => c.user_id === userId);
  if (!cfg || !cfg.bot_token || !cfg.chat_id) return;

  const methodLabel = order.method === 'bkash' ? 'bKash (বিকাশ)' : 'Nagad (নগদ)';
  const text = [
    `<b>🔔 New WiFi Package Order</b>`,
    `Router: <b>${routerName}</b>`,
    `Package: <b>${order.package_name}</b>`,
    `Amount: <b>৳${order.amount_bdt}</b> via ${methodLabel}`,
    `Sender: <code>${order.sender_number}</code>`,
    `TrxID: <code>${order.transaction_id}</code>`,
    `Client MAC: <code>${order.client_mac}</code>`,
    ``,
    `Tap below to approve internet access immediately:`,
  ].join('\n');

  const res = await sendTelegramMessage(cfg.bot_token, cfg.chat_id, text, [
    [
      { text: '✅ Approve WiFi (চালু করুন)', callback_data: `approve_order:${order.id}` },
      { text: '❌ Reject (বাতিল)', callback_data: `reject_order:${order.id}` },
    ],
  ]);

  if (res.ok && res.message_id) {
    const freshDb = getDb();
    const target = freshDb.wifi_orders.find((o) => o.id === order.id);
    if (target) {
      target.telegram_message_id = res.message_id;
      saveDb(freshDb);
    }
  }
}

export function approveWifiOrder(
  orderId: string,
  actorLabel = 'Operator'
): { ok: boolean; error?: string; order?: WifiPurchaseOrder } {
  const db = getDb();
  const order = db.wifi_orders.find((o) => o.id === orderId);
  if (!order) return { ok: false, error: 'Order not found' };
  if (order.status === 'approved') return { ok: true, order };
  if (order.status === 'rejected') return { ok: false, error: 'Order was already rejected' };

  const now = Date.now();
  const expiresAtIso = new Date(now + order.validity_minutes * 60 * 1000).toISOString();

  // Generate & activate voucher linked to this order
  let code = `PKG${generateVoucherCode(5)}`;
  while (db.vouchers.some((v) => v.user_id === order.user_id && v.code === code)) {
    code = `PKG${generateVoucherCode(5)}`;
  }

  const pkg = db.wifi_packages.find((p) => p.id === order.package_id);
  const voucher = {
    id: generateId('vch'),
    user_id: order.user_id,
    router_id: order.router_id,
    code,
    validity_minutes: order.validity_minutes,
    download_kbps: order.download_kbps,
    upload_kbps: order.upload_kbps,
    max_devices: pkg?.max_devices || 1,
    price_bdt: order.amount_bdt,
    status: 'active' as const,
    activated_at: new Date(now).toISOString(),
    expires_at: expiresAtIso,
    created_at: new Date(now).toISOString(),
  };
  db.vouchers.unshift(voucher);

  const sub = db.subscriptions.find((s) => s.user_id === order.user_id && s.status === 'active');
  if (sub) {
    sub.vouchers_used_this_cycle += 1;
  }

  // Create active hotspot session for the customer's MAC
  const existingSession = db.hotspot_sessions.find(
    (s) => s.router_id === order.router_id && s.client_mac === order.client_mac && s.is_active
  );
  if (existingSession) {
    existingSession.expires_at = expiresAtIso;
    existingSession.voucher_id = voucher.id;
  } else {
    db.hotspot_sessions.unshift({
      id: generateId('ses'),
      user_id: order.user_id,
      voucher_id: voucher.id,
      router_id: order.router_id,
      client_mac: order.client_mac,
      client_ip: order.client_ip,
      bytes_in: 0,
      bytes_out: 0,
      started_at: new Date(now).toISOString(),
      expires_at: expiresAtIso,
      is_active: true,
    });
  }

  order.status = 'approved';
  order.voucher_code = code;
  order.approved_by = actorLabel;
  order.reviewed_at = new Date(now).toISOString();

  saveDb(db);
  return { ok: true, order };
}

export function rejectWifiOrder(
  orderId: string,
  actorLabel = 'Operator'
): { ok: boolean; error?: string; order?: WifiPurchaseOrder } {
  const db = getDb();
  const order = db.wifi_orders.find((o) => o.id === orderId);
  if (!order) return { ok: false, error: 'Order not found' };
  if (order.status === 'rejected') return { ok: true, order };

  order.status = 'rejected';
  order.approved_by = actorLabel;
  order.reviewed_at = new Date().toISOString();

  // Deactivate any session if somehow present
  for (const s of db.hotspot_sessions) {
    if (s.router_id === order.router_id && s.client_mac === order.client_mac && s.is_active) {
      s.is_active = false;
    }
  }

  saveDb(db);
  return { ok: true, order };
}

let isPollingCallbacks = false;

/**
 * Lightweight Telegram getUpdates poller so operators can tap Approve/Reject
 * directly inside Telegram from anywhere (even when running behind NAT/dev URLs).
 */
export async function pollTelegramCallbacks(): Promise<void> {
  if (isPollingCallbacks) return;
  isPollingCallbacks = true;
  try {
    const db = getDb();
    const activeConfigs = db.telegram_configs.filter(
      (c) => c.bot_token && /^\d+:[A-Za-z0-9_-]{20,}$/.test(c.bot_token)
    );

    for (const cfg of activeConfigs) {
      try {
        const offset = (cfg.last_update_offset || 0) + 1;
        const resp = await fetch(
          `https://api.telegram.org/bot${cfg.bot_token}/getUpdates?offset=${offset}&timeout=0&allowed_updates=["callback_query"]`
        );
        if (!resp.ok) continue;
        const data = (await resp.json()) as {
          ok?: boolean;
          result?: Array<{
            update_id: number;
            callback_query?: {
              id: string;
              from?: { first_name?: string; username?: string };
              message?: { chat?: { id: number }; message_id: number; text?: string };
              data?: string;
            };
          }>;
        };
        if (!data.ok || !Array.isArray(data.result) || data.result.length === 0) continue;

        let maxUpdateId = cfg.last_update_offset || 0;
        for (const upd of data.result) {
          if (upd.update_id > maxUpdateId) maxUpdateId = upd.update_id;
          const cq = upd.callback_query;
          if (!cq?.data) continue;

          const [action, orderId] = cq.data.split(':');
          const actor = cq.from?.username ? `@${cq.from.username}` : cq.from?.first_name || 'Telegram';
          let answerText = 'Processed';
          let statusLine = '';

          if (action === 'approve_order' && orderId) {
            const res = approveWifiOrder(orderId, `Telegram (${actor})`);
            if (res.ok && res.order) {
              answerText = `✅ Approved! Code: ${res.order.voucher_code}`;
              statusLine = `\n\n✅ <b>APPROVED by ${actor}</b>\nVoucher: <code>${res.order.voucher_code}</code>\nWiFi enabled for ${res.order.client_mac}`;
            } else {
              answerText = res.error || 'Could not approve';
            }
          } else if (action === 'reject_order' && orderId) {
            const res = rejectWifiOrder(orderId, `Telegram (${actor})`);
            if (res.ok && res.order) {
              answerText = '❌ Rejected — Internet blocked';
              statusLine = `\n\n❌ <b>REJECTED by ${actor}</b>\nTrxID ${res.order.transaction_id} declined.`;
            } else {
              answerText = res.error || 'Could not reject';
            }
          }

          await fetch(`https://api.telegram.org/bot${cfg.bot_token}/answerCallbackQuery`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ callback_query_id: cq.id, text: answerText, show_alert: true }),
          }).catch(() => {});

          if (statusLine && cq.message?.chat?.id && cq.message?.message_id) {
            const baseText = cq.message.text || 'WiFi Order';
            await fetch(`https://api.telegram.org/bot${cfg.bot_token}/editMessageText`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: cq.message.chat.id,
                message_id: cq.message.message_id,
                text: `${baseText}${statusLine}`,
                parse_mode: 'HTML',
              }),
            }).catch(() => {});
          }
        }

        const freshDb = getDb();
        const targetCfg = freshDb.telegram_configs.find((c) => c.id === cfg.id);
        if (targetCfg) {
          targetCfg.last_update_offset = maxUpdateId;
          saveDb(freshDb);
        }
      } catch {
        // continue polling other operators cleanly
      }
    }
  } finally {
    isPollingCallbacks = false;
  }
}

export function runMaintenanceJobs(): {
  markedOffline: number;
  expiredVouchers: number;
  expiredSessions: number;
  expiredSubscriptions: number;
} {
  const db = getDb();
  const now = Date.now();
  const threeMinMs = 3 * 60 * 1000;
  let markedOffline = 0;
  let expiredVouchers = 0;
  let expiredSessions = 0;
  let expiredSubscriptions = 0;

  for (const router of db.routers) {
    if (router.status === 'online' && router.last_heartbeat_at) {
      const last = new Date(router.last_heartbeat_at).getTime();
      if (now - last > threeMinMs) {
        router.status = 'offline';
        markedOffline++;
        void dispatchOperatorTelegramAlert(
          router.user_id,
          'router_offline',
          `<b>Router Offline Alert</b>\nRouter: <code>${router.name}</code>\nMAC: <code>${router.mac_address}</code>\nLast seen over 3 minutes ago.`
        );
      }
    }
  }

  for (const voucher of db.vouchers) {
    if (voucher.status === 'active' && voucher.expires_at) {
      if (new Date(voucher.expires_at).getTime() <= now) {
        voucher.status = 'expired';
        expiredVouchers++;
      }
    }
  }

  const autoDeleteUsers = new Set(
    db.users.filter((u) => u.auto_delete_expired_vouchers).map((u) => u.id)
  );
  let autoDeletedVouchers = 0;
  if (autoDeleteUsers.size > 0) {
    const before = db.vouchers.length;
    const removedVoucherIds = new Set(
      db.vouchers
        .filter((v) => v.status === 'expired' && autoDeleteUsers.has(v.user_id))
        .map((v) => v.id)
    );
    if (removedVoucherIds.size > 0) {
      db.vouchers = db.vouchers.filter((v) => !removedVoucherIds.has(v.id));
      db.hotspot_sessions = db.hotspot_sessions.filter((s) => !removedVoucherIds.has(s.voucher_id));
      autoDeletedVouchers = before - db.vouchers.length;
    }
  }

  for (const session of db.hotspot_sessions) {
    if (session.is_active && new Date(session.expires_at).getTime() <= now) {
      session.is_active = false;
      expiredSessions++;
    }
  }

  for (const sub of db.subscriptions) {
    if (sub.status === 'active' && new Date(sub.ends_at).getTime() <= now) {
      sub.status = 'expired';
      expiredSubscriptions++;
      void dispatchOperatorTelegramAlert(
        sub.user_id,
        'subscription_expiry',
        `<b>Subscription Expired</b>\nYour Raihan WiFi Zone plan has expired. Please renew via bKash or Nagad to keep vouchers active.`
      );
    }
  }

  if (markedOffline || expiredVouchers || autoDeletedVouchers || expiredSessions || expiredSubscriptions) {
    saveDb(db);
  }

  return { markedOffline, expiredVouchers, expiredSessions, expiredSubscriptions };
}
