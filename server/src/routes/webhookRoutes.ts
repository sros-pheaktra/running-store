import { Router } from 'express';
import { handleBakongWebhook } from '../controllers/webhookController';

const router = Router();
router.post('/bakong', handleBakongWebhook);

export default router;
