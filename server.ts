import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  createDefaultWifiPackagesForUser,
  generateDeviceToken,
  generateId,
  generateVoucherCode,
  getDb,
  hashPassword,
  saveDb,
  verifyPassword,
} from './server/db.ts';
import { LARAVEL_ARTIFACTS } from './server/laravelBundle.ts';
import {
  generateOpenWrtInstallScript,
  renderLightweightCaptivePortalHtml,
} from './server/openwrt.ts';
import {
  approveWifiOrder,
  dispatchOperatorTelegramAlert,
  pollTelegramCallbacks,
  rejectWifiOrder,
  runMaintenanceJobs,
  sendTelegramMessage,
  sendTelegramOrderApprovalRequest,
} from './server/telegram.ts';
import type { PaymentMethod, User } from './server/types.ts';

interface AuthedRequest extends Request {
  authUser?: User;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxPerMinute: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      return next();
    }
    if (bucket.count >= maxPerMinute) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please retry in a minute.' });
    }
    bucket.count += 1;
    return next();
  };
}

function getBaseUrl(req: Request): string {
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000';
  return `${proto}://${host}`;
}

function sanitizeUser(user: User) {
  const { password_hash: _ignored, ...rest } = user;
  return rest;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const db = getDb();
  const session = db.auth_tokens.find((t) => t.token === token && new Date(t.expires_at).getTime() > Date.now());
  if (!session) {
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
  const user = db.users.find((u) => u.id === session.user_id);
  if (!user || user.status !== 'active') {
    return res.status(403).json({ error: 'Account unavailable or suspended.' });
  }
  req.authUser = user;
  return next();
}

function isAllowedSuperAdmin(db: ReturnType<typeof getDb>, email: string): boolean {
  const clean = email.trim().toLowerCase();
  if (!clean) return false;
  if (clean === 'argtamiss@gmail.com') return true;
  return (db.super_admins || []).some((entry) => entry.email.trim().toLowerCase() === clean);
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ localId: string; email: string; displayName?: string } | { error: string; status: number }> {
  let apiKey = '';
  try {
    const cfgRaw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const cfg = JSON.parse(cfgRaw) as { apiKey?: string };
    apiKey = cfg.apiKey || '';
  } catch {
    return { error: 'Firebase configuration missing on server.', status: 500 };
  }
  if (!apiKey) {
    return { error: 'Firebase API key unavailable.', status: 500 };
  }

  const verifyRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!verifyRes.ok) {
    return { error: 'Invalid or expired Google sign-in token.', status: 401 };
  }
  const verifyData = (await verifyRes.json()) as {
    users?: {
      localId?: string;
      email?: string;
      emailVerified?: boolean;
      displayName?: string;
    }[];
  };
  const fbAccount = verifyData.users?.[0];
  if (!fbAccount?.localId || !fbAccount.email || !fbAccount.emailVerified) {
    return { error: 'Verified Google email account required.', status: 401 };
  }
  return {
    localId: fbAccount.localId,
    email: fbAccount.email.trim().toLowerCase(),
    displayName: fbAccount.displayName,
  };
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const db = getDb();
  if (!req.authUser || req.authUser.role !== 'admin' || !isAllowedSuperAdmin(db, req.authUser.email)) {
    return res.status(403).json({
      error: 'Super Admin access is restricted to verified allowlisted Gmail accounts.',
    });
  }
  return next();
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  getDb();

  // 1-minute maintenance job (mark routers offline >3m, expire vouchers & subscriptions)
  setInterval(() => {
    runMaintenanceJobs();
  }, 60_000);

  // 3-second Telegram inline button callback poller (Approve / Reject from Telegram anywhere)
  setInterval(() => {
    void pollTelegramCallbacks();
  }, 3000);

  // =========================================================================
  // PUBLIC CATALOG & HEALTH
  // =========================================================================
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'Raihan WiFi Zone' });
  });

  app.get('/api/public/catalog', (_req, res) => {
    const db = getDb();
    res.json({
      plans: db.plans,
      router_models: db.router_models,
      default_packages: db.wifi_packages.filter((p) => p.user_id === 'usr_op_raihan' && p.is_active),
      payment_accounts: {
        bkash_merchant: '01711-000999 (Merchant)',
        nagad_personal: '01811-000999 (Personal / Send Money)',
      },
    });
  });

  app.get('/api/public/laravel-bundle', (_req, res) => {
    res.json({ files: LARAVEL_ARTIFACTS });
  });

  // =========================================================================
  // AUTHENTICATION (Multi-Tenant Operator & Super Admin)
  // =========================================================================
  app.post('/api/auth/register', rateLimit(20), (req, res) => {
    const { name, email, phone, password, business_name } = req.body as Record<string, string>;
    if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
      return res.status(400).json({ error: 'Name, valid email, and password (min 6 chars) are required.' });
    }
    const db = getDb();
    const cleanEmail = email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const now = new Date();
    const userId = generateId('usr');
    const cleanPhone = (phone || '').trim() || '01700-000000';
    const newUser: User = {
      id: userId,
      name: name.trim(),
      email: cleanEmail,
      phone: cleanPhone,
      password_hash: hashPassword(password),
      role: 'operator',
      status: 'active',
      business_name: (business_name || `${name.trim()} WiFi`).trim(),
      bkash_number: cleanPhone,
      nagad_number: cleanPhone,
      created_at: now.toISOString(),
    };
    db.users.push(newUser);

    // Seed default 1/3/7/15/30 day customer WiFi packages
    db.wifi_packages.push(...createDefaultWifiPackagesForUser(userId));

    const freePlan = db.plans.find((p) => p.is_free) || db.plans[0];
    if (freePlan) {
      db.subscriptions.push({
        id: generateId('sub'),
        user_id: userId,
        plan_id: freePlan.id,
        starts_at: now.toISOString(),
        ends_at: new Date(now.getTime() + freePlan.duration_days * 86400 * 1000).toISOString(),
        vouchers_used_this_cycle: 0,
        status: 'active',
      });
    }

    db.telegram_configs.push({
      id: generateId('tg'),
      user_id: userId,
      bot_token: '',
      chat_id: '',
      notify_router_offline: true,
      notify_voucher_used: true,
      notify_subscription_expiry: true,
      is_active: false,
      last_tested_at: null,
      last_update_offset: 0,
    });

    const token = crypto.randomBytes(24).toString('hex');
    db.auth_tokens.push({
      token,
      user_id: userId,
      created_at: now.toISOString(),
      expires_at: new Date(now.getTime() + 7 * 86400 * 1000).toISOString(),
    });
    saveDb(db);

    return res.status(201).json({ token, user: sanitizeUser(newUser) });
  });

  app.post('/api/auth/login', rateLimit(30), (req, res) => {
    const { email, password } = req.body as Record<string, string>;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const db = getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ error: 'This account has been suspended by the administrator.' });
    }
    if (user.role === 'admin' && !isAllowedSuperAdmin(db, user.email)) {
      return res.status(403).json({
        error: 'Super Admin access is restricted to verified allowlisted Gmail accounts. Use Google Sign-In or Operator Demo.',
      });
    }

    const token = crypto.randomBytes(24).toString('hex');
    const now = new Date();
    db.auth_tokens.push({
      token,
      user_id: user.id,
      created_at: now.toISOString(),
      expires_at: new Date(now.getTime() + 7 * 86400 * 1000).toISOString(),
    });
    saveDb(db);

    return res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/google', rateLimit(30), async (req, res) => {
    const { idToken } = req.body as { idToken?: string };
    if (!idToken || typeof idToken !== 'string') {
      return res.status(400).json({ error: 'Google ID token is required.' });
    }

    try {
      const fbResult = await verifyFirebaseIdToken(idToken);
      if ('error' in fbResult) {
        return res.status(fbResult.status).json({ error: fbResult.error });
      }

      const cleanEmail = fbResult.email;
      const db = getDb();
      const allowedAdmin = isAllowedSuperAdmin(db, cleanEmail);
      let user = db.users.find(
        (u) => u.id === fbResult.localId || u.email.toLowerCase() === cleanEmail
      );

      const now = new Date();
      if (!user) {
        const displayName = (fbResult.displayName || cleanEmail.split('@')[0] || 'Operator').trim();
        user = {
          id: fbResult.localId,
          name: displayName,
          email: cleanEmail,
          phone: '01700-000000',
          password_hash: hashPassword(crypto.randomBytes(24).toString('hex')),
          role: allowedAdmin ? 'admin' : 'operator',
          status: 'active',
          business_name: allowedAdmin ? 'Raihan WiFi Zone HQ' : `${displayName} WiFi Zone`,
          bkash_number: '01700-000000',
          nagad_number: '01700-000000',
          created_at: now.toISOString(),
        };
        db.users.push(user);
        db.wifi_packages.push(...createDefaultWifiPackagesForUser(user.id));

        const freePlan = db.plans.find((p) => p.is_free) || db.plans[0];
        if (freePlan) {
          db.subscriptions.push({
            id: generateId('sub'),
            user_id: user.id,
            plan_id: freePlan.id,
            starts_at: now.toISOString(),
            ends_at: new Date(now.getTime() + freePlan.duration_days * 86400 * 1000).toISOString(),
            vouchers_used_this_cycle: 0,
            status: 'active',
          });
        }

        db.telegram_configs.push({
          id: generateId('tg'),
          user_id: user.id,
          bot_token: '',
          chat_id: '',
          notify_router_offline: true,
          notify_voucher_used: true,
          notify_subscription_expiry: true,
          is_active: false,
          last_tested_at: null,
          last_update_offset: 0,
        });
      } else {
        // Keep role strictly synchronized with Super Admin allowlist
        user.role = allowedAdmin ? 'admin' : 'operator';
      }

      if (user.status !== 'active') {
        return res.status(403).json({ error: 'This account has been suspended by the administrator.' });
      }

      const token = crypto.randomBytes(24).toString('hex');
      db.auth_tokens.push({
        token,
        user_id: user.id,
        created_at: now.toISOString(),
        expires_at: new Date(now.getTime() + 7 * 86400 * 1000).toISOString(),
      });
      saveDb(db);

      return res.json({ token, user: sanitizeUser(user) });
    } catch (err) {
      console.error('Google auth verification error:', err);
      return res.status(500).json({ error: 'Could not verify Google authentication.' });
    }
  });

  app.post('/api/auth/switch-super-admin', requireAuth, rateLimit(20), async (req: AuthedRequest, res) => {
    const { username, gmail, idToken } = req.body as {
      username?: string;
      gmail?: string;
      idToken?: string;
    };
    const cleanGmail = (gmail || '').trim().toLowerCase();
    const cleanUsername = (username || '').trim().toLowerCase();
    if (!cleanGmail || !cleanUsername) {
      return res.status(400).json({ error: 'Both Super Admin Username and Gmail are required.' });
    }

    const db = getDb();
    const entry = (db.super_admins || []).find(
      (sa) => sa.email.trim().toLowerCase() === cleanGmail && sa.username.trim().toLowerCase() === cleanUsername
    );
    if (!entry) {
      return res.status(403).json({
        error: 'Access denied: Username or Super Admin Gmail is not on the authorized allowlist.',
      });
    }

    // Verify Google identity ownership for the entered Super Admin Gmail
    let verifiedDisplayName = entry.username;
    let verifiedUid: string | null = null;
    const callerEmail = req.authUser!.email.trim().toLowerCase();
    if (callerEmail !== cleanGmail) {
      if (!idToken || typeof idToken !== 'string') {
        return res.status(401).json({
          error: `Please verify ownership of ${cleanGmail} with Google Sign-In.`,
          requires_google_verify: true,
        });
      }
      const fbResult = await verifyFirebaseIdToken(idToken);
      if ('error' in fbResult) {
        return res.status(fbResult.status).json({ error: fbResult.error });
      }
      if (fbResult.email !== cleanGmail) {
        return res.status(403).json({
          error: `Signed-in Google account (${fbResult.email}) does not match ${cleanGmail}.`,
        });
      }
      verifiedDisplayName = fbResult.displayName || entry.username;
      verifiedUid = fbResult.localId;
    }

    const now = new Date();
    let adminUser = db.users.find((u) => u.email.toLowerCase() === cleanGmail);
    if (!adminUser) {
      adminUser = {
        id: verifiedUid || generateId('usr_sa'),
        name: verifiedDisplayName,
        email: cleanGmail,
        phone: '01700-000000',
        password_hash: hashPassword(crypto.randomBytes(24).toString('hex')),
        role: 'admin',
        status: 'active',
        business_name: 'Raihan WiFi Zone HQ',
        bkash_number: '01711-000999',
        nagad_number: '01811-000999',
        created_at: now.toISOString(),
      };
      db.users.push(adminUser);
      db.wifi_packages.push(...createDefaultWifiPackagesForUser(adminUser.id));

      const topPlan = db.plans[db.plans.length - 1] || db.plans[0];
      if (topPlan) {
        db.subscriptions.push({
          id: generateId('sub'),
          user_id: adminUser.id,
          plan_id: topPlan.id,
          starts_at: now.toISOString(),
          ends_at: new Date(now.getTime() + 365 * 86400 * 1000).toISOString(),
          vouchers_used_this_cycle: 0,
          status: 'active',
        });
      }

      db.telegram_configs.push({
        id: generateId('tg'),
        user_id: adminUser.id,
        bot_token: '',
        chat_id: '',
        notify_router_offline: true,
        notify_voucher_used: true,
        notify_subscription_expiry: true,
        is_active: false,
        last_tested_at: null,
        last_update_offset: 0,
      });
    } else {
      adminUser.role = 'admin';
      adminUser.status = 'active';
    }

    const token = crypto.randomBytes(24).toString('hex');
    db.auth_tokens.push({
      token,
      user_id: adminUser.id,
      created_at: now.toISOString(),
      expires_at: new Date(now.getTime() + 7 * 86400 * 1000).toISOString(),
    });
    saveDb(db);

    return res.json({ token, user: sanitizeUser(adminUser) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    return res.json({ user: sanitizeUser(req.authUser!) });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const db = getDb();
    db.auth_tokens = db.auth_tokens.filter((t) => t.token !== token);
    saveDb(db);
    return res.json({ ok: true });
  });

  // =========================================================================
  // OPENWRT DYNAMIC INSTALLER, CAPTIVE PORTAL & ROUTER REST API
  // =========================================================================
  app.get('/install/:deviceToken.sh', rateLimit(60), (req, res) => {
    const db = getDb();
    const token = String(req.params.deviceToken || '').replace(/\.sh$/, '');
    const router = db.routers.find((r) => r.device_token === token);
    if (!router) {
      return res
        .status(404)
        .type('text/plain')
        .send('#!/bin/sh\necho "[RaihanWiFi] Error: Invalid or deleted device token."\nexit 1\n');
    }
    const owner = db.users.find((u) => u.id === router.user_id);
    const packages = db.wifi_packages.filter((p) => p.user_id === router.user_id && p.is_active);
    const script = generateOpenWrtInstallScript(
      router,
      getBaseUrl(req),
      owner?.bkash_number || '01711-000999',
      owner?.nagad_number || '01811-000999',
      packages
    );
    res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(script);
  });

  app.get('/portal/:deviceToken', (req, res) => {
    const db = getDb();
    const router = db.routers.find((r) => r.device_token === req.params.deviceToken);
    if (!router) {
      return res.status(404).send('Hotspot router not found.');
    }
    const owner = db.users.find((u) => u.id === router.user_id);
    const packages = db.wifi_packages.filter((p) => p.user_id === router.user_id && p.is_active);
    const html = renderLightweightCaptivePortalHtml({
      hotspotTitle: router.hotspot_title || router.name,
      routerName: router.name,
      deviceToken: router.device_token,
      apiBaseUrl: getBaseUrl(req),
      bkashNumber: owner?.bkash_number || '01711-000999',
      nagadNumber: owner?.nagad_number || '01811-000999',
      packages,
      clientMac: (req.query.mac as string) || 'AA:BB:CC:11:22:33',
      clientIp: (req.query.ip as string) || '192.168.10.105',
      isPreview: true,
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(html);
  });

  app.post('/api/v1/router/handshake', rateLimit(120), (req, res) => {
    const { device_token, mac_address, firmware_info, ram_total_mb, lan_ip } = req.body as {
      device_token?: string;
      mac_address?: string;
      firmware_info?: string;
      ram_total_mb?: number;
      lan_ip?: string;
    };

    if (!device_token) {
      return res.status(400).json({ ok: false, error: 'device_token is required' });
    }
    const db = getDb();
    const router = db.routers.find((r) => r.device_token === device_token.trim());
    if (!router) {
      return res.status(404).json({ ok: false, error: 'Invalid device_token' });
    }

    if (mac_address && mac_address !== '00:00:00:00:00:00') {
      router.mac_address = mac_address.toUpperCase().trim();
    }
    if (firmware_info) router.firmware_info = firmware_info.slice(0, 160);
    if (typeof ram_total_mb === 'number' && ram_total_mb > 0) router.ram_total_mb = ram_total_mb;
    if (lan_ip) router.lan_ip = lan_ip.slice(0, 45);
    router.last_heartbeat_at = new Date().toISOString();
    router.status = 'online';
    saveDb(db);

    return res.json({
      ok: true,
      router_id: router.id,
      router_name: router.name,
      hotspot_title: router.hotspot_title,
    });
  });

  app.post('/api/v1/router/heartbeat', rateLimit(240), (req, res) => {
    const { device_token, mac_address } = req.body as { device_token?: string; mac_address?: string };
    if (!device_token) {
      return res.status(400).json({ ok: false, error: 'device_token is required' });
    }
    const db = getDb();
    const router = db.routers.find((r) => r.device_token === device_token.trim());
    if (!router) {
      return res.status(404).json({ ok: false, error: 'Invalid device_token' });
    }

    if (mac_address && mac_address !== '00:00:00:00:00:00') {
      router.mac_address = mac_address.toUpperCase().trim();
    }
    router.last_heartbeat_at = new Date().toISOString();
    router.status = 'online';

    const now = Date.now();
    const expiredMacs: string[] = [];
    const approvedMacs: string[] = [];

    for (const session of db.hotspot_sessions) {
      if (session.router_id === router.id && session.is_active) {
        if (new Date(session.expires_at).getTime() <= now) {
          session.is_active = false;
          expiredMacs.push(session.client_mac);
        } else {
          approvedMacs.push(session.client_mac);
        }
      }
    }
    saveDb(db);

    return res.json({
      ok: true,
      approved_macs: approvedMacs,
      expired_macs: expiredMacs,
      active_sessions: approvedMacs.length,
    });
  });

  // WiFi Client self-service package buy (sends instant Telegram inline Approve/Reject message)
  app.post('/api/v1/hotspot/buy', rateLimit(120), async (req, res) => {
    const {
      device_token,
      package_id,
      method,
      sender_number,
      transaction_id,
      client_mac,
      client_ip,
    } = req.body as {
      device_token?: string;
      package_id?: string;
      method?: PaymentMethod;
      sender_number?: string;
      transaction_id?: string;
      client_mac?: string;
      client_ip?: string;
    };

    if (!device_token || !package_id || !sender_number?.trim() || !transaction_id?.trim()) {
      return res.status(400).json({ ok: false, error: 'সব তথ্য দিন / Package, mobile number & TrxID required' });
    }

    const db = getDb();
    const router = db.routers.find((r) => r.device_token === device_token.trim());
    if (!router) {
      return res.status(404).json({ ok: false, error: 'Hotspot router not found' });
    }

    const pkg = db.wifi_packages.find(
      (p) => p.id === package_id && p.user_id === router.user_id && p.is_active
    );
    if (!pkg) {
      return res.status(404).json({ ok: false, error: 'Selected WiFi package is unavailable' });
    }

    const cleanTrx = transaction_id.trim().toUpperCase();
    if (db.wifi_orders.some((o) => o.transaction_id === cleanTrx && o.user_id === router.user_id)) {
      return res.status(409).json({ ok: false, error: 'এই TrxID আগেই ব্যবহার করা হয়েছে / Duplicate TrxID' });
    }

    const order = {
      id: generateId('ord'),
      user_id: router.user_id,
      router_id: router.id,
      package_id: pkg.id,
      package_name: `${pkg.name_en} (${pkg.name_bn})`,
      amount_bdt: pkg.price_bdt,
      validity_minutes: pkg.validity_minutes,
      download_kbps: pkg.download_mbps * 1024,
      upload_kbps: pkg.upload_mbps * 1024,
      method: (method === 'nagad' ? 'nagad' : 'bkash') as PaymentMethod,
      sender_number: sender_number.trim(),
      transaction_id: cleanTrx,
      client_mac: (client_mac || 'AA:BB:CC:11:22:33').toUpperCase().trim(),
      client_ip: (client_ip || '192.168.10.105').trim(),
      status: 'pending' as const,
      voucher_code: null,
      approved_by: null,
      telegram_message_id: null,
      created_at: new Date().toISOString(),
      reviewed_at: null,
    };

    db.wifi_orders.unshift(order);
    saveDb(db);

    // Dispatch instant Telegram notification with inline Approve / Reject buttons
    void sendTelegramOrderApprovalRequest(router.user_id, order, router.name);

    return res.status(201).json({ ok: true, order });
  });

  app.get('/api/v1/hotspot/order-status/:orderId', (req, res) => {
    const db = getDb();
    const order = db.wifi_orders.find((o) => o.id === req.params.orderId);
    if (!order) {
      return res.status(404).json({ status: 'rejected', error: 'Order not found' });
    }
    if (order.status === 'approved') {
      return res.json({
        status: 'approved',
        voucher_code: order.voucher_code,
        download_kbps: order.download_kbps,
        upload_kbps: order.upload_kbps,
        session_timeout_seconds: order.validity_minutes * 60,
      });
    }
    return res.json({ status: order.status });
  });

  // Optional Telegram Webhook endpoint for public deployments
  app.post('/api/v1/telegram/webhook/:userId', async (req, res) => {
    const cq = req.body?.callback_query as
      | {
          id: string;
          from?: { first_name?: string; username?: string };
          message?: { chat?: { id: number }; message_id: number; text?: string };
          data?: string;
        }
      | undefined;

    if (cq?.data) {
      const [action, orderId] = cq.data.split(':');
      const actor = cq.from?.username ? `@${cq.from.username}` : cq.from?.first_name || 'Telegram';
      if (action === 'approve_order' && orderId) {
        approveWifiOrder(orderId, `Telegram (${actor})`);
      } else if (action === 'reject_order' && orderId) {
        rejectWifiOrder(orderId, `Telegram (${actor})`);
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/v1/hotspot/auth', rateLimit(180), async (req, res) => {
    const { device_token, voucher_code, client_mac, client_ip } = req.body as {
      device_token?: string;
      voucher_code?: string;
      client_mac?: string;
      client_ip?: string;
    };

    if (!device_token || !voucher_code) {
      return res.status(400).json({ authorized: false, error: 'device_token and voucher_code are required' });
    }

    const db = getDb();
    const router = db.routers.find((r) => r.device_token === device_token.trim());
    if (!router) {
      return res.status(404).json({ authorized: false, error: 'Hotspot router not recognized' });
    }

    const now = Date.now();
    const sub = db.subscriptions.find(
      (s) => s.user_id === router.user_id && s.status === 'active' && new Date(s.ends_at).getTime() > now
    );
    if (!sub) {
      return res.status(403).json({ authorized: false, error: 'Hotspot operator subscription expired' });
    }
    const plan = db.plans.find((p) => p.id === sub.plan_id);

    const cleanCode = voucher_code.trim().toUpperCase();
    const voucher = db.vouchers.find((v) => v.user_id === router.user_id && v.code === cleanCode);
    if (!voucher) {
      return res.status(403).json({ authorized: false, error: 'Invalid voucher code / ভুল ভাউচার কোড' });
    }
    if (voucher.status === 'expired' || (voucher.expires_at && new Date(voucher.expires_at).getTime() <= now)) {
      voucher.status = 'expired';
      saveDb(db);
      return res.status(403).json({ authorized: false, error: 'Voucher has expired / মেয়াদ শেষ হয়েছে' });
    }

    const normalizedMac = (client_mac || 'AA:BB:CC:11:22:33').toUpperCase().trim();
    const normalizedIp = (client_ip || '192.168.10.105').trim();

    if (voucher.status === 'unused') {
      if (plan && sub.vouchers_used_this_cycle >= plan.monthly_voucher_limit) {
        return res.status(403).json({ authorized: false, error: 'Operator monthly voucher quota exceeded' });
      }
      voucher.status = 'active';
      voucher.router_id = router.id;
      voucher.activated_at = new Date(now).toISOString();
      voucher.expires_at = new Date(now + voucher.validity_minutes * 60 * 1000).toISOString();
      sub.vouchers_used_this_cycle += 1;

      void dispatchOperatorTelegramAlert(
        router.user_id,
        'voucher_used',
        `<b>Voucher Activated</b>\nCode: <code>${voucher.code}</code>\nRouter: ${router.name}\nClient: <code>${normalizedMac}</code>`
      );
    }

    const existingForMac = db.hotspot_sessions.find(
      (s) => s.voucher_id === voucher.id && s.client_mac === normalizedMac && s.is_active
    );
    const activeSessions = db.hotspot_sessions.filter((s) => s.voucher_id === voucher.id && s.is_active);
    if (!existingForMac && activeSessions.length >= voucher.max_devices) {
      return res.status(403).json({
        authorized: false,
        error: `Max ${voucher.max_devices} device(s) already connected with this code`,
      });
    }

    if (!existingForMac) {
      db.hotspot_sessions.unshift({
        id: generateId('ses'),
        user_id: router.user_id,
        voucher_id: voucher.id,
        router_id: router.id,
        client_mac: normalizedMac,
        client_ip: normalizedIp,
        bytes_in: 0,
        bytes_out: 0,
        started_at: new Date(now).toISOString(),
        expires_at: voucher.expires_at!,
        is_active: true,
      });
    }

    saveDb(db);
    const remainingSeconds = Math.max(
      60,
      Math.floor((new Date(voucher.expires_at!).getTime() - Date.now()) / 1000)
    );

    return res.json({
      authorized: true,
      voucher_code: voucher.code,
      download_kbps: voucher.download_kbps,
      upload_kbps: voucher.upload_kbps,
      session_timeout_seconds: remainingSeconds,
    });
  });

  // =========================================================================
  // OPERATOR TENANT ENDPOINTS (Strictly scoped by req.authUser.id)
  // =========================================================================
  app.get('/api/operator/overview', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const uid = req.authUser!.id;
    const baseUrl = getBaseUrl(req);

    const routers = db.routers.filter((r) => r.user_id === uid);
    const vouchers = db.vouchers.filter((v) => v.user_id === uid);
    const sessions = db.hotspot_sessions.filter((s) => s.user_id === uid && s.is_active);
    const wifi_packages = db.wifi_packages.filter((p) => p.user_id === uid);
    const wifi_orders = db.wifi_orders
      .filter((o) => o.user_id === uid)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const payments = db.payments
      .filter((p) => p.user_id === uid)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    const activeSub =
      db.subscriptions.find((s) => s.user_id === uid && s.status === 'active') ||
      db.subscriptions.find((s) => s.user_id === uid) ||
      null;
    const plan = activeSub ? db.plans.find((p) => p.id === activeSub.plan_id) || null : null;
    const telegram = db.telegram_configs.find((t) => t.user_id === uid) || {
      id: '',
      user_id: uid,
      bot_token: '',
      chat_id: '',
      notify_router_offline: true,
      notify_voucher_used: true,
      notify_subscription_expiry: true,
      is_active: false,
      last_tested_at: null,
    };

    const packageSalesBdt = wifi_orders
      .filter((o) => o.status === 'approved')
      .reduce((sum, o) => sum + o.amount_bdt, 0);

    return res.json({
      base_url: baseUrl,
      bkash_number: req.authUser!.bkash_number,
      nagad_number: req.authUser!.nagad_number,
      auto_delete_expired_vouchers: Boolean(req.authUser!.auto_delete_expired_vouchers),
      subscription: activeSub,
      plan,
      plans: db.plans,
      router_models: db.router_models,
      routers,
      vouchers,
      wifi_packages,
      wifi_orders,
      sessions,
      payments,
      telegram,
      kpis: {
        total_routers: routers.length,
        online_routers: routers.filter((r) => r.status === 'online').length,
        active_vouchers: vouchers.filter((v) => v.status === 'active').length,
        unused_vouchers: vouchers.filter((v) => v.status === 'unused').length,
        connected_clients: sessions.length,
        pending_orders: wifi_orders.filter((o) => o.status === 'pending').length,
        package_sales_bdt: packageSalesBdt,
      },
    });
  });

  app.put('/api/operator/payment-numbers', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const { bkash_number, nagad_number } = req.body as Record<string, string>;
    if (bkash_number !== undefined) user.bkash_number = bkash_number.trim();
    if (nagad_number !== undefined) user.nagad_number = nagad_number.trim();
    saveDb(db);
    return res.json({ bkash_number: user.bkash_number, nagad_number: user.nagad_number });
  });

  app.post('/api/operator/packages', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const {
      name_en,
      name_bn,
      validity_minutes = 1440,
      price_bdt = 10,
      download_mbps = 10,
      upload_mbps = 5,
      max_devices = 1,
    } = req.body as Record<string, unknown>;

    if (!String(name_en || '').trim() || !String(name_bn || '').trim()) {
      return res.status(400).json({ error: 'English and Bengali package names are required.' });
    }

    const pkg = {
      id: generateId('pkg'),
      user_id: req.authUser!.id,
      name_en: String(name_en).trim(),
      name_bn: String(name_bn).trim(),
      validity_minutes: Math.max(15, Number(validity_minutes) || 1440),
      price_bdt: Math.max(1, Number(price_bdt) || 10),
      download_mbps: Math.max(1, Number(download_mbps) || 10),
      upload_mbps: Math.max(1, Number(upload_mbps) || 5),
      max_devices: Math.max(1, Number(max_devices) || 1),
      is_active: true,
    };
    db.wifi_packages.push(pkg);
    saveDb(db);
    return res.status(201).json({ package: pkg });
  });

  app.put('/api/operator/packages/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const pkg = db.wifi_packages.find((p) => p.id === req.params.id && p.user_id === req.authUser!.id);
    if (!pkg) return res.status(404).json({ error: 'Package not found' });

    const { price_bdt, download_mbps, validity_minutes, is_active } = req.body as Record<string, unknown>;
    if (price_bdt !== undefined) pkg.price_bdt = Math.max(1, Number(price_bdt));
    if (download_mbps !== undefined) pkg.download_mbps = Math.max(1, Number(download_mbps));
    if (validity_minutes !== undefined) pkg.validity_minutes = Math.max(15, Number(validity_minutes));
    if (is_active !== undefined) pkg.is_active = Boolean(is_active);
    saveDb(db);
    return res.json({ package: pkg });
  });

  app.delete('/api/operator/packages/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const idx = db.wifi_packages.findIndex((p) => p.id === req.params.id && p.user_id === req.authUser!.id);
    if (idx === -1) return res.status(404).json({ error: 'Package not found' });
    db.wifi_packages.splice(idx, 1);
    saveDb(db);
    return res.json({ ok: true });
  });

  app.post('/api/operator/orders/:id/approve', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const owns = db.wifi_orders.some((o) => o.id === req.params.id && o.user_id === req.authUser!.id);
    if (!owns) return res.status(404).json({ error: 'Order not found' });

    const result = approveWifiOrder(req.params.id, `Dashboard (${req.authUser!.name})`);
    if (!result.ok) return res.status(400).json({ error: result.error });
    return res.json({ order: result.order });
  });

  app.post('/api/operator/orders/:id/reject', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const owns = db.wifi_orders.some((o) => o.id === req.params.id && o.user_id === req.authUser!.id);
    if (!owns) return res.status(404).json({ error: 'Order not found' });

    const result = rejectWifiOrder(req.params.id, `Dashboard (${req.authUser!.name})`);
    if (!result.ok) return res.status(400).json({ error: result.error });
    return res.json({ order: result.order });
  });

  app.post('/api/operator/routers', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const uid = req.authUser!.id;
    const { name, hotspot_title, router_model_id, mac_address, lan_ip } = req.body as Record<string, string>;

    if (!name?.trim() || !router_model_id || !mac_address?.trim()) {
      return res.status(400).json({ error: 'Router name, model, and MAC address are required.' });
    }
    const model = db.router_models.find((m) => m.id === router_model_id);
    if (!model) {
      return res.status(400).json({ error: 'Selected router model not found.' });
    }
    if (!model.is_supported) {
      return res.status(400).json({
        error: `${model.brand} ${model.model_name} (${model.hardware_version}) is not supported (4MB Flash / EOL). Choose a 16MB+ RAM / 8MB+ Flash OpenWrt model.`,
      });
    }

    const sub = db.subscriptions.find((s) => s.user_id === uid && s.status === 'active');
    const plan = sub ? db.plans.find((p) => p.id === sub.plan_id) : db.plans[0];
    const currentCount = db.routers.filter((r) => r.user_id === uid).length;
    if (plan && currentCount >= plan.max_routers) {
      return res.status(403).json({
        error: `Router limit reached (${currentCount}/${plan.max_routers}) for your ${plan.name} plan. Upgrade via bKash/Nagad to add more routers.`,
      });
    }

    const cleanMac = mac_address.trim().toUpperCase();
    const newRouter = {
      id: generateId('rtr'),
      user_id: uid,
      router_model_id: model.id,
      name: name.trim(),
      hotspot_title: (hotspot_title || req.authUser!.business_name || name).trim(),
      mac_address: cleanMac,
      device_token: generateDeviceToken(),
      firmware_info: `OpenWrt ${model.openwrt_version}`,
      ram_total_mb: model.min_ram_mb,
      lan_ip: (lan_ip || '192.168.1.1').trim(),
      last_heartbeat_at: null,
      status: 'offline' as const,
      created_at: new Date().toISOString(),
    };

    db.routers.unshift(newRouter);
    saveDb(db);
    return res.status(201).json({ router: newRouter });
  });

  app.post('/api/operator/routers/:id/simulate-heartbeat', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const router = db.routers.find((r) => r.id === req.params.id && r.user_id === req.authUser!.id);
    if (!router) return res.status(404).json({ error: 'Router not found' });

    router.status = 'online';
    router.last_heartbeat_at = new Date().toISOString();
    saveDb(db);
    return res.json({ router });
  });

  app.delete('/api/operator/routers/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const uid = req.authUser!.id;
    const idx = db.routers.findIndex((r) => r.id === req.params.id && r.user_id === uid);
    if (idx === -1) return res.status(404).json({ error: 'Router not found' });

    const [removed] = db.routers.splice(idx, 1);
    db.hotspot_sessions = db.hotspot_sessions.filter((s) => s.router_id !== removed.id);
    saveDb(db);
    return res.json({ ok: true });
  });

  app.post('/api/operator/vouchers', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const uid = req.authUser!.id;
    const {
      count = 1,
      prefix = '',
      validity_minutes = 1440,
      download_mbps = 10,
      upload_mbps = 5,
      max_devices = 1,
      price_bdt = 20,
      router_id = null,
    } = req.body as {
      count?: number;
      prefix?: string;
      validity_minutes?: number;
      download_mbps?: number;
      upload_mbps?: number;
      max_devices?: number;
      price_bdt?: number;
      router_id?: string | null;
    };

    const qty = Math.min(Math.max(1, Number(count) || 1), 100);
    const sub = db.subscriptions.find((s) => s.user_id === uid && s.status === 'active');
    const plan = sub ? db.plans.find((p) => p.id === sub.plan_id) : db.plans[0];
    const totalOwned = db.vouchers.filter((v) => v.user_id === uid).length;

    if (plan && totalOwned + qty > plan.monthly_voucher_limit + 50) {
      return res.status(403).json({
        error: `Exceeds ${plan.name} monthly voucher quota (${plan.monthly_voucher_limit}).`,
      });
    }

    if (router_id) {
      const ownsRouter = db.routers.some((r) => r.id === router_id && r.user_id === uid);
      if (!ownsRouter) return res.status(403).json({ error: 'Invalid router selection.' });
    }

    const cleanPrefix = (prefix || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    const created = [];
    const now = new Date().toISOString();

    for (let i = 0; i < qty; i++) {
      let code = `${cleanPrefix}${generateVoucherCode(cleanPrefix ? 6 : 8)}`;
      while (db.vouchers.some((v) => v.user_id === uid && v.code === code)) {
        code = `${cleanPrefix}${generateVoucherCode(cleanPrefix ? 6 : 8)}`;
      }
      const voucher = {
        id: generateId('vch'),
        user_id: uid,
        router_id: router_id || null,
        code,
        validity_minutes: Math.max(15, Number(validity_minutes) || 1440),
        download_kbps: Math.max(512, Math.round((Number(download_mbps) || 10) * 1024)),
        upload_kbps: Math.max(256, Math.round((Number(upload_mbps) || 5) * 1024)),
        max_devices: Math.min(10, Math.max(1, Number(max_devices) || 1)),
        price_bdt: Math.max(0, Number(price_bdt) || 0),
        status: 'unused' as const,
        activated_at: null,
        expires_at: null,
        created_at: now,
      };
      db.vouchers.unshift(voucher);
      created.push(voucher);
    }

    saveDb(db);
    return res.status(201).json({ vouchers: created });
  });

  app.put('/api/operator/voucher-settings', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const uid = req.authUser!.id;
    const user = db.users.find((u) => u.id === uid);
    if (!user) return res.status(404).json({ error: 'User not found' });

    const enabled = Boolean(req.body?.auto_delete_expired_vouchers);
    user.auto_delete_expired_vouchers = enabled;

    let deletedIds: string[] = [];
    if (enabled) {
      const nowMs = Date.now();
      const expired = db.vouchers.filter(
        (v) =>
          v.user_id === uid &&
          (v.status === 'expired' || (v.expires_at && new Date(v.expires_at).getTime() <= nowMs))
      );
      if (expired.length > 0) {
        const expSet = new Set(expired.map((v) => v.id));
        deletedIds = [...expSet];
        db.vouchers = db.vouchers.filter((v) => !expSet.has(v.id));
        db.hotspot_sessions = db.hotspot_sessions.filter((s) => !expSet.has(s.voucher_id));
      }
    }
    saveDb(db);
    return res.json({
      auto_delete_expired_vouchers: enabled,
      deleted_ids: deletedIds,
      deleted_count: deletedIds.length,
    });
  });

  app.post('/api/operator/vouchers/purge-expired', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const uid = req.authUser!.id;
    const nowMs = Date.now();
    const expired = db.vouchers.filter(
      (v) =>
        v.user_id === uid &&
        (v.status === 'expired' || (v.expires_at && new Date(v.expires_at).getTime() <= nowMs))
    );
    const expSet = new Set(expired.map((v) => v.id));
    db.vouchers = db.vouchers.filter((v) => !expSet.has(v.id));
    db.hotspot_sessions = db.hotspot_sessions.filter((s) => !expSet.has(s.voucher_id));
    saveDb(db);
    return res.json({ deleted_ids: [...expSet], deleted_count: expSet.size });
  });

  app.delete('/api/operator/vouchers/:id', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const uid = req.authUser!.id;
    const idx = db.vouchers.findIndex((v) => v.id === req.params.id && v.user_id === uid);
    if (idx === -1) return res.status(404).json({ error: 'Voucher not found' });
    const [removed] = db.vouchers.splice(idx, 1);
    db.hotspot_sessions = db.hotspot_sessions.filter((s) => s.voucher_id !== removed.id);
    saveDb(db);
    return res.json({ ok: true });
  });

  app.post('/api/operator/sessions/:id/disconnect', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const ses = db.hotspot_sessions.find((s) => s.id === req.params.id && s.user_id === req.authUser!.id);
    if (!ses) return res.status(404).json({ error: 'Session not found' });
    ses.is_active = false;
    ses.expires_at = new Date().toISOString();
    saveDb(db);
    return res.json({ ok: true });
  });

  app.post('/api/operator/payments', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const uid = req.authUser!.id;
    const { plan_id, method, sender_number, transaction_id } = req.body as {
      plan_id?: string;
      method?: PaymentMethod;
      sender_number?: string;
      transaction_id?: string;
    };

    const plan = db.plans.find((p) => p.id === plan_id);
    if (!plan || plan.is_free) {
      return res.status(400).json({ error: 'Please select a valid paid plan to submit bKash/Nagad payment.' });
    }
    if (method !== 'bkash' && method !== 'nagad') {
      return res.status(400).json({ error: 'Payment method must be bkash or nagad.' });
    }
    if (!sender_number?.trim() || !transaction_id?.trim()) {
      return res.status(400).json({ error: 'Sender mobile number and TrxID are required.' });
    }

    const cleanTrx = transaction_id.trim().toUpperCase();
    if (db.payments.some((p) => p.transaction_id === cleanTrx)) {
      return res.status(409).json({ error: 'This Transaction ID (TrxID) has already been submitted.' });
    }

    const payment = {
      id: generateId('pay'),
      user_id: uid,
      plan_id: plan.id,
      method,
      sender_number: sender_number.trim(),
      transaction_id: cleanTrx,
      amount_bdt: plan.price_bdt,
      status: 'pending' as const,
      admin_note: '',
      created_at: new Date().toISOString(),
      reviewed_at: null,
    };

    db.payments.unshift(payment);
    saveDb(db);
    return res.status(201).json({ payment });
  });

  app.put('/api/operator/telegram', requireAuth, (req: AuthedRequest, res) => {
    const db = getDb();
    const uid = req.authUser!.id;
    const {
      bot_token = '',
      chat_id = '',
      notify_router_offline = true,
      notify_voucher_used = true,
      notify_subscription_expiry = true,
      is_active = false,
    } = req.body as Record<string, unknown>;

    let cfg = db.telegram_configs.find((t) => t.user_id === uid);
    if (!cfg) {
      cfg = {
        id: generateId('tg'),
        user_id: uid,
        bot_token: '',
        chat_id: '',
        notify_router_offline: true,
        notify_voucher_used: true,
        notify_subscription_expiry: true,
        is_active: false,
        last_tested_at: null,
        last_update_offset: 0,
      };
      db.telegram_configs.push(cfg);
    }

    cfg.bot_token = String(bot_token).trim();
    cfg.chat_id = String(chat_id).trim();
    cfg.notify_router_offline = Boolean(notify_router_offline);
    cfg.notify_voucher_used = Boolean(notify_voucher_used);
    cfg.notify_subscription_expiry = Boolean(notify_subscription_expiry);
    cfg.is_active = Boolean(is_active);
    saveDb(db);

    return res.json({ telegram: cfg });
  });

  app.post('/api/operator/telegram/test', requireAuth, async (req: AuthedRequest, res) => {
    const db = getDb();
    const uid = req.authUser!.id;
    const cfg = db.telegram_configs.find((t) => t.user_id === uid);
    const botToken = String(req.body?.bot_token ?? cfg?.bot_token ?? '').trim();
    const chatId = String(req.body?.chat_id ?? cfg?.chat_id ?? '').trim();

    const message = `<b>Raihan WiFi Zone — Test Alert</b>\nOperator: ${req.authUser!.business_name}\nTelegram Bot is connected! You will now receive WiFi package orders with Approve/Reject buttons here.`;
    const result = await sendTelegramMessage(botToken, chatId, message);

    if (result.ok && cfg) {
      cfg.last_tested_at = new Date().toISOString();
      cfg.bot_token = botToken;
      cfg.chat_id = chatId;
      cfg.is_active = true;
      saveDb(db);
    }

    return res.status(result.ok ? 200 : 400).json(result);
  });

  // =========================================================================
  // SUPER ADMIN ENDPOINTS
  // =========================================================================
  app.get('/api/admin/overview', requireAuth, requireAdmin, (_req, res) => {
    const db = getDb();
    const users = db.users.map((u) => {
      const sub = db.subscriptions.find((s) => s.user_id === u.id && s.status === 'active');
      const plan = sub ? db.plans.find((p) => p.id === sub.plan_id) : null;
      return {
        ...sanitizeUser(u),
        plan_name: plan?.name || 'None',
        router_count: db.routers.filter((r) => r.user_id === u.id).length,
        voucher_count: db.vouchers.filter((v) => v.user_id === u.id).length,
      };
    });

    const payments = db.payments
      .map((p) => {
        const user = db.users.find((u) => u.id === p.user_id);
        const plan = db.plans.find((pl) => pl.id === p.plan_id);
        return {
          ...p,
          user_name: user?.name || 'Unknown',
          user_email: user?.email || '',
          plan_name: plan?.name || 'Plan',
        };
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    const wifi_orders = db.wifi_orders
      .map((o) => {
        const owner = db.users.find((u) => u.id === o.user_id);
        const router = db.routers.find((r) => r.id === o.router_id);
        return {
          ...o,
          operator_name: owner?.business_name || owner?.name || 'Operator',
          router_name: router?.name || 'Router',
        };
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    const totalRevenueBdt = db.payments
      .filter((p) => p.status === 'approved')
      .reduce((sum, p) => sum + p.amount_bdt, 0);

    const totalPackageSalesBdt = db.wifi_orders
      .filter((o) => o.status === 'approved')
      .reduce((sum, o) => sum + o.amount_bdt, 0);

    const routers = db.routers.map((r) => {
      const owner = db.users.find((u) => u.id === r.user_id);
      return {
        ...r,
        operator_name: owner?.business_name || owner?.name || 'Operator',
      };
    });

    return res.json({
      users,
      payments,
      wifi_orders,
      plans: db.plans,
      router_models: db.router_models,
      super_admins: db.super_admins || [],
      routers,
      analytics: {
        total_operators: db.users.filter((u) => u.role === 'operator').length,
        total_routers: db.routers.length,
        online_routers: db.routers.filter((r) => r.status === 'online').length,
        pending_payments: db.payments.filter((p) => p.status === 'pending').length,
        pending_wifi_orders: db.wifi_orders.filter((o) => o.status === 'pending').length,
        total_revenue_bdt: totalRevenueBdt,
        total_package_sales_bdt: totalPackageSalesBdt,
        active_sessions: db.hotspot_sessions.filter((s) => s.is_active).length,
      },
    });
  });

  app.get('/api/admin/super-admins', requireAuth, requireAdmin, (_req, res) => {
    const db = getDb();
    return res.json({ super_admins: db.super_admins || [] });
  });

  app.post('/api/admin/super-admins', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const { email, username } = req.body as { email?: string; username?: string };
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanUsername = (username || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanUsername || cleanUsername.length < 3) {
      return res.status(400).json({ error: 'Valid Gmail address and username (min 3 chars) are required.' });
    }
    const db = getDb();
    db.super_admins = db.super_admins || [];
    if (db.super_admins.some((sa) => sa.email.toLowerCase() === cleanEmail)) {
      return res.status(409).json({ error: 'This Gmail is already on the Super Admin allowlist.' });
    }
    const entry = {
      email: cleanEmail,
      username: cleanUsername,
      added_by: req.authUser!.email,
      created_at: new Date().toISOString(),
    };
    db.super_admins.push(entry);
    const existingUser = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (existingUser) {
      existingUser.role = 'admin';
    }
    saveDb(db);
    return res.status(201).json({ entry });
  });

  app.delete('/api/admin/super-admins/:email', requireAuth, requireAdmin, (req, res) => {
    const targetEmail = decodeURIComponent(req.params.email || '').trim().toLowerCase();
    if (targetEmail === 'argtamiss@gmail.com') {
      return res.status(403).json({ error: 'Primary Super Admin (argtamiss@gmail.com) cannot be removed.' });
    }
    const db = getDb();
    db.super_admins = (db.super_admins || []).filter((sa) => sa.email.toLowerCase() !== targetEmail);
    const existingUser = db.users.find((u) => u.email.toLowerCase() === targetEmail);
    if (existingUser) {
      existingUser.role = 'operator';
    }
    saveDb(db);
    return res.json({ ok: true });
  });

  app.post('/api/admin/payments/:id/review', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const payment = db.payments.find((p) => p.id === req.params.id);
    if (!payment) return res.status(404).json({ error: 'Payment not found' });

    const { decision, admin_note = '' } = req.body as { decision?: 'approved' | 'rejected'; admin_note?: string };
    if (decision !== 'approved' && decision !== 'rejected') {
      return res.status(400).json({ error: 'decision must be approved or rejected' });
    }

    payment.status = decision;
    payment.admin_note = admin_note.trim() || (decision === 'approved' ? 'Verified & activated' : 'TrxID mismatch');
    payment.reviewed_at = new Date().toISOString();

    if (decision === 'approved') {
      const plan = db.plans.find((pl) => pl.id === payment.plan_id);
      if (plan) {
        for (const sub of db.subscriptions) {
          if (sub.user_id === payment.user_id && sub.status === 'active') {
            sub.status = 'expired';
          }
        }
        const now = Date.now();
        db.subscriptions.unshift({
          id: generateId('sub'),
          user_id: payment.user_id,
          plan_id: plan.id,
          starts_at: new Date(now).toISOString(),
          ends_at: new Date(now + plan.duration_days * 86400 * 1000).toISOString(),
          vouchers_used_this_cycle: 0,
          status: 'active',
        });
      }
    }

    saveDb(db);
    return res.json({ payment });
  });

  app.post('/api/admin/orders/:id/review', requireAuth, requireAdmin, (req, res) => {
    const { decision } = req.body as { decision?: 'approved' | 'rejected' };
    if (decision === 'approved') {
      const result = approveWifiOrder(req.params.id, 'Super Admin');
      if (!result.ok) return res.status(400).json({ error: result.error });
      return res.json({ order: result.order });
    }
    if (decision === 'rejected') {
      const result = rejectWifiOrder(req.params.id, 'Super Admin');
      if (!result.ok) return res.status(400).json({ error: result.error });
      return res.json({ order: result.order });
    }
    return res.status(400).json({ error: 'decision must be approved or rejected' });
  });

  app.post('/api/admin/users/:id/toggle-status', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user || user.role === 'admin') {
      return res.status(400).json({ error: 'Cannot modify admin or missing user' });
    }
    user.status = user.status === 'active' ? 'suspended' : 'active';
    saveDb(db);
    return res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/admin/router-models', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const {
      brand,
      model_name,
      hardware_version = 'v1',
      min_ram_mb = 64,
      flash_mb = 8,
      architecture = 'ramips/mt7621',
      openwrt_version = '23.05.5',
      openwrt_firmware_url = 'https://firmware-selector.openwrt.org/',
      is_supported = true,
      notes = '',
    } = req.body as Record<string, unknown>;

    if (!brand || !model_name) {
      return res.status(400).json({ error: 'Brand and model name are required.' });
    }

    const model = {
      id: generateId('rm'),
      brand: String(brand).trim(),
      model_name: String(model_name).trim(),
      hardware_version: String(hardware_version).trim(),
      min_ram_mb: Number(min_ram_mb) || 64,
      flash_mb: Number(flash_mb) || 8,
      architecture: String(architecture).trim(),
      openwrt_version: String(openwrt_version).trim(),
      openwrt_firmware_url: String(openwrt_firmware_url).trim(),
      is_supported: Boolean(is_supported),
      notes: String(notes).trim(),
    };

    db.router_models.unshift(model);
    saveDb(db);
    return res.status(201).json({ model });
  });

  app.put('/api/admin/plans/:id', requireAuth, requireAdmin, (req, res) => {
    const db = getDb();
    const plan = db.plans.find((p) => p.id === req.params.id);
    if (!plan) return res.status(404).json({ error: 'Plan not found' });

    const { price_bdt, max_routers, monthly_voucher_limit, duration_days } = req.body as Record<string, number>;
    if (price_bdt !== undefined) plan.price_bdt = Math.max(0, Number(price_bdt));
    if (max_routers !== undefined) plan.max_routers = Math.max(1, Number(max_routers));
    if (monthly_voucher_limit !== undefined) plan.monthly_voucher_limit = Math.max(10, Number(monthly_voucher_limit));
    if (duration_days !== undefined) plan.duration_days = Math.max(1, Number(duration_days));
    saveDb(db);
    return res.json({ plan });
  });

  // =========================================================================
  // VITE DEV MIDDLEWARE / STATIC PRODUCTION SERVING
  // =========================================================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Raihan WiFi Zone server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
