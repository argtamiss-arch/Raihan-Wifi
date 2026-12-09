import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type User as FirebaseUser } from 'firebase/auth';
import {
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  AuthUser,
  Payment,
  RouterDevice,
  TelegramConfig,
  Voucher,
  WifiPackage,
} from './types';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

function boundStr(value: string | undefined | null, fallback: string, minLen: number, maxLen: number): string {
  const trimmed = (value || '').trim();
  const safe = trimmed.length >= minLen ? trimmed : fallback;
  return safe.slice(0, maxLen);
}

export async function ensureFirestoreUserProfile(
  fbUser: FirebaseUser,
  appUser: AuthUser
): Promise<void> {
  if (!fbUser.emailVerified) return;
  const uid = fbUser.uid;
  const userPath = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (!exists) {
    try {
      await setDoc(ref, {
        uid,
        name: boundStr(appUser.name || fbUser.displayName, 'Operator', 1, 100),
        email: boundStr(appUser.email || fbUser.email, 'operator@example.com', 3, 160),
        phone: boundStr(appUser.phone, '', 0, 24),
        businessName: boundStr(appUser.business_name, 'Raihan WiFi Zone', 1, 120),
        bkashNumber: boundStr(appUser.bkash_number, '', 0, 24),
        nagadNumber: boundStr(appUser.nagad_number, '', 0, 24),
        role: 'operator',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
  }
}

export async function syncPaymentNumbersToFirestore(
  uid: string,
  bkashNumber: string,
  nagadNumber: string
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      bkashNumber: boundStr(bkashNumber, '', 0, 24),
      nagadNumber: boundStr(nagadNumber, '', 0, 24),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function syncRouterToFirestore(uid: string, router: RouterDevice): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  const path = `users/${uid}/routers/${router.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'routers', router.id), {
      ownerUid: uid,
      name: boundStr(router.name, 'OpenWrt Router', 1, 100),
      hotspotTitle: boundStr(router.hotspot_title, 'Raihan WiFi Zone', 1, 120),
      routerModelId: boundStr(router.router_model_id, 'rm_archer_c6_v3', 1, 64),
      macAddress: boundStr(router.mac_address, 'AA:BB:CC:DD:EE:FF', 11, 17),
      deviceToken: boundStr(router.device_token, 'rwz_token01', 6, 64),
      lanIp: boundStr(router.lan_ip, '192.168.1.1', 0, 45),
      status: router.status === 'online' ? 'online' : 'offline',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRouterStatusInFirestore(
  uid: string,
  routerId: string,
  status: 'online' | 'offline'
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  const path = `users/${uid}/routers/${routerId}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'routers', routerId));
    if (!snap.exists()) return;
    await updateDoc(doc(db, 'users', uid, 'routers', routerId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRouterFromFirestore(uid: string, routerId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  const path = `users/${uid}/routers/${routerId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'routers', routerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncVouchersToFirestore(uid: string, vouchers: Voucher[]): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  for (const v of vouchers.slice(0, 25)) {
    const path = `users/${uid}/vouchers/${v.id}`;
    try {
      await setDoc(doc(db, 'users', uid, 'vouchers', v.id), {
        ownerUid: uid,
        code: boundStr(v.code, 'RWZ00001', 4, 32),
        validityMinutes: Math.max(15, Number(v.validity_minutes) || 1440),
        downloadKbps: Math.max(256, Number(v.download_kbps) || 10240),
        uploadKbps: Math.max(128, Number(v.upload_kbps) || 5120),
        maxDevices: Math.min(10, Math.max(1, Number(v.max_devices) || 1)),
        priceBdt: Math.max(0, Number(v.price_bdt) || 0),
        status: v.status,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}

export async function deleteVoucherFromFirestore(uid: string, voucherId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  const path = `users/${uid}/vouchers/${voucherId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'vouchers', voucherId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncWifiPackageToFirestore(uid: string, pkg: WifiPackage): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  const path = `users/${uid}/wifiPackages/${pkg.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'wifiPackages', pkg.id), {
      ownerUid: uid,
      nameEn: boundStr(pkg.name_en, 'WiFi Package', 1, 80),
      nameBn: boundStr(pkg.name_bn, 'ওয়াইফাই প্যাক', 1, 80),
      validityMinutes: Math.max(15, Number(pkg.validity_minutes) || 1440),
      priceBdt: Math.max(1, Number(pkg.price_bdt) || 10),
      downloadMbps: Math.max(1, Number(pkg.download_mbps) || 10),
      uploadMbps: Math.max(1, Number(pkg.upload_mbps) || 5),
      maxDevices: Math.min(10, Math.max(1, Number(pkg.max_devices) || 1)),
      isActive: Boolean(pkg.is_active),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWifiPackageInFirestore(
  uid: string,
  pkgId: string,
  patch: Partial<{
    priceBdt: number;
    downloadMbps: number;
    uploadMbps: number;
    validityMinutes: number;
    isActive: boolean;
  }>
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  const path = `users/${uid}/wifiPackages/${pkgId}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'wifiPackages', pkgId));
    if (!snap.exists()) return;
    await updateDoc(doc(db, 'users', uid, 'wifiPackages', pkgId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWifiPackageFromFirestore(uid: string, pkgId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  const path = `users/${uid}/wifiPackages/${pkgId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'wifiPackages', pkgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncPaymentToFirestore(uid: string, payment: Payment): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  const path = `users/${uid}/payments/${payment.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'payments', payment.id), {
      ownerUid: uid,
      planId: boundStr(payment.plan_id, 'plan_growth', 1, 64),
      method: payment.method === 'nagad' ? 'nagad' : 'bkash',
      senderNumber: boundStr(payment.sender_number, '01700000000', 6, 24),
      transactionId: boundStr(payment.transaction_id, 'TRX0000', 4, 64),
      amountBdt: Math.max(1, Number(payment.amount_bdt) || 1),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncTelegramConfigToFirestore(
  uid: string,
  cfg: Pick<
    TelegramConfig,
    | 'bot_token'
    | 'chat_id'
    | 'notify_router_offline'
    | 'notify_voucher_used'
    | 'notify_subscription_expiry'
    | 'is_active'
  >
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) return;
  const path = `users/${uid}/telegramConfig/default`;
  const ref = doc(db, 'users', uid, 'telegramConfig', 'default');

  let exists = false;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const fields = {
    botToken: boundStr(cfg.bot_token, '', 0, 160),
    chatId: boundStr(cfg.chat_id, '', 0, 64),
    notifyRouterOffline: Boolean(cfg.notify_router_offline),
    notifyVoucherUsed: Boolean(cfg.notify_voucher_used),
    notifySubscriptionExpiry: Boolean(cfg.notify_subscription_expiry),
    isActive: Boolean(cfg.is_active),
    updatedAt: serverTimestamp(),
  };

  if (exists) {
    try {
      await updateDoc(ref, fields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(ref, {
        ownerUid: uid,
        ...fields,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
}
