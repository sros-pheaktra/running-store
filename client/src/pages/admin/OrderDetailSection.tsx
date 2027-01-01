import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  Package,
  RotateCcw,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { ORDER_STATUSES, ORDER_STATUS_COPY } from "../../i18n/orderStatus";
import { adminFetch } from "./adminApi";
import { formatVariantSnapshot } from "./orderItems";
import { AdminOrder, AdminOrderItem, PaymentRecheckResult } from "./types";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
  SectionState,
  formatDateTime,
  formatUsd,
} from "./AdminBadges";
import { useToast } from "./Toast";
import {
  TELEGRAM_USER_FALLBACK,
  formatTelegramUsername,
  normalizeRealEmail,
} from "../../lib/identity";

function getOrderTelegramIdentity(order: AdminOrder): string | null {
  const username =
    formatTelegramUsername(order.telegram_username) ||
    (order.telegram_identity && order.telegram_identity !== TELEGRAM_USER_FALLBACK
      ? formatTelegramUsername(order.telegram_identity)
      : null);
  return (
    username ||
    (order.is_telegram_user || order.telegram_identity === TELEGRAM_USER_FALLBACK
      ? TELEGRAM_USER_FALLBACK
      : null)
  );
}

function resolveOrderMapUrl(order: AdminOrder): string | null {
  const raw =
    order.map_url ||
    (typeof order.shipping_lat === "number" &&
    typeof order.shipping_lng === "number"
      ? `https://www.google.com/maps?q=${order.shipping_lat},${order.shipping_lng}`
      : null);
  return raw && /^https?:\/\//i.test(raw) ? raw : null;
}

function getVariant(item: AdminOrderItem) {
  const v = item.variant;
  if (!v) return null;
  return Array.isArray(v) ? v[0] || null : v;
}

function parsePaymentProof(
  note?: string | null,
): {
  reference_id?: string;
  hash?: string;
  bank_name?: string;
  account_number?: string;
  payer_name?: string;
  bank_note?: string;
  screenshot_url?: string;
  submitted_at?: string;
} | null {
  if (!note) return null;
  try {
    const parsed = JSON.parse(note);
    if (parsed && parsed.type === "PAYMENT_PROOF") return parsed;
  } catch {
    // ignore
  }
  return null;
}

