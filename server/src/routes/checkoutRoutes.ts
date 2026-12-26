import { Router } from 'express';
import { createCheckout, verifyCheckoutPayment } from '../controllers/checkoutController';
import { optionalAuth } from '../middleware/authMiddleware';

const router = Router();
router.post('/create', optionalAuth, createCheckout);
router.post('/verify', verifyCheckoutPayment);

export default router;
