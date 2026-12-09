export type UserRole = 'admin' | 'operator';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: 'active' | 'suspended';
  business_name: string;
  bkash_number?: string;
  nagad_number?: string;
  auto_delete_expired_vouchers?: boolean;
  created_at: string;
}

export interface SuperAdminEntry {
  email: string;
  username: string;
  added_by: string;
  created_at: string;
}

export interface RouterModel {
  id: string;
  brand: string;
  model_name: string;
  hardware_version: string;
  min_ram_mb: number;
  flash_mb: number;
  architecture: string;
  openwrt_version: string;
  openwrt_firmware_url: string;
  is_supported: boolean;
  notes: string;
}

export interface Plan {
  id: string;
  name: string;
  name_bn: string;
  slug: string;
  audience: string;
  price_bdt: number;
  duration_days: number;
  max_routers: number;
  monthly_voucher_limit: number;
  is_free: boolean;
  features: string[];
}

export interface Subscription {
  id: string;
  user_id: string;
  plan_id: string;
  starts_at: string;
  ends_at: string;
  vouchers_used_this_cycle: number;
  status: 'active' | 'expired' | 'pending';
}

export interface Payment {
  id: string;
  user_id: string;
  plan_id: string;
  method: 'bkash' | 'nagad';
  sender_number: string;
  transaction_id: string;
  amount_bdt: number;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string;
  created_at: string;
  reviewed_at: string | null;
  user_name?: string;
  user_email?: string;
  plan_name?: string;
}

export interface RouterDevice {
  id: string;
  user_id: string;
  router_model_id: string;
  name: string;
  hotspot_title: string;
  mac_address: string;
  device_token: string;
  firmware_info: string;
  ram_total_mb: number;
  lan_ip: string;
  last_heartbeat_at: string | null;
  status: 'online' | 'offline';
  created_at: string;
}

export interface Voucher {
  id: string;
  user_id: string;
  router_id: string | null;
  code: string;
  validity_minutes: number;
  download_kbps: number;
  upload_kbps: number;
  max_devices: number;
  price_bdt: number;
  status: 'unused' | 'active' | 'expired';
  activated_at: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface WifiPackage {
  id: string;
  user_id: string;
  name_en: string;
  name_bn: string;
  validity_minutes: number;
  price_bdt: number;
  download_mbps: number;
  upload_mbps: number;
  max_devices: number;
  is_active: boolean;
}

export interface WifiPurchaseOrder {
  id: string;
  user_id: string;
  router_id: string;
  package_id: string;
  package_name: string;
  amount_bdt: number;
  validity_minutes: number;
  download_kbps: number;
  upload_kbps: number;
  method: 'bkash' | 'nagad';
  sender_number: string;
  transaction_id: string;
  client_mac: string;
  client_ip: string;
  status: 'pending' | 'approved' | 'rejected';
  voucher_code: string | null;
  approved_by: string | null;
  created_at: string;
  reviewed_at: string | null;
  operator_name?: string;
  router_name?: string;
}

export interface HotspotSession {
  id: string;
  user_id: string;
  voucher_id: string;
  router_id: string;
  client_mac: string;
  client_ip: string;
  bytes_in: number;
  bytes_out: number;
  started_at: string;
  expires_at: string;
  is_active: boolean;
}

export interface TelegramConfig {
  id: string;
  user_id: string;
  bot_token: string;
  chat_id: string;
  notify_router_offline: boolean;
  notify_voucher_used: boolean;
  notify_subscription_expiry: boolean;
  is_active: boolean;
  last_tested_at: string | null;
}

export interface OperatorOverview {
  base_url: string;
  bkash_number: string;
  nagad_number: string;
  auto_delete_expired_vouchers?: boolean;
  subscription: Subscription | null;
  plan: Plan | null;
  plans: Plan[];
  router_models: RouterModel[];
  routers: RouterDevice[];
  vouchers: Voucher[];
  wifi_packages: WifiPackage[];
  wifi_orders: WifiPurchaseOrder[];
  sessions: HotspotSession[];
  payments: Payment[];
  telegram: TelegramConfig;
  kpis: {
    total_routers: number;
    online_routers: number;
    active_vouchers: number;
    unused_vouchers: number;
    connected_clients: number;
    pending_orders: number;
    package_sales_bdt: number;
  };
}

export interface AdminOverview {
  users: (AuthUser & {
    plan_name: string;
    router_count: number;
    voucher_count: number;
  })[];
  payments: Payment[];
  wifi_orders: WifiPurchaseOrder[];
  plans: Plan[];
  router_models: RouterModel[];
  super_admins?: SuperAdminEntry[];
  routers?: (RouterDevice & { operator_name?: string })[];
  analytics: {
    total_operators: number;
    total_routers: number;
    online_routers: number;
    pending_payments: number;
    pending_wifi_orders: number;
    total_revenue_bdt: number;
    total_package_sales_bdt: number;
    active_sessions: number;
  };
}

export interface LaravelArtifactFile {
  id: string;
  path: string;
  category: string;
  summary: string;
  code: string;
}
