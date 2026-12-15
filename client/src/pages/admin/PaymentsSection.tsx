import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MapPin, RefreshCw, Truck } from 'lucide-react';
import { adminFetch } from './adminApi';
import { PaymentRecheckResult, PaymentsData } from './types';
import {
  PaymentStatusBadge,
  SectionState,
  formatDateTime,
  formatUsd,
} from './AdminBadges';

export const PaymentsSection: React.FC = () => {
  const [data, setData] = useState<PaymentsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recheckingTranId, setRecheckingTranId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await adminFetch<PaymentsData>('/admin/payments');
      setData(result);
    } catch (err: any) {
      setError(err?.message || 'Failed to load payment transactions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRecheck = async (tranId: string) => {
    setRecheckingTranId(tranId);
    setMessage(null);
    try {
      const result = await adminFetch<PaymentRecheckResult>(
        `/admin/payments/${encodeURIComponent(tranId)}/recheck`,
        { method: 'POST' }
      );
      setData((prev) =>
        prev
          ? {
              ...prev,
              transactions: prev.transactions.map((tx) =>
                tx.tran_id === tranId ? { ...tx, payment_status: result.payment_status } : tx
              ),
            }
          : prev
      );
      setMessage({
        type: result.payment_status === 'FAILED' ? 'error' : 'success',
        text: `${tranId}: ${result.message} (${result.payment_status})`,
      });
    } catch (err: any) {
      setMessage({
        type: 'error',
        text: err?.message || `Failed to re-check payment for ${tranId}.`,
      });
    } finally {
      setRecheckingTranId(null);
    }
  };

  const phnomPenhFee = data?.shipping_fees?.PHNOM_PENH ?? 1.5;
  const provinceFee = data?.shipping_fees?.PROVINCE ?? 2.0;
  const transactions = data?.transactions || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
            Payments &amp; Zones
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Review PayWay transactions, re-check payment status, and verify flat delivery rates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                Phnom Penh Delivery
              </div>
              <div className="mt-1 text-2xl font-black text-brand-black">
                {formatUsd(phnomPenhFee)}{' '}
                <span className="text-xs font-bold text-stone-400">flat</span>
              </div>
            </div>
            <span className="rounded-xl bg-stone-100 p-2.5 text-stone-700">
              <MapPin className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-2 text-xs text-stone-500">
            Phnom Penh &amp; immediate surrounds · same-day / next-day dispatch.
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                Provincial Delivery
              </div>
              <div className="mt-1 text-2xl font-black text-brand-black">
                {formatUsd(provinceFee)}{' '}
                <span className="text-xs font-bold text-stone-400">flat</span>
              </div>
            </div>
            <span className="rounded-xl bg-brand-volt/30 p-2.5 text-brand-black">
              <Truck className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-2 text-xs text-stone-500">
            All provinces · 1–3 business days via Virak Buntham / J&amp;T.
          </p>
        </div>
      </div>

      {message && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold ${
            message.type === 'success'
              ? 'bg-emerald-50 text-emerald-800'
              : 'bg-red-50 text-red-700'
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-5 py-4">
          <div>
            <h2 className="text-base font-black text-brand-black">KHQR Transactions</h2>
            <p className="mt-0.5 text-xs text-stone-500">
              {transactions.length} transaction{transactions.length === 1 ? '' : 's'} · re-check
              queries ABA PayWay server-to-server
            </p>
          </div>
        </div>

        <div className="p-5">
          <SectionState
            loading={loading}
            error={error}
            onRetry={() => void load()}
            empty={!loading && !error && transactions.length === 0}
            emptyTitle="No payment transactions yet"
            emptyBody="Transactions will appear here as soon as customers start checkout."
          >
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-stone-50 text-[10px] font-extrabold uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-4 py-3">Transaction ID</th>
                    <th className="px-3 py-3">Customer</th>
                    <th className="px-3 py-3">Zone</th>
                    <th className="px-3 py-3">Amount</th>
                    <th className="px-3 py-3">Payment Status</th>
                    <th className="px-3 py-3">Created</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {transactions.map((tx) => {
                    const rechecking = recheckingTranId === tx.tran_id;
                    return (
                      <tr key={tx.id} className="hover:bg-stone-50/70">
                        <td className="whitespace-nowrap px-4 py-3 font-black text-brand-black">
                          {tx.tran_id}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-semibold text-stone-800">
                            {tx.customer_name}
                          </div>
                          <div className="text-[11px] text-stone-500">{tx.customer_phone}</div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-stone-700">
                          {tx.delivery_zone === 'PHNOM_PENH'
                            ? 'Phnom Penh'
                            : 'Provinces'}
                          <div className="text-[10px] text-stone-400">
                            Ship {formatUsd(tx.shipping_fee)}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-bold text-stone-800">
                          {formatUsd(tx.total_amount)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <PaymentStatusBadge status={tx.payment_status} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-stone-500">
                          {formatDateTime(tx.created_at)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void handleRecheck(tx.tran_id)}
                            disabled={rechecking || tx.payment_status === 'PAID'}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-black px-3 py-1.5 text-[11px] font-bold text-brand-volt transition hover:bg-brand-slate disabled:cursor-not-allowed disabled:opacity-40"
                            title={
                              tx.payment_status === 'PAID'
                                ? 'Already marked as paid'
                                : 'Re-check status with ABA PayWay'
                            }
                          >
                            {rechecking ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : tx.payment_status === 'PAID' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            {tx.payment_status === 'PAID'
                              ? 'Paid'
                              : rechecking
                                ? 'Checking...'
                                : 'Re-check status'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SectionState>
        </div>
      </div>
    </div>
  );
};
