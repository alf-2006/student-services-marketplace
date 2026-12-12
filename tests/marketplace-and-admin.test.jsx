import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { validateReview, validateService } from '../src/utils/validators.js';

const mocks = vi.hoisted(() => ({
  auth: {
    user: { uid: 'seller-1', displayName: 'طالب بائع', email: 'seller@example.com' },
    profile: { uid: 'seller-1', displayName: 'طالب بائع', department: 'حاسبات', role: 'student', suspended: false },
    isAdmin: false,
    isSuspended: false,
    loading: false,
    isConfigured: true,
    logout: vi.fn(),
  },
  getProviderServices: vi.fn(),
  createMarketplaceService: vi.fn(),
  updateMarketplaceService: vi.fn(),
  toggleProviderServiceStatus: vi.fn(),
  deleteMarketplaceService: vi.fn(),
  getAllServicesForAdmin: vi.fn(),
  adminUpdateService: vi.fn(),
  getProviderRequests: vi.fn(),
  getAllRequestsForAdmin: vi.fn(),
  updateServiceRequestStatus: vi.fn(),
  deleteServiceRequest: vi.fn(),
  getAllProfilesForAdmin: vi.fn(),
  adminUpdateUserProfile: vi.fn(),
}));

vi.mock('../src/hooks/useAuth.js', () => ({ useAuth: () => mocks.auth }));
vi.mock('../src/hooks/useAuth', () => ({ useAuth: () => mocks.auth }));
vi.mock('../src/services/marketplaceService.js', () => ({
  getProviderServices: mocks.getProviderServices,
  createMarketplaceService: mocks.createMarketplaceService,
  updateMarketplaceService: mocks.updateMarketplaceService,
  toggleProviderServiceStatus: mocks.toggleProviderServiceStatus,
  deleteMarketplaceService: mocks.deleteMarketplaceService,
  getAllServicesForAdmin: mocks.getAllServicesForAdmin,
  adminUpdateService: mocks.adminUpdateService,
}));
vi.mock('../src/services/requestsService.js', () => ({
  getProviderRequests: mocks.getProviderRequests,
  getAllRequestsForAdmin: mocks.getAllRequestsForAdmin,
  updateServiceRequestStatus: mocks.updateServiceRequestStatus,
  deleteServiceRequest: mocks.deleteServiceRequest,
}));
vi.mock('../src/services/profileService.js', () => ({
  getAllProfilesForAdmin: mocks.getAllProfilesForAdmin,
  adminUpdateUserProfile: mocks.adminUpdateUserProfile,
}));

import ManageServicesPage from '../src/pages/ManageServicesPage.jsx';
import AdminDashboardPage from '../src/pages/AdminDashboardPage.jsx';
import Navbar from '../src/components/layout/Navbar.jsx';

describe('التحقق من بيانات الخدمات والتقييمات', () => {
  it('يرفض خدمة غير صالحة ويقبل خدمة مكتملة البيانات', () => {
    const invalid = validateService({ title: 'أب', description: 'قصير', category: 'other', price: 0, unit: 'أ', deliveryDays: 0 });
    expect(Object.keys(invalid)).toEqual(expect.arrayContaining(['title', 'description', 'category', 'price', 'unit', 'deliveryDays']));

    const valid = validateService({
      title: 'شرح هياكل البيانات',
      description: 'جلسة مراجعة عملية تشمل الأشجار والرسوم البيانية مع تطبيقات برمجية.',
      category: 'tutoring',
      price: 200,
      unit: 'لجلسة 90 دقيقة',
      deliveryDays: 2,
    });
    expect(valid).toEqual({});
  });

  it('يتحقق من صحة التقييم والتعليق', () => {
    expect(validateReview({ rating: 6, comment: 'جيد' })).toHaveProperty('rating');
    expect(validateReview({ rating: 6, comment: 'جيد' })).toHaveProperty('comment');
    expect(validateReview({ rating: 5, comment: 'خدمة رائعة والتزام كامل بالموعد.' })).toEqual({});
  });
});

