import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSchema, User, WifiPackage } from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'raihan_wifi_db.json');

export const LOCKED_SUPER_ADMIN_EMAILS = [
  'argtamiss@gmail.com',
  'mdraihanakash06@gmail.com',
] as const;

const LOCKED_SUPER_ADMIN_DEFAULT_PASS = 'Raihan@2020@';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function generateDeviceToken(): string {
  return `rwz_${crypto.randomBytes(14).toString('hex')}`;
}

export function generateVoucherCode(length = 8): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let out = '';
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function createDefaultWifiPackagesForUser(userId: string): WifiPackage[] {
  return [
    {
      id: generateId('pkg'),
      user_id: userId,
      name_en: '1 Day Pass',
      name_bn: '১ দিন আনলিমিটেড',
      validity_minutes: 1440,
      price_bdt: 10,
      download_mbps: 10,
      upload_mbps: 5,
      max_devices: 1,
      is_active: true,
    },
    {
      id: generateId('pkg'),
      user_id: userId,
      name_en: '3 Days Pass',
      name_bn: '৩ দিন সুপার স্পিড',
      validity_minutes: 4320,
      price_bdt: 20,
      download_mbps: 10,
      upload_mbps: 5,
      max_devices: 1,
      is_active: true,
    },
    {
      id: generateId('pkg'),
      user_id: userId,
      name_en: '7 Days Weekly',
      name_bn: '৭ দিন সাপ্তাহিক',
      validity_minutes: 10080,
      price_bdt: 50,
      download_mbps: 12,
      upload_mbps: 6,
      max_devices: 1,
      is_active: true,
    },
    {
      id: generateId('pkg'),
      user_id: userId,
      name_en: '15 Days Half-Month',
      name_bn: '১৫ দিন পনেরো দিনের',
      validity_minutes: 21600,
      price_bdt: 80,
      download_mbps: 15,
      upload_mbps: 8,
      max_devices: 2,
      is_active: true,
    },
    {
      id: generateId('pkg'),
      user_id: userId,
      name_en: '30 Days Monthly',
      name_bn: '৩০ দিন মাসিক প্যাক',
      validity_minutes: 43200,
      price_bdt: 100,
      download_mbps: 20,
      upload_mbps: 10,
      max_devices: 2,
      is_active: true,
    },
  ];
}

