import { Router } from 'express';
import {
  registerCustomer,
  telegramAuthConfig,
  telegramAuthenticate,
  telegramWebAuthenticate,
  updateProfile,
} from '../controllers/authController';
import { requireAuth } from '../middleware/authMiddleware';

const router = Router();
router.post('/register', registerCustomer);
router.get('/telegram/config', telegramAuthConfig);
router.post('/telegram', telegramAuthenticate);
router.post('/telegram/web', telegramWebAuthenticate);
router.patch('/profile', requireAuth, updateProfile);

export default router;
