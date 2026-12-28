import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams, Link, Navigate } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  MapPin,
  Upload,
  XCircle,
  Check,
} from "lucide-react";
import { api } from "../services/api";
import { useCartStore } from "../store/cartStore";
import { OrderRecord, PaymentProofResult } from "../types";
import { useLanguage } from "../context/LanguageContext";
import { useAuth } from "../context/AuthContext";
import { ORDER_STATUS_COPY, ORDER_TIMELINE } from "../i18n/orderStatus";
import { PaymentProofModal } from "../components/PaymentProofModal";

export interface OrderConfirmationProps {
  tranId?: string | null;
  onBack?: () => void;
  embedded?: boolean;
}

type CheckNotice = {
  type: "info" | "success" | "warning" | "error";
  text: string;
};

function formatAmount(amount: number, currency?: string | null): string {
  const value = Number(amount || 0);
  const code = (currency || "USD").toUpperCase();
  if (code === "USD") return `$${value.toFixed(2)} USD`;
  return `${value.toFixed(2)} ${code}`;
}

export const OrderConfirmation: React.FC<OrderConfirmationProps> = ({
  tranId: tranIdProp,
  onBack,
  embedded = false,
}) => {
  const params = useParams<{ tranId?: string }>();
  const tranId = (tranIdProp ?? params.tranId)?.trim() || undefined;
  const clearCart = useCartStore((s) => s.clearCart);
  const { t } = useLanguage();
  const { user, loading: authLoading } = useAuth();

  const tRef = useRef(t);
  tRef.current = t;

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkNotice, setCheckNotice] = useState<CheckNotice | null>(null);
  const [proofOpen, setProofOpen] = useState(false);

  const fetchOrder = useCallback(
    async (id: string, isCancelled?: () => boolean) => {
      const data = await api.getOrderByTranId(id);
      if (isCancelled?.()) return null;
      return data;
    },
    [],
  );

  // Load the order once. Payment review is handled manually via proof submission.
  useEffect(() => {
    if (!tranId) return;
    let active = true;

    setOrder(null);
    setError(null);
    setCheckNotice(null);
    setProofOpen(false);

    fetchOrder(tranId, () => !active)
      .then((data) => {
        if (!active || !data) return;
        setOrder(data);
        setError(null);
        if (data.payment_status === "PAID") {
          clearCart();
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        const message =
          err instanceof Error ? err.message : "Failed to load order";
        setError(message);
      });

    return () => {
      active = false;
    };
  }, [tranId, fetchOrder, clearCart]);

  const handleProofSubmitted = async (result: PaymentProofResult) => {
    if (result.payment_status === "PAID") {
      clearCart();
    }
    setCheckNotice({
      type: "success",
      text:
        result.payment_status === "PAID"
          ? tRef.current("order.paymentConfirmedNotice")
          : tRef.current("order.proofReceivedNotice"),
    });
    setOrder((prev) =>
      prev
        ? {
            ...prev,
            payment_status: result.payment_status,
            payment_reference:
              result.payment_reference ?? prev.payment_reference ?? null,
            payment_proof_url:
              result.payment_proof_url ?? prev.payment_proof_url ?? null,
            payment_submitted_at:
              result.payment_submitted_at ?? prev.payment_submitted_at ?? null,
            payment_rejection_reason:
              result.payment_status === "PAID"
                ? null
                : (prev.payment_rejection_reason ?? null),
            order_status:
              result.payment_status === "PAID"
                ? "PROCESSING"
                : prev.order_status,
          }
        : prev,
    );

    if (tranId) {
      try {
        const data = await fetchOrder(tranId);
        if (data) setOrder(data);
      } catch {
        // Keep the optimistic proof-submitted state; the proof was accepted.
      }
    }
  };

  const wrapperClass = embedded
    ? "w-full"
    : "mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8";

  const backButton = onBack && (
    <button
      type="button"
      onClick={onBack}
      className="mb-4 inline-flex items-center gap-1.5 text-xs font-bold text-stone-600 transition hover:text-brand-black"
    >
      <ArrowLeft className="h-4 w-4" />
      Back to orders
    </button>
  );

  // Signed-in customers view order status inside their profile, not on the
  // standalone order-confirmation page.
  if (!embedded && tranId && !authLoading && user) {
    return (
      <Navigate to={`/account?order=${encodeURIComponent(tranId)}`} replace />
    );
  }

  if (!tranId) {
    return (
      <div className={wrapperClass}>
        {backButton}
        <div className="rounded-2xl border border-stone-200 bg-white px-4 py-12 text-center text-sm text-stone-500">
          {t("order.loadError")}
        </div>
      </div>
    );
  }

  if (error && !order) {
    return (
      <div className={wrapperClass}>
        {backButton}
        <div className="mx-auto max-w-4xl px-4 py-16 text-center">
          <p className="text-sm font-semibold text-red-600">
            {t("order.loadError")}
          </p>
          <p className="mt-1 text-xs text-stone-500">{error}</p>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className={wrapperClass}>
        {backButton}
        <div className="mx-auto max-w-4xl px-4 py-16 text-center text-sm text-stone-500">
          {t("order.checking")}
        </div>
      </div>
    );
  }

  const paymentStatus = order.payment_status;
  const paid = paymentStatus === "PAID";
  const underReview = paymentStatus === "SUBMITTED_FOR_REVIEW";
  const needsProof = paymentStatus === "NEEDS_PROOF";
  const failed = paymentStatus === "FAILED";
  const cancelled = order.order_status === "CANCELLED";
  const statusCopy =
    ORDER_STATUS_COPY[order.order_status] ||
    ORDER_STATUS_COPY.PENDING_VERIFICATION;
  const currentStepIndex = ORDER_TIMELINE.indexOf(order.order_status);
  const currency = (order.currency || "USD").toUpperCase();

  const canSubmitProof = !paid && !cancelled;

  const headline = paid
    ? t("order.paymentConfirmedTitle")
    : cancelled
      ? t("order.status.CANCELLED.title")
      : underReview
        ? t("order.submittedTitle")
        : needsProof
          ? t("order.needsProofTitle")
          : failed
            ? t("order.paymentFailedTitle")
            : t("order.waitingProofTitle");

  const body = paid
    ? t("order.paymentConfirmedBody", { tranId: order.tran_id })
    : cancelled
      ? t("order.status.CANCELLED.message")
      : underReview
        ? t("order.submittedBody", { tranId: order.tran_id })
        : needsProof
          ? t("order.needsProofBody")
          : failed
            ? t("order.paymentFailedBody")
            : t("order.waitingProofBody");

  const proofActionLabel = underReview
    ? t("order.updateProof")
    : needsProof || failed
      ? t("order.resubmitProof")
      : t("order.ivePaid");

  const localizeVariantSnapshot = (snapshot: string) =>
    snapshot
      .replace(/Size:\s*/i, `${t("cart.size")}: `)
      .replace(/\s*\|\s*Color:\s*/i, ` · ${t("cart.color")}: `);

  const rawMapUrl =
    order.map_url ||
    (typeof order.shipping_lat === "number" &&
    typeof order.shipping_lng === "number"
      ? `https://www.google.com/maps?q=${order.shipping_lat},${order.shipping_lng}`
      : null);
  const safeMapUrl =
    rawMapUrl && /^https?:\/\//i.test(rawMapUrl) ? rawMapUrl : null;

  const hasProofData = Boolean(
    order.payment_reference ||
    order.payment_proof_url ||
    order.payment_submitted_at ||
    order.payment_payer_name ||
    order.payment_bank_note ||
    order.payment_rejection_reason,
  );

  const headerTone = paid
    ? "border-emerald-100 bg-emerald-50/60"
    : underReview
      ? "border-sky-100 bg-sky-50/70"
      : failed || cancelled
        ? "border-red-100 bg-red-50/60"
        : "border-amber-100 bg-amber-50/60";

  const noticeClass =
    checkNotice?.type === "success"
      ? "bg-emerald-100/80 text-emerald-900"
      : checkNotice?.type === "warning"
        ? "bg-amber-100/80 text-amber-900"
        : checkNotice?.type === "error"
          ? "bg-red-100 text-red-800"
          : "bg-stone-100 text-stone-700";

  return (
    <div className={wrapperClass}>
      {backButton}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className={`border-b p-6 ${headerTone}`}>
          <div className="flex items-start gap-3.5">
            {paid ? (
              <CheckCircle2 className="mt-0.5 h-8 w-8 shrink-0 text-emerald-600" />
            ) : underReview ? (
              <FileCheck2 className="mt-0.5 h-8 w-8 shrink-0 text-sky-600" />
            ) : failed || cancelled ? (
              <XCircle className="mt-0.5 h-8 w-8 shrink-0 text-red-600" />
            ) : (
              <Clock className="mt-0.5 h-8 w-8 shrink-0 text-amber-500" />
            )}
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-black leading-snug text-brand-black sm:text-2xl">
                {headline}
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                {body}
              </p>

              {checkNotice && (
                <div
                  className={`mt-2 rounded-lg px-3 py-2 text-xs font-semibold leading-relaxed ${noticeClass}`}
                  role="status"
                >
                  {checkNotice.text}
                </div>
              )}

              <p className="mt-2 text-xs font-medium text-stone-500">
                {t("order.txnId")}:{" "}
                <span className="font-bold text-stone-700">
                  {order.tran_id}
                </span>
              </p>

              {!paid && !cancelled && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setProofOpen(true)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {proofActionLabel}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-6 p-6">
          <div className="space-y-3 rounded-xl bg-stone-50 p-4 text-sm">
            <div className="flex justify-between gap-4">
              <span className="shrink-0 text-stone-500">
                {t("order.customer")}
              </span>
              <span className="text-right font-semibold">
                {order.customer_name}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="shrink-0 text-stone-500">
                {t("order.delivery")}
              </span>
              <div className="text-right">
                <span className="block font-semibold">
                  {order.shipping_address}
                </span>
                {safeMapUrl && (
                  <a
                    href={safeMapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#005D7E] hover:underline"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    {t("order.openInGoogleMaps")}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
            <div className="flex justify-between gap-4">
              <span className="shrink-0 text-stone-500">
                {t("order.fulfillmentStatus")}
              </span>
              <span className="text-right font-bold text-brand-orange">
                {t(statusCopy.titleKey)}
              </span>
            </div>
          </div>

          {(hasProofData || !paid) && (
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-black text-brand-black">
                  {t("order.paymentProof")}
                </h2>
                <span className="text-xs font-bold text-stone-600">
                  {t("order.expectedAmount")}:{" "}
                  <span className="text-brand-black">
                    {formatAmount(Number(order.total_amount || 0), currency)}
                  </span>
                </span>
              </div>

              {hasProofData ? (
                <dl className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  {order.payment_reference && (
                    <div className="sm:col-span-2">
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                        {t("order.paymentReference")}
                      </dt>
                      <dd className="mt-0.5 break-all font-mono text-xs font-bold text-stone-800">
                        {order.payment_reference}
                      </dd>
                    </div>
                  )}
                  {order.payment_submitted_at && (
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                        {t("order.submittedAt")}
                      </dt>
                      <dd className="mt-0.5 text-xs font-semibold text-stone-700">
                        {new Date(order.payment_submitted_at).toLocaleString()}
                      </dd>
                    </div>
                  )}
                  {order.payment_payer_name && (
                    <div>
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                        {t("order.payerName")}
                      </dt>
                      <dd className="mt-0.5 text-xs font-semibold text-stone-700">
                        {order.payment_payer_name}
                      </dd>
                    </div>
                  )}
                  {order.payment_bank_note && (
                    <div className="sm:col-span-2">
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                        {t("order.bankNote")}
                      </dt>
                      <dd className="mt-0.5 whitespace-pre-wrap text-xs font-semibold text-stone-700">
                        {order.payment_bank_note}
                      </dd>
                    </div>
                  )}
                  {order.payment_rejection_reason && (needsProof || failed) && (
                    <div className="sm:col-span-2 rounded-xl bg-amber-50 p-3">
                      <dt className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">
                        {t("order.reviewerNote")}
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap text-xs font-semibold text-amber-900">
                        {order.payment_rejection_reason}
                      </dd>
                    </div>
                  )}
                  {order.payment_proof_url && (
                    <div className="sm:col-span-2">
                      <dt className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                        {t("order.screenshot")}
                      </dt>
                      <dd>
                        <a
                          href={order.payment_proof_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block overflow-hidden rounded-xl border border-stone-200 bg-stone-50"
                        >
                          <img
                            src={order.payment_proof_url}
                            alt={t("proof.screenshotPreviewAlt")}
                            className="max-h-56 max-w-full object-contain"
                          />
                        </a>
                      </dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="mt-2 text-xs text-stone-500">
                  {t("order.noPaymentProofYet")}
                </p>
              )}
            </div>
          )}

          {paid && (
            <div
              className={`rounded-2xl border p-5 ${
                cancelled
                  ? "border-red-200 bg-red-50/60"
                  : "border-stone-200 bg-white"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-stone-400">
                    {t("order.statusHeading")}
                  </div>
                  <h2
                    className={`mt-1 text-lg font-black ${
                      cancelled ? "text-red-700" : "text-brand-black"
                    }`}
                  >
                    {t(statusCopy.titleKey)}
                  </h2>
                </div>
                {!cancelled && currentStepIndex >= 0 && (
                  <span className="rounded-full bg-brand-volt/20 px-2.5 py-1 text-[11px] font-extrabold text-brand-black">
                    {currentStepIndex + 1} / {ORDER_TIMELINE.length}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                {t(statusCopy.messageKey)}
              </p>

              {!cancelled && (
                <ol
                  className="mt-5 grid grid-cols-4 gap-2"
                  aria-label={t("order.timelineLabel")}
                >
                  {ORDER_TIMELINE.map((status, index) => {
                    const stepCopy = ORDER_STATUS_COPY[status];
                    const reached = currentStepIndex >= index;
                    const isCurrent = currentStepIndex === index;
                    return (
                      <li key={status} className="min-w-0">
                        <div className="flex items-center">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-black ${
                              reached
                                ? "bg-brand-black text-brand-volt"
                                : "bg-stone-100 text-stone-400"
                            } ${isCurrent ? "ring-4 ring-brand-volt/30" : ""}`}
                          >
                            {reached ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              index + 1
                            )}
                          </span>
                          {index < ORDER_TIMELINE.length - 1 && (
                            <span
                              className={`ml-1 h-0.5 flex-1 rounded ${
                                currentStepIndex > index
                                  ? "bg-brand-black"
                                  : "bg-stone-200"
                              }`}
                            />
                          )}
                        </div>
                        <p
                          className={`mt-2 text-[11px] font-bold leading-snug ${
                            isCurrent
                              ? "text-brand-orange"
                              : reached
                                ? "text-brand-black"
                                : "text-stone-400"
                          }`}
                        >
                          {t(stepCopy.titleKey)}
                        </p>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}

          <div>
            <h2 className="text-sm font-black text-brand-black">
              {t("order.orderSummary")}
            </h2>
            <div className="mt-3 space-y-2.5">
              {(order.items || []).map((item) => (
                <div
                  key={item.id}
                  className="flex justify-between gap-3 text-xs"
                >
                  <span className="text-stone-700">
                    {item.quantity}x {item.product_name_snapshot} (
                    {localizeVariantSnapshot(item.variant_snapshot)})
                  </span>
                  <span className="shrink-0 font-bold">
                    ${(Number(item.unit_price || 0) * item.quantity).toFixed(2)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between border-t border-stone-200 pt-3 text-sm font-black">
                <span>{paid ? t("order.totalPaid") : t("order.total")}</span>
                <span>
                  {formatAmount(Number(order.total_amount || 0), currency)}
                </span>
              </div>
            </div>
          </div>

          {!embedded && (
            <div>
              <Link
                to="/catalog"
                className="inline-block rounded-xl bg-brand-black px-5 py-2.5 text-xs font-bold text-brand-volt transition hover:bg-brand-slate"
              >
                {t("order.continueShopping")}
              </Link>
            </div>
          )}
        </div>
      </div>

      {order && canSubmitProof && (
        <PaymentProofModal
          open={proofOpen}
          tranId={order.tran_id || tranId}
          amount={Number(order.total_amount || 0)}
          currency={currency}
          initialReference={order.payment_reference || ""}
          initialPayerName={order.payment_payer_name || ""}
          initialBankNote={order.payment_bank_note || ""}
          previousScreenshotUrl={order.payment_proof_url || null}
          onClose={() => setProofOpen(false)}
          onSubmitted={handleProofSubmitted}
        />
      )}
    </div>
  );
};
