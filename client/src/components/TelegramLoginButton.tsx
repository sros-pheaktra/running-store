import React, { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { useLanguage } from '../context/LanguageContext';

export interface TelegramLoginWidgetUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: number;
  hash: string;
  [key: string]: string | number | undefined;
}

interface TelegramLoginButtonProps {
  onAuth: (user: TelegramLoginWidgetUser) => void | Promise<void>;
  loading?: boolean;
  disabled?: boolean;
  showDivider?: boolean;
}

const CALLBACK_NAME = '__glitTelegramWebLogin';
const WIDGET_SCRIPT_SRC = 'https://telegram.org/js/telegram-widget.js?22';

/**
 * Renders the official Telegram Login Widget when the server exposes a
 * configured bot username. The widget calls the page back with a signed
 * payload that `AuthContext.signInWithTelegram` sends to the API for HMAC
 * verification.
 */
export const TelegramLoginButton: React.FC<TelegramLoginButtonProps> = ({
  onAuth,
  loading = false,
  disabled = false,
  showDivider = true,
}) => {
  const { t } = useLanguage();
  const [config, setConfig] = useState<{
    enabled: boolean;
    bot_username: string | null;
  } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onAuthRef = useRef(onAuth);
  onAuthRef.current = onAuth;

  useEffect(() => {
    let active = true;
    api
      .getTelegramAuthConfig()
      .then((next) => {
        if (active) setConfig(next);
      })
      .catch(() => {
        if (active) setConfig({ enabled: false, bot_username: null });
      });
    return () => {
      active = false;
    };
  }, []);

  const botUsername = config?.enabled ? config.bot_username : null;

  useEffect(() => {
    const container = containerRef.current;
    if (!botUsername || !container) return;

    const globalWindow = window as unknown as Record<string, unknown>;
    const callback = (user: TelegramLoginWidgetUser) => {
      void onAuthRef.current(user);
    };
    globalWindow[CALLBACK_NAME] = callback;

    container.innerHTML = '';
    const script = document.createElement('script');
    script.src = WIDGET_SCRIPT_SRC;
    script.async = true;
    script.setAttribute('data-telegram-login', botUsername);
    script.setAttribute('data-size', 'large');
    script.setAttribute('data-radius', '12');
    script.setAttribute('data-userpic', 'false');
    script.setAttribute('data-request-access', 'write');
    script.setAttribute('data-onauth', `${CALLBACK_NAME}(user)`);
    container.appendChild(script);

    return () => {
      container.innerHTML = '';
      if (globalWindow[CALLBACK_NAME] === callback) {
        delete globalWindow[CALLBACK_NAME];
      }
    };
  }, [botUsername]);

  if (!botUsername) {
    if (!config) return null;
    return (
      <p
        role="status"
        className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800"
      >
        {t('auth.telegramUnavailable')}
      </p>
    );
  }

  return (
    <div className={showDivider ? 'mt-6' : ''}>
      {showDivider ? (
        <div className="relative flex items-center gap-3">
          <span className="h-px flex-1 bg-stone-200" aria-hidden="true" />
          <span className="text-[11px] font-bold uppercase tracking-wide text-stone-400">
            {t('auth.telegramDivider')}
          </span>
          <span className="h-px flex-1 bg-stone-200" aria-hidden="true" />
        </div>
      ) : null}
      <div
        ref={containerRef}
        className={`${showDivider ? 'mt-4' : ''} flex min-h-[40px] justify-center ${
          loading || disabled ? 'pointer-events-none opacity-60' : ''
        }`}
      />
      {loading ? (
        <p className="mt-2 text-center text-xs font-semibold text-stone-500">
          {t('auth.telegramSigningIn')}
        </p>
      ) : null}
    </div>
  );
};
