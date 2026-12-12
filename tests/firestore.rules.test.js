import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, updateDoc, where } from 'firebase/firestore';
import fs from 'node:fs';
import path from 'node:path';

const enabled = process.env.RUN_FIREBASE_RULES_TESTS === '1' && Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const suite = enabled ? describe : describe.skip;
let testEnv;

const validRequest = (userId, extra = {}) => ({
  userId,
  serviceId: 'service-1',
  serviceTitle: 'شرح مقرر',
  name: 'طالب جامعي',
  email: 'student@example.com',
  contact: 'student@example.com',
  details: 'أحتاج إلى شرح مفصل مع أمثلة عملية للمقرر.',
  preferredDate: '2999-12-31',
  status: 'pending',
  createdAt: serverTimestamp(),
  ...extra,
});

const validProfile = (uid, email = 'student@example.com', extra = {}) => ({
  uid,
  displayName: 'طالب جامعي',
  email,
  department: 'الحاسبات',
  createdAt: serverTimestamp(),
  ...extra,
});

const validService = (providerId, email = 'seller@example.com', extra = {}) => ({
  providerId,
  providerName: 'بائع جامعي',
  providerEmail: email,
  providerDepartment: 'هندسة الحاسبات',
  title: 'مراجعة الجبر الخطي للفرقة الأولى',
  description: 'جلسة مراجعة عملية تشرح المصفوفات والمحددات مع حل مسائل اختبارات سابقة.',
  category: 'tutoring',
  price: 150,
  unit: 'لجلسة 90 دقيقة',
  deliveryDays: 2,
  imageKey: 'tutoring',
  status: 'active',
  featured: false,
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  ...extra,
});

const ownerContext = () => testEnv.authenticatedContext('user-1', { email: 'student@example.com' }).firestore();
const sellerContext = () => testEnv.authenticatedContext('seller-1', { email: 'seller@example.com' }).firestore();
const adminContext = () => testEnv.authenticatedContext('admin-1', { email: 'ahmedeid7lf@gmail.com' }).firestore();

