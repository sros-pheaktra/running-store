import React, { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import {
  Check,
  Copy,
  LogOut,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserCircle2,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { api } from "../services/api";
import { useCartStore } from "../store/cartStore";
import { OrderRecord, UserAddress } from "../types";
import { ORDER_STATUS_COPY } from "../i18n/orderStatus";
import { OrderConfirmation } from "./OrderConfirmation";
import {
  TELEGRAM_USER_FALLBACK,
  getUserDisplayName,
  getUserReceiptEmail,
  getUserSafeAuthEmail,
  getUserTelegramIdentity,
  normalizeRealEmail,
} from "../lib/identity";

type AccountTab = "profile" | "orders" | "addresses";

interface AddressDraft {
  id: string | null;
  label: string;
  recipient_name: string;
  phone: string;
  address: string;
  city: string;
  notes: string;
  is_default: boolean;
}

const readMetadataAddresses = (value: unknown): UserAddress[] => {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry): entry is Record<string, unknown> =>
        Boolean(entry) && typeof entry === "object",
    )
    .map((entry, index) => ({
      id: String(entry.id || `address-${index + 1}`),
      label: String(entry.label || "Home"),
      recipient_name: String(entry.recipient_name || ""),
      phone: String(entry.phone || ""),
      address: String(entry.address || ""),
      city: String(entry.city || ""),
      notes: String(entry.notes || ""),
      is_default: Boolean(entry.is_default),
    }))
    .filter((entry) => Boolean(entry.address.trim()));
};

