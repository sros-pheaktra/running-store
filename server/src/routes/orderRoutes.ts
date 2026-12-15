import { Router } from 'express';
import { getOrderByTranId, listMyOrders } from '../controllers/orderController';
import { requireAuth } from '../middleware/authMiddleware';

const router = Router();
// Must be registered before /:tranId so "mine" is not treated as a transaction id
router.get('/mine', requireAuth, listMyOrders);
router.get('/:tranId', getOrderByTranId);

export default router;