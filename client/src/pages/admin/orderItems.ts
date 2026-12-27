import { AdminOrderItem } from './types';

/** Turns "Size: XS | Color: Pink" into compact "XS / Pink". */
export function formatVariantSnapshot(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .split('|')
    .map((part) => part.trim().replace(/^(size|color):\s*/i, ''))
    .filter(Boolean)
    .join(' / ');
}

export function formatOrderItemsSummary(items?: AdminOrderItem[]): string {
  if (!items || items.length === 0) return 'No item snapshots recorded';
  return items
    .map((item) => {
      const variant = formatVariantSnapshot(item.variant_snapshot);
      return `${item.quantity}× ${item.product_name_snapshot}${variant ? ` (${variant})` : ''}`;
    })
    .join(', ');
}
