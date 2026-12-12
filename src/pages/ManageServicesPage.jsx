import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import FormField from '../components/ui/FormField.jsx';
import LoadingState from '../components/ui/LoadingState.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { ROUTES } from '../constants/routes.js';
import { serviceCategories } from '../constants/serviceCategories.js';
import { requestStatusLabel, serviceStatusLabel } from '../constants/roles.js';
import { formatPrice } from '../utils/formatters.js';
import { validateService } from '../utils/validators.js';
import {
  createMarketplaceService,
  deleteMarketplaceService,
  getProviderServices,
  toggleProviderServiceStatus,
  updateMarketplaceService,
} from '../services/marketplaceService.js';
import {
  getProviderRequests,
  updateServiceRequestStatus,
} from '../services/requestsService.js';
import '../styles/dashboard.css';

const EMPTY_FORM = {
  title: '',
  category: 'tutoring',
  price: '',
  unit: 'لجلسة 60 دقيقة',
  deliveryDays: '2',
  description: '',
};

function readableError(error, fallback) {
  if (error?.code === 'permission-denied') {
    return 'رفضت قواعد Firestore هذا الإجراء. تأكد من صلاحيات حسابك أو من نشر قواعد الأمان المحدثة.';
  }
  if (error?.code === 'firebase-not-configured') {
    return 'إعداد Firebase غير مكتمل في البيئة الحالية.';
  }
  return error?.message || fallback;
}

