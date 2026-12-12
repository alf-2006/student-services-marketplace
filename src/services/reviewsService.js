import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import * as firebase from '../firebase.js';
import { validateReview } from '../utils/validators.js';

export const REVIEWS_COLLECTION = 'reviews';

function getDb() {
  try {
    return firebase.isFirebaseConfigured && firebase.firebaseDb ? firebase.firebaseDb : null;
  } catch {
    return null;
  }
}

function requireDatabase() {
  const db = getDb();
  if (!db) {
    const error = new Error('لم يتم إعداد Firebase بعد.');
    error.code = 'firebase-not-configured';
    throw error;
  }
  return db;
}

function timestampValue(value) {
  if (!value) return 0;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (typeof value.seconds === 'number') return value.seconds * 1000 + (value.nanoseconds || 0) / 1e6;
  return 0;
}

export async function getServiceReviews(serviceId) {
  const db = getDb();
  if (!db || !serviceId) return [];
  const reviewQuery = query(
    collection(db, REVIEWS_COLLECTION),
    where('serviceId', '==', String(serviceId).trim()),
  );
  const snapshot = await getDocs(reviewQuery);
  return snapshot.docs
    .map((item) => ({ id: item.id, ...item.data() }))
    .sort((a, b) => timestampValue(b.createdAt) - timestampValue(a.createdAt));
}

export async function createServiceReview({ user, request, rating, comment }) {
  const db = requireDatabase();
  if (!user?.uid) {
    const error = new Error('يلزم تسجيل الدخول لإضافة تقييم.');
    error.code = 'auth-required';
    throw error;
  }
  const errors = validateReview({ rating, comment });
  if (Object.keys(errors).length > 0) {
    const error = new Error('تحقق من التقييم والتعليق قبل الإرسال.');
    error.code = 'review/invalid';
    error.fields = errors;
    throw error;
  }
  const requestId = String(request?.id || '').trim();
  const serviceId = String(request?.serviceId || '').trim();
  if (!requestId || !serviceId) {
    const error = new Error('بيانات الطلب غير مكتملة لإرسال التقييم.');
    error.code = 'review/invalid-request';
    throw error;
  }

  const userName = String(user.displayName || request.name || 'طالب').trim();
  const payload = {
    serviceId,
    requestId,
    userId: user.uid,
    userName: userName.length >= 2 ? userName.slice(0, 80) : 'طالب',
    rating: Number.parseInt(rating, 10),
    comment: String(comment).trim(),
    createdAt: serverTimestamp(),
  };

  // استخدام requestId كمعرّف التقييم يضمن تقييمًا واحدًا فقط لكل طلب مكتمل.
  await setDoc(doc(db, REVIEWS_COLLECTION, requestId), payload);
  return { id: requestId, ...payload };
}

export async function deleteServiceReview(reviewId) {
  const db = requireDatabase();
  await deleteDoc(doc(db, REVIEWS_COLLECTION, String(reviewId).trim()));
  return { id: String(reviewId).trim() };
}
