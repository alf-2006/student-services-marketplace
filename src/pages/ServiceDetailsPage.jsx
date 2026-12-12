import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import EmptyState from '../components/ui/EmptyState';
import LoadingState from '../components/ui/LoadingState';
import { ROUTES } from '../constants/routes';
import { serviceCategories } from '../constants/serviceCategories';
import { getServiceById, getStudentById } from '../data/services';
import { imageAssets } from '../data/imageAssets';
import { useAuth } from '../hooks/useAuth';
import { getMarketplaceServiceById, hasMarketplaceDatabase } from '../services/marketplaceService';
import { getServiceReviews } from '../services/reviewsService';
import { formatPrice } from '../utils/formatters';
import '../styles/services.css';
import '../styles/dashboard.css';

function preserveContext(searchParams) {
  const params = new URLSearchParams();
  const query = searchParams.get('q')?.trim();
  const category = searchParams.get('category');
  const sort = searchParams.get('sort');
  if (query) params.set('q', query);
  if (category && category !== 'all') params.set('category', category);
  if (sort && sort !== 'recommended') params.set('sort', sort);
  return params.toString() ? `?${params.toString()}` : '';
}

function renderStars(rating) {
  const count = Math.max(1, Math.min(5, Math.round(Number(rating) || 0)));
  return '★'.repeat(count) + '☆'.repeat(5 - count);
}

