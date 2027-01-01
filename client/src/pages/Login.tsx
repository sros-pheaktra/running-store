import React, { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Check, Copy, ExternalLink, Loader2, Send } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { defaultDestinationForRole } from "../lib/roles";
import { api } from "../services/api";
import {
  TelegramLoginButton,
  type TelegramLoginWidgetUser,
} from "../components/TelegramLoginButton";

function safeRedirect(value: string | null, fallback: string): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    value.startsWith("/login")
  ) {
    return fallback;
  }
  return value;
}

interface BotLoginSession {
  token: string;
  deep_link: string;
  bot_username: string;
  expires_at: number; // absolute timestamp so re-renders never extend it
}

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get("redirect");
  const { user, loading, signInWithTelegram, completeTelegramLogin } =
    useAuth();
  const { t } = useLanguage();

  const [telegramSubmitting, setTelegramSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [switchSession, setSwitchSession] = useState<BotLoginSession | null>(
    null,
  );
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [switchStarting, setSwitchStarting] = useState(false);
  const [switchCopied, setSwitchCopied] = useState(false);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [botCompleting, setBotCompleting] = useState(false);

  const copyTimerRef = useRef<number | undefined>(undefined);

  // Clean up copy feedback timeout on unmount
  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Countdown timer for active Telegram bot session
  useEffect(() => {
    if (!switchSession) {
      setSecondsLeft(0);
      return;
    }
    const update = () => {
      const remaining = Math.max(
        0,
        Math.ceil((switchSession.expires_at - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
    };
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [switchSession]);

  // Poll backend for Telegram bot login confirmation
  useEffect(() => {
    if (!switchSession) return;
    let cancelled = false;
    let timer: number | undefined;

    const poll = async () => {
      if (cancelled) return;
      if (Date.now() >= switchSession.expires_at) {
        setSwitchSession(null);
        setSwitchError(t("auth.telegramLinkExpired"));
        return;
      }
      try {
        const result = await api.getTelegramBotLoginStatus(switchSession.token);
        if (cancelled) return;

        if (result.status === "confirmed" && result.token_hash) {
          setSwitchSession(null);
          setBotCompleting(true);
          const auth = await completeTelegramLogin(result.token_hash);
          if (cancelled) return;
          setBotCompleting(false);
          if (auth.error) {
            setError(auth.error || t("auth.telegramError"));
            return;
          }
          navigate(
            safeRedirect(
              redirectParam,
              defaultDestinationForRole(auth.user?.app_metadata?.role),
            ),
            { replace: true },
          );
          return;
        }

        if (result.status === "expired") {
          setSwitchSession(null);
          setSwitchError(t("auth.telegramLinkExpired"));
          return;
        }
      } catch {
        // Transient polling errors are retried until the link expires.
      }
      if (!cancelled) {
        timer = window.setTimeout(poll, 2000);
      }
    };

    timer = window.setTimeout(poll, 1500);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [switchSession, completeTelegramLogin, navigate, redirectParam, t]);

  const handleTelegramAuth = useCallback(
    async (payload: TelegramLoginWidgetUser) => {
      setTelegramSubmitting(true);
      setError(null);
      try {
        const result = await signInWithTelegram(payload);
        if (result.error) {
          setError(result.error || t("auth.telegramError"));
          return;
        }
        navigate(
          safeRedirect(
            redirectParam,
            defaultDestinationForRole(result.user?.app_metadata?.role),
          ),
          { replace: true },
        );
      } finally {
        setTelegramSubmitting(false);
      }
    },
    [navigate, redirectParam, signInWithTelegram, t],
  );

  const handleStartSwitch = async () => {
    setError(null);
    setSwitchError(null);
    setSwitchCopied(false);
    setSwitchStarting(true);
    try {
      const session = await api.startTelegramBotLogin(redirectParam);
      setSwitchSession({
        token: session.token,
        deep_link: session.deep_link,
        bot_username: session.bot_username,
        expires_at: Date.now() + session.expires_in * 1000,
      });
      // May be blocked by mobile popup blockers; the inline Open Bot link acts as fallback.
      window.open(session.deep_link, "_blank", "noopener,noreferrer");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "";
      setSwitchError(message || t("auth.telegramStartError"));
    } finally {
      setSwitchStarting(false);
    }
  };

  const handleCopySwitchLink = async () => {
    if (!switchSession) return;
    try {
      await navigator.clipboard.writeText(switchSession.deep_link);
      setSwitchCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(
        () => setSwitchCopied(false),
        2000,
      );
    } catch {
      setSwitchError(t("auth.telegramCopyError"));
    }
  };

  const handleCancelSwitch = () => {
    setSwitchSession(null);
    setSwitchCopied(false);
    setSwitchError(null);
  };

  // Avoid flashing the login card while checking existing session
  if (loading) {
    return (
      <div className="flex min-h-[calc(100dvh-138px)] w-full items-center justify-center lg:min-h-[calc(100dvh-97px)]">
        <Loader2
          className="h-6 w-6 animate-spin text-stone-400"
          aria-hidden="true"
        />
      </div>
    );
  }

  if (user) {
    return (
      <Navigate
        to={safeRedirect(
          redirectParam,
          defaultDestinationForRole(user.app_metadata?.role),
        )}
        replace
      />
    );
  }

  const isBusy = telegramSubmitting || botCompleting;

  return (
    <div className="flex min-h-[calc(100dvh-138px)] w-full flex-col items-center justify-center px-4 py-14 sm:px-6 lg:min-h-[calc(100dvh-97px)]">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-7 shadow-sm">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-black text-brand-volt">
          <Send className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-2xl font-black tracking-tight text-brand-black">
          {t("auth.loginTitle")}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
          {t("auth.loginSubtitle")}
        </p>

        <div className="mt-5 flex min-h-[48px] w-full items-center justify-center overflow-hidden [&>div]:flex [&>div]:w-full [&>div]:justify-center [&_iframe]:mx-auto">
          <TelegramLoginButton
            onAuth={handleTelegramAuth}
            loading={isBusy}
            disabled={Boolean(switchSession)}
            showDivider={false}
          />
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700"
          >
            {error}
          </div>
        )}

        <div className="mt-5 border-t border-stone-100 pt-4">
          <p className="text-center text-xs leading-relaxed text-stone-500">
            {t("auth.telegramSwitchPrompt")}
          </p>
          <button
            type="button"
            onClick={() => void handleStartSwitch()}
            disabled={switchStarting || Boolean(switchSession) || isBusy}
            className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-bold text-brand-black transition hover:border-brand-black hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {switchStarting ? (
              <Loader2
                className="h-3.5 w-3.5 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {switchStarting
              ? t("auth.telegramStarting")
              : t("auth.telegramSwitchAccount")}
          </button>

          {switchError && (
            <div
              role="alert"
              className="mt-3 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700"
            >
              {switchError}
            </div>
          )}

          {switchSession && (
            <div className="mt-3 rounded-xl border border-stone-200 bg-stone-50 p-3.5">
              <p className="text-xs leading-relaxed text-stone-600">
                {t("auth.telegramSwitchInstructions")}
              </p>
              <a
                href={switchSession.deep_link}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {t("auth.telegramOpenBot")}
              </a>
              <button
                type="button"
                onClick={() => void handleCopySwitchLink()}
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-stone-700 transition hover:border-brand-black hover:text-brand-black"
              >
                {switchCopied ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {switchCopied
                  ? t("auth.telegramLinkCopied")
                  : t("auth.telegramCopyLink")}
              </button>
              <p
                role="status"
                className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] font-semibold text-stone-500"
              >
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                {t("auth.telegramWaiting")}
                {secondsLeft > 0 ? ` (${secondsLeft}s)` : ""}
              </p>
              <button
                type="button"
                onClick={handleCancelSwitch}
                className="mt-2 w-full text-center text-[11px] font-bold text-stone-500 underline underline-offset-2 hover:text-brand-black"
              >
                {t("account.cancel")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
