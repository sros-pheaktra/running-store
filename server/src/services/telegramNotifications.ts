import { supabaseAdmin } from '../config/supabase';
import {
  buildOrderStartappPayload,
  encodeTelegramRoutePayload,
  resolveTelegramMiniAppUrl,
} from './telegramLinks';
import { getStoreSettings } from './storeSettings';

export type OrderNotificationStage = 'PENDING' | 'PAID' | 'SHIPPED' | 'DELIVERED';

const TELEGRAM_API_BASE = 'https://api.telegram.org';
const REQUEST_TIMEOUT_MS = 8000;
const SUPPORT_TELEGRAM_URL = 'https://t.me/glitstoresupport';

interface TelegramInlineKeyboardButton {
  text: string;
  url: string;
}

interface TelegramInlineKeyboardMarkup {
  inline_keyboard: TelegramInlineKeyboardButton[][];
}

interface OrderNotificationContext {
  id: string | null;
  tranId: string;
  userId: string | null;
  totalAmount: number;
  currency: string;
  itemCount: number;
  courierName: string;
  trackingNumber: string;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlAttribute(value: unknown): string {
  return escapeHtml(value)
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isPublicTelegramButtonUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getClientOrigin(): string {
  const configured = (process.env.CLIENT_URL || 'https://glit.store')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  // Prefer the first public origin (CLIENT_URL can list localhost first for CORS).
  return (
    configured.find((origin) => isPublicTelegramButtonUrl(origin)) ||
    configured[0] ||
    'https://glit.store'
  );
}

function sanitizeReplyMarkup(
  markup?: TelegramInlineKeyboardMarkup
): TelegramInlineKeyboardMarkup | undefined {
  if (!markup) return undefined;
  const rows = markup.inline_keyboard
    .map((row) => row.filter((button) => isPublicTelegramButtonUrl(button.url)))
    .filter((row) => row.length > 0);
  return rows.length > 0 ? { inline_keyboard: rows } : undefined;
}

function extractTelegramId(user: any): string | null {
  const metadata = user?.user_metadata || {};
  const raw = metadata.telegram_id ?? metadata.telegramId;
  if (raw !== undefined && raw !== null) {
    const digits = String(raw).trim();
    if (/^\d+$/.test(digits)) return digits;
  }

  const email = String(user?.email || '')
    .trim()
    .toLowerCase();
  const match =
    /^(\d+)@glit\.store$/.exec(email) || /^tg(\d+)@telegram\.local$/.exec(email);
  return match ? match[1] : null;
}

function formatMoney(amount: number, currency: string): string {
  const value = Number.isFinite(amount) ? amount : 0;
  const code = (currency || 'USD').toUpperCase();
  if (code === 'USD') return `$${value.toFixed(2)}`;
  return `${value.toFixed(2)} ${code}`;
}

function orderButtonRow(
  label: string,
  orderUrl: string | null
): TelegramInlineKeyboardButton[][] | undefined {
  return orderUrl ? [[{ text: label, url: orderUrl }]] : undefined;
}

function buildOrderMessage(
  stage: OrderNotificationStage,
  context: OrderNotificationContext,
  orderUrl: string | null
): { text: string; replyMarkup?: TelegramInlineKeyboardMarkup } {
  if (stage === 'PENDING') {
    const currency = context.currency.toUpperCase();
    const total = `<b>${formatMoney(context.totalAmount, currency)}</b>`;
    const itemLabel = `${context.itemCount} ${context.itemCount === 1 ? 'item' : 'items'}`;
    const buttons = orderButtonRow('💳 Pay & Upload Proof', orderUrl);

    return {
      text: [
        '⏳ <b>Payment Instructions — Action Required</b>',
        '',
        `Order: <code>${escapeHtml(context.tranId)}</code>`,
        `Total: ${total}`,
        `Items: ${itemLabel}`,
        '',
        'Your items are reserved for <b>15 minutes</b>. Scan the Bakong KHQR and upload your payment proof before the timer expires.',
      ].join('\n'),
      ...(buttons ? { replyMarkup: { inline_keyboard: buttons } } : {}),
    };
  }

  if (stage === 'PAID') {
    const buttons = orderButtonRow('📦 View Order', orderUrl);

    return {
      text: [
        '✅ <b>Payment Verified</b>',
        '',
        `Amount Paid: <b>${formatMoney(context.totalAmount, context.currency)}</b>`,
        '',
        "We've confirmed your payment and our team is preparing your Glit gear for dispatch. We'll ping you as soon as it's on the way.",
      ].join('\n'),
      ...(buttons ? { replyMarkup: { inline_keyboard: buttons } } : {}),
    };
  }

  if (stage === 'SHIPPED') {
    const courier = escapeHtml(context.courierName || 'Glit Delivery');
    const tracking = escapeHtml(context.trackingNumber || 'Not available');
    const row: TelegramInlineKeyboardButton[] = [];
    if (orderUrl) row.push({ text: '🔎 Track Order', url: orderUrl });
    row.push({ text: '💬 Need Help?', url: SUPPORT_TELEGRAM_URL });

    return {
      text: [
        '🚚 <b>Your Glit Gear is On the Way</b>',
        '',
        `Courier: <b>${courier}</b>`,
        `Tracking: <code>${tracking}</code>`,
        '',
        "Your package has been handed to our delivery partner. Please keep your phone nearby for the rider's call.",
      ].join('\n'),
      replyMarkup: {
        inline_keyboard: [row],
      },
    };
  }

  const buttons = orderButtonRow('📦 View Order', orderUrl);

  return {
    text: [
      '📦 <b>Order Delivered</b>',
      '',
      'Your Glit order has been delivered. Enjoy your run!',
    ].join('\n'),
    ...(buttons ? { replyMarkup: { inline_keyboard: buttons } } : {}),
  };
}

async function loadOrderContext(input: {
  orderId?: string | null;
  tranId?: string | null;
  userId?: string | null;
}): Promise<OrderNotificationContext | null> {
  const requestedTranId = (input.tranId || '').trim();
  const requestedOrderId = (input.orderId || '').trim();

  const baseSelects = [
    'id, tran_id, user_id, total_amount, currency',
    'id, tran_id, user_id, total_amount',
  ];

  let order: any = null;
  let lastError: any = null;

  for (const select of baseSelects) {
    let query = supabaseAdmin.from('orders').select(select);
    if (requestedOrderId) {
      query = query.eq('id', requestedOrderId);
    } else if (requestedTranId) {
      query = query.eq('tran_id', requestedTranId);
    } else {
      return null;
    }
    const { data, error } = await query.maybeSingle();
    if (!error) {
      order = data;
      lastError = null;
      break;
    }
    lastError = error;
  }

  if (lastError && !order) {
    throw new Error(lastError.message || 'Failed to load order for notification');
  }
  if (!order) return null;

  const tranId = requestedTranId || String(order.tran_id || '').trim();
  const userId = input.userId || (order.user_id ? String(order.user_id) : null);
  if (!tranId || !userId) return null;

  let itemCount = 0;
  if (order.id) {
    const { data: items, error: itemsError } = await supabaseAdmin
      .from('order_items')
      .select('quantity')
      .eq('order_id', order.id);
    if (itemsError) {
      console.warn(
        `Could not load order items for notification ${tranId}: ${itemsError.message}`
      );
    } else {
      itemCount = (items || []).reduce(
        (sum: number, item: any) => sum + Number(item?.quantity || 0),
        0
      );
    }
  }

  let courierName = '';
  let trackingNumber = '';
  if (order.id) {
    const { data: shipping, error: shippingError } = await supabaseAdmin
      .from('orders')
      .select('courier_name, tracking_number')
      .eq('id', order.id)
      .maybeSingle();
    if (!shippingError && shipping) {
      courierName = String((shipping as any).courier_name || '').trim();
      trackingNumber = String((shipping as any).tracking_number || '').trim();
    }
  }

  return {
    id: order.id ? String(order.id) : null,
    tranId,
    userId,
    totalAmount: Number(order.total_amount || 0),
    currency: String(order.currency || 'USD').toUpperCase(),
    itemCount,
    courierName,
    trackingNumber,
  };
}

async function sendTelegramMessage(
  chatId: string,
  text: string,
  replyMarkup?: TelegramInlineKeyboardMarkup
): Promise<{ ok: boolean; error?: string }> {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token) return { ok: false, error: 'Telegram bot token is not configured' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${TELEGRAM_API_BASE}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
      signal: controller.signal,
    });
    const payload: any = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.description || `Telegram API responded with ${response.status}`,
      };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Telegram request failed' };
  } finally {
    clearTimeout(timer);
  }
}

