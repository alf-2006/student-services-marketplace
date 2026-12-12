import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import LoadingState from '../components/ui/LoadingState.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { ROUTES } from '../constants/routes.js';
import { serviceCategories } from '../constants/serviceCategories.js';
import {
  REQUEST_STATUS_META,
  isBootstrapAdminEmail,
  requestStatusLabel,
  serviceStatusLabel,
} from '../constants/roles.js';
import { formatPrice } from '../utils/formatters.js';
import {
  adminUpdateService,
  deleteMarketplaceService,
  getAllServicesForAdmin,
} from '../services/marketplaceService.js';
import {
  deleteServiceRequest,
  getAllRequestsForAdmin,
  updateServiceRequestStatus,
} from '../services/requestsService.js';
import {
  adminUpdateUserProfile,
  getAllProfilesForAdmin,
} from '../services/profileService.js';
import '../styles/dashboard.css';

function adminReadableError(error, fallback) {
  if (error?.code === 'permission-denied') {
    return 'رفضت قواعد Firestore العملية. تأكد من أن حسابك يمتلك صلاحية الأدمن ومن نشر قواعد الأمان المحدثة.';
  }
  return error?.message || fallback;
}

function AdminWorkspace({ currentUser }) {
  const [activeTab, setActiveTab] = useState('services');
  const [services, setServices] = useState([]);
  const [requests, setRequests] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [requestFilter, setRequestFilter] = useState('all');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [allServices, allRequests, allProfiles] = await Promise.all([
        getAllServicesForAdmin(),
        getAllRequestsForAdmin(),
        getAllProfilesForAdmin(),
      ]);
      setServices(allServices);
      setRequests(allRequests);
      setProfiles(allProfiles);
    } catch (loadError) {
      setError(adminReadableError(loadError, 'تعذر تحميل بيانات لوحة الأدمن من Firestore.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleModerateService(serviceId, updates, message) {
    if (busyId) return;
    setBusyId(serviceId);
    setError('');
    setNotice('');
    try {
      await adminUpdateService({ serviceId, ...updates });
      setServices((current) =>
        current.map((item) => (item.id === serviceId ? { ...item, ...updates } : item)),
      );
      setNotice(message);
    } catch (err) {
      setError(adminReadableError(err, 'تعذر تحديث الخدمة.'));
    } finally {
      setBusyId('');
    }
  }

  async function handleDeleteService(serviceId) {
    if (busyId) return;
    setBusyId(serviceId);
    setError('');
    setNotice('');
    try {
      await deleteMarketplaceService(serviceId);
      setServices((current) => current.filter((item) => item.id !== serviceId));
      setNotice('تم حذف الخدمة نهائيًا من المنصة.');
    } catch (err) {
      setError(adminReadableError(err, 'تعذر حذف الخدمة.'));
    } finally {
      setBusyId('');
    }
  }

  async function handleUpdateRequest(requestId, status) {
    if (busyId) return;
    setBusyId(requestId);
    setError('');
    setNotice('');
    try {
      await updateServiceRequestStatus({ requestId, status });
      setRequests((current) =>
        current.map((item) => (item.id === requestId ? { ...item, status } : item)),
      );
      setNotice(`تم تغيير حالة الطلب إلى «${requestStatusLabel(status)}».`);
    } catch (err) {
      setError(adminReadableError(err, 'تعذر تحديث حالة الطلب.'));
    } finally {
      setBusyId('');
    }
  }

  async function handleDeleteRequest(requestId) {
    if (busyId) return;
    setBusyId(requestId);
    setError('');
    setNotice('');
    try {
      await deleteServiceRequest(requestId);
      setRequests((current) => current.filter((item) => item.id !== requestId));
      setNotice('تم حذف الطلب من قاعدة البيانات.');
    } catch (err) {
      setError(adminReadableError(err, 'تعذر حذف الطلب.'));
    } finally {
      setBusyId('');
    }
  }

  async function handleUpdateProfile(userId, updates, message) {
    if (busyId) return;
    setBusyId(userId);
    setError('');
    setNotice('');
    try {
      await adminUpdateUserProfile({ userId, ...updates });
      setProfiles((current) =>
        current.map((item) => (item.id === userId ? { ...item, ...updates } : item)),
      );
      setNotice(message);
    } catch (err) {
      setError(adminReadableError(err, 'تعذر تحديث صلاحيات المستخدم.'));
    } finally {
      setBusyId('');
    }
  }

  const filteredServices = serviceFilter === 'all'
    ? services
    : services.filter((item) => item.status === serviceFilter);

  const filteredRequests = requestFilter === 'all'
    ? requests
    : requests.filter((item) => item.status === requestFilter);

  const completedRequests = requests.filter((item) => item.status === 'completed');
  const totalRevenue = completedRequests.reduce((sum, item) => sum + (Number(item.servicePrice) || 0), 0);

  return (
    <>
      {error && <div className="notice notice-error" role="alert">{error}</div>}
      {notice && <div className="notice notice-success" role="status">{notice}</div>}

      <section className="kpi-grid" aria-label="إحصائيات المنصة">
        <article className="card kpi-card">
          <span className="kpi-card__label">المستخدمون المسجلون</span>
          <strong className="kpi-card__value">{profiles.length}</strong>
        </article>
        <article className="card kpi-card">
          <span className="kpi-card__label">الخدمات الحقيقية</span>
          <strong className="kpi-card__value">{services.length}</strong>
        </article>
        <article className="card kpi-card">
          <span className="kpi-card__label">إجمالي الطلبات</span>
          <strong className="kpi-card__value">{requests.length}</strong>
        </article>
        <article className="card kpi-card">
          <span className="kpi-card__label">طلبات مكتملة</span>
          <strong className="kpi-card__value">{completedRequests.length}</strong>
        </article>
        <article className="card kpi-card kpi-card--accent">
          <span className="kpi-card__label">حجم المبيعات المكتملة</span>
          <strong className="kpi-card__value">{formatPrice(totalRevenue)}</strong>
        </article>
      </section>

      <div className="dashboard-tabs" role="tablist" aria-label="أقسام إدارة المنصة">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'services'}
          className={`dashboard-tab${activeTab === 'services' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('services')}
        >
          <span>إدارة الخدمات</span>
          <span className="dashboard-tab__count">{services.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'requests'}
          className={`dashboard-tab${activeTab === 'requests' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('requests')}
        >
          <span>إدارة الطلبات</span>
          <span className="dashboard-tab__count">{requests.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'users'}
          className={`dashboard-tab${activeTab === 'users' ? ' is-active' : ''}`}
          onClick={() => setActiveTab('users')}
        >
          <span>إدارة المستخدمين</span>
          <span className="dashboard-tab__count">{profiles.length}</span>
        </button>
        <Button type="button" variant="secondary" onClick={loadAll} disabled={loading}>
          تحديث البيانات
        </Button>
      </div>

      {loading && <LoadingState label="جارٍ تحميل بيانات المنصة…" />}

      {!loading && activeTab === 'services' && (
        <section className="dashboard-list" aria-label="إدارة الخدمات المنشورة">
          <div className="dashboard-filter-bar">
            <div className="dashboard-filter-pills">
              {[
                { id: 'all', label: 'الكل' },
                { id: 'active', label: 'نشطة' },
                { id: 'paused', label: 'متوقفة' },
                { id: 'pending', label: 'بانتظار المراجعة' },
                { id: 'rejected', label: 'مرفوضة' },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  className={`filter-pill${serviceFilter === pill.id ? ' is-active' : ''}`}
                  onClick={() => setServiceFilter(pill.id)}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {filteredServices.length === 0 ? (
            <EmptyState
              title="لا توجد خدمات في هذا التصنيف"
              description="عندما ينشر الطلاب خدمات جديدة في Firestore ستظهر هنا للإشراف عليها."
              actionLabel="تصفح السوق"
              actionTo={ROUTES.services}
            />
          ) : (
            filteredServices.map((service) => {
              const categoryName = serviceCategories.find((item) => item.id === service.category)?.name || service.category;
              return (
                <article className="card dashboard-item" key={service.id}>
                  <div className="dashboard-item__top">
                    <div>
                      <p className="eyebrow">{categoryName} · {service.providerName}</p>
                      <h3>{service.title}</h3>
                    </div>
                    <div className="dashboard-item__badges">
                      {service.featured && <span className="badge badge--featured">مميزة بالرئيسية</span>}
                      <span className={`badge status-badge--${service.status}`}>
                        {serviceStatusLabel(service.status)}
                      </span>
                    </div>
                  </div>
                  <p className="dashboard-item__details">{service.description}</p>
                  <dl className="dashboard-item__meta">
                    <div><dt>السعر</dt><dd>{formatPrice(service.price)} · {service.unit}</dd></div>
                    <div><dt>بريد مقدم الخدمة</dt><dd dir="ltr">{service.providerEmail}</dd></div>
                    <div><dt>مدة التسليم</dt><dd>{service.deliveryDays} أيام</dd></div>
                  </dl>
                  <div className="dashboard-item__actions">
                    <Link className="btn btn-secondary btn-sm" to={ROUTES.serviceDetails(service.id)}>معاينة</Link>
                    {service.status !== 'active' && (
                      <Button
                        type="button"
                        className="btn-sm"
                        disabled={Boolean(busyId)}
                        onClick={() => handleModerateService(service.id, { status: 'active' }, 'تم اعتماد وتفعيل الخدمة.')}
                      >
                        تفعيل / اعتماد
                      </Button>
                    )}
                    {service.status === 'active' && (
                      <Button
                        type="button"
                        variant="secondary"
                        className="btn-sm"
                        disabled={Boolean(busyId)}
                        onClick={() => handleModerateService(service.id, { status: 'paused' }, 'تم إيقاف الخدمة مؤقتًا.')}
                      >
                        إيقاف مؤقت
                      </Button>
                    )}
                    {service.status !== 'rejected' && (
                      <Button
                        type="button"
                        variant="secondary"
                        className="btn-sm"
                        disabled={Boolean(busyId)}
                        onClick={() => handleModerateService(service.id, { status: 'rejected' }, 'تم رفض الخدمة وإخفاؤها من السوق.')}
                      >
                        رفض الخدمة
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="secondary"
                      className="btn-sm"
                      disabled={Boolean(busyId)}
                      onClick={() =>
                        handleModerateService(
                          service.id,
                          { featured: !service.featured },
                          service.featured ? 'تمت إزالة التمييز عن الخدمة.' : 'تم تمييز الخدمة في الصفحة الرئيسية.',
                        )
                      }
                    >
                      {service.featured ? 'إلغاء التمييز' : 'تمييز بالرئيسية'}
                    </Button>
                    <Button
                      type="button"
                      className="btn-danger btn-sm"
                      disabled={Boolean(busyId)}
                      onClick={() => handleDeleteService(service.id)}
                    >
                      حذف نهائي
                    </Button>
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}

      {!loading && activeTab === 'requests' && (
        <section className="dashboard-list" aria-label="إدارة جميع طلبات المنصة">
          <div className="dashboard-filter-bar">
            <div className="dashboard-filter-pills">
              {[
                { id: 'all', label: 'الكل' },
                ...Object.entries(REQUEST_STATUS_META).map(([id, meta]) => ({ id, label: meta.label })),
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  className={`filter-pill${requestFilter === pill.id ? ' is-active' : ''}`}
                  onClick={() => setRequestFilter(pill.id)}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {filteredRequests.length === 0 ? (
            <EmptyState
              title="لا توجد طلبات مطابقة"
              description="لا توجد طلبات بهذه الحالة حاليًا في قاعدة البيانات."
              actionLabel="تصفح السوق"
              actionTo={ROUTES.services}
            />
          ) : (
            filteredRequests.map((req) => (
              <article className="card dashboard-item" key={req.id}>
                <div className="dashboard-item__top">
                  <div>
                    <p className="eyebrow">طلب #{req.id}</p>
                    <h3>{req.serviceTitle}</h3>
                  </div>
                  <span className={`badge request-status--${req.status}`}>
                    {requestStatusLabel(req.status)}
                  </span>
                </div>
                <dl className="dashboard-item__meta">
                  <div><dt>المشتري</dt><dd>{req.name} ({req.email})</dd></div>
                  <div><dt>التواصل</dt><dd dir="ltr">{req.contact}</dd></div>
                  <div><dt>التاريخ المفضل</dt><dd>{req.preferredDate}</dd></div>
                  {req.providerName && <div><dt>مقدم الخدمة</dt><dd>{req.providerName}</dd></div>}
                </dl>
                <p className="dashboard-item__details">{req.details}</p>
                <div className="dashboard-item__actions">
                  <label className="sr-only" htmlFor={`admin-status-${req.id}`}>تغيير حالة الطلب</label>
                  <select
                    id={`admin-status-${req.id}`}
                    value={req.status}
                    disabled={Boolean(busyId)}
                    onChange={(event) => handleUpdateRequest(req.id, event.target.value)}
                  >
                    {Object.entries(REQUEST_STATUS_META).map(([statusKey, meta]) => (
                      <option key={statusKey} value={statusKey}>{meta.label}</option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    className="btn-danger btn-sm"
                    disabled={Boolean(busyId)}
                    onClick={() => handleDeleteRequest(req.id)}
                  >
                    حذف الطلب
                  </Button>
                </div>
              </article>
            ))
          )}
        </section>
      )}

      {!loading && activeTab === 'users' && (
        <section className="dashboard-list" aria-label="إدارة حسابات المستخدمين">
          {profiles.length === 0 ? (
            <EmptyState
              title="لا توجد حسابات مسجلة بعد"
              description="ستظهر ملفات الطلاب هنا فور إنشاء حساباتهم في المنصة."
              actionLabel="العودة للرئيسية"
              actionTo={ROUTES.home}
            />
          ) : (
            profiles.map((item) => {
              const isSelf = item.uid === currentUser.uid;
              const isBootstrap = isBootstrapAdminEmail(item.email);
              const effectiveAdmin = isBootstrap || item.role === 'admin';
              return (
                <article className="card dashboard-item" key={item.id}>
                  <div className="dashboard-item__top">
                    <div>
                      <p className="eyebrow">{item.department || 'بدون قسم محدد'}</p>
                      <h3>{item.displayName}</h3>
                    </div>
                    <div className="dashboard-item__badges">
                      <span className={`badge${effectiveAdmin ? ' badge--admin' : ''}`}>
                        {effectiveAdmin ? 'مدير المنصة (Admin)' : 'طالب'}
                      </span>
                      {item.suspended && <span className="badge badge--danger">حساب موقوف</span>}
                    </div>
                  </div>
                  <dl className="dashboard-item__meta">
                    <div><dt>البريد الإلكتروني</dt><dd dir="ltr">{item.email}</dd></div>
                    <div><dt>معرّف الحساب</dt><dd dir="ltr">{item.uid}</dd></div>
                  </dl>
                  <div className="dashboard-item__actions">
                    {!isSelf && !isBootstrap && (
                      <>
                        <Button
                          type="button"
                          variant="secondary"
                          className="btn-sm"
                          disabled={Boolean(busyId)}
                          onClick={() =>
                            handleUpdateProfile(
                              item.uid,
                              { role: effectiveAdmin ? 'student' : 'admin' },
                              effectiveAdmin ? 'تمت إزالة صلاحية الأدمن من الحساب.' : 'تمت ترقية الحساب إلى أدمن بنجاح.',
                            )
                          }
                        >
                          {effectiveAdmin ? 'إزالة صلاحية الأدمن' : 'ترقية إلى أدمن'}
                        </Button>
                        <Button
                          type="button"
                          className={item.suspended ? 'btn-sm' : 'btn-danger btn-sm'}
                          disabled={Boolean(busyId)}
                          onClick={() =>
                            handleUpdateProfile(
                              item.uid,
                              { suspended: !item.suspended },
                              item.suspended ? 'تمت إعادة تفعيل الحساب.' : 'تم إيقاف الحساب ومنعه من النشر والطلب.',
                            )
                          }
                        >
                          {item.suspended ? 'إعادة تفعيل الحساب' : 'إيقاف الحساب'}
                        </Button>
                      </>
                    )}
                    {(isSelf || isBootstrap) && (
                      <span className="muted">
                        {isSelf ? 'حسابك الحالي (لا يمكن تخفيض صلاحيتك بنفسك)' : 'حساب أدمن رئيسي محمي'}
                      </span>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </section>
      )}
    </>
  );
}

export default function AdminDashboardPage() {
  const { user, isAdmin, loading, isConfigured } = useAuth();

  return (
    <main className="page-section container dashboard-page">
      <header className="dashboard-header">
        <div className="page-header">
          <p className="eyebrow">إدارة المنصة</p>
          <h1>لوحة تحكم الأدمن</h1>
          <p className="muted">مراقبة السوق، اعتماد أو إيقاف الخدمات، متابعة الطلبات، وإدارة صلاحيات المستخدمين.</p>
        </div>
      </header>

      {loading && <LoadingState label="نتحقق من صلاحيات الإدارة…" />}

      {!loading && !user && (
        <section className="notice notice-error" role="alert">
          <h2>سجّل الدخول بحساب أدمن</h2>
          <p>هذه اللوحة مخصصة لمديري المنصة فقط ومحمية بقواعد أمان Firestore.</p>
          <Button to="/login?redirect=%2Fadmin">تسجيل الدخول</Button>
        </section>
      )}

      {!loading && user && !isAdmin && (
        <section className="notice notice-error" role="alert">
          <h2>غير مصرح بالوصول</h2>
          <p>حسابك الحالي لا يملك صلاحية الأدمن. تُفرض هذه الصلاحية داخل قواعد Cloud Firestore أيضًا.</p>
          <Button to={ROUTES.home} variant="secondary">العودة للرئيسية</Button>
        </section>
      )}

      {!loading && user && isAdmin && !isConfigured && (
        <section className="notice notice-error" role="alert">
          <h2>Firebase غير مُعد</h2>
          <p>أضف متغيرات VITE_FIREBASE_* للاتصال بقاعدة البيانات.</p>
        </section>
      )}

      {!loading && user && isAdmin && isConfigured && (
        <AdminWorkspace key={user.uid} currentUser={user} />
      )}
    </main>
  );
}
