import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', '..', 'server_data');
const USER_NOTIFICATIONS_FILE = path.join(DATA_DIR, 'user_notifications.json');
const RESTOCK_ALERTS_FILE = path.join(DATA_DIR, 'restock_alerts.json');

const ensureDataDir = () => {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
};

const readJsonArray = (filePath) => {
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn(`[Notifications] Failed to read ${path.basename(filePath)}:`, err?.message);
  }
  return [];
};

const writeJsonArray = (filePath, arr) => {
  try {
    ensureDataDir();
    fs.writeFileSync(filePath, JSON.stringify(arr, null, 2), 'utf8');
  } catch (err) {
    console.warn(`[Notifications] Failed to write ${path.basename(filePath)}:`, err?.message);
  }
};

export const createUserNotification = ({ userId, userEmail, type = 'general', title, message, link = '', meta = {} }) => {
  if (!userId && !userEmail) return null;
  const list = readJsonArray(USER_NOTIFICATIONS_FILE);
  const entry = {
    id: `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userId: userId ? String(userId) : '',
    userEmail: userEmail ? String(userEmail).trim().toLowerCase() : '',
    type,
    title: title || 'Notification',
    message: message || '',
    link,
    meta,
    read: false,
    createdAt: new Date().toISOString()
  };
  writeJsonArray(USER_NOTIFICATIONS_FILE, [entry, ...list].slice(0, 500));
  return entry;
};

export const triggerRestockNotifications = (product) => {
  if (!product) return 0;
  const pid = String(product._id || product.id || '').trim();
  if (!pid) return 0;
  const alerts = readJsonArray(RESTOCK_ALERTS_FILE);
  let sentCount = 0;
  const remaining = [];

  for (const alert of alerts) {
    if (String(alert.productId) === pid) {
      createUserNotification({
        userId: alert.userId,
        userEmail: alert.userEmail,
        type: 'restock',
        title: 'Product Back in Stock!',
        message: `${product.name || alert.productName || 'A product you followed'} is back in stock (${product.stock} available).`,
        link: `/product/${product.slug || alert.productSlug || pid}`,
        meta: { productId: pid }
      });
      sentCount += 1;
    } else {
      remaining.push(alert);
    }
  }

  if (sentCount > 0) {
    writeJsonArray(RESTOCK_ALERTS_FILE, remaining);
  }
  return sentCount;
};

const matchesUser = (entry, reqUser) => {
  const uid = String(reqUser?._id || reqUser?.id || '').trim();
  const uemail = String(reqUser?.email || '').trim().toLowerCase();
  if (uid && entry.userId && String(entry.userId) === uid) return true;
  if (uemail && entry.userEmail && String(entry.userEmail).toLowerCase() === uemail) return true;
  return false;
};

export const getUserNotifications = async (req, res) => {
  const all = readJsonArray(USER_NOTIFICATIONS_FILE);
  const mine = all.filter((n) => matchesUser(n, req.user));
  const unreadCount = mine.filter((n) => !n.read).length;
  res.json({ success: true, notifications: mine, unreadCount });
};

export const markUserNotificationRead = async (req, res) => {
  const { id } = req.params;
  const all = readJsonArray(USER_NOTIFICATIONS_FILE);
  let updated = false;
  const next = all.map((n) => {
    if (String(n.id) === String(id) && matchesUser(n, req.user)) {
      updated = true;
      return { ...n, read: true };
    }
    return n;
  });
  if (updated) writeJsonArray(USER_NOTIFICATIONS_FILE, next);
  res.json({ success: true });
};

export const markAllUserNotificationsRead = async (req, res) => {
  const all = readJsonArray(USER_NOTIFICATIONS_FILE);
  const next = all.map((n) => (matchesUser(n, req.user) ? { ...n, read: true } : n));
  writeJsonArray(USER_NOTIFICATIONS_FILE, next);
  res.json({ success: true });
};

export const deleteUserNotification = async (req, res) => {
  const { id } = req.params;
  const all = readJsonArray(USER_NOTIFICATIONS_FILE);
  const next = all.filter((n) => !(String(n.id) === String(id) && matchesUser(n, req.user)));
  writeJsonArray(USER_NOTIFICATIONS_FILE, next);
  res.json({ success: true });
};

export const subscribeRestockAlert = async (req, res) => {
  const { productId, productName, productSlug } = req.body;
  if (!productId) {
    return res.status(400).json({ success: false, message: 'productId is required' });
  }
  const uid = String(req.user?._id || req.user?.id || '').trim();
  const uemail = String(req.user?.email || '').trim().toLowerCase();
  const alerts = readJsonArray(RESTOCK_ALERTS_FILE);
  const exists = alerts.some(
    (a) => String(a.productId) === String(productId) && matchesUser(a, req.user)
  );
  if (!exists) {
    alerts.push({
      id: `restock_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      productId: String(productId),
      productName: productName || 'Product',
      productSlug: productSlug || String(productId),
      userId: uid,
      userEmail: uemail,
      createdAt: new Date().toISOString()
    });
    writeJsonArray(RESTOCK_ALERTS_FILE, alerts);
  }
  res.json({ success: true, subscribed: true, message: 'You will be notified when this product is restocked.' });
};

export const checkRestockSubscription = async (req, res) => {
  const { productId } = req.params;
  const alerts = readJsonArray(RESTOCK_ALERTS_FILE);
  const subscribed = alerts.some(
    (a) => String(a.productId) === String(productId) && matchesUser(a, req.user)
  );
  res.json({ success: true, subscribed });
};
