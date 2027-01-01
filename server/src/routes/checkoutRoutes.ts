import { Router } from 'express';
import {
  cancelPendingCheckout,
  createCheckout,
  getPendingCheckout,
  submitPaymentProof,
  verifyCheckoutPayment,
} from '../controllers/checkoutController';
import { optionalAuth } from '../middleware/authMiddleware';

const router = Router();
router.get('/pending', optionalAuth, getPendingCheckout);
router.post('/cancel-pending', optionalAuth, cancelPendingCheckout);
router.post('/create', optionalAuth, createCheckout);
router.post('/khqr', optionalAuth, createCheckout);
router.post('/verify', verifyCheckoutPayment);
router.post('/submit-proof', submitPaymentProof);

export default router;