const createAddressId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `addr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const PAYMENT_STATUS_KEYS = {
  PENDING: "account.payment.PENDING",
  PENDING_VERIFICATION: "account.payment.PENDING_VERIFICATION",
  SUBMITTED_FOR_REVIEW: "account.payment.SUBMITTED_FOR_REVIEW",
  NEEDS_PROOF: "account.payment.NEEDS_PROOF",
  PAID: "account.payment.PAID",
  FAILED: "account.payment.FAILED",
} as const;

export const Account: React.FC = () => {
  const {
    user,
    loading,
    isAdmin,
    isStaff,
    canAccessAdmin,
    signOut,
    updateProfile,
  } = useAuth();
  const { t, language } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const addItem = useCartStore((state) => state.addItem);
  const closeCart = useCartStore((state) => state.closeCart);
  const selectedTranId = searchParams.get("order")?.trim() || null;

  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [reorderFeedback, setReorderFeedback] = useState<{
    orderId: string;
    tone: "error" | "info";
    message: string;
  } | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  const [activeTab, setActiveTab] = useState<AccountTab>("profile");
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const [profileEditing, setProfileEditing] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileEmail, setProfileEmail] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  const [addresses, setAddresses] = useState<UserAddress[]>([]);
  const [addressDraft, setAddressDraft] = useState<AddressDraft | null>(null);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [addressSuccess, setAddressSuccess] = useState<string | null>(null);

  const tRef = useRef(t);
  tRef.current = t;

  const userId = user?.id;

  useEffect(() => {
    if (!user) return;
    setProfileName(String(user.user_metadata?.full_name || "").trim());
    setProfilePhone(String(user.user_metadata?.phone || "").trim());
    setProfileEmail(getUserReceiptEmail(user));
    setAddresses(readMetadataAddresses(user.user_metadata?.addresses));
  }, [
    userId,
    user?.user_metadata?.full_name,
    user?.user_metadata?.phone,
    user?.user_metadata?.receipt_email,
    user?.user_metadata?.receiptEmail,
    user?.user_metadata?.addresses,
  ]);

  useEffect(() => {
    if (selectedTranId) {
      setActiveTab("orders");
    }
  }, [selectedTranId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setLoadingOrders(true);
    setLoadError(null);

    api
      .getMyOrders()
      .then((data) => {
        if (!active) return;
        setOrders(Array.isArray(data) ? data : []);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : tRef.current("account.loadOrdersError");
        setLoadError(message);
      })
      .finally(() => {
        if (active) setLoadingOrders(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const setSelectedOrderParam = (tranId: string | null) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tranId) {
          next.set("order", tranId);
        } else {
          next.delete("order");
        }
        return next;
      },
      { replace: true },
    );
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };

  const handleProfileSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    const trimmedEmail = profileEmail.trim();
    if (trimmedEmail && !normalizeRealEmail(trimmedEmail)) {
      setProfileError(t("account.invalidEmail"));
      return;
    }
    setProfileSaving(true);
    const result = await updateProfile({
      full_name: profileName.trim(),
      phone: profilePhone.trim(),
      receipt_email: trimmedEmail,
    });
    setProfileSaving(false);
    if (result.error) {
      setProfileError(result.error);
      return;
    }
    setProfileEditing(false);
    setProfileSuccess(t("account.profileUpdated"));
  };

  const persistAddresses = async (
    next: UserAddress[],
    successMessage: string,
  ) => {
    setAddressSaving(true);
    setAddressError(null);
    setAddressSuccess(null);
    const result = await updateProfile({ addresses: next });
    setAddressSaving(false);
    if (result.error) {
      setAddressError(result.error);
      return false;
    }
    setAddresses(next);
    setAddressSuccess(successMessage);
    return true;
  };

  const openNewAddress = () => {
    setAddressDraft({
      id: null,
      label: "Home",
      recipient_name: String(user?.user_metadata?.full_name || "").trim(),
      phone: String(user?.user_metadata?.phone || "").trim(),
      address: "",
      city: "",
      notes: "",
      is_default: addresses.length === 0,
    });
    setAddressError(null);
    setAddressSuccess(null);
  };

  const openEditAddress = (address: UserAddress) => {
    setAddressDraft({ ...address, id: address.id });
    setAddressError(null);
    setAddressSuccess(null);
  };

  const handleAddressSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!addressDraft) return;
    if (!addressDraft.address.trim()) {
      setAddressError(t("account.addressRequired"));
      return;
    }

    const saved: UserAddress = {
      id: addressDraft.id || createAddressId(),
      label: addressDraft.label.trim() || "Home",
      recipient_name: addressDraft.recipient_name.trim(),
      phone: addressDraft.phone.trim(),
      address: addressDraft.address.trim(),
      city: addressDraft.city.trim(),
      notes: addressDraft.notes.trim(),
      is_default: addressDraft.is_default,
    };

    let next = addressDraft.id
      ? addresses.map((entry) => (entry.id === addressDraft.id ? saved : entry))
      : [...addresses, saved];

    if (saved.is_default) {
      next = next.map((entry) => ({
        ...entry,
        is_default: entry.id === saved.id,
      }));
    } else if (next.length > 0 && !next.some((entry) => entry.is_default)) {
      next = next.map((entry, index) => ({
        ...entry,
        is_default: index === 0,
      }));
    }

    const ok = await persistAddresses(next, t("account.addressSaved"));
    if (ok) setAddressDraft(null);
  };

  const handleSetDefaultAddress = async (addressId: string) => {
    const next = addresses.map((entry) => ({
      ...entry,
      is_default: entry.id === addressId,
    }));
    await persistAddresses(next, t("account.addressSaved"));
  };

  const handleDeleteAddress = async (addressId: string) => {
    const confirmed =
      typeof window === "undefined" ||
      window.confirm(t("account.confirmDeleteAddress"));
    if (!confirmed) return;

    let next = addresses.filter((entry) => entry.id !== addressId);
    if (next.length > 0 && !next.some((entry) => entry.is_default)) {
      next = next.map((entry, index) => ({
        ...entry,
        is_default: index === 0,
      }));
    }
    await persistAddresses(next, t("account.addressDeleted"));
  };

  const writeClipboard = async (value: string) => {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(value);
        return;
      } catch {
        // Fall back to a temporary textarea below.
      }
    }
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } finally {
      document.body.removeChild(textarea);
    }
    if (!copied) throw new Error("copy-failed");
  };

  const handleCopyDelivery = async (order: OrderRecord) => {
    const value = [
      order.customer_name,
      order.customer_phone,
      order.shipping_address,
      order.map_url ? `Map: ${order.map_url}` : "",
    ]
      .map((line) => String(line || "").trim())
      .filter(Boolean)
      .join("\n");
    if (!value) return;
    try {
      await writeClipboard(value);
      setCopiedOrderId(order.id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedOrderId((current) => (current === order.id ? null : current));
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setReorderFeedback({
        orderId: order.id,
        tone: "error",
        message: t("account.copyFailed"),
      });
    }
  };

  const handleReorder = (order: OrderRecord) => {
    let added = 0;
    for (const item of order.items || []) {
      const info = item.reorder;
      if (!info || !info.product_active || info.stock_quantity <= 0) continue;
      const quantity = Math.min(
        Math.max(1, Number(item.quantity) || 1),
        info.stock_quantity,
      );
      addItem({
        variantId: info.variant_id,
        productId: info.product_id,
        name: language === "km" && info.name_km ? info.name_km : info.name,
        sku: info.sku,
        size: info.size,
        color: info.color,
        price: info.price,
        maxStock: info.stock_quantity,
        image: info.image,
        quantity,
      });
      added += 1;
    }

    if (added === 0) {
      setReorderFeedback({
        orderId: order.id,
        tone: "error",
        message: t("account.reorderUnavailable"),
      });
      return;
    }

    setReorderFeedback(null);
    closeCart();
    navigate("/cart");
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-center text-sm text-stone-500">
        {t("order.checking")}
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login?redirect=%2Faccount" replace />;
  }

  const displayName = getUserDisplayName(user);
  const displayPhone = String(user.user_metadata?.phone || "").trim();
  const telegramIdentity = getUserTelegramIdentity(user);
  const telegramIdentityLabel =
    telegramIdentity === TELEGRAM_USER_FALLBACK
      ? t("account.telegramUser")
      : telegramIdentity;
  const savedReceiptEmail = getUserReceiptEmail(user);
  const safeAuthEmail = getUserSafeAuthEmail(user);

  const formatDate = (value: string) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString(language === "km" ? "km-KH" : "en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const paymentBadgeClass = (status: string) => {
    if (status === "PAID") return "bg-emerald-100 text-emerald-800";
    if (status === "SUBMITTED_FOR_REVIEW") return "bg-sky-100 text-sky-800";
    if (status === "NEEDS_PROOF") return "bg-orange-100 text-orange-800";
    if (status === "FAILED") return "bg-red-100 text-red-700";
    return "bg-amber-100 text-amber-800";
  };

  const navItems: {
    id: AccountTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    {
      id: "profile",
      label: t("account.title"),
      icon: <UserCircle2 className="h-4 w-4 shrink-0" />,
    },
    {
      id: "orders",
      label: t("account.orderHistory"),
      icon: <Package className="h-4 w-4 shrink-0" />,
      badge: !loadingOrders && orders.length > 0 ? orders.length : undefined,
    },
    {
      id: "addresses",
      label: t("account.addresses"),
      icon: <MapPin className="h-4 w-4 shrink-0" />,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-brand-black">
            {t("account.title")}
          </h1>
          <p className="mt-1 text-sm text-stone-600">{t("account.subtitle")}</p>
        </div>
        {canAccessAdmin && (
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
          >
            <ShieldCheck className="h-4 w-4" />
            {t("nav.admin")}
          </Link>
        )}
      </div>

      {/* Main Layout: Sidebar + Content */}
      <div className="mt-6 flex flex-col gap-6 lg:mt-8 lg:flex-row lg:gap-8">
        {/* Sidebar (desktop) / Scrollable Tabs (mobile) */}
        <aside className="lg:w-64 lg:shrink-0">
          <div className="lg:sticky lg:top-28">
            <nav
              aria-label="Account sections"
              className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0"
            >
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      if (item.id !== "orders" && selectedTranId) {
                        setSelectedOrderParam(null);
                      }
                    }}
                    aria-current={active ? "page" : undefined}
                    className={`inline-flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-left text-sm font-bold transition lg:w-full ${
                      active
                        ? "bg-brand-black text-brand-volt"
                        : "text-stone-600 hover:bg-stone-100 hover:text-brand-black"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 whitespace-nowrap">
                      {item.icon}
                      {item.label}
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold leading-none ${
                          active
                            ? "bg-brand-volt text-brand-black"
                            : "bg-stone-200 text-stone-700"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              <div className="hidden border-t border-stone-200 pt-2 lg:mt-3 lg:block">
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="inline-flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  {t("account.signOut")}
                </button>
              </div>
            </nav>
          </div>
        </aside>

        {/* Active Tab Content */}
        <section className="min-w-0 flex-1">
          {/* ORDERS TAB */}
          {activeTab === "orders" && (
            <div>
              {selectedTranId ? (
                <OrderConfirmation
                  tranId={selectedTranId}
                  embedded
                  onBack={() => setSelectedOrderParam(null)}
                />
              ) : (
                <>
                  <h2 className="text-lg font-black text-brand-black">
                    {t("account.orderHistory")}
                  </h2>

                  {loadingOrders ? (
                    <div className="mt-4 space-y-3" aria-busy="true">
                      <div className="h-24 animate-pulse rounded-2xl border border-stone-200 bg-stone-100" />
                      <div className="h-24 animate-pulse rounded-2xl border border-stone-200 bg-stone-100" />
                    </div>
                  ) : loadError ? (
                    <div className="mt-4 rounded-xl bg-red-50 p-4 text-xs font-semibold text-red-700">
                      {loadError}
                    </div>
                  ) : orders.length === 0 ? (
                    <div className="mt-4 rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
                      <Package className="mx-auto h-7 w-7 text-stone-400" />
                      <h3 className="mt-2.5 text-sm font-extrabold text-brand-black">
                        {t("account.noOrders")}
                      </h3>
                      <p className="mx-auto mt-1 max-w-xs text-xs text-stone-500">
                        {t("account.noOrdersBody")}
                      </p>
                      <Link
                        to="/catalog"
                        className="mt-4 inline-block rounded-xl bg-brand-black px-4 py-2 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
                      >
                        {t("cart.explore")}
                      </Link>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {orders.map((order) => {
                        const statusCopy =
                          ORDER_STATUS_COPY[order.order_status] ||
                          ORDER_STATUS_COPY.PENDING_VERIFICATION;
                        const paymentKey =
                          PAYMENT_STATUS_KEYS[
                            order.payment_status as keyof typeof PAYMENT_STATUS_KEYS
                          ];
                        const paymentLabel = paymentKey
                          ? t(paymentKey)
                          : order.payment_status;
                        const canReorder = (order.items || []).some(
                          (item) =>
                            Boolean(item.reorder) &&
                            Boolean(item.reorder?.product_active) &&
                            Number(item.reorder?.stock_quantity || 0) > 0,
                        );
                        const orderFeedback =
                          reorderFeedback?.orderId === order.id
                            ? reorderFeedback
                            : null;

                        return (
                          <div
                            key={order.id}
                            className="overflow-hidden rounded-2xl border border-stone-200 bg-white divide-y divide-stone-100"
                          >
                            {/* Top: Date + Badges */}
                            <div className="flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                              <div className="flex items-baseline justify-between gap-2 sm:block">
                                <span className="text-xs font-bold text-stone-500">
                                  {formatDate(order.created_at)}
                                </span>
                                <span className="text-sm font-black text-brand-black sm:hidden">
                                  ${Number(order.total_amount || 0).toFixed(2)}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${paymentBadgeClass(
                                    order.payment_status,
                                  )}`}
                                >
                                  {paymentLabel}
                                </span>
                                <span className="rounded-full bg-stone-900 px-2.5 py-0.5 text-[10px] font-extrabold text-brand-volt">
                                  {t(statusCopy.titleKey)}
                                </span>
                              </div>
                            </div>

                            {/* Items: Allow 2-line wrap on mobile, keep price pinned right */}
                            <div className="space-y-2 px-3.5 py-3 sm:px-4">
                              {(order.items || []).map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-start justify-between gap-3 text-xs"
                                >
                                  <span className="min-w-0 leading-snug text-stone-700">
                                    <span className="font-bold text-stone-900">
                                      {item.quantity}×
                                    </span>{" "}
                                    {item.product_name_snapshot}
                                    {item.variant_snapshot && (
                                      <span className="text-stone-400">
                                        {" "}
                                        ({item.variant_snapshot})
                                      </span>
                                    )}
                                  </span>
                                  <span className="shrink-0 font-bold text-stone-900">
                                    $
                                    {(
                                      Number(item.unit_price || 0) *
                                      item.quantity
                                    ).toFixed(2)}
                                  </span>
                                </div>
                              ))}

                              <div className="hidden items-center justify-between border-t border-stone-100 pt-2 text-xs font-black text-brand-black sm:flex">
                                <span>{t("account.total")}</span>
                                <span>
                                  ${Number(order.total_amount || 0).toFixed(2)}
                                </span>
                              </div>
                            </div>

                            {/* Actions: 2-column grid on phone, compact row on desktop */}
                            <div className="grid grid-cols-2 gap-2 bg-stone-50/70 px-3.5 py-2.5 sm:flex sm:justify-end sm:px-4">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab("orders");
                                  setSelectedOrderParam(order.tran_id);
                                }}
                                className="inline-flex items-center justify-center rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-50 sm:rounded-lg sm:py-1.5"
                              >
                                {t("account.viewOrder")}
                              </button>

                              <button
                                type="button"
                                onClick={() => handleReorder(order)}
                                disabled={!canReorder}
                                title={
                                  canReorder
                                    ? undefined
                                    : t("account.reorderUnavailable")
                                }
                                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-brand-black px-3 py-2 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500 sm:rounded-lg sm:py-1.5"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                {t("account.reorder")}
                              </button>
                            </div>

                            {orderFeedback && (
                              <p
                                role={
                                  orderFeedback.tone === "error"
                                    ? "alert"
                                    : "status"
                                }
                                className={`px-4 py-2 text-xs font-semibold ${
                                  orderFeedback.tone === "error"
                                    ? "bg-red-50 text-red-700"
                                    : "bg-stone-100 text-stone-700"
                                }`}
                              >
                                {orderFeedback.message}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* PROFILE TAB */}
          {activeTab === "profile" && (
            <div className="rounded-2xl border border-stone-200 bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 flex-wrap items-center gap-4">
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-stone-900 text-brand-volt">
                    <UserCircle2 className="h-7 w-7" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold uppercase tracking-wider text-stone-400">
                      {t("account.signedInAs")}
                    </div>
                    <div className="truncate text-lg font-black text-brand-black">
                      {displayName}
                    </div>
                    <span
                      className={`mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                        canAccessAdmin
                          ? "bg-brand-black text-brand-volt"
                          : "bg-stone-100 text-stone-700"
                      }`}
                    >
                      {canAccessAdmin && <ShieldCheck className="h-3 w-3" />}
                      {isAdmin
                        ? t("account.adminRole")
                        : isStaff
                          ? t("account.staffRole")
                          : t("account.customerRole")}
                    </span>
                  </div>
                </div>
                {!profileEditing && (
                  <button
                    type="button"
                    onClick={() => {
                      setProfileName(
                        String(user.user_metadata?.full_name || "").trim(),
                      );
                      setProfilePhone(
                        String(user.user_metadata?.phone || "").trim(),
                      );
                      setProfileEmail(getUserReceiptEmail(user));
                      setProfileError(null);
                      setProfileSuccess(null);
                      setProfileEditing(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-3.5 py-2 text-xs font-bold text-stone-700 transition hover:border-brand-black hover:bg-stone-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {t("account.editProfile")}
                  </button>
                )}
              </div>

              {profileSuccess && (
                <div
                  role="status"
                  className="mt-5 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-700"
                >
                  <Check className="h-4 w-4 shrink-0" />
                  {profileSuccess}
                </div>
              )}

              {profileEditing ? (
                <form
                  onSubmit={handleProfileSave}
                  className="mt-6 space-y-4 border-t border-stone-100 pt-5"
                >
                  {profileError && (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700"
                    >
                      {profileError}
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor="profile-full-name"
                      className="block text-xs font-bold text-stone-700"
                    >
                      {t("account.fullName")}
                    </label>
                    <input
                      id="profile-full-name"
                      type="text"
                      autoComplete="name"
                      value={profileName}
                      onChange={(event) => setProfileName(event.target.value)}
                      placeholder={t("account.fullNamePlaceholder")}
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="profile-phone"
                      className="block text-xs font-bold text-stone-700"
                    >
                      {t("account.phone")}
                    </label>
                    <input
                      id="profile-phone"
                      type="tel"
                      autoComplete="tel"
                      value={profilePhone}
                      onChange={(event) => setProfilePhone(event.target.value)}
                      placeholder={t("account.phonePlaceholder")}
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
                    />
                  </div>
                  {telegramIdentityLabel && (
                    <div>
                      <label className="block text-xs font-bold text-stone-700">
                        {t("account.telegram")}
                      </label>
                      <div className="mt-1 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-500">
                        {telegramIdentityLabel}
                      </div>
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor="profile-receipt-email"
                      className="block text-xs font-bold text-stone-700"
                    >
                      {t("account.receiptEmail")}
                    </label>
                    <input
                      id="profile-receipt-email"
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      value={profileEmail}
                      onChange={(event) => setProfileEmail(event.target.value)}
                      placeholder={t("account.receiptEmailPlaceholder")}
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-stone-400">
                      {t("account.receiptEmailHint")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {profileSaving
                        ? t("account.saving")
                        : t("account.saveChanges")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileEditing(false);
                        setProfileError(null);
                        setProfileName(
                          String(user.user_metadata?.full_name || "").trim(),
                        );
                        setProfilePhone(
                          String(user.user_metadata?.phone || "").trim(),
                        );
                        setProfileEmail(getUserReceiptEmail(user));
                      }}
                      disabled={profileSaving}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-4 py-2.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-60"
                    >
                      <X className="h-3.5 w-3.5" />
                      {t("account.cancel")}
                    </button>
                  </div>
                </form>
              ) : (
                <dl className="mt-6 divide-y divide-stone-100 border-t border-stone-100 text-sm">
                  <div className="flex flex-wrap justify-between gap-2 py-3.5">
                    <dt className="font-semibold text-stone-500">
                      {t("account.fullName")}
                    </dt>
                    <dd className="font-bold text-brand-black">
                      {displayName || t("account.phoneMissing")}
                    </dd>
                  </div>
                  {telegramIdentityLabel ? (
                    <div className="flex flex-wrap justify-between gap-2 py-3.5">
                      <dt className="font-semibold text-stone-500">
                        {t("account.telegram")}
                      </dt>
                      <dd className="font-bold text-brand-black">
                        {telegramIdentityLabel}
                      </dd>
                    </div>
                  ) : (
                    safeAuthEmail && (
                      <div className="flex flex-wrap justify-between gap-2 py-3.5">
                        <dt className="font-semibold text-stone-500">
                          {t("account.email")}
                        </dt>
                        <dd className="font-bold text-brand-black">
                          {safeAuthEmail}
                        </dd>
                      </div>
                    )
                  )}
                  <div className="flex flex-wrap justify-between gap-2 py-3.5">
                    <dt className="font-semibold text-stone-500">
                      {t("account.receiptEmail")}
                    </dt>
                    <dd className="font-bold text-brand-black">
                      {savedReceiptEmail || t("account.phoneMissing")}
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 py-3.5">
                    <dt className="inline-flex items-center gap-1.5 font-semibold text-stone-500">
                      <Phone className="h-3.5 w-3.5 text-stone-400" />
                      {t("account.phone")}
                    </dt>
                    <dd className="font-bold text-brand-black">
                      {displayPhone || t("account.phoneMissing")}
                    </dd>
                  </div>
                </dl>
              )}

              <div className="mt-6 border-t border-stone-100 pt-5 lg:hidden">
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" />
                  {t("account.signOut")}
                </button>
              </div>
            </div>
          )}

          {/* ADDRESSES TAB */}
          {activeTab === "addresses" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black text-brand-black">
                    {t("account.addresses")}
                  </h2>
                  <p className="mt-1 max-w-xl text-xs leading-relaxed text-stone-500">
                    {t("account.noAddressesBody")}
                  </p>
                </div>
                {!addressDraft && (
                  <button
                    type="button"
                    onClick={openNewAddress}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t("account.addAddress")}
                  </button>
                )}
              </div>

              {addressSuccess && !addressDraft && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-semibold text-emerald-700"
                >
                  <Check className="h-4 w-4 shrink-0" />
                  {addressSuccess}
                </div>
              )}
              {addressError && !addressDraft && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700"
                >
                  {addressError}
                </div>
              )}

              {addressDraft && (
                <form
                  onSubmit={handleAddressSubmit}
                  className="rounded-2xl border border-stone-200 bg-white p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-brand-black">
                      {addressDraft.id
                        ? t("account.editAddress")
                        : t("account.newAddress")}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setAddressDraft(null);
                        setAddressError(null);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-stone-500 hover:text-brand-black"
                    >
                      <X className="h-3.5 w-3.5" />
                      {t("account.cancel")}
                    </button>
                  </div>

                  {addressError && (
                    <div
                      role="alert"
                      className="mt-4 rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700"
                    >
                      {addressError}
                    </div>
                  )}

                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="address-label"
                        className="block text-xs font-bold text-stone-700"
                      >
                        {t("account.addressLabel")}
                      </label>
                      <input
                        id="address-label"
                        type="text"
                        value={addressDraft.label}
                        onChange={(event) =>
                          setAddressDraft((prev) =>
                            prev
                              ? { ...prev, label: event.target.value }
                              : prev,
                          )
                        }
                        placeholder={t("account.addressLabelPlaceholder")}
                        className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="address-recipient"
                        className="block text-xs font-bold text-stone-700"
                      >
                        {t("account.recipientName")}
                      </label>
                      <input
                        id="address-recipient"
                        type="text"
                        autoComplete="name"
                        value={addressDraft.recipient_name}
                        onChange={(event) =>
                          setAddressDraft((prev) =>
                            prev
                              ? { ...prev, recipient_name: event.target.value }
                              : prev,
                          )
                        }
                        placeholder={t("account.fullNamePlaceholder")}
                        className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="address-phone"
                        className="block text-xs font-bold text-stone-700"
                      >
                        {t("account.phone")}
                      </label>
                      <input
                        id="address-phone"
                        type="tel"
                        autoComplete="tel"
                        value={addressDraft.phone}
                        onChange={(event) =>
                          setAddressDraft((prev) =>
                            prev
                              ? { ...prev, phone: event.target.value }
                              : prev,
                          )
                        }
                        placeholder={t("account.phonePlaceholder")}
                        className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="address-city"
                        className="block text-xs font-bold text-stone-700"
                      >
                        {t("account.city")}
                      </label>
                      <input
                        id="address-city"
                        type="text"
                        value={addressDraft.city}
                        onChange={(event) =>
                          setAddressDraft((prev) =>
                            prev ? { ...prev, city: event.target.value } : prev,
                          )
                        }
                        placeholder={t("account.cityPlaceholder")}
                        className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="address-line"
                        className="block text-xs font-bold text-stone-700"
                      >
                        {t("account.addressLine")} *
                      </label>
                      <textarea
                        id="address-line"
                        required
                        rows={3}
                        autoComplete="street-address"
                        value={addressDraft.address}
                        onChange={(event) =>
                          setAddressDraft((prev) =>
                            prev
                              ? { ...prev, address: event.target.value }
                              : prev,
                          )
                        }
                        placeholder={t("account.addressLinePlaceholder")}
                        className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="address-notes"
                        className="block text-xs font-bold text-stone-700"
                      >
                        {t("account.addressNotes")}
                      </label>
                      <input
                        id="address-notes"
                        type="text"
                        value={addressDraft.notes}
                        onChange={(event) =>
                          setAddressDraft((prev) =>
                            prev
                              ? { ...prev, notes: event.target.value }
                              : prev,
                          )
                        }
                        placeholder={t("account.addressNotesPlaceholder")}
                        className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-brand-black focus:outline-none"
                      />
                    </div>
                  </div>

                  <label className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-stone-700">
                    <input
                      type="checkbox"
                      checked={addressDraft.is_default}
                      onChange={(event) =>
                        setAddressDraft((prev) =>
                          prev
                            ? { ...prev, is_default: event.target.checked }
                            : prev,
                        )
                      }
                      className="h-4 w-4 rounded border-stone-300"
                    />
                    {t("account.defaultAddress")}
                  </label>

                  <div className="mt-5 flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={addressSaving}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {addressSaving
                        ? t("account.saving")
                        : t("account.saveChanges")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddressDraft(null);
                        setAddressError(null);
                      }}
                      disabled={addressSaving}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-4 py-2.5 text-xs font-bold text-stone-700 transition hover:bg-stone-50 disabled:opacity-60"
                    >
                      <X className="h-3.5 w-3.5" />
                      {t("account.cancel")}
                    </button>
                  </div>
                </form>
              )}

              {addresses.length === 0 && !addressDraft ? (
                <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center">
                  <MapPin className="mx-auto h-8 w-8 text-stone-400" />
                  <h2 className="mt-3 text-sm font-extrabold text-brand-black">
                    {t("account.noAddresses")}
                  </h2>
                  <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-stone-500">
                    {t("account.noAddressesBody")}
                  </p>
                  <button
                    type="button"
                    onClick={openNewAddress}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-black px-4 py-2.5 text-xs font-extrabold text-brand-volt transition hover:bg-brand-slate"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t("account.addAddress")}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {addresses.map((address) => (
                    <article
                      key={address.id}
                      className="rounded-2xl border border-stone-200 bg-white p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-black text-brand-black">
                              {address.label || "Home"}
                            </span>
                            {address.is_default && (
                              <span className="rounded-full bg-brand-black px-2.5 py-0.5 text-[10px] font-extrabold text-brand-volt">
                                {t("account.defaultBadge")}
                              </span>
                            )}
                          </div>
                          {(address.recipient_name || address.phone) && (
                            <div className="mt-1.5 text-xs font-semibold text-stone-600">
                              {[address.recipient_name, address.phone]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          )}
                          <p className="mt-2 whitespace-pre-line text-sm font-semibold text-stone-800">
                            {address.address}
                          </p>
                          {address.city && (
                            <p className="mt-1 text-xs text-stone-500">
                              {address.city}
                            </p>
                          )}
                          {address.notes && (
                            <p className="mt-1 text-xs text-stone-500">
                              {address.notes}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {!address.is_default && (
                            <button
                              type="button"
                              onClick={() =>
                                handleSetDefaultAddress(address.id)
                              }
                              disabled={addressSaving}
                              className="rounded-lg border border-stone-300 px-2.5 py-1.5 text-[11px] font-bold text-stone-700 transition hover:border-brand-black disabled:opacity-60"
                            >
                              {t("account.setDefault")}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditAddress(address)}
                            disabled={addressSaving}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1.5 text-[11px] font-bold text-stone-700 transition hover:border-brand-black disabled:opacity-60"
                          >
                            <Pencil className="h-3 w-3" />
                            {t("account.edit")}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteAddress(address.id)}
                            disabled={addressSaving}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-60"
                          >
                            <Trash2 className="h-3 w-3" />
                            {t("account.delete")}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