function buildSeedDatabase(): DatabaseSchema {
  const now = Date.now();
  const iso = (offsetMs = 0) => new Date(now + offsetMs).toISOString();

  const adminId = 'usr_admin_01';
  const admin2Id = 'usr_admin_02';
  const operatorId = 'usr_op_raihan';
  const operator2Id = 'usr_op_karim';

  const users: User[] = [
    {
      id: adminId,
      name: 'Super Admin',
      email: 'argtamiss@gmail.com',
      phone: '01700-000001',
      password_hash: hashPassword(LOCKED_SUPER_ADMIN_DEFAULT_PASS),
      role: 'admin',
      status: 'active',
      business_name: 'Raihan WiFi Zone HQ',
      bkash_number: '01711-000999',
      nagad_number: '01811-000999',
      created_at: iso(-60 * 86400 * 1000),
    },
    {
      id: admin2Id,
      name: 'Raihan Akash (Super Admin)',
      email: 'mdraihanakash06@gmail.com',
      phone: '01700-000002',
      password_hash: hashPassword(LOCKED_SUPER_ADMIN_DEFAULT_PASS),
      role: 'admin',
      status: 'active',
      business_name: 'Raihan WiFi Zone HQ',
      bkash_number: '01711-000999',
      nagad_number: '01811-000999',
      created_at: iso(-60 * 86400 * 1000),
    },
    {
      id: operatorId,
      name: 'Raihan Ahmed',
      email: 'raihan@raihanwifi.com',
      phone: '01711-223344',
      password_hash: hashPassword('Operator@1234'),
      role: 'operator',
      status: 'active',
      business_name: 'Raihan Cyber & Hotspot Zone',
      bkash_number: '01711-223344',
      nagad_number: '01811-223344',
      created_at: iso(-28 * 86400 * 1000),
    },
    {
      id: operator2Id,
      name: 'Karim Uddin',
      email: 'karim@dhakawifi.com',
      phone: '01819-556677',
      password_hash: hashPassword('Operator@1234'),
      role: 'operator',
      status: 'active',
      business_name: 'Mirpur Student WiFi',
      bkash_number: '01819-556677',
      nagad_number: '01919-556677',
      created_at: iso(-12 * 86400 * 1000),
    },
  ];

  const router_models = [
    {
      id: 'rm_archer_c6_v3',
      brand: 'TP-Link',
      model_name: 'Archer C6',
      hardware_version: 'v3 / v3.2',
      min_ram_mb: 128,
      flash_mb: 16,
      architecture: 'ramips/mt7621',
      openwrt_version: '23.05.5 / 24.10',
      openwrt_firmware_url: 'https://firmware-selector.openwrt.org/?version=23.05.5&target=ramips%2Fmt7621&id=tplink_archer-c6-v3',
      is_supported: true,
      notes: 'Best value Gigabit Dual-Band router in BD. Runs smoothly with full tc QoS.',
    },
    {
      id: 'rm_archer_c50_v4',
      brand: 'TP-Link',
      model_name: 'Archer C50',
      hardware_version: 'v4 / v5 / v6',
      min_ram_mb: 64,
      flash_mb: 8,
      architecture: 'ramips/mt76x8',
      openwrt_version: '23.05.5',
      openwrt_firmware_url: 'https://firmware-selector.openwrt.org/?version=23.05.5&target=ramips%2Fmt76x8&id=tplink_archer-c50-v4',
      is_supported: true,
      notes: 'Popular budget dual-band hotspot router. Lightweight uhttpd portal fits easily in 8MB flash.',
    },
    {
      id: 'rm_wr841n_v13',
      brand: 'TP-Link',
      model_name: 'TL-WR841N',
      hardware_version: 'v13 / v14',
      min_ram_mb: 64,
      flash_mb: 8,
      architecture: 'ramips/mt76x8',
      openwrt_version: '22.03.7 / 23.05.5',
      openwrt_firmware_url: 'https://firmware-selector.openwrt.org/?version=23.05.5&target=ramips%2Fmt76x8&id=tplink_tl-wr841n-v13',
      is_supported: true,
      notes: 'Only v13/v14 (64MB RAM, 8MB flash) supported. Older v8–v12 (4MB flash) are not recommended.',
    },
    {
      id: 'rm_wr841n_v11',
      brand: 'TP-Link',
      model_name: 'TL-WR841N (Legacy)',
      hardware_version: 'v8 - v12',
      min_ram_mb: 32,
      flash_mb: 4,
      architecture: 'ath79/tiny',
      openwrt_version: '19.07.10 (EOL)',
      openwrt_firmware_url: 'https://openwrt.org/supported_devices/432_warning',
      is_supported: false,
      notes: '4MB Flash is too small for modern OpenWrt 23.05+. Upgrade to v13+ or Archer C50/C6.',
    },
    {
      id: 'rm_mi_4a_giga',
      brand: 'Xiaomi',
      model_name: 'Mi Router 4A Gigabit',
      hardware_version: 'R4AG / v1 / v2',
      min_ram_mb: 128,
      flash_mb: 16,
      architecture: 'ramips/mt7621',
      openwrt_version: '23.05.5 / 24.10',
      openwrt_firmware_url: 'https://firmware-selector.openwrt.org/?version=23.05.5&target=ramips%2Fmt7621&id=xiaomi_mi-router-4a-gigabit',
      is_supported: true,
      notes: 'High performance MT7621 CPU, handles 50+ concurrent hotspot users easily.',
    },
    {
      id: 'rm_cudy_wr1300',
      brand: 'Cudy',
      model_name: 'WR1300 / WR2100',
      hardware_version: 'v1 / v2',
      min_ram_mb: 128,
      flash_mb: 16,
      architecture: 'ramips/mt7621',
      openwrt_version: '23.05.5 / 24.10',
      openwrt_firmware_url: 'https://firmware-selector.openwrt.org/?version=23.05.5&target=ramips%2Fmt7621&id=cudy_wr1300',
      is_supported: true,
      notes: 'Factory web UI allows direct OpenWrt sysupgrade upload without TFTP.',
    },
    {
      id: 'rm_mercusys_mr70x',
      brand: 'Mercusys',
      model_name: 'MR70X (AX1800)',
      hardware_version: 'v1',
      min_ram_mb: 256,
      flash_mb: 16,
      architecture: 'ramips/mt7621',
      openwrt_version: '23.05.5 / 24.10',
      openwrt_firmware_url: 'https://firmware-selector.openwrt.org/?version=23.05.5&target=ramips%2Fmt7621&id=mercusys_mr70x',
      is_supported: true,
      notes: 'Wi-Fi 6 AX1800 powerhouse for busy cafes, dormitories, and market zones.',
    },
    {
      id: 'rm_gl_mt300n',
      brand: 'GL.iNet',
      model_name: 'GL-MT300N-V2 (Mango)',
      hardware_version: 'v2',
      min_ram_mb: 128,
      flash_mb: 16,
      architecture: 'ramips/mt76x8',
      openwrt_version: '23.05.5',
      openwrt_firmware_url: 'https://firmware-selector.openwrt.org/?version=23.05.5&target=ramips%2Fmt76x8&id=glinet_gl-mt300n-v2',
      is_supported: true,
      notes: 'Ships with OpenWrt pre-installed out of the box. Plug and run script.',
    },
    {
      id: 'rm_dlink_dir825',
      brand: 'D-Link',
      model_name: 'DIR-825',
      hardware_version: 'Rev. B1 / G1 / R1',
      min_ram_mb: 64,
      flash_mb: 16,
      architecture: 'ath79/generic',
      openwrt_version: '23.05.5',
      openwrt_firmware_url: 'https://firmware-selector.openwrt.org/?version=23.05.5&target=ath79%2Fgeneric&id=dlink_dir-825-b1',
      is_supported: true,
      notes: 'Durable dual-band router with reliable ath79 wireless driver.',
    },
    {
      id: 'rm_totolink_x5000r',
      brand: 'Totolink',
      model_name: 'X5000R (AX1800)',
      hardware_version: 'v1',
      min_ram_mb: 256,
      flash_mb: 16,
      architecture: 'ramips/mt7621',
      openwrt_version: '23.05.5',
      openwrt_firmware_url: 'https://firmware-selector.openwrt.org/?version=23.05.5&target=ramips%2Fmt7621&id=totolink_x5000r',
      is_supported: true,
      notes: 'Supports 80+ simultaneous Wi-Fi 6 clients with clean bandwidth shaping.',
    },
  ];

  const plans = [
    {
      id: 'plan_free',
      name: 'Free Starter',
      name_bn: 'ফ্রি স্টার্টার',
      slug: 'free-starter',
      audience: 'For testing a single local hotspot',
      price_bdt: 0,
      duration_days: 30,
      max_routers: 1,
      monthly_voucher_limit: 50,
      is_free: true,
      features: [
        '1 OpenWrt Router Connected',
        '50 Vouchers per Month',
        'Lightweight Captive Portal (<10 KB)',
        'bKash/Nagad Package Checkout',
      ],
    },
    {
      id: 'plan_growth',
      name: 'Growth Hotspot',
      name_bn: 'গ্রোথ হটস্পট',
      slug: 'growth-hotspot',
      audience: 'For cafes, student hostels & shops',
      price_bdt: 490,
      duration_days: 30,
      max_routers: 5,
      monthly_voucher_limit: 1000,
      is_free: false,
      features: [
        'Up to 5 OpenWrt Routers',
        '1,000 Vouchers per Month',
        'Telegram 1-Tap Approve/Reject Buttons',
        'A4 & 58mm Thermal Voucher Printing',
      ],
    },
    {
      id: 'plan_pro',
      name: 'ISP Pro Zone',
      name_bn: 'আইএসপি প্রো জোন',
      slug: 'isp-pro-zone',
      audience: 'For multi-zone WiFi resellers & ISPs',
      price_bdt: 1490,
      duration_days: 30,
      max_routers: 25,
      monthly_voucher_limit: 10000,
      is_free: false,
      features: [
        'Up to 25 OpenWrt Routers',
        '10,000 Vouchers per Month',
        'Bulk CSV Export & Custom Packages',
        'Priority bKash / Nagad Activation',
      ],
    },
  ];

  const subscriptions = [
    {
      id: 'sub_admin_01',
      user_id: adminId,
      plan_id: 'plan_pro',
      starts_at: iso(-60 * 86400 * 1000),
      ends_at: iso(365 * 86400 * 1000),
      vouchers_used_this_cycle: 0,
      status: 'active' as const,
    },
    {
      id: 'sub_admin_02',
      user_id: admin2Id,
      plan_id: 'plan_pro',
      starts_at: iso(-60 * 86400 * 1000),
      ends_at: iso(365 * 86400 * 1000),
      vouchers_used_this_cycle: 0,
      status: 'active' as const,
    },
    {
      id: 'sub_raihan_01',
      user_id: operatorId,
      plan_id: 'plan_growth',
      starts_at: iso(-12 * 86400 * 1000),
      ends_at: iso(18 * 86400 * 1000),
      vouchers_used_this_cycle: 14,
      status: 'active' as const,
    },
    {
      id: 'sub_karim_01',
      user_id: operator2Id,
      plan_id: 'plan_free',
      starts_at: iso(-10 * 86400 * 1000),
      ends_at: iso(20 * 86400 * 1000),
      vouchers_used_this_cycle: 8,
      status: 'active' as const,
    },
  ];

  const payments = [
    {
      id: 'pay_01',
      user_id: operatorId,
      plan_id: 'plan_growth',
      method: 'bkash' as const,
      sender_number: '01711223344',
      transaction_id: 'BKH9X72M4Q',
      amount_bdt: 490,
      status: 'approved' as const,
      admin_note: 'Verified bKash merchant payment',
      created_at: iso(-12 * 86400 * 1000),
      reviewed_at: iso(-12 * 86400 * 1000 + 900 * 1000),
    },
    {
      id: 'pay_02',
      user_id: operator2Id,
      plan_id: 'plan_growth',
      method: 'nagad' as const,
      sender_number: '01819556677',
      transaction_id: 'NGD44K81LP',
      amount_bdt: 490,
      status: 'pending' as const,
      admin_note: '',
      created_at: iso(-2 * 3600 * 1000),
      reviewed_at: null,
    },
  ];

  const router1Id = 'rtr_raihan_cafe';
  const router2Id = 'rtr_raihan_hostel';
  const router3Id = 'rtr_karim_mirpur';

  const routers = [
    {
      id: router1Id,
      user_id: operatorId,
      router_model_id: 'rm_archer_c6_v3',
      name: 'Uttara Cafe Main Router',
      hotspot_title: 'Raihan WiFi Zone - Uttara',
      mac_address: 'B0:95:75:4A:12:9C',
      device_token: 'rwz_demo_uttara_c6_8812a',
      firmware_info: 'OpenWrt 23.05.5 r24106 · fw4',
      ram_total_mb: 128,
      lan_ip: '192.168.10.1',
      last_heartbeat_at: iso(-35 * 1000),
      status: 'online' as const,
      created_at: iso(-20 * 86400 * 1000),
    },
    {
      id: router2Id,
      user_id: operatorId,
      router_model_id: 'rm_archer_c50_v4',
      name: 'Student Mess Floor-2',
      hotspot_title: 'Raihan WiFi - Hostel',
      mac_address: '50:C7:BF:21:8D:04',
      device_token: 'rwz_demo_hostel_c50_4491b',
      firmware_info: 'OpenWrt 23.05.5 · fw4',
      ram_total_mb: 64,
      lan_ip: '192.168.20.1',
      last_heartbeat_at: iso(-24 * 60 * 1000),
      status: 'offline' as const,
      created_at: iso(-15 * 86400 * 1000),
    },
    {
      id: router3Id,
      user_id: operator2Id,
      router_model_id: 'rm_mi_4a_giga',
      name: 'Mirpur-10 Study Hub',
      hotspot_title: 'Mirpur Student WiFi',
      mac_address: '88:C3:97:71:3E:A0',
      device_token: 'rwz_demo_mirpur_4a_1120z',
      firmware_info: 'OpenWrt 24.10.0 · apk',
      ram_total_mb: 128,
      lan_ip: '192.168.1.1',
      last_heartbeat_at: iso(-20 * 1000),
      status: 'online' as const,
      created_at: iso(-9 * 86400 * 1000),
    },
  ];

  const raihanPackages = createDefaultWifiPackagesForUser(operatorId);
  const karimPackages = createDefaultWifiPackagesForUser(operator2Id);
  const wifi_packages = [...raihanPackages, ...karimPackages];

  const wifi_orders = [
    {
      id: 'ord_demo_01',
      user_id: operatorId,
      router_id: router1Id,
      package_id: raihanPackages[2].id,
      package_name: '7 Days Weekly (৭ দিন সাপ্তাহিক)',
      amount_bdt: 50,
      validity_minutes: 10080,
      download_kbps: 12288,
      upload_kbps: 6144,
      method: 'bkash' as const,
      sender_number: '01755889911',
      transaction_id: 'BKH77P29ZA',
      client_mac: '9C:B6:D0:41:2E:11',
      client_ip: '192.168.10.145',
      status: 'pending' as const,
      voucher_code: null,
      approved_by: null,
      telegram_message_id: null,
      created_at: iso(-8 * 60 * 1000),
      reviewed_at: null,
    },
  ];

  const vouchers = [
    {
      id: 'vch_01',
      user_id: operatorId,
      router_id: router1Id,
      code: 'RWZ24H99',
      validity_minutes: 1440,
      download_kbps: 10240,
      upload_kbps: 5120,
      max_devices: 1,
      price_bdt: 10,
      status: 'active' as const,
      activated_at: iso(-3 * 3600 * 1000),
      expires_at: iso(21 * 3600 * 1000),
      created_at: iso(-4 * 86400 * 1000),
    },
    {
      id: 'vch_02',
      user_id: operatorId,
      router_id: router1Id,
      code: 'RWZ7D500',
      validity_minutes: 10080,
      download_kbps: 12288,
      upload_kbps: 6144,
      max_devices: 2,
      price_bdt: 50,
      status: 'active' as const,
      activated_at: iso(-28 * 3600 * 1000),
      expires_at: iso(140 * 3600 * 1000),
      created_at: iso(-4 * 86400 * 1000),
    },
    {
      id: 'vch_03',
      user_id: operatorId,
      router_id: null,
      code: 'WIFI30D1',
      validity_minutes: 43200,
      download_kbps: 20480,
      upload_kbps: 10240,
      max_devices: 2,
      price_bdt: 100,
      status: 'unused' as const,
      activated_at: null,
      expires_at: null,
      created_at: iso(-2 * 86400 * 1000),
    },
    {
      id: 'vch_04',
      user_id: operatorId,
      router_id: null,
      code: 'CAFE3D88',
      validity_minutes: 4320,
      download_kbps: 10240,
      upload_kbps: 5120,
      max_devices: 1,
      price_bdt: 20,
      status: 'unused' as const,
      activated_at: null,
      expires_at: null,
      created_at: iso(-2 * 86400 * 1000),
    },
    {
      id: 'vch_05',
      user_id: operatorId,
      router_id: null,
      code: 'NET1D420',
      validity_minutes: 1440,
      download_kbps: 10240,
      upload_kbps: 5120,
      max_devices: 1,
      price_bdt: 10,
      status: 'unused' as const,
      activated_at: null,
      expires_at: null,
      created_at: iso(-1 * 86400 * 1000),
    },
    {
      id: 'vch_06',
      user_id: operatorId,
      router_id: router1Id,
      code: 'OLD9H112',
      validity_minutes: 540,
      download_kbps: 5120,
      upload_kbps: 2048,
      max_devices: 1,
      price_bdt: 10,
      status: 'expired' as const,
      activated_at: iso(-36 * 3600 * 1000),
      expires_at: iso(-27 * 3600 * 1000),
      created_at: iso(-5 * 86400 * 1000),
    },
    {
      id: 'vch_karim_01',
      user_id: operator2Id,
      router_id: router3Id,
      code: 'MRP9911A',
      validity_minutes: 1440,
      download_kbps: 10240,
      upload_kbps: 5120,
      max_devices: 1,
      price_bdt: 10,
      status: 'unused' as const,
      activated_at: null,
      expires_at: null,
      created_at: iso(-1 * 86400 * 1000),
    },
  ];

  const hotspot_sessions = [
    {
      id: 'ses_01',
      user_id: operatorId,
      voucher_id: 'vch_01',
      router_id: router1Id,
      client_mac: 'A4:83:E7:22:91:0F',
      client_ip: '192.168.10.114',
      bytes_in: 148291040,
      bytes_out: 24910220,
      started_at: iso(-3 * 3600 * 1000),
      expires_at: iso(21 * 3600 * 1000),
      is_active: true,
    },
    {
      id: 'ses_02',
      user_id: operatorId,
      voucher_id: 'vch_02',
      router_id: router1Id,
      client_mac: 'DC:A9:04:6B:19:44',
      client_ip: '192.168.10.128',
      bytes_in: 521940100,
      bytes_out: 68410200,
      started_at: iso(-28 * 3600 * 1000),
      expires_at: iso(140 * 3600 * 1000),
      is_active: true,
    },
    {
      id: 'ses_03',
      user_id: operator2Id,
      voucher_id: 'vch_karim_01',
      router_id: router3Id,
      client_mac: 'F4:5C:89:11:AB:33',
      client_ip: '192.168.1.142',
      bytes_in: 84210500,
      bytes_out: 12800100,
      started_at: iso(-45 * 60 * 1000),
      expires_at: iso(23 * 3600 * 1000),
      is_active: true,
    },
  ];

  const telegram_configs = [
    {
      id: 'tg_raihan_01',
      user_id: operatorId,
      bot_token: '',
      chat_id: '',
      notify_router_offline: true,
      notify_voucher_used: true,
      notify_subscription_expiry: true,
      is_active: false,
      last_tested_at: null,
      last_update_offset: 0,
    },
  ];

  return {
    users,
    router_models,
    plans,
    subscriptions,
    payments,
    routers,
    vouchers,
    wifi_packages: [
      ...createDefaultWifiPackagesForUser(adminId),
      ...createDefaultWifiPackagesForUser(admin2Id),
      ...wifi_packages,
    ],
    wifi_orders,
    hotspot_sessions,
    telegram_configs: [
      {
        id: 'tg_admin_01',
        user_id: adminId,
        bot_token: '',
        chat_id: '',
        notify_router_offline: true,
        notify_voucher_used: true,
        notify_subscription_expiry: true,
        is_active: false,
        last_tested_at: null,
        last_update_offset: 0,
      },
      {
        id: 'tg_admin_02',
        user_id: admin2Id,
        bot_token: '',
        chat_id: '',
        notify_router_offline: true,
        notify_voucher_used: true,
        notify_subscription_expiry: true,
        is_active: false,
        last_tested_at: null,
        last_update_offset: 0,
      },
      ...telegram_configs,
    ],
    auth_tokens: [],
    super_admins: [
      {
        email: 'argtamiss@gmail.com',
        username: 'argtamiss',
        added_by: 'system',
        created_at: iso(-60 * 86400 * 1000),
      },
      {
        email: 'mdraihanakash06@gmail.com',
        username: 'mdraihanakash06',
        added_by: 'system',
        created_at: iso(-60 * 86400 * 1000),
      },
    ],
  };
}

