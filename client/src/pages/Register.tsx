import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Lock, Mail, Phone, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { defaultDestinationForRole } from '../lib/roles';

function safeRedirect(value: string | null, fallback: string): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return fallback;
  return value;
}

export const Register: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const { user, loading, register } = useAuth();
  const { t } = useLanguage();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && user) {
    return (
      <Navigate to={safeRedirect(redirectParam, defaultDestinationForRole(user.app_metadata?.role))} replace />
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const phoneDigits = phone.replace(/\D/g, '');
    if (!/^\+?[0-9\s().-]{7,20}$/.test(phone.trim()) || phoneDigits.length < 7) {
      setError(t('auth.phoneInvalid'));
      return;
    }
    if (password.length < 8) {
      setError(t('auth.passwordTooShort'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('auth.passwordMismatch'));
      return;
    }

    setSubmitting(true);
    try {
      const result = await register(email, password, phone, fullName);
      if (result.error) {
        setError(result.error);
        return;
      }
      // New customers always land in the catalog (unless an explicit redirect was requested).
      navigate(safeRedirect(redirectParam, '/catalog'), { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100dvh-138px)] w-full flex-col items-center justify-center px-4 py-14 sm:px-6 lg:min-h-[calc(100dvh-97px)]">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-7 shadow-sm">
        <h1 className="text-2xl font-black tracking-tight text-brand-black">
          {t('auth.registerTitle')}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
          {t('auth.registerSubtitle')}
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-stone-700" htmlFor="register-name">
              {t('auth.fullName')}
            </label>
            <div className="relative mt-1">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="register-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t('auth.fullNamePlaceholder')}
                className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm focus:border-brand-black focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700" htmlFor="register-phone">
              {t('auth.phone')}
            </label>
            <div className="relative mt-1">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="register-phone"
                type="tel"
                required
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t('auth.phonePlaceholder')}
                className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm focus:border-brand-black focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700" htmlFor="register-email">
              {t('auth.email')}
            </label>
            <div className="relative mt-1">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="register-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('auth.emailPlaceholder')}
                className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm focus:border-brand-black focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-700" htmlFor="register-password">
              {t('auth.password')}
            </label>
            <div className="relative mt-1">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="register-password"
                type="password"
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.passwordPlaceholder')}
                className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm focus:border-brand-black focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              className="block text-xs font-bold text-stone-700"
              htmlFor="register-confirm-password"
            >
              {t('auth.confirmPassword')}
            </label>
            <div className="relative mt-1">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                id="register-confirm-password"
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t('auth.passwordPlaceholder')}
                className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 text-sm focus:border-brand-black focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-brand-black py-3 text-sm font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
          >
            {submitting ? t('auth.registering') : t('auth.registerButton')}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-stone-600">
          {t('auth.haveAccount')}{' '}
          <Link
            to={`/login${redirectParam ? `?redirect=${encodeURIComponent(redirectParam)}` : ''}`}
            className="font-bold text-brand-black underline decoration-brand-volt decoration-2 underline-offset-2"
          >
            {t('auth.goLogin')}
          </Link>
        </p>
      </div>
    </div>
  );
};
