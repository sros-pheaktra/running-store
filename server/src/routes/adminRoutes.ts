import { Router } from 'express';
import {
  addProductVariant,
  createProductWithVariants,
  getAdminOverview,
  listAdminOrders,
  listAdminPayments,
  listAdminProducts,
  recheckAdminPayment,
  updateOrderFulfillmentStatus,
  updateVariantStock,
  uploadProductImage,
} from '../controllers/adminController';
import { requireAdmin } from '../middleware/authMiddleware';

const router = Router();

// Every admin endpoint requires a valid Supabase session with app_metadata.role = 'admin'
router.use(requireAdmin);

router.get('/overview', getAdminOverview);
router.get('/products', listAdminProducts);
router.post('/products', createProductWithVariants);
router.post('/products/:productId/variants', addProductVariant);
router.patch('/variants/:variantId', updateVariantStock);
router.post('/upload', uploadProductImage);
router.get('/orders', listAdminOrders);
router.patch('/orders/:id/status', updateOrderFulfillmentStatus);
router.get('/payments', listAdminPayments);
router.post('/payments/:tranId/recheck', recheckAdminPayment);

export default router;
