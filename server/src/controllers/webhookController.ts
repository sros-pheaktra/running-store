import { Request, Response } from 'express';
import { PaymentSyncError, syncPayWayPayment } from '../services/paymentSync';

export async function handlePayWayWebhook(req: Request, res: Response) {
  try {
    const tranId = req.body?.tran_id || req.query?.tran_id;

    if (!tranId || typeof tranId !== 'string') {
      return res.status(400).json({ success: false, message: 'Missing tran_id in webhook payload' });
    }

    const result = await syncPayWayPayment(tranId);
    return res.status(200).json({ success: true, message: result.message });
  } catch (err: any) {
    console.error('PayWay webhook error:', err);
    const statusCode = err instanceof PaymentSyncError ? err.statusCode : 500;
    return res.status(statusCode).json({ success: false, message: err.message });
  }
}
