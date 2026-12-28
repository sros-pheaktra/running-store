import { Router } from 'express';
import { createCheckout, submitPaymentProof, verifyCheckoutPayment } from '../controllers/checkoutController';
import { optionalAuth } from '../middleware/authMiddleware';

const router = Router();
router.post('/create', optionalAuth, createCheckout);
router.post('/khqr', optionalAuth, createCheckout);
router.post('/verify', verifyCheckoutPayment);
router.post('/submit-proof', submitPaymentProof);

export default router;