export async function notifyOrderStatus(input: {
  orderId?: string | null;
  tranId?: string | null;
  userId?: string | null;
  stage: OrderNotificationStage;
}): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  try {
    const settings = await getStoreSettings();
    const stageEnabled =
      (input.stage === 'PENDING' && settings.notify_buyer_pending) ||
      (input.stage === 'PAID' && settings.notify_buyer_paid) ||
      (input.stage === 'SHIPPED' && settings.notify_buyer_shipped) ||
      (input.stage === 'DELIVERED' && settings.notify_buyer_delivered);
    if (!stageEnabled) {
      return { ok: false, skipped: true };
    }

    const context = await loadOrderContext(input);
    if (!context || !context.userId) {
      return { ok: false, skipped: true, error: 'Order is not linked to a customer account' };
    }

    const { data: authUser, error: userError } =
      await supabaseAdmin.auth.admin.getUserById(context.userId);
    if (userError || !authUser?.user) {
      return { ok: false, skipped: true, error: 'Customer account not found' };
    }

    const telegramId = extractTelegramId(authUser.user);
    if (!telegramId) {
      // Web-only customers have no Telegram chat to notify.
      return { ok: false, skipped: true };
    }

    const orderPayload = buildOrderStartappPayload(context.tranId);
    const orderUrl = orderPayload
      ? await resolveTelegramMiniAppUrl(orderPayload)
      : null;
    if (!orderUrl) {
      console.warn(
        `Telegram Mini App link unavailable for order ${context.tranId} (${input.stage}); sending notification without website fallback.`
      );
    }

    const { text, replyMarkup } = buildOrderMessage(input.stage, context, orderUrl);
    const safeReplyMarkup = sanitizeReplyMarkup(replyMarkup);

    const result = await sendTelegramMessage(telegramId, text, safeReplyMarkup);

    if (!result.ok) {
      console.warn(
        `Telegram order notification (${input.stage}) failed for ${context.tranId}: ${result.error}`
      );
    }
    return result;
  } catch (err: any) {
    const message = err?.message || 'Telegram order notification failed';
    console.warn('Telegram order notification error:', message);
    return { ok: false, error: message };
  }
}

