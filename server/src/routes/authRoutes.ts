import { Router } from 'express';
import { registerCustomer } from '../controllers/authController';

const router = Router();
router.post('/register', registerCustomer);

export default router;
