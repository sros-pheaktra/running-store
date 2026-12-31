import { Router } from 'express';
import { handleBakongWebhook } from '../controllers/webhookController';
import { telegramWebhook } from '../controllers/authController';

const router = Router();
router.post('/bakong', handleBakongWebhook);
router.post('/telegram', telegramWebhook);

export default router;