export default function ServiceDetailsPage() {
  const { serviceId } = useParams();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const staticService = getServiceById(serviceId);
  const canQueryLive = hasMarketplaceDatabase();

  const [liveService, setLiveService] = useState(null);
  const [loadingService, setLoadingService] = useState(!staticService && canQueryLive);
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    let ignore = false;

    async function loadData() {
      if (!canQueryLive) {
        setLoadingService(false);
        return;
      }

      if (!staticService) {
        setLoadingService(true);
        try {
          const found = await getMarketplaceServiceById(serviceId);
          if (!ignore) setLiveService(found);
        } catch {
          if (!ignore) setLiveService(null);
        } finally {
          if (!ignore) setLoadingService(false);
        }
      } else {
        setLiveService(null);
        setLoadingService(false);
      }

      try {
        const list = await getServiceReviews(serviceId);
        if (!ignore) setReviews(list);
      } catch {
        if (!ignore) setReviews([]);
      }
    }

    loadData();
    return () => {
      ignore = true;
    };
  }, [serviceId, staticService, canQueryLive]);

  const service = staticService || liveService;

  if (loadingService) {
    return (
      <main className="page-section">
        <div className="container">
          <LoadingState label="جارٍ تحميل تفاصيل الخدمة…" />
        </div>
      </main>
    );
  }

  if (!service) {
    return (
      <main className="page-section">
        <div className="container">
          <EmptyState
            title="الخدمة غير موجودة"
            description="المعرّف المطلوب لا يطابق خدمة متاحة. يمكنك العودة إلى القائمة وتصفح الخدمات المتوفرة."
            actionLabel="العودة إلى الخدمات"
            actionTo={ROUTES.services}
          />
        </div>
      </main>
    );
  }

  const staticProvider = getStudentById(service.providerId);
  const providerName = service.providerName || staticProvider?.name;
  const providerEmail = service.providerEmail || staticProvider?.email;
  const providerDepartment = service.providerDepartment || staticProvider?.department;
  const isOwner = Boolean(user && user.uid === service.providerId);

  const category = serviceCategories.find((item) => item.id === service.category);
  const context = preserveContext(searchParams);
  const requestPath = `${ROUTES.serviceRequest(service.id)}${context}`;
  const averageRating = reviews.length
    ? (reviews.reduce((sum, item) => sum + (Number(item.rating) || 0), 0) / reviews.length).toFixed(1)
    : null;

  return (
    <main className="page-section service-details-page">
      <div className="container">
        <Link className="text-link service-details-page__back" to={`${ROUTES.services}${context}`}>العودة إلى الخدمات</Link>
        <article className="service-details card">
          <div className="service-details__media">
            <img src={imageAssets[service.imageKey] || imageAssets[service.category] || imageAssets.hero} alt="" />
            <span className="badge">{category?.name || 'خدمة'}</span>
          </div>
          <div className="service-details__body">
            <p className="eyebrow">{service.isLive ? 'خدمة حقيقية منشورة من طالب' : 'تفاصيل خدمة مبدئية'}</p>
            <h1>{service.title}</h1>
            <p className="service-details__description">{service.description}</p>
            <dl className="service-facts">
              <div><dt>السعر</dt><dd>{formatPrice(service.price)}</dd></div>
              <div><dt>الوحدة</dt><dd>{service.unit}</dd></div>
              <div><dt>مدة التسليم المتوقعة</dt><dd>{service.deliveryDays} أيام</dd></div>
            </dl>
            <div className="service-details__provider panel">
              <div>
                <p className="eyebrow">مقدم الخدمة</p>
                {providerName ? (
                  <Link className="text-link service-details__provider-name" to={ROUTES.studentProfile(service.providerId)}>
                    {providerName}
                  </Link>
                ) : <p>بيانات مقدم الخدمة غير متاحة.</p>}
                {providerDepartment && <p className="muted">{providerDepartment}</p>}
              </div>
              {service.isLive ? (
                <p className="notice">خدمة حقيقية محفوظة في Cloud Firestore. عند إرسال طلبك سيصل مباشرة إلى لوحة مقدم الخدمة.</p>
              ) : (
                <p className="notice">التواصل المعروض تجريبي فقط، والبريد ينتهي بـ <span dir="ltr">.example</span> ولا يمثل قناة حقيقية.</p>
              )}
              {providerEmail ? <p className="muted" dir="ltr">{providerEmail}</p> : null}
            </div>
            <div className="service-details__actions">
              {isOwner ? (
                <Link className="btn btn-primary" to={ROUTES.sell}>إدارة خدمتي والطلبات الواردة</Link>
              ) : (
                <Link className="btn btn-primary" to={requestPath}>طلب هذه الخدمة</Link>
              )}
              <Link className="btn btn-ghost" to={`${ROUTES.search}${context}`}>مقارنة نتائج مشابهة</Link>
            </div>
          </div>
        </article>

        <section className="panel reviews-section" aria-labelledby="reviews-title">
          <div className="reviews-summary">
            <div>
              <p className="eyebrow">آراء الطلاب</p>
              <h2 id="reviews-title" style={{ margin: 0 }}>
                التقييمات الموثقة {reviews.length > 0 ? `(${reviews.length})` : ''}
              </h2>
            </div>
            {averageRating && (
              <span className="badge badge--live">
                <span className="review-stars" aria-hidden="true">{renderStars(averageRating)}</span> {averageRating} / 5
              </span>
            )}
          </div>
          {reviews.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>لا توجد تقييمات بعد. يمكن لأي طالب أتم طلبًا مكتملًا لهذه الخدمة إضافة تقييمه من صفحة «طلباتي».</p>
          ) : (
            <div className="dashboard-list">
              {reviews.map((review) => (
                <article className="card review-card" key={review.id}>
                  <div className="review-card__top">
                    <strong>{review.userName}</strong>
                    <span className="review-stars" aria-label={`تقييم ${review.rating} من 5`}>
                      {renderStars(review.rating)} ({review.rating}/5)
                    </span>
                  </div>
                  <p style={{ margin: 0 }}>{review.comment}</p>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="panel service-details__faq" aria-labelledby="faq-title">
          <h2 id="faq-title">قبل إرسال الطلب</h2>
          <ul>
            <li>اكتب في نموذج الطلب ما تحتاجه بوضوح وحدد الموعد المفضل.</li>
            <li>بعد إرسال الطلب يمكنك متابعة حالته خطوة بخطوة من صفحة «طلباتي».</li>
            <li>عند اكتمال الخدمة يمكنك إضافة تقييم حقيقي يساعد بقية زملائك.</li>
          </ul>
        </section>
      </div>
    </main>
  );
}