suite('قواعد Firestore: الطلبات والملفات الشخصية والخدمات والأدمن والتقييمات', () => {
  beforeAll(async () => {
    const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
    testEnv = await initializeTestEnvironment({
      projectId: 'demo-student-marketplace',
      firestore: { host, port: Number(port), rules: fs.readFileSync(path.resolve('firestore.rules'), 'utf8') },
    });
  });
  beforeEach(async () => { await testEnv.clearFirestore(); });
  afterAll(async () => { await testEnv?.cleanup(); });

  it('يرفض إنشاء الطلب من مستخدم غير مسجل', async () => {
    await assertFails(setDoc(doc(testEnv.unauthenticatedContext().firestore(), 'requests/unauthenticated'), validRequest('user-1')));
  });
  it('يسمح للمالك بإنشاء وقراءة طلب صالح', async () => {
    const db = ownerContext();
    await assertSucceeds(setDoc(doc(db, 'requests/own'), validRequest('user-1')));
    await assertSucceeds(getDoc(doc(db, 'requests/own')));
  });
  it('يرفض هوية مختلفة والحقول الإضافية وبيانات نموذج غير صالحة', async () => {
    const db = ownerContext();
    await assertFails(setDoc(doc(db, 'requests/cross-owner'), validRequest('user-2')));
    await assertFails(setDoc(doc(db, 'requests/extra-field'), { ...validRequest('user-1'), consent: true }));
    await assertFails(setDoc(doc(db, 'requests/short-details'), { ...validRequest('user-1'), details: 'قصير' }));
  });
  it('يمنع قراءة طلب مالك آخر فعليًا عبر getDoc', async () => {
    await assertSucceeds(setDoc(doc(ownerContext(), 'requests/private'), validRequest('user-1')));
    const otherDb = testEnv.authenticatedContext('user-2').firestore();
    await assertFails(getDoc(doc(otherDb, 'requests/private')));
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), 'requests/private')));
  });
  it('يسمح باستعلام المالك ويرفض قائمة غير مقيّدة بالمالك', async () => {
    const db = ownerContext();
    await assertSucceeds(setDoc(doc(db, 'requests/own'), validRequest('user-1')));
    await assertSucceeds(getDocs(query(collection(db, 'requests'), where('userId', '==', 'user-1'))));
    await assertFails(getDocs(collection(db, 'requests')));
  });
  it('يسمح بالإلغاء فقط ويرفض تعديل بيانات الطلب أو حذفها أو إعادة تفعيله', async () => {
    const db = ownerContext();
    const ref = doc(db, 'requests/cancellable');
    await assertSucceeds(setDoc(ref, validRequest('user-1')));
    await assertFails(updateDoc(ref, { details: 'تعديل غير مسموح به على الطلب المحفوظ.' }));
    await assertSucceeds(updateDoc(ref, { status: 'cancelled' }));
    await assertFails(updateDoc(ref, { status: 'pending' }));
    await assertFails(deleteDoc(ref));
  });
  it('يسمح بإنشاء الملف الشخصي وقراءته وتعديل حقوله القابلة للتعديل', async () => {
    const ref = doc(ownerContext(), 'profiles/user-1');
    await assertSucceeds(setDoc(ref, validProfile('user-1')));
    await assertSucceeds(getDoc(ref));
    await assertSucceeds(updateDoc(ref, { displayName: 'الاسم الجديد', department: 'هندسة' }));
  });
  it('يرفض أنواع وأطوال الملف الشخصي غير الصالحة والحقول الزائدة والبريد غير المطابق للحساب', async () => {
    const ref = doc(ownerContext(), 'profiles/user-1');
    for (const changes of [
      { displayName: 42 },
      { displayName: 'أ' },
      { displayName: 'أ'.repeat(81) },
      { department: {} },
      { department: 'أ'.repeat(101) },
      { email: 'different@example.com' },
      { isAdmin: true },
      { role: 'admin' },
      { suspended: true },
    ]) {
      await assertFails(setDoc(ref, { ...validProfile('user-1'), ...changes }));
    }
  });
  it('يمنع تعديل uid والبريد وتاريخ إنشاء الملف الشخصي أو تصعيد الصلاحية أو حذفه', async () => {
    const ref = doc(ownerContext(), 'profiles/user-1');
    await assertSucceeds(setDoc(ref, validProfile('user-1')));
    await assertFails(updateDoc(ref, { uid: 'user-2' }));
    await assertFails(updateDoc(ref, { email: 'other@example.com' }));
    await assertFails(updateDoc(ref, { createdAt: Timestamp.fromMillis(0) }));
    await assertFails(updateDoc(ref, { role: 'admin' }));
    await assertFails(updateDoc(ref, { suspended: true }));
    await assertFails(deleteDoc(ref));
  });
  it('يمنع القراءة والكتابة في ملف طالب آخر وفي مجموعات غير معلنة', async () => {
    await assertSucceeds(setDoc(doc(ownerContext(), 'profiles/user-1'), validProfile('user-1')));
    const db = testEnv.authenticatedContext('user-2', { email: 'student@example.com' }).firestore();
    await assertFails(getDoc(doc(db, 'profiles/user-1')));
    await assertFails(setDoc(doc(db, 'profiles/user-1'), validProfile('user-2')));
    await assertFails(setDoc(doc(db, 'admin/settings'), { enabled: true }));
  });

  // --- اختبارات قواعد الخدمات الحقيقية ---
  it('يسمح للطالب بإنشاء وتعديل وإيقاف وحذف خدمته ويسمح للجميع بقراءة الخدمات النشطة فقط', async () => {
    const sellerDb = sellerContext();
    const guestDb = testEnv.unauthenticatedContext().firestore();
    const otherDb = ownerContext();
    const ref = doc(sellerDb, 'services/svc-1');

    await assertFails(setDoc(doc(guestDb, 'services/guest'), validService('seller-1')));
    await assertFails(setDoc(ref, validService('seller-1', 'seller@example.com', { featured: true })));
    await assertSucceeds(setDoc(ref, validService('seller-1')));
    await assertSucceeds(getDoc(doc(guestDb, 'services/svc-1')));

    // إيقاف مؤقت من المالك يخفيها عن الزوار وغير المالكين
    await assertSucceeds(updateDoc(ref, { status: 'paused', updatedAt: serverTimestamp() }));
    await assertFails(getDoc(doc(guestDb, 'services/svc-1')));
    await assertFails(getDoc(doc(otherDb, 'services/svc-1')));
    await assertSucceeds(getDoc(ref));

    // يمنع غير المالك من التعديل أو الحذف
    await assertFails(updateDoc(doc(otherDb, 'services/svc-1'), { title: 'تعديل متطفل', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(otherDb, 'services/svc-1')));
    await assertSucceeds(deleteDoc(ref));
  });

  // --- اختبارات دورة حياة الطلب بين المشتري والبائع والتقييم الموثق ---
  it('يسمح للبائع بمتابعة وتنفيذ الطلب الوارد له ويسمح للمشتري بالتقييم بعد الاكتمال فقط', async () => {
    const buyerDb = ownerContext();
    const sellerDb = sellerContext();
    const strangerDb = testEnv.authenticatedContext('stranger-1', { email: 'stranger@example.com' }).firestore();

    await assertSucceeds(setDoc(
      doc(buyerDb, 'requests/order-1'),
      validRequest('user-1', { providerId: 'seller-1', providerName: 'بائع جامعي', servicePrice: 150 }),
    ));

    // الغريب لا يقرأ الطلب
    await assertFails(getDoc(doc(strangerDb, 'requests/order-1')));

    // البائع يقرأ الطلب ويقبله وينفذه ويكمله لكنه لا يعدّل تفاصيل المشتري
    await assertSucceeds(getDoc(doc(sellerDb, 'requests/order-1')));
    await assertFails(updateDoc(doc(sellerDb, 'requests/order-1'), { details: 'تغيير محظور للتفاصيل الطويلة جدًا.' }));
    await assertSucceeds(updateDoc(doc(sellerDb, 'requests/order-1'), { status: 'accepted', providerNote: 'تم القبول، سأتواصل معك اليوم.' }));

    // التقييم مرفوض قبل الاكتمال
    const reviewPayload = {
      serviceId: 'service-1',
      requestId: 'order-1',
      userId: 'user-1',
      userName: 'طالب جامعي',
      rating: 5,
      comment: 'شرح ممتاز جدًا ومنظم.',
      createdAt: serverTimestamp(),
    };
    await assertFails(setDoc(doc(buyerDb, 'reviews/order-1'), reviewPayload));

    // البائع يُكمل الطلب ثم المشتري يضيف تقييمه الموثق
    await assertSucceeds(updateDoc(doc(sellerDb, 'requests/order-1'), { status: 'in_progress' }));
    await assertSucceeds(updateDoc(doc(sellerDb, 'requests/order-1'), { status: 'completed', providerNote: 'تم التسليم بنجاح.' }));
    await assertSucceeds(setDoc(doc(buyerDb, 'reviews/order-1'), reviewPayload));
    await assertFails(updateDoc(doc(buyerDb, 'reviews/order-1'), { rating: 1 }));
    await assertSucceeds(getDoc(doc(testEnv.unauthenticatedContext().firestore(), 'reviews/order-1')));
  });

  // --- اختبارات صلاحيات الأدمن وإيقاف الحسابات ---
  it('يمنح الأدمن إدارة الخدمات والطلبات وترقية/إيقاف المستخدمين ويمنع الحساب الموقوف من النشر والطلب', async () => {
    const adminDb = adminContext();
    const sellerDb = sellerContext();
    const buyerDb = ownerContext();

    await assertSucceeds(setDoc(doc(sellerDb, 'profiles/seller-1'), validProfile('seller-1', 'seller@example.com')));
    await assertSucceeds(setDoc(doc(buyerDb, 'profiles/user-1'), validProfile('user-1', 'student@example.com')));
    await assertSucceeds(setDoc(doc(sellerDb, 'services/svc-mod'), validService('seller-1')));

    // الأدمن يقرأ كل الملفات والخدمات ويميز أو يرفض خدمة
    await assertSucceeds(getDocs(collection(adminDb, 'profiles')));
    await assertSucceeds(getDocs(collection(adminDb, 'services')));
    await assertSucceeds(updateDoc(doc(adminDb, 'services/svc-mod'), {
      status: 'rejected',
      featured: false,
      updatedAt: serverTimestamp(),
    }));

    // البائع لا يمكنه إعادة تفعيل خدمة رفضها الأدمن
    await assertFails(updateDoc(doc(sellerDb, 'services/svc-mod'), {
      status: 'active',
      updatedAt: serverTimestamp(),
    }));

    // الأدمن يوقف حساب seller-1 فيُمنع فورًا من إنشاء خدمات جديدة أو طلبات
    await assertSucceeds(updateDoc(doc(adminDb, 'profiles/seller-1'), { suspended: true }));
    await assertFails(setDoc(doc(sellerDb, 'services/svc-blocked'), validService('seller-1')));
    await assertFails(setDoc(doc(sellerDb, 'requests/req-blocked'), validRequest('seller-1')));

    // الأدمن يرقّي user-1 إلى أدمن فيحصل فعليًا على صلاحيات الأدمن
    await assertSucceeds(updateDoc(doc(adminDb, 'profiles/user-1'), { role: 'admin' }));
    await assertSucceeds(getDocs(collection(buyerDb, 'profiles')));
    await assertSucceeds(deleteDoc(doc(buyerDb, 'services/svc-mod')));
  });
});