/** Fire-and-forget wrapper so notification failures never block order updates. */
export function queueOrderStatusNotification(input: {
  orderId?: string | null;
  tranId?: string | null;
  userId?: string | null;
  stage: OrderNotificationStage;
}): void {
  void notifyOrderStatus(input);
}

async function resolveAdminChatIds(): Promise<string[]> {
  const settings = await getStoreSettings();
  const configured = [
    settings.telegram_admin_chat_id || '',
    process.env.TELEGRAM_ADMIN_CHAT_ID || '',
    process.env.TELEGRAM_OPS_CHAT_ID || '',
  ]
    .join(',')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => /^-?\d+$/.test(id));

  if (configured.length > 0) {
    return Array.from(new Set(configured));
  }

  // Fallback: notify admin accounts that have linked their Telegram ID
  try {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 200,
    });
    if (error || !data?.users) return [];
    const ids = new Set<string>();
    for (const user of data.users) {
      const role = String(user.app_metadata?.role || '').toLowerCase();
      if (role !== 'admin') continue;
      const tgId = extractTelegramId(user);
      if (tgId) ids.add(tgId);
    }
    return Array.from(ids);
  } catch {
    return [];
  }
}

async function sendTelegramPhoto(
  chatId: string,
  photoUrl: string,
  caption: string,
  replyMarkup?: TelegramInlineKeyboardMarkup
): Promise<{ ok: boolean; error?: string }> {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token) return { ok: false, error: 'Telegram bot token is not configured' };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${TELEGRAM_API_BASE}/bot${token}/sendPhoto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        photo: photoUrl,
        caption: caption.slice(0, 1024),
        parse_mode: 'HTML',
        ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      }),
      signal: controller.signal,
    });
    const payload: any = await response.json().catch(() => null);
    if (!response.ok || !payload?.ok) {
      return {
        ok: false,
        error: payload?.description || `Telegram API responded with ${response.status}`,
      };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Telegram sendPhoto failed' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends an ops/admin Telegram alert ONLY after the customer submits payment proof
 * (proof_submitted / SUBMITTED_FOR_REVIEW), including order ID, amount, and proof image.
 */
export async function notifyAdminPaymentProofSubmitted(input: {
  orderId?: string | null;
  tranId: string;
  totalAmount: number;
  currency?: string;
  customerName?: string | null;
  customerPhone?: string | null;
  paymentReference?: string | null;
  paymentProofUrl?: string | null;
  payerName?: string | null;
  bankName?: string | null;
}): Promise<{ ok: boolean; sentCount: number }> {
  try {
    const settings = await getStoreSettings();
    if (!settings.notify_admin_proof_submitted) {
      return { ok: false, sentCount: 0 };
    }

    const chatIds = await resolveAdminChatIds();
    if (chatIds.length === 0) return { ok: false, sentCount: 0 };

    const currency = (input.currency || 'USD').toUpperCase();
    const orderRef = (input.orderId || input.tranId || '').trim();
    const clientOrigin = getClientOrigin();
    const adminOrderUrl = orderRef
      ? `${clientOrigin}/admin/orders/${encodeURIComponent(orderRef)}`
      : `${clientOrigin}/admin?section=orders`;
    const lines = [
      '🧾 <b>Payment Proof Submitted — Verify Against Bakong</b>',
      '',
      `Order ID: <code>${escapeHtml(input.tranId)}</code>`,
      `Amount: <b>${escapeHtml(formatMoney(input.totalAmount, currency))}</b>`,
    ];

    if (input.customerName || input.customerPhone) {
      lines.push(
        `Customer: ${escapeHtml(input.customerName || '—')}${
          input.customerPhone ? ` (${escapeHtml(input.customerPhone)})` : ''
        }`
      );
    }
    if (input.paymentReference) {
      lines.push(`Ref / Hash: <code>${escapeHtml(input.paymentReference)}</code>`);
    }
    if (input.bankName || input.payerName) {
      lines.push(
        `Sender: ${escapeHtml([input.payerName, input.bankName].filter(Boolean).join(' · '))}`
      );
    }

    const proofUrl =
      input.paymentProofUrl && /^https?:\/\//i.test(input.paymentProofUrl)
        ? input.paymentProofUrl
        : null;
    if (isPublicTelegramButtonUrl(adminOrderUrl)) {
      lines.push(
        `Order detail: <a href="${escapeHtmlAttribute(adminOrderUrl)}">${escapeHtml(adminOrderUrl)}</a>`
      );
    } else {
      lines.push(`Order detail: ${escapeHtml(adminOrderUrl)}`);
    }

    const caption = lines.join('\n');
    const replyMarkup: TelegramInlineKeyboardMarkup | undefined =
      isPublicTelegramButtonUrl(adminOrderUrl)
        ? {
            inline_keyboard: [
              [{ text: '🔍 Review in Admin', url: adminOrderUrl }],
            ],
          }
        : undefined;
    if (!replyMarkup) {
      console.warn(
        `Admin website link is not public for order ${input.tranId}; sending alert without button.`
      );
    }

    let sentCount = 0;
    for (const chatId of chatIds) {
      let res: { ok: boolean; error?: string } = proofUrl
        ? await sendTelegramPhoto(chatId, proofUrl, caption, replyMarkup)
        : { ok: false };
      if (!res.ok) {
        if (proofUrl && res.error) {
          console.warn(
            `[telegram] sendPhoto failed for chat ${chatId} (${res.error}), falling back to text`
          );
        }
        res = await sendTelegramMessage(chatId, caption, replyMarkup);
      }
      if (res.ok) {
        sentCount += 1;
      } else {
        console.warn(
          `[telegram] Admin proof alert failed for chat ${chatId}: ${res.error || 'Unknown error'}`
        );
      }
    }

    return { ok: sentCount > 0, sentCount };
  } catch (err: any) {
    console.warn('Admin proof notification error:', err?.message || err);
    return { ok: false, sentCount: 0 };
  }
}

export async function sendAdminTelegramTestAlert(overrideChatIds?: string): Promise<{
  ok: boolean;
  sentCount: number;
  chatIds: string[];
  errors: Array<{ chatId: string; error: string }>;
}> {
  const overrideList = String(overrideChatIds || '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => /^-?\d+$/.test(id));
  const chatIds =
    overrideList.length > 0 ? Array.from(new Set(overrideList)) : await resolveAdminChatIds();

  if (chatIds.length === 0) {
    return {
      ok: false,
      sentCount: 0,
      chatIds: [],
      errors: [
        {
          chatId: 'none',
          error: 'No valid Telegram chat ID configured (e.g. -1005672441565).',
        },
      ],
    };
  }

  const text = [
    '✅ <b>Glit Admin Alert Test</b>',
    '',
    'Your Telegram supergroup / admin chat is connected and ready to receive payment proof alerts.',
  ].join('\n');

  const routePayload = encodeTelegramRoutePayload('/admin?section=orders');
  const adminAppUrl = routePayload
    ? await resolveTelegramMiniAppUrl(routePayload)
    : null;
  const replyMarkup: TelegramInlineKeyboardMarkup | undefined = adminAppUrl
    ? {
        inline_keyboard: [[{ text: '📊 Open Admin App', url: adminAppUrl }]],
      }
    : undefined;

  let sentCount = 0;
  const errors: Array<{ chatId: string; error: string }> = [];
  for (const chatId of chatIds) {
    const res = await sendTelegramMessage(chatId, text, replyMarkup);
    if (res.ok) {
      sentCount += 1;
    } else {
      errors.push({ chatId, error: res.error || 'Failed to send test message' });
    }
  }

  return { ok: sentCount > 0, sentCount, chatIds, errors };
}

export function queueAdminPaymentProofSubmittedNotification(
  input: Parameters<typeof notifyAdminPaymentProofSubmitted>[0]
): void {
  void notifyAdminPaymentProofSubmitted(input);
}
