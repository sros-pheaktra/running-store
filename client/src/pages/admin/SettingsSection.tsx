import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Send } from 'lucide-react';
import { adminFetch } from './adminApi';
import { AdminStoreSettings } from './types';
import { SectionState } from './AdminBadges';
import { useToast } from './Toast';

export const SettingsSection: React.FC = () => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [telegramTestResult, setTelegramTestResult] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [shippingFee, setShippingFee] = useState('2.00');
  const [freeThreshold, setFreeThreshold] = useState('');
  const [bakongAccountId, setBakongAccountId] = useState('');
  const [bakongMerchantName, setBakongMerchantName] = useState('Glit');
  const [bakongMerchantCity, setBakongMerchantCity] = useState('Phnom Penh');
  const [telegramAdminChatId, setTelegramAdminChatId] = useState('');
  const [notifyBuyerPending, setNotifyBuyerPending] = useState(true);
  const [notifyAdminProofSubmitted, setNotifyAdminProofSubmitted] = useState(true);
  const [notifyBuyerPaid, setNotifyBuyerPaid] = useState(true);
  const [notifyBuyerShipped, setNotifyBuyerShipped] = useState(true);
  const [notifyBuyerDelivered, setNotifyBuyerDelivered] = useState(true);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminFetch<AdminStoreSettings>('/admin/settings');
      setShippingFee(Number(data.shipping_fee ?? 2).toFixed(2));
      setFreeThreshold(
        data.free_shipping_threshold !== null && data.free_shipping_threshold !== undefined
          ? String(data.free_shipping_threshold)
          : ''
      );
      setBakongAccountId(data.bakong_account_id || '');
      setBakongMerchantName(data.bakong_merchant_name || 'Glit');
      setBakongMerchantCity(data.bakong_merchant_city || 'Phnom Penh');
      setTelegramAdminChatId(data.telegram_admin_chat_id || '');
      setNotifyBuyerPending(Boolean(data.notify_buyer_pending));
      setNotifyAdminProofSubmitted(Boolean(data.notify_admin_proof_submitted));
      setNotifyBuyerPaid(Boolean(data.notify_buyer_paid));
      setNotifyBuyerShipped(Boolean(data.notify_buyer_shipped));
      setNotifyBuyerDelivered(Boolean(data.notify_buyer_delivered));
    } catch (err: any) {
      setError(err?.message || 'Failed to load store settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedFee = Number(shippingFee);
    if (!Number.isFinite(parsedFee) || parsedFee < 0) {
      showToast('Shipping fee must be a valid non-negative number.', 'error');
      return;
    }

    const trimmedThreshold = freeThreshold.trim();
    const parsedThreshold = trimmedThreshold ? Number(trimmedThreshold) : null;
    if (trimmedThreshold && (!Number.isFinite(parsedThreshold) || (parsedThreshold as number) <= 0)) {
      showToast('Free-shipping threshold must be greater than 0 or left blank.', 'error');
      return;
    }

    setSaving(true);
    try {
      await adminFetch<AdminStoreSettings>('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          shipping_fee: parsedFee,
          free_shipping_threshold: parsedThreshold,
          bakong_account_id: bakongAccountId.trim(),
          bakong_merchant_name: bakongMerchantName.trim(),
          bakong_merchant_city: bakongMerchantCity.trim(),
          telegram_admin_chat_id: telegramAdminChatId.trim(),
          notify_buyer_pending: notifyBuyerPending,
          notify_admin_proof_submitted: notifyAdminProofSubmitted,
          notify_buyer_paid: notifyBuyerPaid,
          notify_buyer_shipped: notifyBuyerShipped,
          notify_buyer_delivered: notifyBuyerDelivered,
        }),
      });
      showToast('Settings saved.');
    } catch (err: any) {
      showToast(err?.message || 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTestTelegram = async () => {
    setTestingTelegram(true);
    setTelegramTestResult(null);
    try {
      const result = await adminFetch<{ sentCount: number; chatIds: string[] }>(
        '/admin/settings/test-telegram',
        {
          method: 'POST',
          body: JSON.stringify({
            telegram_admin_chat_id: telegramAdminChatId.trim(),
          }),
        }
      );
      setTelegramTestResult({
        type: 'success',
        text: `Test alert sent to ${result.chatIds.join(', ')}.`,
      });
      showToast('Telegram test alert sent.');
    } catch (err: any) {
      setTelegramTestResult({
        type: 'error',
        text: err?.message || 'Failed to send test alert.',
      });
    } finally {
      setTestingTelegram(false);
    }
  };

  const alertToggles = [
    {
      label: 'Admin proof alert',
      hint: 'When proof is submitted',
      checked: notifyAdminProofSubmitted,
      onChange: setNotifyAdminProofSubmitted,
    },
    {
      label: 'Buyer payment prompt',
      hint: '15-min timer & KHQR',
      checked: notifyBuyerPending,
      onChange: setNotifyBuyerPending,
    },
    {
      label: 'Payment confirmed',
      hint: 'Buyer receipt notice',
      checked: notifyBuyerPaid,
      onChange: setNotifyBuyerPaid,
    },
    {
      label: 'Order shipped',
      hint: 'Courier & tracking',
      checked: notifyBuyerShipped,
      onChange: setNotifyBuyerShipped,
    },
    {
      label: 'Order delivered',
      hint: 'Completion notice',
      checked: notifyBuyerDelivered,
      onChange: setNotifyBuyerDelivered,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-brand-black">Settings</h1>
        <p className="mt-1 text-xs text-stone-500">
          Shipping rates, Bakong KHQR, and Telegram notifications.
        </p>
      </div>

      <SectionState loading={loading} error={error} onRetry={() => void loadSettings()}>
        <form onSubmit={handleSave} className="space-y-5">
          {/* Shipping */}
          <section className="rounded-xl border border-stone-200/80 bg-white p-5">
            <div className="border-b border-stone-100 pb-3">
              <h2 className="text-sm font-semibold text-brand-black">Shipping</h2>
              <p className="mt-0.5 text-xs text-stone-400">
                Applies to cart totals, checkout, and new KHQR orders.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="setting-shipping-fee"
                  className="block text-[11px] font-medium text-stone-500"
                >
                  Flat fee (USD)
                </label>
                <input
                  id="setting-shipping-fee"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={shippingFee}
                  onChange={(e) => setShippingFee(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-brand-black focus:border-brand-black focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="setting-free-threshold"
                  className="block text-[11px] font-medium text-stone-500"
                >
                  Free-shipping threshold (USD)
                </label>
                <input
                  id="setting-free-threshold"
                  type="number"
                  step="0.01"
                  min="0"
                  value={freeThreshold}
                  onChange={(e) => setFreeThreshold(e.target.value)}
                  placeholder="Optional (e.g. 50.00)"
                  className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-brand-black placeholder:text-stone-400 focus:border-brand-black focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Bakong KHQR */}
          <section className="rounded-xl border border-stone-200/80 bg-white p-5">
            <div className="border-b border-stone-100 pb-3">
              <h2 className="text-sm font-semibold text-brand-black">Bakong KHQR</h2>
              <p className="mt-0.5 text-xs text-stone-400">
                Leave account ID blank to fall back to server environment variables.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="setting-bakong-id"
                  className="block text-[11px] font-medium text-stone-500"
                >
                  Account ID
                </label>
                <input
                  id="setting-bakong-id"
                  type="text"
                  value={bakongAccountId}
                  onChange={(e) => setBakongAccountId(e.target.value)}
                  placeholder="merchant@bank"
                  className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-brand-black placeholder:text-stone-400 focus:border-brand-black focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="setting-merchant-name"
                  className="block text-[11px] font-medium text-stone-500"
                >
                  Merchant name
                </label>
                <input
                  id="setting-merchant-name"
                  type="text"
                  required
                  value={bakongMerchantName}
                  onChange={(e) => setBakongMerchantName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-brand-black focus:border-brand-black focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="setting-merchant-city"
                  className="block text-[11px] font-medium text-stone-500"
                >
                  Merchant city
                </label>
                <input
                  id="setting-merchant-city"
                  type="text"
                  required
                  value={bakongMerchantCity}
                  onChange={(e) => setBakongMerchantCity(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-brand-black focus:border-brand-black focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Telegram */}
          <section className="rounded-xl border border-stone-200/80 bg-white p-5">
            <div className="border-b border-stone-100 pb-3">
              <h2 className="text-sm font-semibold text-brand-black">Telegram notifications</h2>
              <p className="mt-0.5 text-xs text-stone-400">
                Route proof alerts to ops chats and toggle stage notifications.
              </p>
            </div>

            <div className="mt-4">
              <label
                htmlFor="setting-tg-chats"
                className="block text-[11px] font-medium text-stone-500"
              >
                Admin / ops chat IDs
              </label>
              <div className="mt-1 flex flex-col gap-2 sm:flex-row">
                <input
                  id="setting-tg-chats"
                  type="text"
                  value={telegramAdminChatId}
                  onChange={(e) => setTelegramAdminChatId(e.target.value)}
                  placeholder="-1001234567890, 987654321"
                  className="flex-1 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-brand-black placeholder:text-stone-400 focus:border-brand-black focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => void handleTestTelegram()}
                  disabled={testingTelegram}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3.5 py-2 text-xs font-bold text-brand-black transition hover:border-brand-black hover:bg-stone-50 disabled:opacity-50"
                >
                  {testingTelegram ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  {testingTelegram ? 'Sending...' : 'Send Test Alert'}
                </button>
              </div>
              {telegramTestResult && (
                <p
                  role={telegramTestResult.type === 'error' ? 'alert' : 'status'}
                  className={`mt-2 rounded-lg px-3 py-2 text-xs font-semibold ${
                    telegramTestResult.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-red-50 text-red-700'
                  }`}
                >
                  {telegramTestResult.text}
                </p>
              )}
              <p className="mt-1 text-[11px] text-stone-400">
                Ensure your Telegram bot is added to the supergroup with permission to send messages.
              </p>
            </div>

            <div className="mt-4 divide-y divide-stone-100 rounded-xl border border-stone-100">
              {alertToggles.map((toggle) => (
                <label
                  key={toggle.label}
                  className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3 text-xs transition hover:bg-stone-50/60"
                >
                  <div>
                    <span className="font-medium text-brand-black">{toggle.label}</span>
                    <span className="ml-2 text-[11px] text-stone-400">{toggle.hint}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={toggle.checked}
                    onChange={(e) => toggle.onChange(e.target.checked)}
                    className="h-4 w-4 rounded border-stone-300 accent-brand-black"
                  />
                </label>
              ))}
            </div>
          </section>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-black px-4 py-2.5 text-xs font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      </SectionState>
    </div>
  );
};