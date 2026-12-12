import { useEffect, useState } from 'react';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import FormField from '../components/ui/FormField.jsx';
import LoadingState from '../components/ui/LoadingState.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { requestStatusLabel } from '../constants/roles.js';
import { getUserRequests, cancelServiceRequest } from '../services/requestsService.js';
import { createServiceReview } from '../services/reviewsService.js';
import { isFirebaseConfigured } from '../firebase.js';
import { validateReview } from '../utils/validators.js';
import '../styles/requests.css';
import '../styles/dashboard.css';

function readableRequestsError(error) {
  if (error?.code === 'firebase-not-configured') {
    return 'لم يتم إعداد Firebase بعد. لا يمكن تحميل الطلبات قبل إضافة إعدادات VITE_FIREBASE_*.';
  }
  if (error?.code === 'permission-denied') {
    return 'رفض Firebase قراءة الطلبات. يمكن للحساب قراءة طلباته التي يملكها فقط.';
  }
  return 'تعذر تحميل الطلبات بسبب مشكلة في الاتصال. حاول مجددًا لاحقًا.';
}

function ReviewForm({ user, request, onSubmitted }) {
  const [rating, setRating] = useState('5');
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    if (saving) return;
    const nextErrors = validateReview({ rating, comment });
    setErrors(nextErrors);
    setSubmitError('');
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      await createServiceReview({ user, request, rating, comment });
      onSubmitted(request.id);
    } catch (error) {
      setSubmitError(
        error?.code === 'permission-denied'
          ? 'تم تقييم هذا الطلب سابقًا أو لا تملك صلاحية التقييم.'
          : (error?.message || 'تعذر حفظ التقييم حاليًا.'),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="review-inline-form" onSubmit={handleSubmit} noValidate>
      <strong>أضف تقييمك للخدمة المكتملة</strong>
      {submitError && <p className="field-error" role="alert">{submitError}</p>}
      <FormField
        as="select"
        id={`review-rating-${request.id}`}
        label="التقييم"
        value={rating}
        onChange={(event) => setRating(event.target.value)}
        error={errors.rating}
      >
        <option value="5">5 نجوم — ممتازة</option>
        <option value="4">4 نجوم — جيدة جدًا</option>
        <option value="3">3 نجوم — جيدة</option>
        <option value="2">نجمتان — مقبولة</option>
        <option value="1">نجمة واحدة — تحتاج تحسين</option>
      </FormField>
      <FormField
        as="textarea"
        id={`review-comment-${request.id}`}
        rows="3"
        label="تعليقك عن التجربة"
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        error={errors.comment}
        required
      />
      <div>
        <Button type="submit" className="btn-sm" disabled={saving}>
          {saving ? 'جارٍ إرسال التقييم…' : 'إرسال التقييم'}
        </Button>
      </div>
    </form>
  );
}

