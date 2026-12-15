import { Router } from 'express';
import { createCheckout } from '../controllers/checkoutController';
import { optionalAuth } from '../middleware/authMiddleware';

const router = Router();
router.post('/create', optionalAuth, createCheckout);

export default router;