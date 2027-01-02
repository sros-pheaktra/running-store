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
      return 'Verifying';
    case 'SUBMITTED_FOR_REVIEW':
      return 'Under review';
    case 'PAID':
      return 'Paid';
    case 'FAILED':
      return 'Failed';
    case 'NEEDS_PROOF':
      return 'Needs proof';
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
      return 'border-emerald-200/80 bg-emerald-50/70 text-emerald-800';
    case 'SUBMITTED_FOR_REVIEW':
      return 'border-sky-200/80 bg-sky-50/70 text-sky-800';
    case 'NEEDS_PROOF':
      return 'border-orange-200/80 bg-orange-50/70 text-orange-800';
    case 'FAILED':
      return 'border-red-200/80 bg-red-50/70 text-red-700';
    case 'PENDING':
    case 'PENDING_VERIFICATION':
    default:
      return 'border-amber-200/80 bg-amber-50/70 text-amber-800';
  }
}

export function orderBadgeClass(status: string): string {
  switch (status) {
    case 'PACKED':
      return 'border-violet-200/80 bg-violet-50/70 text-violet-800';
    case 'SHIPPED':
      return 'border-indigo-200/80 bg-indigo-50/70 text-indigo-800';
    case 'DELIVERED':
      return 'border-emerald-200/80 bg-emerald-50/70 text-emerald-800';
    case 'CANCELLED':
      return 'border-red-200/80 bg-red-50/70 text-red-700';
    case 'PENDING_VERIFICATION':
      return 'border-amber-200/80 bg-amber-50/70 text-amber-800';
    case 'PROCESSING':
    default:
      return 'border-stone-200 bg-stone-100/80 text-stone-700';
  }
}

export const PaymentStatusBadge: React.FC<{ status: string }> = ({ status }) => (
  <span
    title={status}
    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium ${paymentBadgeClass(
      status
    )}`}
  >
    {formatPaymentStatus(status)}
  </span>
);

export const OrderStatusBadge: React.FC<{ status: string }> = ({ status }) => (
  <span
    title={status}
    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium ${orderBadgeClass(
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
      <div className="space-y-2.5">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-16 animate-pulse rounded-xl border border-stone-200/80 bg-white"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200/80 bg-red-50/60 px-5 py-4">
        <p className="text-xs font-medium text-red-800">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-50"
          >
            Try again
          </button>
        )}
      </div>
    );
  }

  if (empty) {
    return (
      <div className="rounded-xl border border-dashed border-stone-200 bg-white px-6 py-10 text-center">
        <p className="text-xs font-semibold text-brand-black">
          {emptyTitle || 'Nothing here yet'}
        </p>
        {emptyBody && (
          <p className="mx-auto mt-1 max-w-md text-xs text-stone-400">
            {emptyBody}
          </p>
        )}
      </div>
    );
  }

  return <>{children}</>;
};