function SellerWorkspace({ user, profile, isSuspended }) {
  const [activeTab, setActiveTab] = useState('services');
  const [myServices, setMyServices] = useState([]);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [pageNotice, setPageNotice] = useState('');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [savingService, setSavingService] = useState(false);

  const [busyId, setBusyId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [notesByRequest, setNotesByRequest] = useState({});

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const [servicesList, ordersList] = await Promise.all([
        getProviderServices(user.uid),
        getProviderRequests(user.uid),
      ]);
      setMyServices(servicesList);
      setIncomingRequests(ordersList);
    } catch (error) {
      setPageError(readableError(error, 'تعذر تحميل بيانات خدماتك والطلبات الواردة.'));
    } finally {
      setLoading(false);
    }
  }, [user.uid]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  function openNewServiceForm() {
    setEditingId('');
    setForm(EMPTY_FORM);
    setFormErrors({});
    setPageNotice('');
    setPageError('');
    setEditorOpen(true);
    setActiveTab('services');
  }

  function openEditServiceForm(service) {
    setEditingId(service.id);
    setForm({
      title: service.title || '',
      category: service.category || 'tutoring',
      price: String(service.price ?? ''),
      unit: service.unit || '',
      deliveryDays: String(service.deliveryDays ?? '2'),
      description: service.description || '',
    });
    setFormErrors({});
    setPageNotice('');
    setPageError('');
    setEditorOpen(true);
  }

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFormErrors((current) => ({ ...current, [name]: '' }));
  }

  async function handleSaveService(event) {
    event.preventDefault();
    if (savingService || isSuspended) return;

    const nextErrors = validateService(form);
    setFormErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      const formEl = event.currentTarget;
      requestAnimationFrame(() => formEl.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }

    setSavingService(true);
    setPageError('');
    setPageNotice('');
    try {
      if (editingId) {
        await updateMarketplaceService({ serviceId: editingId, form });
        setPageNotice('تم تحديث الخدمة بنجاح وحفظ التعديلات في Firestore.');
      } else {
        const created = await createMarketplaceService({ user, profile, form });
        setPageNotice(`تم نشر خدمتك بنجاح في السوق برقم ${created.id}.`);
      }
      setEditorOpen(false);
      setEditingId('');
      setForm(EMPTY_FORM);
      await loadWorkspace();
    } catch (error) {
      setPageError(readableError(error, 'تعذر حفظ الخدمة. حاول مرة أخرى.'));
    } finally {
      setSavingService(false);
    }
  }

  async function handleToggleStatus(service) {
    if (busyId || isSuspended) return;
    const nextStatus = service.status === 'active' ? 'paused' : 'active';
    setBusyId(service.id);
    setPageError('');
    setPageNotice('');
    try {
      await toggleProviderServiceStatus({ serviceId: service.id, nextStatus });
      setMyServices((current) =>
        current.map((item) => (item.id === service.id ? { ...item, status: nextStatus } : item)),
      );
      setPageNotice(nextStatus === 'active' ? 'تم إعادة تفعيل الخدمة في السوق.' : 'تم إيقاف الخدمة مؤقتًا.');
    } catch (error) {
      setPageError(readableError(error, 'تعذر تغيير حالة الخدمة.'));
    } finally {
      setBusyId('');
    }
  }

  async function handleDeleteService(serviceId) {
    if (busyId || isSuspended) return;
    setBusyId(serviceId);
    setPageError('');
    setPageNotice('');
    try {
      await deleteMarketplaceService(serviceId);
      setMyServices((current) => current.filter((item) => item.id !== serviceId));
      setConfirmDeleteId('');
      setPageNotice('تم حذف الخدمة نهائيًا من Firestore.');
    } catch (error) {
      setPageError(readableError(error, 'تعذر حذف الخدمة.'));
    } finally {
      setBusyId('');
    }
  }

  async function handleOrderTransition(request, nextStatus) {
    if (busyId || isSuspended) return;
    setBusyId(request.id);
    setPageError('');
    setPageNotice('');
    try {
      const note = notesByRequest[request.id] ?? request.providerNote ?? '';
      await updateServiceRequestStatus({
        requestId: request.id,
        status: nextStatus,
        providerNote: note,
      });
      setIncomingRequests((current) =>
        current.map((item) =>
          item.id === request.id ? { ...item, status: nextStatus, providerNote: note.trim() } : item,
        ),
      );
      setPageNotice(`تم تحديث حالة الطلب إلى «${requestStatusLabel(nextStatus)}».`);
    } catch (error) {
      setPageError(readableError(error, 'تعذر تحديث حالة الطلب الوارد.'));
    } finally {
      setBusyId('');
    }
  }

  const completedSalesCount = incomingRequests.filter((item) => item.status === 'completed').length;
  const completedRevenue = incomingRequests
    .filter((item) => item.status === 'completed')
    .reduce((sum, item) => sum + (Number(item.servicePrice) || 0), 0);

  return (
    <>
      {isSuspended && (
        <div className="notice notice-error" role="alert">
          حسابك موقوف مؤقتًا من قِبل الإدارة؛ لا يمكنك إنشاء أو تعديل الخدمات أو الطلبات حاليًا.
        </div>
      )}
      {pageError && <div className="notice notice-error" role="alert">{pageError}</div>}
      {pageNotice && <div className="notice notice-success" role="status">{pageNotice}</div>}

      <section className="kpi-grid" aria-label="ملخص نشاطك كمقدم خدمة">
        <article className="card kpi-card">
          <span className="kpi-card__label">خدماتك المنشورة</span>
          <strong className="kpi-card__value">{myServices.length}</strong>
        </article>
        <article className="card kpi-card">
          <span className="kpi-card__label">الطلبات الواردة</span>
          <strong className="kpi-card__value">{incomingRequests.length}</strong>
        </article>
        <article className="card kpi-card">
          <span className="kpi-card__label">طلبات مكتملة</span>
          <strong className="kpi-card__value">{completedSalesCount}</strong>
        </article>
        <article className="card kpi-card kpi-card--accent">
          <span className="kpi-card__label">إجمالي مبيعاتك المكتملة</span>
          <strong className="kpi-card__value">{formatPrice(completedRevenue)}</strong>
        </article>
      </section>

      <div className="dashboard-tabs" role="tablist" aria-label="أقسام لوحة البائع">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'services'}
          className={`dashboard-tab${activeTab === 'services' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('services')}
        >
          <span>خدماتي المعروضة</span>
          <span className="dashboard-tab__count">{myServices.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'orders'}
          className={`dashboard-tab${activeTab === 'orders' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('orders')}
        >
          <span>الطلبات الواردة</span>
          <span className="dashboard-tab__count">{incomingRequests.length}</span>
        </button>
        {!editorOpen && !isSuspended && (
          <Button type="button" onClick={openNewServiceForm}>+ إضافة خدمة جديدة</Button>
        )}
      </div>

      {editorOpen && (
        <form className="card service-editor" onSubmit={handleSaveService} noValidate>
          <div className="service-editor__header">
            <div>
              <p className="eyebrow">{editingId ? 'تعديل خدمة قائمة' : 'خدمة جديدة في السوق'}</p>
              <h2>{editingId ? 'تحديث بيانات الخدمة' : 'انشر خدمتك للبيع للطلاب'}</h2>
            </div>
            <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>إغلاق النموذج</Button>
          </div>

          <div className="form-grid">
            <FormField
              id="service-title"
              name="title"
              label="عنوان الخدمة"
              hint="مثال: مراجعة الجبر الخطي أو تصميم عرض تخرج احترافي"
              value={form.title}
              onChange={updateField}
              error={formErrors.title}
              required
            />
            <FormField
              as="select"
              id="service-category"
              name="category"
              label="التصنيف"
              value={form.category}
              onChange={updateField}
              error={formErrors.category}
              required
            >
              {serviceCategories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </FormField>
            <FormField
              id="service-price"
              name="price"
              type="number"
              min="1"
              max="50000"
              label="السعر (بالجنيه المصري)"
              value={form.price}
              onChange={updateField}
              error={formErrors.price}
              required
            />
            <FormField
              id="service-unit"
              name="unit"
              label="وحدة التسعير"
              hint="مثل: لجلسة 60 دقيقة، للمشروع، لكل 50 صفحة"
              value={form.unit}
              onChange={updateField}
              error={formErrors.unit}
              required
            />
            <FormField
              id="service-delivery-days"
              name="deliveryDays"
              type="number"
              min="1"
              max="60"
              label="مدة التسليم المتوقعة (أيام)"
              value={form.deliveryDays}
              onChange={updateField}
              error={formErrors.deliveryDays}
              required
            />
          </div>

          <FormField
            as="textarea"
            id="service-description"
            name="description"
            rows="4"
            label="وصف تفصيلي للخدمة"
            hint="اشرح ما سيحصل عليه الطالب بوضوح (20 حرفًا على الأقل)."
            value={form.description}
            onChange={updateField}
            error={formErrors.description}
            required
          />

          <div className="dashboard-item__actions">
            <Button type="submit" disabled={savingService || isSuspended}>
              {savingService ? 'جارٍ الحفظ…' : editingId ? 'حفظ التعديلات' : 'نشر الخدمة الآن'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>إلغاء</Button>
          </div>
        </form>
      )}

      {loading && <LoadingState label="جارٍ تحميل خدماتك ومبيعاتك من Firestore…" />}

      {!loading && activeTab === 'services' && (
        myServices.length === 0 ? (
          <EmptyState
            title="لم تنشر أي خدمة بعد"
            description="أضف أول خدمة لك الآن لتظهر فورًا لزملائك في السوق وتبدأ باستقبال الطلبات."
            actionLabel="تصفح خدمات السوق"
            actionTo={ROUTES.services}
          />
        ) : (
          <section className="dashboard-list" aria-label="قائمة خدماتي">
            {myServices.map((service) => {
              const categoryName = serviceCategories.find((item) => item.id === service.category)?.name || service.category;
              return (
                <article className="card dashboard-item" key={service.id}>
                  <div className="dashboard-item__top">
                    <div>
                      <p className="eyebrow">{categoryName}</p>
                      <h3>{service.title}</h3>
                    </div>
                    <div className="dashboard-item__badges">
                      {service.featured && <span className="badge badge--featured">مميزة</span>}
                      <span className={`badge status-badge--${service.status}`}>
                        {serviceStatusLabel(service.status)}
                      </span>
                    </div>
                  </div>
                  <p className="dashboard-item__details">{service.description}</p>
                  <dl className="dashboard-item__meta">
                    <div><dt>السعر</dt><dd>{formatPrice(service.price)} · {service.unit}</dd></div>
                    <div><dt>مدة التسليم</dt><dd>{service.deliveryDays} أيام</dd></div>
                    <div><dt>المعرّف</dt><dd>{service.id}</dd></div>
                  </dl>
                  <div className="dashboard-item__actions">
                    <Link className="btn btn-secondary btn-sm" to={ROUTES.serviceDetails(service.id)}>عرض في السوق</Link>
                    <Button type="button" variant="secondary" className="btn-sm" disabled={Boolean(busyId) || isSuspended} onClick={() => openEditServiceForm(service)}>
                      تعديل
                    </Button>
                    {(service.status === 'active' || service.status === 'paused') && (
                      <Button
                        type="button"
                        variant="secondary"
                        className="btn-sm"
                        disabled={Boolean(busyId) || isSuspended}
                        onClick={() => handleToggleStatus(service)}
                      >
                        {busyId === service.id
                          ? 'جارٍ التحديث…'
                          : service.status === 'active'
                            ? 'إيقاف مؤقت'
                            : 'إعادة التفعيل'}
                      </Button>
                    )}
                    {confirmDeleteId === service.id ? (
                      <>
                        <Button
                          type="button"
                          className="btn-danger btn-sm"
                          disabled={Boolean(busyId) || isSuspended}
                          onClick={() => handleDeleteService(service.id)}
                        >
                          {busyId === service.id ? 'جارٍ الحذف…' : 'تأكيد الحذف'}
                        </Button>
                        <Button type="button" variant="secondary" className="btn-sm" onClick={() => setConfirmDeleteId('')}>
                          تراجع
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="secondary"
                        className="btn-sm"
                        disabled={Boolean(busyId) || isSuspended}
                        onClick={() => setConfirmDeleteId(service.id)}
                      >
                        حذف
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )
      )}

      {!loading && activeTab === 'orders' && (
        incomingRequests.length === 0 ? (
          <EmptyState
            title="لا توجد طلبات واردة بعد"
            description="عندما يطلب أي طالب إحدى خدماتك المنشورة سيظهر الطلب هنا مع أدوات القبول والتنفيذ والإكمال."
            actionLabel="عرض خدماتي"
            actionTo={ROUTES.sell}
          />
        ) : (
          <section className="dashboard-list" aria-label="قائمة الطلبات الواردة">
            {incomingRequests.map((order) => (
              <article className="card dashboard-item" key={order.id}>
                <div className="dashboard-item__top">
                  <div>
                    <p className="eyebrow">طلب وارد</p>
                    <h3>{order.serviceTitle}</h3>
                  </div>
                  <span className={`badge request-status--${order.status}`}>
                    {requestStatusLabel(order.status)}
                  </span>
                </div>

                <dl className="dashboard-item__meta">
                  <div><dt>الطالب المشتري</dt><dd>{order.name}</dd></div>
                  <div><dt>وسيلة التواصل</dt><dd dir="ltr">{order.contact}</dd></div>
                  <div><dt>البريد الإلكتروني</dt><dd dir="ltr">{order.email}</dd></div>
                  <div><dt>التاريخ المفضل</dt><dd>{order.preferredDate}</dd></div>
                  {typeof order.servicePrice === 'number' && (
                    <div><dt>السعر المتفق عليه</dt><dd>{formatPrice(order.servicePrice)}</dd></div>
                  )}
                </dl>

                <p className="dashboard-item__details">{order.details}</p>

                {['pending', 'accepted', 'in_progress'].includes(order.status) && !isSuspended && (
                  <>
                    <div className="dashboard-note-row">
                      <label className="sr-only" htmlFor={`seller-note-${order.id}`}>ملاحظة للمشتري</label>
                      <input
                        id={`seller-note-${order.id}`}
                        type="text"
                        placeholder="أضف ملاحظة اختيارية للطالب (موعد الجلسة أو رابط التواصل…)"
                        value={notesByRequest[order.id] ?? order.providerNote ?? ''}
                        onChange={(event) =>
                          setNotesByRequest((current) => ({ ...current, [order.id]: event.target.value }))
                        }
                      />
                    </div>
                    <div className="dashboard-item__actions">
                      {order.status === 'pending' && (
                        <>
                          <Button
                            type="button"
                            className="btn-sm"
                            disabled={Boolean(busyId)}
                            onClick={() => handleOrderTransition(order, 'accepted')}
                          >
                            {busyId === order.id ? 'جارٍ التحديث…' : 'قبول الطلب'}
                          </Button>
                          <Button
                            type="button"
                            className="btn-danger btn-sm"
                            disabled={Boolean(busyId)}
                            onClick={() => handleOrderTransition(order, 'rejected')}
                          >
                            رفض الطلب
                          </Button>
                        </>
                      )}
                      {order.status === 'accepted' && (
                        <>
                          <Button
                            type="button"
                            className="btn-sm"
                            disabled={Boolean(busyId)}
                            onClick={() => handleOrderTransition(order, 'in_progress')}
                          >
                            بدء التنفيذ
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            className="btn-sm"
                            disabled={Boolean(busyId)}
                            onClick={() => handleOrderTransition(order, 'completed')}
                          >
                            تأكيد الاكتمال
                          </Button>
                        </>
                      )}
                      {order.status === 'in_progress' && (
                        <Button
                          type="button"
                          className="btn-sm"
                          disabled={Boolean(busyId)}
                          onClick={() => handleOrderTransition(order, 'completed')}
                        >
                          تأكيد اكتمال الخدمة
                        </Button>
                      )}
                    </div>
                  </>
                )}

                {order.providerNote && !['pending', 'accepted', 'in_progress'].includes(order.status) && (
                  <p className="muted">ملاحظتك: {order.providerNote}</p>
                )}
              </article>
            ))}
          </section>
        )
      )}
    </>
  );
}

export default function ManageServicesPage() {
  const { user, profile, isSuspended, loading, isConfigured } = useAuth();

  return (
    <main className="page-section container dashboard-page">
      <header className="dashboard-header">
        <div className="page-header">
          <p className="eyebrow">مساحة مقدم الخدمة</p>
          <h1>خدماتي ومبيعاتي</h1>
          <p className="muted">أنشئ خدماتك واعرضها للطلاب في السوق، وتابع الطلبات الواردة لك خطوة بخطوة.</p>
        </div>
      </header>

      {loading && <LoadingState label="نتحقق من جلسة حسابك…" />}

      {!loading && !user && (
        <section className="notice notice-error" role="alert">
          <h2>سجّل الدخول لعرض خدماتك وبيعها</h2>
          <p>إنشاء الخدمات وإدارة الطلبات الواردة يتطلب حسابًا مسجلًا على Firebase.</p>
          <Button to="/login?redirect=%2Fsell">تسجيل الدخول</Button>
        </section>
      )}

      {!loading && user && !isConfigured && (
        <section className="notice notice-error" role="alert">
          <h2>Firebase غير مُعد</h2>
          <p>أضف متغيرات VITE_FIREBASE_* لتتمكن من نشر الخدمات وإدارة المبيعات.</p>
        </section>
      )}

      {!loading && user && isConfigured && (
        <SellerWorkspace key={user.uid} user={user} profile={profile} isSuspended={isSuspended} />
      )}
    </main>
  );
}
