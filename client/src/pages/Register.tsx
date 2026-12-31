import React from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';

/**
 * Customer accounts are created automatically on first Telegram sign-in.
 * Keep /register as a redirect to the Telegram login page for old links.
 */
export const Register: React.FC = () => {
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const target = redirectParam
    ? `/login?redirect=${encodeURIComponent(redirectParam)}`
    : '/login';
  return <Navigate to={target} replace />;
};
