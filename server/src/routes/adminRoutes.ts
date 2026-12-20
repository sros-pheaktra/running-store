import { Router } from 'express';
import {
  addProductVariant,
  createAdminUser,
  createProductWithVariants,
  deleteAdminProduct,
  deleteAdminUser,
  getAdminOverview,
  listAdminOrders,
  listAdminPayments,
  listAdminProducts,
  listAdminUsers,
  recheckAdminPayment,
  updateAdminProduct,
  updateAdminUserRole,
  updateAdminUserStatus,
  updateOrderFulfillmentStatus,
  updateVariantStock,
  uploadProductImage,
} from '../controllers/adminController';
import { requireAdmin, requireStaff } from '../middleware/authMiddleware';

const router = Router();

// Every admin endpoint requires a valid Supabase session with role 'admin' or 'staff'.
router.use(requireStaff);

// ADMIN + STAFF: fulfillment and stock operations
router.get('/products', listAdminProducts);
router.patch('/variants/:variantId', updateVariantStock);
router.get('/orders', listAdminOrders);
router.patch('/orders/:id/status', updateOrderFulfillmentStatus);

// ADMIN only: revenue overview, catalog management, payments audit
router.get('/overview', requireAdmin, getAdminOverview);
router.post('/products', requireAdmin, createProductWithVariants);
router.patch('/products/:productId', requireAdmin, updateAdminProduct);
router.delete('/products/:productId', requireAdmin, deleteAdminProduct);
router.post('/products/:productId/variants', requireAdmin, addProductVariant);
router.post('/upload', requireAdmin, uploadProductImage);
router.get('/payments', requireAdmin, listAdminPayments);
router.post('/payments/:tranId/recheck', requireAdmin, recheckAdminPayment);

// ADMIN only: staff & role management
router.get('/users', requireAdmin, listAdminUsers);
router.post('/users', requireAdmin, createAdminUser);
router.patch('/users/:userId/role', requireAdmin, updateAdminUserRole);
router.patch('/users/:userId/status', requireAdmin, updateAdminUserStatus);
router.delete('/users/:userId', requireAdmin, deleteAdminUser);

export default router;
