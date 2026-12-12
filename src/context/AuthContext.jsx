import { createContext, useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { firebaseAuth, firebaseConfigurationError, isFirebaseConfigured } from '../firebase.js';
import { validateEmail, validatePassword } from '../utils/validators.js';
import { createAuthError, loginWithEmail, logoutCurrentUser, registerWithEmail } from '../services/authService.js';
import { getUserProfile } from '../services/profileService.js';
import { isAdminAccount } from '../constants/roles.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(isFirebaseConfigured);
  const [authError, setAuthError] = useState(isFirebaseConfigured ? null : firebaseConfigurationError);

  const loadAccountProfile = useCallback(async (currentUser) => {
    if (!currentUser?.uid || !isFirebaseConfigured) {
      setProfile(null);
      return null;
    }
    try {
      const saved = await getUserProfile(currentUser.uid);
      setProfile(saved);
      return saved;
    } catch {
      setProfile(null);
      return null;
    }
  }, []);

  // Firebase يخبرنا بالحساب الحالي عند فتح الصفحة أو تسجيل الخروج.
  useEffect(() => {
    if (!firebaseAuth) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    const unsubscribe = onAuthStateChanged(
      firebaseAuth,
      async function (currentUser) {
        if (cancelled) return;
        setUser(currentUser);
        setAuthError(null);
        if (currentUser) {
          await loadAccountProfile(currentUser);
        } else {
          setProfile(null);
        }
        if (!cancelled) setLoading(false);
      },
      function () {
        if (cancelled) return;
        setUser(null);
        setProfile(null);
        setAuthError('تعذر التحقق من جلسة الحساب. حاول تحديث الصفحة أو راجع إعداد Firebase.');
        setLoading(false);
      },
    );
    // نوقف الاستماع عندما يُغلق هذا المكون.
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [loadAccountProfile]);

  async function login({ email, password }) {
    if (!validateEmail(email) || !validatePassword(password)) {
      const error = createAuthError('تحقق من البريد الإلكتروني وكلمة المرور قبل المتابعة.', 'validation/invalid');
      setAuthError(error.message);
      throw error;
    }
    setAuthError(null);
    try {
      const result = await loginWithEmail({ email, password });
      return result.user;
    } catch (error) {
      setAuthError(error.message);
      throw error;
    }
  }

  async function register({ name, email, password, department }) {
    if (!String(name || '').trim() || !validateEmail(email) || !validatePassword(password)) {
      const error = createAuthError('تحقق من الاسم والبريد الإلكتروني وكلمة المرور قبل المتابعة.', 'validation/invalid');
      setAuthError(error.message);
      throw error;
    }
    setAuthError(null);
    try {
      const result = await registerWithEmail({ name, email, password, department });
      return result.user;
    } catch (error) {
      setAuthError(error.message);
      throw error;
    }
  }

  async function logout() {
    setAuthError(null);
    try {
      await logoutCurrentUser();
      setProfile(null);
    } catch (error) {
      setAuthError(error.message);
      throw error;
    }
  }

  const refreshProfile = useCallback(() => loadAccountProfile(user), [loadAccountProfile, user]);
  const isAdmin = isAdminAccount(user, profile);
  const isSuspended = Boolean(profile?.suspended);

  // الصفحات تشارك حالة الحساب بدل إنشاء اتصال جديد في كل صفحة.
  const account = {
    user,
    profile,
    isAdmin,
    isSuspended,
    loading,
    authError,
    login,
    register,
    logout,
    refreshProfile,
    isConfigured: isFirebaseConfigured,
  };
  return <AuthContext.Provider value={account}>{children}</AuthContext.Provider>;
}
