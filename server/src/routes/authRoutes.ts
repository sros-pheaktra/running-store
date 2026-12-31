import { Router } from 'express';
import {
  telegramAuthConfig,
  telegramAuthenticate,
  telegramBotLoginStart,
  telegramBotLoginStatus,
  telegramWebAuthenticate,
  updateProfile,
} from '../controllers/authController';
import { requireAuth } from '../middleware/authMiddleware';

const router = Router();
router.get('/telegram/config', telegramAuthConfig);
router.post('/telegram', telegramAuthenticate);
router.post('/telegram/web', telegramWebAuthenticate);
router.post('/telegram/bot/start', telegramBotLoginStart);
router.get('/telegram/bot/status', telegramBotLoginStatus);
router.patch('/profile', requireAuth, updateProfile);

export default router;
