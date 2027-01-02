import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { PublicStoreSettings } from '../types';

const DEFAULT_SHIPPING_SETTINGS: PublicStoreSettings = {
  shipping_fee: 2.0,
  free_shipping_threshold: null,
};

export function useShippingSettings(subtotal: number) {
  const [settings, setSettings] = useState<PublicStoreSettings>(DEFAULT_SHIPPING_SETTINGS);

  useEffect(() => {
    let active = true;
    api
      .getHomeContent()
      .then((content) => {
        if (!active || !content?.store_settings) return;
        const fee = Number(content.store_settings.shipping_fee);
        const threshold =
          content.store_settings.free_shipping_threshold !== null &&
          content.store_settings.free_shipping_threshold !== undefined
            ? Number(content.store_settings.free_shipping_threshold)
            : null;
        setSettings({
          shipping_fee: Number.isFinite(fee) && fee >= 0 ? fee : 2.0,
          free_shipping_threshold:
            threshold !== null && Number.isFinite(threshold) && threshold > 0
              ? threshold
              : null,
        });
      })
      .catch(() => {
        // Keep default fallback
      });

    return () => {
      active = false;
    };
  }, []);

  const threshold = settings.free_shipping_threshold;
  const isFreeShipping = threshold !== null && threshold > 0 && subtotal >= threshold;
  const shippingFee = isFreeShipping ? 0 : settings.shipping_fee;
  const amountToFreeShipping =
    threshold !== null && threshold > 0 && !isFreeShipping
      ? Number((threshold - subtotal).toFixed(2))
      : null;

  return {
    shippingFee,
    baseShippingFee: settings.shipping_fee,
    freeShippingThreshold: threshold,
    isFreeShipping,
    amountToFreeShipping,
  };
}
