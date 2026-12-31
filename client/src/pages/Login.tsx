import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { defaultDestinationForRole } from '../lib/roles';
import {
  TelegramLoginButton,
  type TelegramLoginWidgetUser,
} from '../components/TelegramLoginButton';

function safeRedirect(value: string | null, fallback: string): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return fallback;
  return value;
}

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const { user, loading, signInWithTelegram } = useAuth();
  const { t } = useLanguage();

  const [telegramSubmitting, setTelegramSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && user) {
    return (
      <Navigate
        to={safeRedirect(redirectParam, defaultDestinationForRole(user.app_metadata?.role))}
        replace
      />
    );
  }

  const handleTelegramAuth = async (payload: TelegramLoginWidgetUser) => {
    setTelegramSubmitting(true);
    setError(null);
    try {
      const result = await signInWithTelegram(payload);
      if (result.error) {
        setError(result.error || t('auth.telegramError'));
        return;
      }
      navigate(
        safeRedirect(redirectParam, defaultDestinationForRole(result.user?.app_metadata?.role)),
        { replace: true }
      );
    } finally {
      setTelegramSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[calc(100dvh-138px)] w-full flex-col items-center justify-center px-4 py-14 sm:px-6 lg:min-h-[calc(100dvh-97px)]">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-7 shadow-sm">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-black text-brand-volt">
          <Send className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-2xl font-black tracking-tight text-brand-black">
          {t('auth.loginTitle')}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
          {t('auth.loginSubtitle')}
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700"
          >
            {error}
          </div>
        )}

        <TelegramLoginButton
          onAuth={handleTelegramAuth}
          loading={telegramSubmitting}
          disabled={false}
          showDivider={false}
        />

        <p className="mt-5 rounded-xl bg-stone-50 p-3 text-center text-xs leading-relaxed text-stone-600">
          {t('auth.telegramAutoAccount')}
        </p>

        <div className="mt-5 border-t border-stone-100 pt-4 text-center text-xs text-stone-500">
          {t('auth.staffPrompt')}{' '}
          <Link
            to="/admin"
            className="font-bold text-brand-black underline decoration-brand-volt decoration-2 underline-offset-2"
          >
            {t('auth.staffLogin')}
          </Link>
        </div>
      </div>
    </div>
  );
};
