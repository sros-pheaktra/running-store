import { Router } from 'express';
import { registerCustomer, telegramAuthenticate } from '../controllers/authController';

const router = Router();
router.post('/register', registerCustomer);
router.post('/telegram', telegramAuthenticate);

export default router;