function RequestList({ user }) {
  const userId = user.uid;
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancellingId, setCancellingId] = useState('');
  const [reviewingId, setReviewingId] = useState('');
  const [reviewedIds, setReviewedIds] = useState({});
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let ignoreResult = false;

    async function loadRequests() {
      setLoading(true);
      setError('');
      try {
        const result = await getUserRequests(userId);
        if (!ignoreResult) setRequests(result);
      } catch (loadError) {
        if (!ignoreResult) setError(readableRequestsError(loadError));
      } finally {
        if (!ignoreResult) setLoading(false);
      }
    }

    loadRequests();
    // لا نعرض نتيجة تحميل قديم بعد إغلاق القائمة أو إعادة تحميلها.
    return () => { ignoreResult = true; };
  }, [userId, reload]);

  function reloadRequests() {
    setReload(reload + 1);
  }

  async function cancelRequest(requestId) {
    if (cancellingId) return;
    setCancellingId(requestId);
    setError('');

    try {
      const result = await cancelServiceRequest({ requestId, userId });
      if (result?.status !== 'cancelled') throw new Error('لم يؤكد Firebase الإلغاء.');

      // نغيّر البطاقة فقط بعد نجاح الحفظ في Firebase.
      setRequests(function (currentRequests) {
        return currentRequests.map(function (request) {
          if (request.id === requestId) return { ...request, status: 'cancelled' };
          return request;
        });
      });
    } catch (cancelError) {
      if (cancelError?.code === 'permission-denied') {
        setError('لا يمكن إلغاء هذا الطلب؛ تحقق من ملكية الحساب وحالة الطلب.');
      } else {
        setError('تعذر إلغاء الطلب. لم نغيّر حالته محليًا، ويمكنك المحاولة مجددًا.');
      }
    } finally {
      setCancellingId('');
    }
  }

  return (
    <>
      {error && <p className="notice notice-error" role="alert">{error}</p>}
      {error && !loading && (
        <Button type="button" onClick={reloadRequests} disabled={Boolean(cancellingId)}>
          إعادة تحميل الطلبات
        </Button>
      )}
      {loading && <LoadingState label="جارٍ تحميل طلباتك…" />}
      {!loading && !error && requests.length === 0 && (
        <EmptyState
          title="لا توجد طلبات بعد"
          description="عندما ترسل طلب خدمة محفوظًا فعليًا سيظهر هنا."
          actionLabel="تصفح الخدمات"
          actionTo="/services"
        />
      )}
      {!loading && requests.length > 0 && (
        <section className="request-list" aria-label="قائمة الطلبات">
          {requests.map((request) => (
            <article className="request-card card" key={request.id}>
              <div className="request-card__header">
                <div>
                  <p className="eyebrow">طلب محفوظ</p>
                  <h2>{request.serviceTitle}</h2>
                </div>
                <span className={`badge request-status request-status--${request.status}`}>
                  {requestStatusLabel(request.status)}
                </span>
              </div>
              <dl className="request-card__details">
                <div><dt>التاريخ المفضل</dt><dd>{request.preferredDate}</dd></div>
                <div><dt>رقم الطلب</dt><dd>{request.id}</dd></div>
                {request.providerName && (
                  <div><dt>مقدم الخدمة</dt><dd>{request.providerName}</dd></div>
                )}
              </dl>
              {request.providerNote && (
                <p className="dashboard-item__details">
                  <strong>رد مقدم الخدمة:</strong> {request.providerNote}
                </p>
              )}
              {request.status === 'pending' && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={Boolean(cancellingId)}
                  onClick={() => cancelRequest(request.id)}
                >
                  {cancellingId === request.id ? 'جارٍ الإلغاء…' : 'إلغاء الطلب'}
                </Button>
              )}
              {request.status === 'completed' && !reviewedIds[request.id] && (
                reviewingId === request.id ? (
                  <ReviewForm
                    user={user}
                    request={request}
                    onSubmitted={(id) => {
                      setReviewedIds((current) => ({ ...current, [id]: true }));
                      setReviewingId('');
                    }}
                  />
                ) : (
                  <div>
                    <Button
                      type="button"
                      variant="secondary"
                      className="btn-sm"
                      onClick={() => setReviewingId(request.id)}
                    >
                      تقييم الخدمة
                    </Button>
                  </div>
                )
              )}
              {reviewedIds[request.id] && (
                <p className="notice notice-success" role="status">تم حفظ تقييمك بنجاح وسيظهر في صفحة الخدمة.</p>
              )}
            </article>
          ))}
        </section>
      )}
    </>
  );
}

export default function MyRequestsPage() {
  const { user, loading, isConfigured } = useAuth();
  const configured = isConfigured !== false && isFirebaseConfigured;

  return (
    <main className="page-section container requests-page">
      <header className="page-header">
        <p className="eyebrow">مساحتي</p>
        <h1>طلباتي</h1>
        <p className="muted">هذه القائمة تقرأ طلبات حسابك فقط من Firestore وتعرض تحديثات مقدم الخدمة.</p>
      </header>
      {loading && <LoadingState label="نتحقق من حسابك…" />}
      {!loading && !user && (
        <section className="notice notice-error" role="alert">
          <h2>سجّل الدخول لرؤية طلباتك</h2>
          <p>
            {configured
              ? 'لا يمكن عرض طلبات حساب غير مسجل.'
              : 'إعداد Firebase غير مكتمل؛ لن نعرض بيانات وهمية أو نعدك بنتيجة غير حقيقية.'}
          </p>
          <Button to="/login?redirect=%2Fmy-requests">تسجيل الدخول</Button>
        </section>
      )}
      {!loading && user && !configured && (
        <section className="notice notice-error" role="alert">
          <h2>Firebase غير مُعد</h2>
          <p>أضف إعدادات VITE_FIREBASE_* حتى يمكن تحميل طلباتك من Firestore. لا توجد بيانات تجريبية في هذه الصفحة.</p>
        </section>
      )}
      {!loading && user && configured && (
        // تغيير key ينشئ قائمة جديدة فارغة فورًا عند تغيير الحساب.
        <RequestList key={user.uid} user={user} />
      )}
    </main>
  );
}
