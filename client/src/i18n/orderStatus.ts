import { OrderStatus } from '../types';
import type { TranslationKey } from './index';

export interface OrderStatusCopy {
  adminLabel: string;
  titleKey: TranslationKey;
  messageKey: TranslationKey;
}

export const ORDER_STATUSES: OrderStatus[] = [
  'PENDING_VERIFICATION',
  'PROCESSING',
  'PACKED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
];

/** The four-step happy-path timeline shown to customers. */
export const ORDER_TIMELINE: OrderStatus[] = [
  'PROCESSING',
  'PACKED',
  'SHIPPED',
  'DELIVERED',
];

export const ORDER_STATUS_COPY: Record<OrderStatus, OrderStatusCopy> = {
  PENDING_VERIFICATION: {
    adminLabel: 'Pending Verification',
    titleKey: 'order.status.PENDING_VERIFICATION.title',
    messageKey: 'order.status.PENDING_VERIFICATION.message',
  },
  PROCESSING: {
    adminLabel: 'Processing',
    titleKey: 'order.status.PROCESSING.title',
    messageKey: 'order.status.PROCESSING.message',
  },
  PACKED: {
    adminLabel: 'Packed',
    titleKey: 'order.status.PACKED.title',
    messageKey: 'order.status.PACKED.message',
  },
  SHIPPED: {
    adminLabel: 'Shipped',
    titleKey: 'order.status.SHIPPED.title',
    messageKey: 'order.status.SHIPPED.message',
  },
  DELIVERED: {
    adminLabel: 'Delivered',
    titleKey: 'order.status.DELIVERED.title',
    messageKey: 'order.status.DELIVERED.message',
  },
  CANCELLED: {
    adminLabel: 'Cancelled',
    titleKey: 'order.status.CANCELLED.title',
    messageKey: 'order.status.CANCELLED.message',
  },
};
