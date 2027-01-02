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
} from "lucide-react";
import { api } from "../services/api";
import { useCartStore } from "../store/cartStore";
import { OrderRecord, PaymentProofResult } from "../types";
import { useLanguage } from "../context/LanguageContext";
import { useAuth } from "../context/AuthContext";
import { ORDER_STATUS_COPY } from "../i18n/orderStatus";
import { PaymentProofModal } from "../components/PaymentProofModal";
import {
  FulfillmentTrack,
  getFulfillmentStepIcon,
} from "../components/FulfillmentTrack";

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
    : "mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-12";

  const backButton = onBack && (
    <button
      type="button"
      onClick={onBack}
      className="mb-4 inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-600 transition hover:border-brand-black hover:text-brand-black"
    >
      <ArrowLeft className="h-3.5 w-3.5" />
      {t("order.backToOrders")}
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
        <div className="rounded-2xl border border-stone-200 bg-white px-4 py-12 text-center text-xs font-semibold text-stone-400">
          {t("order.loadError")}
        </div>
      </div>
    );
  }

  if (error && !order) {
    return (
      <div className={wrapperClass}>
        {backButton}
        <div className="rounded-2xl border border-red-200/80 bg-red-50/70 px-4 py-10 text-center">
          <p className="text-sm font-bold text-red-700">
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
        <div className="rounded-2xl border border-stone-200 bg-white px-4 py-12 text-center text-xs font-semibold text-stone-400">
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
  const CurrentStepIcon = getFulfillmentStepIcon(order.order_status);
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
    ? t("order.paymentConfirmedBody")
    : cancelled
      ? t("order.status.CANCELLED.message")
      : underReview
        ? t("order.submittedBody")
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
    ? "bg-emerald-50/50"
    : underReview
      ? "bg-sky-50/50"
      : failed || cancelled
        ? "bg-red-50/50"
        : "bg-stone-50/70";

  const noticeClass =
    checkNotice?.type === "success"
      ? "border-emerald-200/80 bg-emerald-50/70 text-emerald-800"
      : checkNotice?.type === "warning"
        ? "border-amber-200/80 bg-amber-50/70 text-amber-800"
        : checkNotice?.type === "error"
          ? "border-red-200/80 bg-red-50/70 text-red-700"
          : "border-stone-200/80 bg-white text-stone-600";

  return (
    <div className={wrapperClass}>
      {backButton}

      <div className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {/* Header */}
        <div className={`px-5 py-5 sm:px-6 ${headerTone}`}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3.5">
              {paid ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : underReview ? (
                <FileCheck2 className="mt-0.5 h-5 w-5 shrink-0 text-sky-600" />
              ) : failed || cancelled ? (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              ) : (
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-stone-400" />
              )}
              <div className="min-w-0">
                <h1 className="text-lg font-black tracking-tight text-brand-black">
                  {headline}
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-stone-600">
                  {body}
                </p>
              </div>
            </div>

            {canSubmitProof && (
              <button
                type="button"
                onClick={() => setProofOpen(true)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
              >
                <Upload className="h-3.5 w-3.5" />
                {proofActionLabel}
              </button>
            )}
          </div>

          {checkNotice && (
            <div
              className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${noticeClass}`}
              role="status"
            >
              {checkNotice.text}
            </div>
          )}
        </div>

        {/* Fulfillment Progress */}
        <div className="px-5 py-5 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-stone-400">
                {t("order.fulfillmentProgress")}
              </p>
              <h2 className="mt-1 text-sm font-black tracking-tight text-brand-black">
                {t(statusCopy.titleKey)}
              </h2>
            </div>
            {CurrentStepIcon && (
              <span
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-black text-brand-volt"
                aria-hidden="true"
              >
                <CurrentStepIcon className="h-4 w-4" />
              </span>
            )}
          </div>

          <FulfillmentTrack
            status={order.order_status}
            variant="full"
            className="mt-5"
          />
        </div>

        {/* Customer & Delivery */}
        <div className="grid grid-cols-1 gap-5 px-5 py-5 text-sm sm:grid-cols-2 sm:px-6">
          <div>
            <span className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-stone-400">
              {t("order.customer")}
            </span>
            <span className="mt-1.5 block font-bold text-brand-black">
              {order.customer_name}
            </span>
          </div>

          <div>
            <span className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-stone-400">
              {t("order.delivery")}
            </span>
            <span className="mt-1.5 block font-semibold leading-relaxed text-stone-700">
              {order.shipping_address}
            </span>
            {safeMapUrl && (
              <a
                href={safeMapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-stone-600 underline-offset-2 transition hover:text-brand-black hover:underline"
              >
                <MapPin className="h-3.5 w-3.5 text-stone-400" />
                {t("order.openInGoogleMaps")}
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        {/* Payment Proof */}
        {(hasProofData || !paid) && (
          <div className="px-5 py-5 sm:px-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black tracking-tight text-brand-black">
                {t("order.paymentProof")}
              </h2>
              <span className="text-sm font-extrabold tabular-nums text-brand-black">
                {formatAmount(Number(order.total_amount || 0), currency)}
              </span>
            </div>

            {hasProofData ? (
              <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
                {order.payment_proof_url && (
                  <a
                    href={order.payment_proof_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 overflow-hidden rounded-xl border border-stone-200 bg-stone-50"
                  >
                    <img
                      src={order.payment_proof_url}
                      alt={t("proof.screenshotPreviewAlt")}
                      className="h-20 w-20 object-cover"
                    />
                  </a>
                )}

                <dl className="grid flex-1 grid-cols-1 gap-x-5 gap-y-3 text-xs sm:grid-cols-2">
                  {order.payment_reference && (
                    <div className="sm:col-span-2">
                      <dt className="text-[11px] font-bold text-stone-500">
                        {t("order.paymentReference")}
                      </dt>
                      <dd className="mt-0.5 break-all font-mono font-semibold text-stone-800">
                        {order.payment_reference}
                      </dd>
                    </div>
                  )}
                  {order.payment_payer_name && (
                    <div>
                      <dt className="text-[11px] font-bold text-stone-500">
                        {t("order.payerName")}
                      </dt>
                      <dd className="mt-0.5 font-semibold text-stone-800">
                        {order.payment_payer_name}
                      </dd>
                    </div>
                  )}
                  {order.payment_submitted_at && (
                    <div>
                      <dt className="text-[11px] font-bold text-stone-500">
                        {t("order.submittedAt")}
                      </dt>
                      <dd className="mt-0.5 font-semibold text-stone-800">
                        {new Date(order.payment_submitted_at).toLocaleString()}
                      </dd>
                    </div>
                  )}
                  {order.payment_bank_note && (
                    <div className="sm:col-span-2">
                      <dt className="text-[11px] font-bold text-stone-500">
                        {t("order.bankNote")}
                      </dt>
                      <dd className="mt-0.5 whitespace-pre-line font-semibold text-stone-800">
                        {order.payment_bank_note}
                      </dd>
                    </div>
                  )}
                  {order.payment_rejection_reason && (needsProof || failed) && (
                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs font-semibold text-amber-900 sm:col-span-2">
                      <span className="font-bold">
                        {t("order.reviewerNote")}:{" "}
                      </span>
                      {order.payment_rejection_reason}
                    </div>
                  )}
                </dl>
              </div>
            ) : (
              <p className="mt-2 text-xs font-medium text-stone-500">
                {t("order.noPaymentProofYet")}
              </p>
            )}
          </div>
        )}

        {/* Order Summary */}
        <div className="px-5 py-5 sm:px-6">
          <div className="space-y-2.5 text-sm">
            {(order.items || []).map((item) => (
              <div key={item.id} className="flex justify-between gap-3">
                <span className="min-w-0 text-stone-700">
                  <span className="font-bold tabular-nums text-brand-black">
                    {item.quantity}×
                  </span>{" "}
                  {item.product_name_snapshot}{" "}
                  <span className="text-stone-400">
                    ({localizeVariantSnapshot(item.variant_snapshot)})
                  </span>
                </span>
                <span className="shrink-0 font-bold tabular-nums text-brand-black">
                  ${(Number(item.unit_price || 0) * item.quantity).toFixed(2)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3.5 text-sm font-black text-brand-black">
            <span>{paid ? t("order.totalPaid") : t("order.total")}</span>
            <span className="tabular-nums">
              {formatAmount(Number(order.total_amount || 0), currency)}
            </span>
          </div>

          {!embedded && (
            <Link
              to="/catalog"
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-bold text-brand-black transition hover:border-brand-black hover:bg-stone-50 sm:w-auto"
            >
              {t("order.continueShopping")}
            </Link>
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