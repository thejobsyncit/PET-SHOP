import express from 'express';
import { protect } from '../middleware/auth.js';
import {
  getUserNotifications,
  markUserNotificationRead,
  markAllUserNotificationsRead,
  deleteUserNotification,
  subscribeRestockAlert,
  checkRestockSubscription
} from '../controllers/notificationController.js';

const router = express.Router();

router.get('/', protect, getUserNotifications);
router.put('/mark-all-read', protect, markAllUserNotificationsRead);
router.put('/:id/read', protect, markUserNotificationRead);
router.delete('/:id', protect, deleteUserNotification);
router.post('/restock', protect, subscribeRestockAlert);
router.get('/restock/:productId', protect, checkRestockSubscription);

export default router;
