import { Router } from 'express';
import { createProductReview, listProductReviews } from '../controllers/reviewController';
import { optionalAuth, requireAuth } from '../middleware/authMiddleware';

const router = Router();
router.get('/:productId', optionalAuth, listProductReviews);
router.post('/', requireAuth, createProductReview);

export default router;
