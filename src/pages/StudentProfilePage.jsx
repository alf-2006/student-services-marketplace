import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import EmptyState from '../components/ui/EmptyState.jsx';
import LoadingState from '../components/ui/LoadingState.jsx';
import FormField from '../components/ui/FormField.jsx';
import Button from '../components/ui/Button.jsx';
import { ROUTES } from '../constants/routes.js';
import { services, getStudentById } from '../data/services.js';
import { useAuth } from '../hooks/useAuth.js';
import { getUserProfile, updateOwnProfile } from '../services/profileService.js';
import { getPublicProviderServices, hasMarketplaceDatabase } from '../services/marketplaceService.js';
import '../styles/dashboard.css';

function AccountProfile({ user, isAdmin, isConfigured }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ displayName: '', department: '' });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    let ignoreResult = false;

    async function loadProfile() {
      const fallback = {
        uid: user.uid,
        displayName: user.displayName || '',
        email: user.email || '',
        department: '',
      };
      setLoading(true);
      setError('');

      try {
        if (!isConfigured) throw new Error('لا يمكن تحميل ملف الحساب قبل ضبط اتصال Firebase.');
        const savedProfile = await getUserProfile(user.uid);
        if (ignoreResult) return;
        const currentProfile = savedProfile || fallback;
        setProfile(currentProfile);
        setForm({ displayName: currentProfile.displayName || '', department: currentProfile.department || '' });
      } catch (loadError) {
        if (ignoreResult) return;
        setProfile(fallback);
        setForm({ displayName: fallback.displayName, department: '' });
        setError(isConfigured
          ? 'تعذر تحميل بيانات ملفك من Firestore. لم نعرض بيانات تجريبية بدلًا منها.'
          : loadError.message);
      } finally {
        if (!ignoreResult) setLoading(false);
      }
    }

    loadProfile();
    return () => { ignoreResult = true; };
  }, [user.uid, user.displayName, user.email, isConfigured]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setFormErrors((current) => ({ ...current, [name]: '' }));
    setSaveMessage('');
  }

  async function handleSave(event) {
    event.preventDefault();
    if (saving) return;
    const errors = {};
    const nameLength = form.displayName.trim().length;
    if (nameLength < 2 || nameLength > 80) {
      errors.displayName = 'الاسم يجب أن يكون بين حرفين و80 حرفًا.';
    }
    if (form.department.trim().length > 100) {
      errors.department = 'القسم يجب ألا يتجاوز 100 حرف.';
    }
    setFormErrors(errors);
    setSaveMessage('');
    if (Object.keys(errors).length > 0) {
      const formElement = event.currentTarget;
      requestAnimationFrame(() => formElement.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }
    if (!isConfigured) return;

    setSaving(true);
    try {
      const saved = await updateOwnProfile({ user, ...form });
      setProfile((current) => ({ ...current, ...saved }));
      setSaveMessage('تم حفظ تعديلات ملفك فعليًا في Firestore.');
      setError('');
    } catch (saveError) {
      setError(saveError.message || 'تعذر حفظ الملف التعريفي. لم نعلن نجاحًا غير مؤكد.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <main className="container page-section"><LoadingState label="جارٍ تحميل الملف…" /></main>;

  return (
    <main className="container page-section profile-page">
      <div className="page-header">
        <p className="eyebrow">ملف الحساب</p>
        <h1>{profile.displayName || 'ملفك التعريفي'}</h1>
        <p className="muted">هذه بيانات حسابك الحقيقية، وليست ملفًا تجريبيًا.</p>
        <div className="dashboard-item__badges" style={{ marginTop: '0.6rem' }}>
          <span className={`badge${isAdmin ? ' badge--admin' : ' badge--live'}`}>
            {isAdmin ? 'مدير المنصة (Admin)' : 'طالب مسجل'}
          </span>
          {profile.suspended && <span className="badge badge--danger">حساب موقوف</span>}
        </div>
      </div>

      <div className="profile-quick-links">
        <Button to={ROUTES.sell} variant="secondary">إدارة خدماتي ومبيعاتي</Button>
        <Button to={ROUTES.myRequests} variant="secondary">عرض طلباتي</Button>
        {isAdmin && <Button to={ROUTES.admin}>فتح لوحة الأدمن</Button>}
      </div>

      {error && <div className="notice notice-error" role="alert">{error}</div>}
      {saveMessage && <div className="notice notice-success" role="status">{saveMessage}</div>}
      <form className="card profile-edit-form stack" onSubmit={handleSave} noValidate>
        <FormField
          id="profile-display-name"
          name="displayName"
          label="الاسم الظاهر"
          autoComplete="name"
          value={form.displayName}
          onChange={updateField}
          error={formErrors.displayName}
          required
        />
        <FormField
          id="profile-email"
          label="البريد الإلكتروني"
          value={profile.email || ''}
          readOnly
          hint="يُدار البريد من Firebase ولا يمكن تغييره هنا."
        />
        <FormField
          id="profile-department"
          name="department"
          label="القسم أو التخصص"
          value={form.department}
          onChange={updateField}
          error={formErrors.department}
        />
        <Button type="submit" disabled={saving || !isConfigured}>
          {saving ? 'جارٍ الحفظ…' : 'حفظ التعديلات'}
        </Button>
      </form>
    </main>
  );
}

export default function StudentProfilePage() {
  const { studentId } = useParams();
  const { user, isAdmin, loading, isConfigured } = useAuth();
  const student = getStudentById(studentId);
  const canQueryLive = isConfigured && hasMarketplaceDatabase() && !student && !(user && user.uid === studentId);

  const [liveProviderServices, setLiveProviderServices] = useState([]);
  const [loadingLiveProvider, setLoadingLiveProvider] = useState(canQueryLive);

  useEffect(() => {
    if (!canQueryLive) {
      setLiveProviderServices([]);
      setLoadingLiveProvider(false);
      return;
    }

    let ignore = false;
    setLoadingLiveProvider(true);
    getPublicProviderServices(studentId)
      .then((items) => {
        if (!ignore) setLiveProviderServices(items);
      })
      .catch(() => {
        if (!ignore) setLiveProviderServices([]);
      })
      .finally(() => {
        if (!ignore) setLoadingLiveProvider(false);
      });

    return () => {
      ignore = true;
    };
  }, [studentId, canQueryLive]);

  if (loading || loadingLiveProvider) {
    return <main className="container page-section"><LoadingState label="جارٍ تحميل الملف…" /></main>;
  }

  if (user && user.uid === studentId) {
    // قائمة بيانات جديدة لكل حساب؛ لا تنتقل بيانات الحساب السابق للحساب الجديد.
    return <AccountProfile key={user.uid} user={user} isAdmin={isAdmin} isConfigured={isConfigured} />;
  }

  if (!student && liveProviderServices.length > 0) {
    const first = liveProviderServices[0];
    const providerName = first.providerName || 'طالب مقدم خدمة';
    const initials = providerName.split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('');
    return (
      <main className="container page-section profile-page">
        <div className="page-header">
          <p className="eyebrow">ملف مقدم خدمة حقيقي</p>
          <h1>{providerName}</h1>
          <p className="muted">الخدمات المعروضة أدناه منشورة فعليًا من هذا الحساب في Cloud Firestore.</p>
        </div>
        <div className="profile-layout">
          <article className="card profile-card">
            <div className="profile-avatar" aria-hidden="true">{initials || 'ط'}</div>
            <p className="badge badge--live">مقدم خدمة موثق</p>
            <h2>{providerName}</h2>
            {first.providerDepartment && <p>{first.providerDepartment}</p>}
            {first.providerEmail && <p className="muted" dir="ltr">{first.providerEmail}</p>}
          </article>
          <div className="stack">
            <h2>الخدمات المقدمة ({liveProviderServices.length})</h2>
            <div className="profile-service-list">
              {liveProviderServices.map((service) => (
                <Link className="card profile-service-card" key={service.id} to={`/services/${service.id}`}>
                  <h3>{service.title}</h3>
                  <p className="muted">{service.description}</p>
                  <div className="profile-service-footer">
                    <div><strong>{service.price} جنيه</strong> <span className="muted">{service.unit}</span></div>
                    <span className="text-link">عرض التفاصيل</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (!student) {
    return (
      <main className="container page-section">
        <EmptyState
          title="الطالب غير موجود"
          description="لا يوجد ملف عام بهذا المعرّف."
          actionLabel="تصفّح الخدمات"
          actionTo="/services"
        />
      </main>
    );
  }

  const providerServices = services.filter((service) => service.providerId === studentId);

  return (
    <main className="container page-section profile-page">
      <div className="page-header">
        <p className="eyebrow">ملف عام تجريبي</p>
        <h1>{student.name}</h1>
        <p className="muted">هذا الملف مقدم للعرض التجريبي، ولا يمثل حساب المستخدم المسجل حالياً.</p>
      </div>
      <div className="profile-layout">
        <article className="card profile-card">
          <div className="profile-avatar" aria-hidden="true">{student.initials}</div>
          <p className="badge">بيانات تجريبية</p>
          <h2>{student.name}</h2>
          <p>{student.department} · {student.year}</p>
          <p className="muted">{student.bio}</p>
          <a className="text-link" href={`mailto:${student.email}`}>التواصل عبر البريد التجريبي</a>
        </article>
        <div className="stack">
          <h2>الخدمات المقدمة</h2>
          {providerServices.length > 0 ? (
            <div className="profile-service-list">
              {providerServices.map((service) => (
                <Link className="card profile-service-card" key={service.id} to={`/services/${service.id}`}>
                  <h3>{service.title}</h3>
                  <p className="muted">{service.description}</p>
                  <div className="profile-service-footer">
                    <div><strong>{service.price} جنيه</strong> <span className="muted">{service.unit}</span></div>
                    <span className="text-link">عرض التفاصيل</span>
                  </div>
                </Link>
              ))}
            </div>
          ) : <p className="muted">لا توجد خدمات مرتبطة بهذا الملف حالياً.</p>}
        </div>
      </div>
    </main>
  );
}
