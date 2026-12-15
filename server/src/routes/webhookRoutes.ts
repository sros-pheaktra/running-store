import { Router } from 'express';
import { handlePayWayWebhook } from '../controllers/webhookController';

const router = Router();
router.post('/payway', handlePayWayWebhook);

export default router;