let cachedDb: DatabaseSchema | null = null;

export function getDb(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    cachedDb = buildSeedDatabase();
    saveDb(cachedDb);
    return cachedDb;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    // Backward-compatible migration & strict 2-admin lock
    let dirty = false;
    parsed.users = parsed.users || [];
    parsed.subscriptions = parsed.subscriptions || [];
    parsed.telegram_configs = parsed.telegram_configs || [];
    parsed.auth_tokens = parsed.auth_tokens || [];
    if (!parsed.wifi_packages) {
      parsed.wifi_packages = [];
      for (const u of parsed.users) {
        if (u.role === 'operator') {
          parsed.wifi_packages.push(...createDefaultWifiPackagesForUser(u.id));
        }
      }
      dirty = true;
    }
    if (!parsed.wifi_orders) {
      parsed.wifi_orders = [];
      dirty = true;
    }

    // Remove legacy admin@raihanwifi.com and revoke any tokens belonging to it
    const legacyAdmins = parsed.users.filter((u) => u.email.toLowerCase() === 'admin@raihanwifi.com');
    if (legacyAdmins.length > 0) {
      const legacyIds = new Set(legacyAdmins.map((u) => u.id));
      parsed.users = parsed.users.filter((u) => !legacyIds.has(u.id));
      parsed.auth_tokens = parsed.auth_tokens.filter((t) => !legacyIds.has(t.user_id));
      dirty = true;
    }

    const allowedSet = new Set<string>(LOCKED_SUPER_ADMIN_EMAILS);
    for (const u of parsed.users) {
      const cleanEmail = u.email.trim().toLowerCase();
      if (u.role === 'admin' && !allowedSet.has(cleanEmail)) {
        u.role = 'operator';
        dirty = true;
      }
      if (!u.bkash_number) {
        u.bkash_number = u.phone || '01711-000999';
        dirty = true;
      }
      if (!u.nagad_number) {
        u.nagad_number = u.phone || '01811-000999';
        dirty = true;
      }
    }

    // Ensure both locked Super Admin accounts exist with the configured password
    for (const saEmail of LOCKED_SUPER_ADMIN_EMAILS) {
      let saUser = parsed.users.find((u) => u.email.trim().toLowerCase() === saEmail);
      if (!saUser) {
        saUser = {
          id: saEmail === 'argtamiss@gmail.com' ? 'usr_admin_01' : 'usr_admin_02',
          name: saEmail === 'argtamiss@gmail.com' ? 'Super Admin' : 'Raihan Akash (Super Admin)',
          email: saEmail,
          phone: saEmail === 'argtamiss@gmail.com' ? '01700-000001' : '01700-000002',
          password_hash: hashPassword(LOCKED_SUPER_ADMIN_DEFAULT_PASS),
          role: 'admin',
          status: 'active',
          business_name: 'Raihan WiFi Zone HQ',
          bkash_number: '01711-000999',
          nagad_number: '01811-000999',
          created_at: new Date().toISOString(),
        };
        parsed.users.unshift(saUser);
        dirty = true;
      } else {
        if (saUser.role !== 'admin') {
          saUser.role = 'admin';
          dirty = true;
        }
        if (saUser.status !== 'active') {
          saUser.status = 'active';
          dirty = true;
        }
        if (!verifyPassword(LOCKED_SUPER_ADMIN_DEFAULT_PASS, saUser.password_hash)) {
          saUser.password_hash = hashPassword(LOCKED_SUPER_ADMIN_DEFAULT_PASS);
          dirty = true;
        }
      }

      if (!parsed.wifi_packages.some((p) => p.user_id === saUser.id)) {
        parsed.wifi_packages.push(...createDefaultWifiPackagesForUser(saUser.id));
        dirty = true;
      }
      if (!parsed.subscriptions.some((s) => s.user_id === saUser.id && s.status === 'active')) {
        const nowMs = Date.now();
        parsed.subscriptions.push({
          id: generateId('sub'),
          user_id: saUser.id,
          plan_id: 'plan_pro',
          starts_at: new Date(nowMs).toISOString(),
          ends_at: new Date(nowMs + 365 * 86400 * 1000).toISOString(),
          vouchers_used_this_cycle: 0,
          status: 'active',
        });
        dirty = true;
      }
      if (!parsed.telegram_configs.some((t) => t.user_id === saUser.id)) {
        parsed.telegram_configs.push({
          id: generateId('tg'),
          user_id: saUser.id,
          bot_token: '',
          chat_id: '',
          notify_router_offline: true,
          notify_voucher_used: true,
          notify_subscription_expiry: true,
          is_active: false,
          last_tested_at: null,
          last_update_offset: 0,
        });
        dirty = true;
      }
    }

    const expectedSuperAdmins = LOCKED_SUPER_ADMIN_EMAILS.map((email) => ({
      email,
      username: email.split('@')[0],
      added_by: 'system',
      created_at: new Date().toISOString(),
    }));
    const existingEmails = (parsed.super_admins || []).map((sa) => sa.email.toLowerCase());
    const needsSync =
      existingEmails.length !== LOCKED_SUPER_ADMIN_EMAILS.length ||
      LOCKED_SUPER_ADMIN_EMAILS.some((e, i) => existingEmails[i] !== e);
    if (needsSync) {
      parsed.super_admins = expectedSuperAdmins;
      dirty = true;
    }

    cachedDb = parsed as DatabaseSchema;
    if (dirty) saveDb(cachedDb);
    return cachedDb;
  } catch {
    cachedDb = buildSeedDatabase();
    saveDb(cachedDb);
    return cachedDb;
  }
}

export function saveDb(db: DatabaseSchema): void {
  cachedDb = db;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_FILE);
}
