import { Router } from 'express';
import { registerCustomer, telegramAuthenticate, updateProfile } from '../controllers/authController';
import { requireAuth } from '../middleware/authMiddleware';

const router = Router();
router.post('/register', registerCustomer);
router.post('/telegram', telegramAuthenticate);
router.patch('/profile', requireAuth, updateProfile);

export default router;
