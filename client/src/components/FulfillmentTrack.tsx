import React from "react";
import { CheckCircle2, Package, PackageCheck, Truck, XCircle } from "lucide-react";
import type { OrderStatus } from "../types";
import { ORDER_STATUS_COPY, ORDER_TIMELINE } from "../i18n/orderStatus";
import { useLanguage } from "../context/LanguageContext";

type StepIcon = React.ComponentType<{ className?: string }>;

export const FULFILLMENT_STEP_ICONS: Record<OrderStatus, StepIcon> = {
  PENDING_VERIFICATION: Package,
  PROCESSING: Package,
  PACKED: PackageCheck,
  SHIPPED: Truck,
  DELIVERED: CheckCircle2,
  CANCELLED: XCircle,
};

export function getFulfillmentStepIndex(status: string): number {
  return ORDER_TIMELINE.indexOf(status as OrderStatus);
}

export function getFulfillmentStepIcon(status: string): StepIcon | null {
  const index = getFulfillmentStepIndex(status);
  if (index < 0) return null;
  return FULFILLMENT_STEP_ICONS[ORDER_TIMELINE[index]];
}

export interface FulfillmentTrackProps {
  status: string;
  /** full: labeled desktop/mobile track, compact: dense labeled track, minimal: icons only */
  variant?: "full" | "compact" | "minimal";
  labelMode?: "customer" | "admin";
  className?: string;
}

export const FulfillmentTrack: React.FC<FulfillmentTrackProps> = ({
  status,
  variant = "full",
  labelMode = "customer",
  className = "",
}) => {
  const { t } = useLanguage();
  const currentStepIndex = getFulfillmentStepIndex(status);
  const ariaLabel =
    labelMode === "admin"
      ? "Fulfillment progress"
      : t("order.timelineLabel");

  const stepLabel = (step: OrderStatus) =>
    labelMode === "admin"
      ? ORDER_STATUS_COPY[step].adminLabel
      : t(ORDER_STATUS_COPY[step].titleKey);

  if (status === "CANCELLED") {
    if (variant === "minimal") return null;
    const cancelledLabel =
      labelMode === "admin"
        ? "Order cancelled"
        : t("order.status.CANCELLED.title");
    return (
      <div
        className={`flex items-center gap-2 rounded-lg border border-red-200/80 bg-red-50/70 px-3.5 py-2.5 text-xs font-semibold text-red-700 ${className}`}
      >
        <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        {cancelledLabel}
      </div>
    );
  }

  if (variant === "minimal") {
    return (
      <ol
        aria-label={ariaLabel}
        className={`grid w-28 grid-cols-4 ${className}`}
      >
        {ORDER_TIMELINE.map((step, index) => {
          const StepIcon = FULFILLMENT_STEP_ICONS[step];
          const reached = currentStepIndex >= index;
          const isCurrent = currentStepIndex === index;
          return (
            <li
              key={step}
              title={stepLabel(step)}
              aria-current={isCurrent ? "step" : undefined}
              className="relative flex flex-col items-center"
            >
              {index < ORDER_TIMELINE.length - 1 && (
                <span
                  className={`absolute left-1/2 top-[9px] h-0.5 w-full ${
                    currentStepIndex > index
                      ? "bg-brand-black"
                      : "bg-stone-200"
                  }`}
                  aria-hidden="true"
                />
              )}
              <span
                className={`relative z-10 flex h-5 w-5 items-center justify-center rounded-full ${
                  reached
                    ? "bg-brand-black text-white"
                    : "border border-stone-200 bg-white text-stone-400"
                } ${
                  isCurrent
                    ? "ring-2 ring-brand-orange ring-offset-1 ring-offset-white"
                    : ""
                }`}
              >
                <StepIcon className="h-3 w-3" aria-hidden="true" />
              </span>
            </li>
          );
        })}
      </ol>
    );
  }

  const isCompact = variant === "compact";

  return (
    <ol
      aria-label={ariaLabel}
      className={`grid grid-cols-4 ${className}`}
    >
      {ORDER_TIMELINE.map((step, index) => {
        const StepIcon = FULFILLMENT_STEP_ICONS[step];
        const reached = currentStepIndex >= index;
        const isCurrent = currentStepIndex === index;
        return (
          <li
            key={step}
            aria-current={isCurrent ? "step" : undefined}
            className="relative flex min-w-0 flex-col items-center text-center"
          >
            {index < ORDER_TIMELINE.length - 1 && (
              <span
                className={`absolute left-1/2 w-full rounded-full ${
                  isCompact ? "top-[11px] h-0.5" : "top-[14px] h-1"
                } ${
                  currentStepIndex > index
                    ? "bg-brand-black"
                    : "bg-stone-200"
                }`}
                aria-hidden="true"
              />
            )}
            <span
              className={`relative z-10 flex shrink-0 items-center justify-center rounded-full ${
                isCompact ? "h-6 w-6" : "h-8 w-8"
              } ${
                reached
                  ? "bg-brand-black text-white"
                  : "border border-stone-200 bg-white text-stone-400"
              } ${
                isCurrent
                  ? `ring-2 ring-brand-orange ${
                      isCompact ? "ring-offset-1" : "ring-offset-2"
                    } ring-offset-white`
                  : ""
              }`}
            >
              <StepIcon
                className={isCompact ? "h-3 w-3" : "h-4 w-4"}
                aria-hidden="true"
              />
            </span>
            <p
              className={`relative z-10 mt-2 px-0.5 leading-tight ${
                isCompact
                  ? "text-[10px] sm:text-[11px]"
                  : "text-[11px] sm:text-xs"
              } ${
                isCurrent
                  ? "font-extrabold text-brand-black"
                  : reached
                    ? "font-semibold text-stone-600"
                    : "font-medium text-stone-400"
              }`}
            >
              {stepLabel(step)}
            </p>
          </li>
        );
      })}
    </ol>
  );
};
