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
  listAdminOrders,
  listAdminPayments,
  listAdminProducts,
  listAdminUsers,
  recheckAdminPayment,
  recheckAllPendingPayments,
  getAdminBakongQuota,
  approveAdminPayment,
  rejectAdminPayment,
  markAdminPaymentPaid,
  updateAdminProduct,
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

// ADMIN + STAFF: fulfillment and stock operations
router.get('/products', listAdminProducts);
router.patch('/variants/:variantId', updateVariantStock);
router.get('/orders', listAdminOrders);
router.get('/orders/:id', getAdminOrderById);
router.patch('/orders/:id/status', updateOrderFulfillmentStatus);

// ADMIN only: revenue overview, catalog management, payments audit
router.get('/overview', requireAdmin, getAdminOverview);
router.post('/products', requireAdmin, createProductWithVariants);
router.patch('/products/:productId', requireAdmin, updateAdminProduct);
router.delete('/products/:productId', requireAdmin, deleteAdminProduct);
router.post('/products/:productId/variants', requireAdmin, addProductVariant);
router.patch('/products/:productId/variants/:variantId', requireAdmin, updateProductVariant);
router.delete('/products/:productId/variants/:variantId', requireAdmin, deleteProductVariant);
router.post('/upload', requireAdmin, uploadProductImage);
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

// ADMIN only: staff & role management
router.get('/users', requireAdmin, listAdminUsers);
router.post('/users', requireAdmin, createAdminUser);
router.patch('/users/:userId/role', requireAdmin, updateAdminUserRole);
router.patch('/users/:userId/status', requireAdmin, updateAdminUserStatus);
router.delete('/users/:userId', requireAdmin, deleteAdminUser);

export default router;