describe('لوحة مقدم الخدمة (/sell)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.user = { uid: 'seller-1', displayName: 'طالب بائع', email: 'seller@example.com' };
    mocks.auth.isAdmin = false;
    mocks.auth.isSuspended = false;
    mocks.getProviderServices.mockResolvedValue([]);
    mocks.getProviderRequests.mockResolvedValue([
      {
        id: 'order-100',
        serviceTitle: 'مراجعة التفاضل',
        name: 'طالب مشتري',
        email: 'buyer@example.com',
        contact: '01000000000',
        preferredDate: '2026-12-25',
        details: 'أريد مراجعة المشتقات والتكامل قبل الامتحان.',
        servicePrice: 180,
        status: 'pending',
      },
    ]);
    mocks.createMarketplaceService.mockResolvedValue({ id: 'new-svc-1' });
    mocks.updateServiceRequestStatus.mockResolvedValue({ id: 'order-100', status: 'accepted' });
  });

  it('يتيح إنشاء خدمة جديدة وحفظها في Firestore ثم قبول طلب وارد', async () => {
    render(<MemoryRouter><ManageServicesPage /></MemoryRouter>);

    const addBtn = await screen.findByRole('button', { name: '+ إضافة خدمة جديدة' });
    fireEvent.click(addBtn);

    fireEvent.change(screen.getByLabelText('عنوان الخدمة', { exact: false }), { target: { value: 'تصميم عرض تخرج' } });
    fireEvent.change(screen.getByLabelText('السعر (بالجنيه المصري)', { exact: false }), { target: { value: '250' } });
    fireEvent.change(screen.getByLabelText('وحدة التسعير', { exact: false }), { target: { value: 'لعرض 20 شريحة' } });
    fireEvent.change(screen.getByLabelText('مدة التسليم المتوقعة (أيام)', { exact: false }), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('وصف تفصيلي للخدمة', { exact: false }), {
      target: { value: 'تصميم شرائح عرض تخرج متناسقة وواضحة مع رسوم بيانية ومراجعة قبل التسليم.' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'نشر الخدمة الآن' }));
    expect(await screen.findByText(/تم نشر خدمتك بنجاح في السوق برقم new-svc-1/)).toBeInTheDocument();
    expect(mocks.createMarketplaceService).toHaveBeenCalledTimes(1);

    // التبديل إلى تبويب الطلبات الواردة وقبول الطلب
    fireEvent.click(screen.getByRole('tab', { name: /الطلبات الواردة/ }));
    expect(await screen.findByText('مراجعة التفاضل')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'قبول الطلب' }));
    await waitFor(() => expect(mocks.updateServiceRequestStatus).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: 'order-100', status: 'accepted' }),
    ));
  });
});

describe('لوحة تحكم الأدمن (/admin) وروابط الصلاحيات', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAllServicesForAdmin.mockResolvedValue([
      {
        id: 'svc-live-1',
        title: 'خدمة طلابية منشورة',
        description: 'وصف تفصيلي لخدمة منشورة فعليًا في السوق الجامعي.',
        category: 'design',
        price: 300,
        unit: 'للمشروع',
        deliveryDays: 3,
        providerName: 'طالب بائع',
        providerEmail: 'seller@example.com',
        status: 'active',
        featured: false,
      },
    ]);
    mocks.getAllRequestsForAdmin.mockResolvedValue([
      {
        id: 'req-1',
        serviceTitle: 'خدمة طلابية منشورة',
        name: 'طالب مشتري',
        email: 'buyer@example.com',
        contact: 'buyer@example.com',
        preferredDate: '2026-12-28',
        details: 'تفاصيل طلب مكتمل لغرض حساب المبيعات في الإحصائيات.',
        servicePrice: 300,
        status: 'completed',
      },
    ]);
    mocks.getAllProfilesForAdmin.mockResolvedValue([
      { id: 'admin-1', uid: 'admin-1', displayName: 'أحمد الأدمن', email: 'ahmedeid7lf@gmail.com', department: 'حاسبات', role: 'admin', suspended: false },
      { id: 'student-2', uid: 'student-2', displayName: 'سارة علي', email: 'sara@example.com', department: 'فنون', role: 'student', suspended: false },
    ]);
    mocks.adminUpdateService.mockResolvedValue({ id: 'svc-live-1', status: 'paused' });
    mocks.adminUpdateUserProfile.mockResolvedValue({ id: 'student-2', role: 'admin' });
  });

  it('يمنع غير الأدمن من دخول لوحة الأدمن ويخفي رابطها من شريط التنقل', () => {
    mocks.auth.isAdmin = false;
    const { unmount } = render(<MemoryRouter><Navbar /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'خدماتي' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'لوحة الأدمن' })).not.toBeInTheDocument();
    unmount();

    render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);
    expect(screen.getByText('غير مصرح بالوصول')).toBeInTheDocument();
    expect(mocks.getAllServicesForAdmin).not.toHaveBeenCalled();
  });

  it('يعرض لوحة الأدمن الكاملة للأدمن ويدعم إيقاف خدمة وترقية مستخدم', async () => {
    mocks.auth.user = { uid: 'admin-1', displayName: 'أحمد الأدمن', email: 'ahmedeid7lf@gmail.com' };
    mocks.auth.isAdmin = true;

    const { unmount } = render(<MemoryRouter><Navbar /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'لوحة الأدمن' })).toBeInTheDocument();
    unmount();

    render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);
    expect(await screen.findByText('خدمة طلابية منشورة')).toBeInTheDocument();
    expect(screen.getByText(/للمشروع/)).toBeInTheDocument();
    expect(screen.getAllByText(/٣٠٠/).length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole('button', { name: 'إيقاف مؤقت' }));
    await waitFor(() => expect(mocks.adminUpdateService).toHaveBeenCalledWith({ serviceId: 'svc-live-1', status: 'paused' }));

    fireEvent.click(screen.getByRole('tab', { name: /إدارة المستخدمين/ }));
    expect(await screen.findByText('سارة علي')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ترقية إلى أدمن' }));
    await waitFor(() => expect(mocks.adminUpdateUserProfile).toHaveBeenCalledWith({ userId: 'student-2', role: 'admin' }));
  });
});
