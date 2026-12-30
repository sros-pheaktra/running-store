import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { normalizeRole, type AppRole } from '../lib/roles';
import { api } from '../services/api';
import { getTelegramWebApp } from '../lib/telegram';
import type { UserAddress } from '../types';

let telegramAuthPromise: Promise<Session | null> | null = null;

interface AuthResult {
  error?: string;
  user?: User;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  role: AppRole;
  isAdmin: boolean;
  isStaff: boolean;
  canAccessAdmin: boolean;
  telegramError: string | null;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signInWithTelegram: (payload: Record<string, unknown>) => Promise<AuthResult>;
  register: (
    email: string,
    password: string,
    fullName?: string
  ) => Promise<AuthResult>;
  updateProfile: (payload: {
    full_name?: string;
    phone?: string;
    addresses?: UserAddress[];
  }) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function friendlyAuthError(message: string): string {
  if (/invalid login credentials|invalid email or password/i.test(message)) {
    return 'Invalid email or password.';
  }
  if (/email not confirmed/i.test(message)) {
    return 'Please verify your email address before signing in.';
  }
  if (/rate limit|too many/i.test(message)) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return message || 'Authentication failed. Please try again.';
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [telegramError, setTelegramError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const tg = getTelegramWebApp();
    const initData = tg?.initData || '';

    const bootstrap = async () => {
      // Inside Telegram, always authenticate against the signed initData so the
      // session belongs to the current Telegram user (works even after sign-out).
      if (initData) {
        try {
          if (!telegramAuthPromise) {
            telegramAuthPromise = (async () => {
              const { token_hash } = await api.telegramAuthenticate(initData);
              const { data, error } = await supabase.auth.verifyOtp({
                type: 'magiclink',
                token_hash,
              });
              if (error) throw new Error(error.message);
              return data.session;
            })().catch((err) => {
              telegramAuthPromise = null;
              throw err;
            });
          }
          const tgSession = await telegramAuthPromise;
          if (!active) return;
          if (tgSession) {
            setSession(tgSession);
            setUser(tgSession.user);
          }
          setTelegramError(null);
          setLoading(false);
          return;
        } catch (err: any) {
          if (!active) return;
          setTelegramError(err?.message || 'Could not sign in with Telegram.');
          setLoading(false);
          return;
        }
      }

      const { data } = await supabase.auth.getSession();
      if (!active) return;
      setSession(data.session ?? null);
      setUser(data.session?.user ?? null);
      setLoading(false);
    };

    void bootstrap();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
      setLoading(false);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const signIn = async (email: string, password: string): Promise<AuthResult> => {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error || !data.user) {
        return { error: friendlyAuthError(error?.message || '') };
      }
      setSession(data.session);
      setUser(data.user);
      return { user: data.user };
    };

    const signInWithTelegram = async (
      payload: Record<string, unknown>
    ): Promise<AuthResult> => {
      try {
        const { token_hash } = await api.telegramWebAuthenticate(payload);
        const { data, error } = await supabase.auth.verifyOtp({
          type: 'magiclink',
          token_hash,
        });
        if (error || !data.session || !data.user) {
          return { error: friendlyAuthError(error?.message || '') };
        }
        setSession(data.session);
        setUser(data.user);
        return { user: data.user };
      } catch (err: any) {
        return { error: err?.message || 'Could not sign in with Telegram.' };
      }
    };

    const register = async (
      email: string,
      password: string,
      fullName?: string
    ): Promise<AuthResult> => {
      try {
        await api.registerCustomer({
          email: email.trim().toLowerCase(),
          password,
          full_name: fullName?.trim() || undefined,
        });
      } catch (err: any) {
        return { error: err?.message || 'Could not create your account.' };
      }
      return signIn(email, password);
    };

    const updateProfile = async (payload: {
      full_name?: string;
      phone?: string;
      addresses?: UserAddress[];
    }): Promise<{ error?: string }> => {
      try {
        await api.updateProfile(payload);
        const { data, error } = await supabase.auth.refreshSession();
        if (!error && data.user) {
          setSession(data.session ?? null);
          setUser(data.user);
        } else {
          const { data: fresh, error: freshError } = await supabase.auth.getUser();
          if (freshError) throw freshError;
          if (fresh.user) setUser(fresh.user);
        }
        return {};
      } catch (err: any) {
        return { error: err?.message || 'Could not update profile.' };
      }
    };

    const signOut = async () => {
      await supabase.auth.signOut();
      setSession(null);
      setUser(null);
    };

    const role = normalizeRole(user?.app_metadata?.role);
    const isAdmin = role === 'admin';
    const isStaff = role === 'staff';

    return {
      user,
      session,
      loading,
      role,
      isAdmin,
      isStaff,
      canAccessAdmin: isAdmin || isStaff,
      telegramError,
      signIn,
      signInWithTelegram,
      register,
      updateProfile,
      signOut,
    };
  }, [user, session, loading, telegramError]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