export const OrderDetailSection: React.FC<{
  orderId: string;
  canManagePayments?: boolean;
  canCancelOrders?: boolean;
}> = ({ orderId, canManagePayments = true, canCancelOrders = true }) => {
  const { showToast } = useToast();
  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [paymentAction, setPaymentAction] = useState<
    "approve" | "reject" | "resubmit" | null
  >(null);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [paymentDialog, setPaymentDialog] = useState<{
    action: "approve" | "reject" | "resubmit";
    note?: string;
    reason?: string;
  } | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [courierName, setCourierName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [savingShipping, setSavingShipping] = useState(false);

  const load = useCallback(
    async (showLoader = true) => {
      if (showLoader) {
        setLoading(true);
        setError(null);
      }
      try {
        const data = await adminFetch<AdminOrder>(
          `/admin/orders/${encodeURIComponent(orderId)}`,
        );
        setOrder(data);
        setCourierName(data.courier_name || "");
        setTrackingNumber(data.tracking_number || "");
        if (showLoader) setError(null);
      } catch (err: any) {
        if (showLoader) {
          setError(err?.message || "Failed to load order.");
        }
      } finally {
        if (showLoader) setLoading(false);
      }
    },
    [orderId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const handleStatusChange = async (nextStatus: string) => {
    if (!order) return;
    setUpdating(true);
    setMessage(null);
    try {
      await adminFetch(`/admin/orders/${order.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({
          order_status: nextStatus,
          courier_name: courierName.trim(),
          tracking_number: trackingNumber.trim(),
        }),
      });
      await load(false);
      const label =
        ORDER_STATUS_COPY[nextStatus as keyof typeof ORDER_STATUS_COPY]
          ?.adminLabel;
      showToast(`Order marked as ${label || nextStatus}.`);
    } catch (err: any) {
      setMessage({
        type: "error",
        text: err?.message || "Failed to update order status.",
      });
    } finally {
      setUpdating(false);
    }
  };

  const handleSaveShipping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || savingShipping) return;
    setSavingShipping(true);
    setMessage(null);
    try {
      const updated = await adminFetch<AdminOrder>(
        `/admin/orders/${order.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            order_status: order.order_status,
            courier_name: courierName.trim(),
            tracking_number: trackingNumber.trim(),
          }),
        },
      );
      setOrder((prev) => (prev ? { ...prev, ...updated } : prev));
      setCourierName(updated.courier_name || "");
      setTrackingNumber(updated.tracking_number || "");
      showToast("Shipping details saved.");
    } catch (err: any) {
      setMessage({
        type: "error",
        text: err?.message || "Failed to save shipping details.",
      });
    } finally {
      setSavingShipping(false);
    }
  };

  const openPaymentDialog = (action: "approve" | "reject" | "resubmit") => {
    setDialogError(null);
    setPaymentDialog(
      action === "approve"
        ? { action, note: "Funds confirmed in merchant account" }
        : { action, reason: "" },
    );
  };

  const closePaymentDialog = () => {
    if (paymentAction) return;
    setPaymentDialog(null);
    setDialogError(null);
  };

  const handleDialogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentDialog || paymentAction) return;
    const { action, note = "", reason = "" } = paymentDialog;
    if (action === "approve") {
      setPaymentDialog(null);
      setDialogError(null);
      await handleApprovePayment(note.trim());
      return;
    }
    const trimmed = reason.trim();
    if (!trimmed) {
      setDialogError(
        "A reason is required when rejecting payment or requesting resubmission.",
      );
      return;
    }
    setPaymentDialog(null);
    setDialogError(null);
    await handleRejectOrResubmit(
      action === "resubmit" ? "REQUEST_RESUBMIT" : "REJECT",
      trimmed,
    );
  };

  const handleApprovePayment = async (note: string) => {
    if (!order || paymentAction) return;
    setPaymentAction("approve");
    setMessage(null);
    try {
      const result = await adminFetch<PaymentRecheckResult>(
        `/admin/payments/${encodeURIComponent(order.tran_id)}/approve`,
        { method: "POST", body: JSON.stringify({ note }) },
      );
      setOrder({
        ...order,
        payment_status: result.payment_status || "PAID",
        order_status: result.order_status || "PROCESSING",
        payment_rejection_reason: null,
      });
      showToast(result.message || "Payment approved. Order moved to processing.");
      await load(false);
    } catch (err: any) {
      setMessage({
        type: "error",
        text: err?.message || "Failed to approve payment.",
      });
    } finally {
      setPaymentAction(null);
    }
  };

  const handleRejectOrResubmit = async (
    action: "REJECT" | "REQUEST_RESUBMIT",
    reason: string,
  ) => {
    if (!order || paymentAction) return;
    const isResubmit = action === "REQUEST_RESUBMIT";
    const trimmed = reason.trim();

    setPaymentAction(isResubmit ? "resubmit" : "reject");
    setMessage(null);
    try {
      const result = await adminFetch<{ message?: string }>(
        `/admin/payments/${encodeURIComponent(order.tran_id)}/reject`,
        {
          method: "POST",
          body: JSON.stringify({ action, reason: trimmed }),
        },
      );
      const nextStatus = isResubmit ? "NEEDS_PROOF" : "FAILED";
      setOrder({
        ...order,
        payment_status: nextStatus,
        payment_rejection_reason: trimmed,
      });
      showToast(
        result.message ||
          (isResubmit
            ? "Resubmission requested."
            : "Payment rejected."),
      );
      await load(false);
    } catch (err: any) {
      setMessage({
        type: "error",
        text:
          err?.message ||
          (isResubmit
            ? "Failed to request resubmission."
            : "Failed to reject payment."),
      });
    } finally {
      setPaymentAction(null);
    }
  };

  const items = order?.order_items || [];
  const mapUrl = order ? resolveOrderMapUrl(order) : null;
  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unit_price) * item.quantity,
    0,
  );
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const paymentProof = parsePaymentProof(order?.payment_note);
  const allowedStatuses = canCancelOrders
    ? ORDER_STATUSES
    : ORDER_STATUSES.filter((s) => s !== "CANCELLED");

  const currency = (order?.currency || "USD").toUpperCase();
  const referenceId =
    order?.payment_reference || paymentProof?.reference_id || paymentProof?.hash || "";
  const proofUrl = order?.payment_proof_url || paymentProof?.screenshot_url || "";
  const payerName = order?.payment_payer_name || paymentProof?.payer_name || "";
  const bankName = order?.payment_bank_name || paymentProof?.bank_name || "";
  const accountNumber =
    order?.payment_account_number || paymentProof?.account_number || "";
  const bankNote = order?.payment_bank_note || paymentProof?.bank_note || "";
  const submittedAt =
    order?.payment_submitted_at || paymentProof?.submitted_at || "";
  const rejectionReason = order?.payment_rejection_reason || "";
  const telegramIdentity = order ? getOrderTelegramIdentity(order) : null;
  const receiptEmail = normalizeRealEmail(order?.customer_email);
  const canReviewPayment = Boolean(
    order &&
      canManagePayments &&
      order.payment_status !== "PAID" &&
      order.order_status !== "CANCELLED",
  );
  const hasProofDetails = Boolean(
    referenceId ||
      proofUrl ||
      payerName ||
      bankName ||
      accountNumber ||
      bankNote ||
      submittedAt,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            to="/admin?section=orders"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-500 transition hover:text-brand-black"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to orders
          </Link>
          <h1 className="mt-2 text-2xl font-black tracking-tight text-brand-black sm:text-3xl">
            Order details
          </h1>
          {order && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <PaymentStatusBadge status={order.payment_status} />
              <OrderStatusBadge status={order.order_status} />
              <span className="text-xs text-stone-500">
                {formatDateTime(order.created_at)}
              </span>
            </div>
          )}
        </div>

        {order && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <label htmlFor="order-detail-status" className="sr-only">
                Fulfillment status
              </label>
              <select
                id="order-detail-status"
                value={order.order_status}
                disabled={updating}
                onChange={(e) => void handleStatusChange(e.target.value)}
                className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-800 focus:border-brand-black focus:outline-none focus:ring-2 focus:ring-brand-black/10 disabled:opacity-50"
              >
                {allowedStatuses.map((status) => (
                  <option key={status} value={status}>
                    {ORDER_STATUS_COPY[status].adminLabel}
                  </option>
                ))}
              </select>
              {updating && (
                <Loader2 className="h-4 w-4 animate-spin text-stone-500" />
              )}
            </div>

            {order.payment_status === "PAID" &&
              order.order_status !== "PACKED" &&
              order.order_status !== "SHIPPED" &&
              order.order_status !== "DELIVERED" &&
              order.order_status !== "CANCELLED" && (
                <button
                  type="button"
                  onClick={() => void handleStatusChange("PACKED")}
                  disabled={updating}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-black px-4 py-2 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
                >
                  {updating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Package className="h-3.5 w-3.5" />
                  )}
                  Prepare order (mark packed)
                </button>
              )}
          </div>
        )}
      </div>

      {message && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold ${
            message.type === "success"
              ? "bg-emerald-50 text-emerald-800"
              : "bg-red-50 text-red-700"
          }`}
        >
          {message.text}
        </div>
      )}

      <SectionState loading={loading} error={error} onRetry={() => void load()}>
        {order && (
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
              <div className="flex items-center justify-between gap-3 border-b border-stone-200 px-5 py-4">
                <div>
                  <h2 className="text-base font-black text-brand-black">
                    Products to prepare
                  </h2>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {itemCount} {itemCount === 1 ? "item" : "items"} in this
                    order.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-stone-100 px-3 py-2 text-xs font-bold text-stone-700">
                  <Package className="h-4 w-4 text-brand-orange" />
                  Pick list
                </span>
              </div>

              {items.length === 0 ? (
                <div className="p-8 text-center text-sm text-stone-500">
                  No item snapshots recorded for this order.
                </div>
              ) : (
                <div className="divide-y divide-stone-100">
                  {items.map((item) => {
                    const variant = getVariant(item);
                    const imageUrl = variant?.image_url;
                    const sku = variant?.sku;
                    const lineTotal = Number(item.unit_price) * item.quantity;
                    return (
                      <div key={item.id} className="flex gap-4 p-4 sm:p-5">
                        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-100 sm:h-24 sm:w-24">
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt={item.product_name_snapshot}
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[10px] font-bold uppercase tracking-wider text-stone-400">
                              No image
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-sm font-black text-brand-black">
                                {item.product_name_snapshot}
                              </div>
                              <div className="mt-1 text-xs text-stone-600">
                                {formatVariantSnapshot(item.variant_snapshot) ||
                                  item.variant_snapshot}
                              </div>
                              {sku && (
                                <div className="mt-1 text-[11px] font-semibold text-stone-500">
                                  SKU: {sku}
                                </div>
                              )}
                              {variant &&
                                typeof variant.stock_quantity === "number" && (
                                  <div className="mt-1 text-[11px] text-stone-400">
                                    Current stock: {variant.stock_quantity}
                                  </div>
                                )}
                            </div>
                            <div className="text-right">
                              <div className="text-sm font-black text-brand-black">
                                {formatUsd(lineTotal)}
                              </div>
                              <div className="mt-1 text-[11px] text-stone-500">
                                {formatUsd(item.unit_price)} × {item.quantity}
                              </div>
                            </div>
                          </div>
                          <div className="mt-3 inline-flex items-center rounded-lg bg-stone-100 px-2.5 py-1 text-[11px] font-extrabold text-stone-700">
                            Qty: {item.quantity}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="border-t border-stone-200 bg-stone-50 px-5 py-4">
                <div className="ml-auto max-w-xs space-y-2 text-sm">
                  <div className="flex items-center justify-between text-stone-600">
                    <span>Items subtotal</span>
                    <span className="font-semibold text-stone-800">
                      {formatUsd(subtotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-stone-600">
                    <span>Shipping</span>
                    <span className="font-semibold text-stone-800">
                      {formatUsd(order.shipping_fee)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-stone-200 pt-2 text-base font-black text-brand-black">
                    <span>Total</span>
                    <span>
                      {formatUsd(order.total_amount)}{" "}
                      <span className="text-xs font-bold text-stone-500">
                        {currency}
                      </span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              {/* Payment review card */}
              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-brand-black">
                    Payment review
                  </h2>
                  <PaymentStatusBadge status={order.payment_status} />
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                      Expected amount
                    </dt>
                    <dd className="mt-0.5 font-black text-brand-black">
                      {formatUsd(order.total_amount)} {currency}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                      Currency
                    </dt>
                    <dd className="mt-0.5 font-bold text-stone-800">{currency}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                      Transaction ID
                    </dt>
                    <dd className="mt-0.5 break-all font-mono text-xs font-semibold text-stone-800">
                      {order.tran_id}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                      Reference / Hash ID
                    </dt>
                    <dd className="mt-0.5 break-all font-mono text-xs font-semibold text-stone-800">
                      {referenceId || "—"}
                    </dd>
                  </div>
                  {submittedAt && (
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                        Submitted at
                      </dt>
                      <dd className="mt-0.5 text-xs font-semibold text-stone-700">
                        {formatDateTime(submittedAt)}
                      </dd>
                    </div>
                  )}
                  {order.stock_deducted_at && (
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                        Stock locked at
                      </dt>
                      <dd className="mt-0.5 text-xs font-semibold text-stone-700">
                        {formatDateTime(order.stock_deducted_at)}
                      </dd>
                    </div>
                  )}
                  {payerName && (
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                        Payer name
                      </dt>
                      <dd className="mt-0.5 text-xs font-semibold text-stone-700">
                        {payerName}
                      </dd>
                    </div>
                  )}
                  {bankName && (
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                        Bank
                      </dt>
                      <dd className="mt-0.5 text-xs font-semibold text-stone-700">
                        {bankName}
                      </dd>
                    </div>
                  )}
                  {accountNumber && (
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                        Account number
                      </dt>
                      <dd className="mt-0.5 break-all text-xs font-semibold text-stone-700">
                        {accountNumber}
                      </dd>
                    </div>
                  )}
                  {bankNote && (
                    <div className="col-span-2">
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                        Payer / bank note
                      </dt>
                      <dd className="mt-0.5 whitespace-pre-wrap text-xs font-semibold text-stone-700">
                        {bankNote}
                      </dd>
                    </div>
                  )}
                </dl>

                {rejectionReason && (
                  <div className="mt-4 rounded-xl bg-amber-50 p-3">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">
                      Reviewer note
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-xs font-semibold leading-relaxed text-amber-900">
                      {rejectionReason}
                    </p>
                  </div>
                )}

                {proofUrl ? (
                  <div className="mt-4">
                    <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                      Payment screenshot
                    </div>
                    <a
                      href={proofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block overflow-hidden rounded-xl border border-stone-200 bg-stone-50 transition hover:border-brand-black"
                      title="Open full screenshot"
                    >
                      <img
                        src={proofUrl}
                        alt="Payment proof screenshot"
                        className="max-h-72 w-full object-contain"
                        loading="lazy"
                      />
                    </a>
                    <a
                      href={proofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#005D7E] hover:underline"
                    >
                      Open full screenshot
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ) : (
                  !hasProofDetails && (
                    <p className="mt-4 rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-500">
                      No payment proof submitted yet.
                    </p>
                  )
                )}

                {canReviewPayment && (
                  <div className="mt-5 space-y-2 border-t border-stone-100 pt-4">
                    <button
                      type="button"
                      onClick={() => openPaymentDialog("approve")}
                      disabled={paymentAction !== null}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-extrabold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {paymentAction === "approve" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      Approve Payment
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openPaymentDialog("resubmit")}
                        disabled={paymentAction !== null}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-extrabold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
                      >
                        {paymentAction === "resubmit" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                        Request Resubmit
                      </button>
                      <button
                        type="button"
                        onClick={() => openPaymentDialog("reject")}
                        disabled={paymentAction !== null}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-extrabold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                      >
                        {paymentAction === "reject" ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        Reject Payment
                      </button>
                    </div>
                    <p className="text-[10px] leading-relaxed text-stone-500">
                      Approve marks the order PAID, moves it to PROCESSING, and deducts stock
                      once. Reject sets FAILED; Request Resubmit sets NEEDS_PROOF. Both require
                      a reason.
                    </p>
                  </div>
                )}

                {order.payment_status === "PAID" && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    Payment approved. Fulfillment moved to PROCESSING and stock is locked.
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-5">
                <h2 className="text-sm font-black text-brand-black">
                  Customer & delivery
                </h2>
                <dl className="mt-4 space-y-3 text-sm">
                  <div>
                    <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                      Name
                    </dt>
                    <dd className="mt-1 font-semibold text-stone-800">
                      {order.customer_name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                      Phone
                    </dt>
                    <dd className="mt-1 font-semibold tabular-nums text-stone-800">
                      {order.customer_phone}
                    </dd>
                  </div>
                  {telegramIdentity && (
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                        Telegram
                      </dt>
                      <dd className="mt-1 font-semibold text-stone-800">
                        {telegramIdentity}
                      </dd>
                    </div>
                  )}
                  {receiptEmail && (
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                        Email for receipts
                      </dt>
                      <dd className="mt-1 break-all font-semibold text-stone-800">
                        {receiptEmail}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                      Delivery address / notes
                    </dt>
                    <dd className="mt-1 whitespace-pre-wrap text-stone-700">
                      {order.shipping_address || "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                      Map location
                    </dt>
                    <dd className="mt-1">
                      {mapUrl ? (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-bold text-[#005D7E] hover:underline"
                        >
                          <MapPin className="h-4 w-4" />
                          Open in Google Maps
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : (
                        <span className="text-stone-500">
                          No map location saved
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>

              <form
                onSubmit={(e) => void handleSaveShipping(e)}
                className="rounded-2xl border border-stone-200 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-black text-brand-black">
                      Shipping & tracking
                    </h2>
                    <p className="mt-0.5 text-[11px] text-stone-500">
                      Used in the &quot;Shipped / On the Way&quot; Telegram notification.
                    </p>
                  </div>
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-stone-600">
                    <Truck className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-4 space-y-3">
                  <div>
                    <label
                      htmlFor="order-courier-name"
                      className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-400"
                    >
                      Courier
                    </label>
                    <input
                      id="order-courier-name"
                      type="text"
                      value={courierName}
                      onChange={(e) => setCourierName(e.target.value)}
                      placeholder="e.g. J&T Express"
                      maxLength={120}
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-800 focus:border-brand-black focus:outline-none focus:ring-2 focus:ring-brand-black/10"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="order-tracking-number"
                      className="block text-[11px] font-extrabold uppercase tracking-wider text-stone-400"
                    >
                      Tracking number
                    </label>
                    <input
                      id="order-tracking-number"
                      type="text"
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="e.g. JT123456789"
                      maxLength={120}
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-800 focus:border-brand-black focus:outline-none focus:ring-2 focus:ring-brand-black/10"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingShipping}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-black px-3 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:opacity-50"
                  >
                    {savingShipping && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Save shipping details
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </SectionState>

      {paymentDialog && order && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="payment-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePaymentDialog();
          }}
        >
          <form
            onSubmit={(e) => void handleDialogSubmit(e)}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="payment-dialog-title"
                  className="text-base font-black text-brand-black"
                >
                  {paymentDialog.action === "approve"
                    ? "Approve payment"
                    : paymentDialog.action === "resubmit"
                      ? "Request resubmission"
                      : "Reject payment"}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-stone-500">
                  {paymentDialog.action === "approve"
                    ? `Approve ${formatUsd(order.total_amount)} ${currency} for ${order.tran_id}? This marks the payment PAID, moves fulfillment to PROCESSING, and deducts stock once.`
                    : `${order.tran_id} · ${formatUsd(order.total_amount)} ${currency}. The reason below will be shown to the customer.`}
                </p>
              </div>
              <button
                type="button"
                onClick={closePaymentDialog}
                aria-label="Close"
                className="rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-brand-black"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {paymentDialog.action === "approve" ? (
              <div className="mt-4">
                <label
                  htmlFor="payment-dialog-note"
                  className="block text-xs font-bold text-stone-700"
                >
                  Approval note (optional)
                </label>
                <textarea
                  id="payment-dialog-note"
                  rows={2}
                  value={paymentDialog.note || ""}
                  onChange={(e) =>
                    setPaymentDialog({
                      ...paymentDialog,
                      note: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs focus:border-brand-black focus:outline-none"
                />
              </div>
            ) : (
              <div className="mt-4">
                <label
                  htmlFor="payment-dialog-reason"
                  className="block text-xs font-bold text-stone-700"
                >
                  Reason <span className="text-red-600">*</span>
                </label>
                <textarea
                  id="payment-dialog-reason"
                  rows={3}
                  autoFocus
                  placeholder={
                    paymentDialog.action === "resubmit"
                      ? "e.g. Screenshot is unclear, please upload a clearer one."
                      : "e.g. Payment could not be found in our account."
                  }
                  value={paymentDialog.reason || ""}
                  onChange={(e) => {
                    setDialogError(null);
                    setPaymentDialog({
                      ...paymentDialog,
                      reason: e.target.value,
                    });
                  }}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs focus:border-brand-black focus:outline-none"
                />
              </div>
            )}

            {dialogError && (
              <p
                role="alert"
                className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700"
              >
                {dialogError}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={closePaymentDialog}
                className="rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`rounded-xl px-4 py-2.5 text-xs font-extrabold text-white transition ${
                  paymentDialog.action === "approve"
                    ? "bg-emerald-600 hover:bg-emerald-700"
                    : paymentDialog.action === "resubmit"
                      ? "bg-amber-500 hover:bg-amber-600"
                      : "bg-red-600 hover:bg-red-700"
                }`}
              >
                {paymentDialog.action === "approve"
                  ? "Approve Payment"
                  : paymentDialog.action === "resubmit"
                    ? "Request Resubmit"
                    : "Reject Payment"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
