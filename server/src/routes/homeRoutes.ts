import { Router } from 'express';
import { getHomeContent } from '../controllers/homeContentController';

const router = Router();
router.get('/content', getHomeContent);

export default router;
