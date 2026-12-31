import { Router } from 'express';
import {
  telegramAuthConfig,
  telegramAuthenticate,
  telegramWebAuthenticate,
  updateProfile,
} from '../controllers/authController';
import { requireAuth } from '../middleware/authMiddleware';

const router = Router();
router.get('/telegram/config', telegramAuthConfig);
router.post('/telegram', telegramAuthenticate);
router.post('/telegram/web', telegramWebAuthenticate);
router.patch('/profile', requireAuth, updateProfile);

export default router;
