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
          (isResubmit ? "Resubmission requested." : "Payment rejected."),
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
  const telegramHref =
    telegramIdentity && telegramIdentity.startsWith("@")
      ? `https://t.me/${encodeURIComponent(telegramIdentity.slice(1))}`
      : null;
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
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            to="/admin?section=orders"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 transition hover:text-brand-black"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Orders
          </Link>
          <div className="mt-2 flex flex-wrap items-baseline gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-brand-black">
              {order ? order.tran_id : "Order details"}
            </h1>
            {order && (
              <span className="text-xs text-stone-400">
                {formatDateTime(order.created_at)}
              </span>
            )}
          </div>
          {order && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <PaymentStatusBadge status={order.payment_status} />
              <OrderStatusBadge status={order.order_status} />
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
                className="h-9 rounded-lg border border-stone-200 bg-white px-3 text-xs font-medium text-brand-black focus:border-brand-black focus:outline-none disabled:opacity-50"
              >
                {allowedStatuses.map((status) => (
                  <option key={status} value={status}>
                    {ORDER_STATUS_COPY[status].adminLabel}
                  </option>
                ))}
              </select>
              {updating && (
                <Loader2 className="h-4 w-4 animate-spin text-stone-400" />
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
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-black px-3.5 text-xs font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
                >
                  <Package className="h-3.5 w-3.5" />
                  Mark packed
                </button>
              )}
          </div>
        )}
      </div>

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs ${
            message.type === "success"
              ? "border-emerald-200/80 bg-emerald-50/70 text-emerald-800"
              : "border-red-200/80 bg-red-50/70 text-red-700"
          }`}
        >
          {message.text}
        </div>
      )}

      <SectionState loading={loading} error={error} onRetry={() => void load()}>
        {order && (
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
            {/* Left column: Pick list */}
            <div className="overflow-hidden rounded-xl border border-stone-200/80 bg-white">
              <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3.5">
                <div>
                  <h2 className="text-xs font-semibold text-brand-black">
                    Items to prepare
                  </h2>
                  <p className="text-[11px] text-stone-400">
                    {itemCount} {itemCount === 1 ? "unit" : "units"} across{" "}
                    {items.length} {items.length === 1 ? "line" : "lines"}
                  </p>
                </div>
              </div>

              {items.length === 0 ? (
                <div className="p-8 text-center text-xs text-stone-400">
                  No item snapshots recorded.
                </div>
              ) : (
                <div className="divide-y divide-stone-100">
                  {items.map((item) => {
                    const variant = getVariant(item);
                    const imageUrl = variant?.image_url;
                    const sku = variant?.sku;
                    const lineTotal = Number(item.unit_price) * item.quantity;
                    return (
                      <div key={item.id} className="flex gap-4 px-5 py-4">
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-stone-200/80 bg-stone-50 sm:h-20 sm:w-20">
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt={item.product_name_snapshot}
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[10px] text-stone-400">
                              No image
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-brand-black">
                                {item.product_name_snapshot}
                              </div>
                              <div className="mt-0.5 text-xs text-stone-500">
                                {formatVariantSnapshot(item.variant_snapshot) ||
                                  item.variant_snapshot}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-stone-400">
                                <span>Qty {item.quantity}</span>
                                {sku && <span className="font-mono">{sku}</span>}
                                {variant &&
                                  typeof variant.stock_quantity === "number" && (
                                    <span>Stock {variant.stock_quantity}</span>
                                  )}
                              </div>
                            </div>
                            <div className="text-right tabular-nums">
                              <div className="text-xs font-semibold text-brand-black">
                                {formatUsd(lineTotal)}
                              </div>
                              <div className="text-[11px] text-stone-400">
                                {formatUsd(item.unit_price)} ea
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="border-t border-stone-100 bg-stone-50/50 px-5 py-4">
                <div className="ml-auto max-w-xs space-y-1.5 text-xs">
                  <div className="flex justify-between text-stone-500">
                    <span>Subtotal</span>
                    <span className="tabular-nums text-stone-700">
                      {formatUsd(subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-stone-500">
                    <span>Shipping</span>
                    <span className="tabular-nums text-stone-700">
                      {formatUsd(order.shipping_fee)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-stone-200/80 pt-2 text-sm font-semibold text-brand-black">
                    <span>Total</span>
                    <span className="tabular-nums">
                      {formatUsd(order.total_amount)}{" "}
                      <span className="text-[11px] font-normal text-stone-400">
                        {currency}
                      </span>
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right column */}
            <div className="space-y-5">
              {/* Payment review */}
              <div className="rounded-xl border border-stone-200/80 bg-white p-5">
                <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-3">
                  <h2 className="text-xs font-semibold text-brand-black">
                    Payment review
                  </h2>
                  <PaymentStatusBadge status={order.payment_status} />
                </div>

                <dl className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                  <div>
                    <dt className="text-[11px] text-stone-400">Amount</dt>
                    <dd className="mt-0.5 font-semibold tabular-nums text-brand-black">
                      {formatUsd(order.total_amount)} {currency}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-stone-400">Reference</dt>
                    <dd className="mt-0.5 break-all font-mono text-[11px] text-stone-700">
                      {referenceId || "—"}
                    </dd>
                  </div>
                  {payerName && (
                    <div>
                      <dt className="text-[11px] text-stone-400">Payer</dt>
                      <dd className="mt-0.5 text-stone-700">{payerName}</dd>
                    </div>
                  )}
                  {bankName && (
                    <div>
                      <dt className="text-[11px] text-stone-400">Bank</dt>
                      <dd className="mt-0.5 text-stone-700">{bankName}</dd>
                    </div>
                  )}
                  {accountNumber && (
                    <div>
                      <dt className="text-[11px] text-stone-400">Account</dt>
                      <dd className="mt-0.5 break-all font-mono text-[11px] text-stone-700">
                        {accountNumber}
                      </dd>
                    </div>
                  )}
                  {submittedAt && (
                    <div>
                      <dt className="text-[11px] text-stone-400">Submitted</dt>
                      <dd className="mt-0.5 text-stone-600">
                        {formatDateTime(submittedAt)}
                      </dd>
                    </div>
                  )}
                  {order.stock_deducted_at && (
                    <div className="col-span-2">
                      <dt className="text-[11px] text-stone-400">Stock locked</dt>
                      <dd className="mt-0.5 text-stone-600">
                        {formatDateTime(order.stock_deducted_at)}
                      </dd>
                    </div>
                  )}
                  {bankNote && (
                    <div className="col-span-2">
                      <dt className="text-[11px] text-stone-400">Bank note</dt>
                      <dd className="mt-0.5 whitespace-pre-wrap text-stone-600">
                        {bankNote}
                      </dd>
                    </div>
                  )}
                </dl>

                {rejectionReason && (
                  <div className="mt-3.5 rounded-lg border border-amber-200/80 bg-amber-50/60 px-3 py-2 text-xs text-amber-900">
                    <span className="font-medium">Reviewer note: </span>
                    {rejectionReason}
                  </div>
                )}

                {proofUrl ? (
                  <div className="mt-4">
                    <a
                      href={proofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block overflow-hidden rounded-lg border border-stone-200/80 bg-stone-50 transition hover:border-brand-black"
                    >
                      <img
                        src={proofUrl}
                        alt="Payment proof screenshot"
                        className="max-h-64 w-full object-contain"
                        loading="lazy"
                      />
                    </a>
                    <a
                      href={proofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-stone-500 transition hover:text-brand-black"
                    >
                      Open screenshot
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ) : (
                  !hasProofDetails && (
                    <p className="mt-3.5 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-400">
                      No proof submitted yet.
                    </p>
                  )
                )}

                {canReviewPayment && (
                  <div className="mt-4 space-y-2 border-t border-stone-100 pt-4">
                    <button
                      type="button"
                      onClick={() => openPaymentDialog("approve")}
                      disabled={paymentAction !== null}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand-black px-3 py-2 text-xs font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
                    >
                      {paymentAction === "approve" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      Approve payment
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openPaymentDialog("resubmit")}
                        disabled={paymentAction !== null}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-stone-700 transition hover:border-brand-black disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Resubmit
                      </button>
                      <button
                        type="button"
                        onClick={() => openPaymentDialog("reject")}
                        disabled={paymentAction !== null}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200/80 bg-white px-3 py-2 text-xs font-medium text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                )}

                {order.payment_status === "PAID" && (
                  <div className="mt-4 flex items-center gap-2 rounded-lg bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    Paid · stock locked.
                  </div>
                )}
              </div>

              {/* Customer & delivery */}
              <div className="rounded-xl border border-stone-200/80 bg-white p-5">
                <h2 className="border-b border-stone-100 pb-3 text-xs font-semibold text-brand-black">
                  Customer & delivery
                </h2>
                <dl className="mt-3.5 space-y-2.5 text-xs">
                  <div>
                    <dt className="text-[11px] text-stone-400">Name</dt>
                    <dd className="mt-0.5 font-medium text-brand-black">
                      {order.customer_name}
                    </dd>
                  </div>
                  {order.customer_phone && (
                    <div>
                      <dt className="text-[11px] text-stone-400">Phone</dt>
                      <dd className="mt-0.5 tabular-nums text-stone-700">
                        <a
                          href={`tel:${order.customer_phone}`}
                          className="hover:underline"
                        >
                          {order.customer_phone}
                        </a>
                      </dd>
                    </div>
                  )}
                  {telegramIdentity && (
                    <div>
                      <dt className="text-[11px] text-stone-400">Telegram</dt>
                      <dd className="mt-0.5 text-stone-700">
                        {telegramHref ? (
                          <a
                            href={telegramHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 hover:underline"
                          >
                            {telegramIdentity}
                            <ExternalLink className="h-3 w-3 text-stone-400" />
                          </a>
                        ) : (
                          telegramIdentity
                        )}
                      </dd>
                    </div>
                  )}
                  {receiptEmail && (
                    <div>
                      <dt className="text-[11px] text-stone-400">Email</dt>
                      <dd className="mt-0.5 break-all text-stone-600">
                        {receiptEmail}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-[11px] text-stone-400">Address</dt>
                    <dd className="mt-0.5 text-stone-700">
                      {order.shipping_address || "—"}
                    </dd>
                    {mapUrl && (
                      <a
                        href={mapUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-[11px] text-stone-500 transition hover:text-brand-black"
                      >
                        <MapPin className="h-3 w-3 text-stone-400" />
                        Open map
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </dl>

                {/* Shipping / courier */}
                <form
                  onSubmit={handleSaveShipping}
                  className="mt-4 space-y-2.5 border-t border-stone-100 pt-4"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-500">
                    <Truck className="h-3.5 w-3.5 text-stone-400" />
                    Courier & tracking
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={courierName}
                      onChange={(e) => setCourierName(e.target.value)}
                      placeholder="Courier (e.g. VET)"
                      aria-label="Courier name"
                      className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs focus:border-brand-black focus:outline-none"
                    />
                    <input
                      type="text"
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="Tracking number"
                      aria-label="Tracking number"
                      className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-mono focus:border-brand-black focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingShipping}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:border-brand-black disabled:opacity-50"
                  >
                    {savingShipping && (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    )}
                    {savingShipping ? "Saving..." : "Save shipping"}
                  </button>
                </form>

                {Array.isArray(order.customer_history) &&
                  order.customer_history.length > 0 && (
                    <div className="mt-4 border-t border-stone-100 pt-4">
                      <div className="text-[11px] text-stone-400">
                        Previous orders ({order.customer_history.length})
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {order.customer_history.slice(0, 5).map((prev) => (
                          <Link
                            key={prev.id}
                            to={`/admin/orders/${prev.id}`}
                            className="flex items-center justify-between gap-2 rounded-lg border border-stone-100 bg-stone-50/60 px-3 py-2 text-xs transition hover:border-brand-black hover:bg-white"
                          >
                            <span className="font-mono font-medium text-brand-black">
                              {prev.tran_id}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="tabular-nums text-stone-600">
                                {formatUsd(prev.total_amount)}
                              </span>
                              <PaymentStatusBadge status={prev.payment_status} />
                            </div>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
              </div>
            </div>
          </div>
        )}
      </SectionState>

      {/* Payment review dialog */}
      {paymentDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleDialogSubmit}
            className="w-full max-w-md rounded-xl border border-stone-200 bg-white p-5 shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-sm font-semibold text-brand-black">
                {paymentDialog.action === "approve"
                  ? "Approve payment"
                  : paymentDialog.action === "resubmit"
                    ? "Request resubmission"
                    : "Reject payment"}
              </h3>
              <button
                type="button"
                onClick={closePaymentDialog}
                aria-label="Close dialog"
                className="rounded p-1 text-stone-400 hover:text-brand-black"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs">
              {paymentDialog.action === "approve" ? (
                <div>
                  <label className="block text-[11px] text-stone-500">
                    Internal note (optional)
                  </label>
                  <input
                    type="text"
                    value={paymentDialog.note || ""}
                    onChange={(e) =>
                      setPaymentDialog({ ...paymentDialog, note: e.target.value })
                    }
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-xs focus:border-brand-black focus:outline-none"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] text-stone-500">
                    Reason for buyer *
                  </label>
                  <textarea
                    rows={3}
                    value={paymentDialog.reason || ""}
                    onChange={(e) => {
                      setDialogError(null);
                      setPaymentDialog({
                        ...paymentDialog,
                        reason: e.target.value,
                      });
                    }}
                    placeholder="e.g. Screenshot is cropped or amount does not match."
                    className="mt-1 w-full rounded-lg border border-stone-200 px-3 py-2 text-xs focus:border-brand-black focus:outline-none"
                  />
                </div>
              )}

              {dialogError && (
                <p className="text-[11px] text-red-600">{dialogError}</p>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={closePaymentDialog}
                className="rounded-lg px-3 py-2 text-xs font-medium text-stone-500 hover:bg-stone-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-brand-black px-4 py-2 text-xs font-medium text-white transition hover:bg-stone-800"
              >
                Confirm
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};