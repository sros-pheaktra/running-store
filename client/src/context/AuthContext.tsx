import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { normalizeRole, type AppRole } from '../lib/roles';
import { api } from '../services/api';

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
  signIn: (email: string, password: string) => Promise<AuthResult>;
  register: (
    email: string,
    password: string,
    phone: string,
    fullName?: string
  ) => Promise<AuthResult>;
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

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session ?? null);
      setUser(data.session?.user ?? null);
      setLoading(false);
    });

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

    const register = async (
      email: string,
      password: string,
      phone: string,
      fullName?: string
    ): Promise<AuthResult> => {
      try {
        await api.registerCustomer({
          email: email.trim().toLowerCase(),
          password,
          phone: phone.trim(),
          full_name: fullName?.trim() || undefined,
        });
      } catch (err: any) {
        return { error: err?.message || 'Could not create your account.' };
      }
      return signIn(email, password);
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
      signIn,
      register,
      signOut,
    };
  }, [user, session, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
