import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import * as firebase from '../firebase.js';
import { validateService } from '../utils/validators.js';

export const SERVICES_COLLECTION = 'services';

function getDb() {
  try {
    return firebase.isFirebaseConfigured && firebase.firebaseDb ? firebase.firebaseDb : null;
  } catch {
    return null;
  }
}

export function hasMarketplaceDatabase() {
  return Boolean(getDb());
}

function configurationError() {
  const error = new Error('لم يتم إعداد Firebase بعد. أضف متغيرات VITE_FIREBASE_* لإدارة الخدمات.');
  error.code = 'firebase-not-configured';
  return error;
}

function requireDatabase() {
  const db = getDb();
  if (!db) throw configurationError();
  return db;
}

function requireUser(user) {
  if (!user?.uid) {
    const error = new Error('يلزم تسجيل الدخول لتنفيذ هذا الإجراء.');
    error.code = 'auth-required';
    throw error;
  }
  return user;
}

function timestampValue(value) {
  if (!value) return 0;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value.seconds === 'number') return value.seconds * 1000 + (value.nanoseconds || 0) / 1e6;
  if (value instanceof Date) return value.getTime();
  return 0;
}

function mapServiceDoc(snapshot) {
  return {
    id: snapshot.id,
    isLive: true,
    ...snapshot.data(),
  };
}

function sortNewestFirst(items) {
  return [...items].sort((a, b) => timestampValue(b.createdAt) - timestampValue(a.createdAt));
}

export async function getActiveMarketplaceServices() {
  const db = getDb();
  if (!db) return [];
  const activeQuery = query(
    collection(db, SERVICES_COLLECTION),
    where('status', '==', 'active'),
  );
  const snapshot = await getDocs(activeQuery);
  return sortNewestFirst(snapshot.docs.map(mapServiceDoc));
}

export async function getProviderServices(providerId) {
  if (!providerId || typeof providerId !== 'string') {
    const error = new Error('معرّف مقدم الخدمة غير صالح.');
    error.code = 'invalid-provider-id';
    throw error;
  }
  const db = requireDatabase();
  const providerQuery = query(
    collection(db, SERVICES_COLLECTION),
    where('providerId', '==', providerId.trim()),
  );
  const snapshot = await getDocs(providerQuery);
  return sortNewestFirst(snapshot.docs.map(mapServiceDoc));
}

export async function getPublicProviderServices(providerId) {
  const db = getDb();
  if (!db || !providerId) return [];
  const publicQuery = query(
    collection(db, SERVICES_COLLECTION),
    where('providerId', '==', providerId.trim()),
    where('status', '==', 'active'),
  );
  const snapshot = await getDocs(publicQuery);
  return sortNewestFirst(snapshot.docs.map(mapServiceDoc));
}

export async function getMarketplaceServiceById(serviceId) {
  const db = getDb();
  if (!db || !serviceId) return null;
  const snapshot = await getDoc(doc(db, SERVICES_COLLECTION, String(serviceId).trim()));
  return snapshot.exists() ? mapServiceDoc(snapshot) : null;
}

export async function createMarketplaceService({ user, profile, form }) {
  requireUser(user);
  const db = requireDatabase();
  const errors = validateService(form);
  if (Object.keys(errors).length > 0) {
    const error = new Error('تحقق من بيانات الخدمة قبل النشر.');
    error.code = 'service/invalid';
    error.fields = errors;
    throw error;
  }

  const providerName = String(profile?.displayName || user.displayName || 'طالب مقدم خدمة').trim();
  const providerEmail = String(user.email || '').trim();
  const providerDepartment = String(profile?.department || '').trim();
  const category = form.category;

  const payload = {
    providerId: user.uid,
    providerName: providerName.length >= 2 ? providerName.slice(0, 80) : 'طالب مقدم خدمة',
    providerEmail,
    providerDepartment: providerDepartment.slice(0, 100),
    title: String(form.title).trim(),
    description: String(form.description).trim(),
    category,
    price: Number(form.price),
    unit: String(form.unit).trim(),
    deliveryDays: Number.parseInt(form.deliveryDays, 10),
    imageKey: category,
    status: 'active',
    featured: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, SERVICES_COLLECTION), payload);
  return { id: ref.id, isLive: true, ...payload };
}

export async function updateMarketplaceService({ serviceId, form, status }) {
  const db = requireDatabase();
  if (!serviceId || typeof serviceId !== 'string') {
    const error = new Error('معرّف الخدمة غير صالح.');
    error.code = 'service/invalid-id';
    throw error;
  }
  const errors = validateService(form);
  if (Object.keys(errors).length > 0) {
    const error = new Error('تحقق من بيانات الخدمة قبل حفظ التعديلات.');
    error.code = 'service/invalid';
    error.fields = errors;
    throw error;
  }

  const updates = {
    title: String(form.title).trim(),
    description: String(form.description).trim(),
    category: form.category,
    price: Number(form.price),
    unit: String(form.unit).trim(),
    deliveryDays: Number.parseInt(form.deliveryDays, 10),
    imageKey: form.category,
    updatedAt: serverTimestamp(),
  };
  if (status) updates.status = status;

  await updateDoc(doc(db, SERVICES_COLLECTION, serviceId.trim()), updates);
  return { id: serviceId.trim(), ...updates };
}

export async function toggleProviderServiceStatus({ serviceId, nextStatus }) {
  const db = requireDatabase();
  if (!['active', 'paused'].includes(nextStatus)) {
    const error = new Error('حالة الخدمة غير صالحة.');
    error.code = 'service/invalid-status';
    throw error;
  }
  await updateDoc(doc(db, SERVICES_COLLECTION, String(serviceId).trim()), {
    status: nextStatus,
    updatedAt: serverTimestamp(),
  });
  return { id: String(serviceId).trim(), status: nextStatus };
}

export async function deleteMarketplaceService(serviceId) {
  const db = requireDatabase();
  if (!serviceId || typeof serviceId !== 'string') {
    const error = new Error('معرّف الخدمة غير صالح.');
    error.code = 'service/invalid-id';
    throw error;
  }
  await deleteDoc(doc(db, SERVICES_COLLECTION, serviceId.trim()));
  return { id: serviceId.trim() };
}

export async function getAllServicesForAdmin() {
  const db = requireDatabase();
  const snapshot = await getDocs(collection(db, SERVICES_COLLECTION));
  return sortNewestFirst(snapshot.docs.map(mapServiceDoc));
}

export async function adminUpdateService({ serviceId, status, featured }) {
  const db = requireDatabase();
  const updates = { updatedAt: serverTimestamp() };
  if (typeof status === 'string') updates.status = status;
  if (typeof featured === 'boolean') updates.featured = featured;
  await updateDoc(doc(db, SERVICES_COLLECTION, String(serviceId).trim()), updates);
  return { id: String(serviceId).trim(), ...updates };
}
