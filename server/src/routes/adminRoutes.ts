import { Router } from 'express';
import {
  addProductVariant,
  createAdminUser,
  createProductWithVariants,
  deleteAdminProduct,
  deleteAdminUser,
  deleteProductVariant,
  getAdminOrderById,
  getAdminOverview,
  getAdminSettings,
  listAdminCustomers,
  listAdminOrders,
  listAdminPayments,
  listAdminProducts,
  listAdminUsers,
  recheckAdminPayment,
  recheckAllPendingPayments,
  testAdminTelegramAlert,
  getAdminBakongQuota,
  approveAdminPayment,
  rejectAdminPayment,
  markAdminPaymentPaid,
  updateAdminProduct,
  updateAdminSettings,
  updateAdminUserRole,
  updateAdminUserStatus,
  updateOrderFulfillmentStatus,
  updateProductVariant,
  updateVariantStock,
  uploadProductImage,
} from '../controllers/adminController';
import {
  createAnnouncementItem,
  createEventSlide,
  createHeroSlide,
  deleteAnnouncementItem,
  deleteEventSlide,
  deleteHeroSlide,
  listAdminAnnouncementItems,
  listAdminEventSlides,
  listAdminHeroSlides,
  updateAnnouncementItem,
  updateEventSlide,
  updateHeroSlide,
} from '../controllers/homeContentController';
import { requireAdmin, requireStaff } from '../middleware/authMiddleware';

const router = Router();

// Every admin endpoint requires a valid Supabase session with role 'admin' or 'staff'.
router.use(requireStaff);

// ADMIN + STAFF: overview, fulfillment, stock operations, and product management
router.get('/overview', getAdminOverview);
router.get('/products', listAdminProducts);
router.post('/products', createProductWithVariants);
router.patch('/products/:productId', updateAdminProduct);
router.delete('/products/:productId', deleteAdminProduct);
router.post('/products/:productId/variants', addProductVariant);
router.patch('/products/:productId/variants/:variantId', updateProductVariant);
router.delete('/products/:productId/variants/:variantId', deleteProductVariant);
router.post('/upload', uploadProductImage);
router.patch('/variants/:variantId', updateVariantStock);
router.get('/orders', listAdminOrders);
router.get('/orders/:id', getAdminOrderById);
router.get('/customers', listAdminCustomers);
router.patch('/orders/:id/status', updateOrderFulfillmentStatus);
router.get('/payments', requireAdmin, listAdminPayments);
router.get('/payments/quota', requireAdmin, getAdminBakongQuota);
router.post('/payments/recheck-pending', requireAdmin, recheckAllPendingPayments);
router.post('/payments/:tranId/recheck', requireAdmin, recheckAdminPayment);
router.post('/payments/:tranId/approve', requireAdmin, approveAdminPayment);
router.post('/payments/:tranId/reject', requireAdmin, rejectAdminPayment);
router.post('/payments/:tranId/mark-paid', requireAdmin, markAdminPaymentPaid);

// ADMIN only: home carousel content & top announcement bar
router.get('/home/announcements', requireAdmin, listAdminAnnouncementItems);
router.post('/home/announcements', requireAdmin, createAnnouncementItem);
router.patch('/home/announcements/:id', requireAdmin, updateAnnouncementItem);
router.delete('/home/announcements/:id', requireAdmin, deleteAnnouncementItem);
router.get('/home/hero-slides', requireAdmin, listAdminHeroSlides);
router.post('/home/hero-slides', requireAdmin, createHeroSlide);
router.patch('/home/hero-slides/:id', requireAdmin, updateHeroSlide);
router.delete('/home/hero-slides/:id', requireAdmin, deleteHeroSlide);
router.get('/home/event-slides', requireAdmin, listAdminEventSlides);
router.post('/home/event-slides', requireAdmin, createEventSlide);
router.patch('/home/event-slides/:id', requireAdmin, updateEventSlide);
router.delete('/home/event-slides/:id', requireAdmin, deleteEventSlide);

// ADMIN only: staff & role management, store settings
router.get('/settings', requireAdmin, getAdminSettings);
router.patch('/settings', requireAdmin, updateAdminSettings);
router.post('/settings/test-telegram', requireAdmin, testAdminTelegramAlert);
router.get('/users', requireAdmin, listAdminUsers);
router.post('/users', requireAdmin, createAdminUser);
router.patch('/users/:userId/role', requireAdmin, updateAdminUserRole);
router.patch('/users/:userId/status', requireAdmin, updateAdminUserStatus);
router.delete('/users/:userId', requireAdmin, deleteAdminUser);

export default router;
