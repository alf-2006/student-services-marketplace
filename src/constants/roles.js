const envAdminEmails = String(import.meta.env.VITE_ADMIN_EMAILS || '')
  .split(',')
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);

export const BOOTSTRAP_ADMIN_EMAILS = Array.from(
  new Set(['ahmedeid7lf@gmail.com', ...envAdminEmails]),
);

export function isBootstrapAdminEmail(email) {
  if (typeof email !== 'string') return false;
  return BOOTSTRAP_ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export function isAdminAccount(user, profile) {
  if (!user) return false;
  if (isBootstrapAdminEmail(user.email)) return true;
  return profile?.role === 'admin' && profile?.suspended !== true;
}

export const REQUEST_STATUS_META = {
  pending: { label: 'قيد المراجعة', tone: 'pending' },
  accepted: { label: 'تم القبول', tone: 'accepted' },
  in_progress: { label: 'قيد التنفيذ', tone: 'in-progress' },
  completed: { label: 'مكتمل', tone: 'completed' },
  rejected: { label: 'مرفوض', tone: 'rejected' },
  cancelled: { label: 'ملغى', tone: 'cancelled' },
};

export const SERVICE_STATUS_META = {
  active: { label: 'نشطة', tone: 'active' },
  paused: { label: 'متوقفة مؤقتًا', tone: 'paused' },
  pending: { label: 'بانتظار المراجعة', tone: 'pending' },
  rejected: { label: 'مرفوضة من الإدارة', tone: 'rejected' },
};

export function requestStatusLabel(status) {
  return REQUEST_STATUS_META[status]?.label || 'قيد المراجعة';
}

export function serviceStatusLabel(status) {
  return SERVICE_STATUS_META[status]?.label || 'نشطة';
}
