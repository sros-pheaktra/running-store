import React from 'react';
import { ORDER_STATUS_COPY } from '../../i18n/orderStatus';

export function formatUsd(value: number | string): string {
  const amount = Number(value || 0);
  return `$${amount.toFixed(2)}`;
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatPaymentStatus(status: string): string {
  switch (status) {
    case 'PENDING':
      return 'Pending';
    case 'PENDING_VERIFICATION':
      return 'Pending Verification';
    case 'SUBMITTED_FOR_REVIEW':
      return 'Under Review';
    case 'PAID':
      return 'Paid';
    case 'FAILED':
      return 'Failed';
    case 'NEEDS_PROOF':
      return 'Needs Proof';
    default:
      return String(status || 'Unknown').replace(/_/g, ' ');
  }
}

export function formatOrderStatus(status: string): string {
  const copy = ORDER_STATUS_COPY[status as keyof typeof ORDER_STATUS_COPY];
  if (copy) return copy.adminLabel;
  return String(status || 'Unknown').replace(/_/g, ' ');
}

export function paymentBadgeClass(status: string): string {
  switch (status) {
    case 'PAID':
      return 'bg-emerald-100 text-emerald-800 ring-emerald-200';
    case 'SUBMITTED_FOR_REVIEW':
      return 'bg-sky-100 text-sky-800 ring-sky-200';
    case 'NEEDS_PROOF':
      return 'bg-orange-100 text-orange-800 ring-orange-200';
    case 'FAILED':
      return 'bg-red-100 text-red-700 ring-red-200';
    case 'PENDING':
    case 'PENDING_VERIFICATION':
    default:
      return 'bg-amber-100 text-amber-800 ring-amber-200';
  }
}

export function orderBadgeClass(status: string): string {
  switch (status) {
    case 'PACKED':
      return 'bg-violet-100 text-violet-800 ring-violet-200';
    case 'SHIPPED':
      return 'bg-indigo-100 text-indigo-800 ring-indigo-200';
    case 'DELIVERED':
      return 'bg-emerald-100 text-emerald-800 ring-emerald-200';
    case 'CANCELLED':
      return 'bg-red-100 text-red-700 ring-red-200';
    case 'PENDING_VERIFICATION':
      return 'bg-amber-100 text-amber-800 ring-amber-200';
    case 'PROCESSING':
    default:
      return 'bg-sky-100 text-sky-800 ring-sky-200';
  }
}

export const PaymentStatusBadge: React.FC<{ status: string }> = ({ status }) => (
  <span
    title={status}
    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ring-1 ring-inset ${paymentBadgeClass(
      status
    )}`}
  >
    {formatPaymentStatus(status)}
  </span>
);

export const OrderStatusBadge: React.FC<{ status: string }> = ({ status }) => (
  <span
    title={status}
    className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ring-1 ring-inset ${orderBadgeClass(
      status
    )}`}
  >
    {formatOrderStatus(status)}
  </span>
);

export const SectionState: React.FC<{
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyTitle?: string;
  emptyBody?: string;
  onRetry?: () => void;
  children?: React.ReactNode;
}> = ({ loading, error, empty, emptyTitle, emptyBody, onRetry, children }) => {
  if (loading) {
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-20 animate-pulse rounded-2xl border border-stone-200 bg-white"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-5">
        <p className="text-sm font-bold text-red-800">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-red-800"
          >
            Try Again
          </button>
        )}
      </div>
    );
  }

  if (empty) {
    return (
      <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
        <p className="text-sm font-extrabold text-brand-black">{emptyTitle || 'Nothing here yet'}</p>
        {emptyBody && (
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-stone-500">
            {emptyBody}
          </p>
        )}
      </div>
    );
  }

  return <>{children}</>;
};
