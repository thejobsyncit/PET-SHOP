import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { supabase } from '../config/supabase.js';
import { loadDiskProducts, saveDiskProducts } from './productController.js';
import { createUserNotification } from './notificationController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ORDERS_FILE = path.join(__dirname, '..', '..', 'server_data', 'orders.json');
const ORDERS_DATA_FILE = path.join(__dirname, '..', 'data', 'orders.json');

export const loadDiskOrders = () => {
  try {
    if (fs.existsSync(ORDERS_FILE)) {
      const content = fs.readFileSync(ORDERS_FILE, 'utf8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) return parsed;
    }
    if (fs.existsSync(ORDERS_DATA_FILE)) {
      const content = fs.readFileSync(ORDERS_DATA_FILE, 'utf8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn('[Orders] Error reading orders.json:', err?.message);
  }
  return [];
};

export const saveDiskOrders = (orders) => {
  try {
    const dir = path.dirname(ORDERS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Orders] Error saving orders.json:', err?.message);
  }
};

// @desc    Create a new order
// @route   POST /api/orders
// @access  Private
export const createOrder = async (req, res) => {
  const {
    orderItems,
    shippingAddress,
    paymentMethod,
    pricing,
    prescriptionId,
    transactionId
  } = req.body;

  const userId = req.user ? (req.user._id || req.user.id) : null;
  if (!userId) {
    return res.status(401).json({ success: false, message: 'Authentication required to place an order' });
  }

  if (!orderItems || orderItems.length === 0) {
    return res.status(400).json({ success: false, message: 'No order items provided' });
  }

  try {
    let calculatedSubtotal = 0;
    const verifiedItems = [];
    let verifiedProducts = [];

    const isPetOrder = req.body.orderType === 'PET' || req.body.orderType === 'PET_PURCHASE' || req.body.orderType === 'pet';

    if (isPetOrder) {
      verifiedProducts = products;
      for (const item of orderItems) {
        const unitPrice = Number(item.price) || 0;
        calculatedSubtotal += unitPrice * (item.quantity || 1);
        verifiedItems.push({
          product: item.product || item.id || item._id,
          name: item.name || 'Pet Companion',
          image: item.image,
          price: unitPrice,
          quantity: item.quantity || 1,
          breed: item.breed || '',
          petType: item.petType || 'pet'
        });
      }
    } else {
      // Map order items to products in DB
      const productIds = orderItems.map(item => item.product);
      let { data: products } = await supabase
        .from('products')
        .select('*')
        .in('id', productIds);

      if (!Array.isArray(products)) products = [];

      // Check disk products if any IDs weren't in Supabase
      const diskProducts = loadDiskProducts();
      for (const pid of productIds) {
        if (!products.some(p => String(p.id) === String(pid) || String(p._id) === String(pid))) {
          const diskP = diskProducts.find(p => String(p.id || p._id) === String(pid));
          if (diskP) {
            products.push({
              ...diskP,
              id: diskP.id || diskP._id,
              stock: diskP.stock !== undefined && diskP.stock !== null ? Number(diskP.stock) : 15
            });
          }
        }
      }

      verifiedProducts = products;
      for (const item of orderItems) {
        const product = products?.find(p => String(p.id) === String(item.product) || String(p._id) === String(item.product));
        if (!product) {
          return res.status(404).json({ success: false, message: `Product ${item.name || item.product} not found` });
        }
        const availableStock = typeof product.stock === 'number' ? product.stock : 15;
        if (availableStock < item.quantity) {
          return res.status(400).json({ success: false, message: `Insufficient stock for product: ${product.name} (Available: ${availableStock}, Requested: ${item.quantity})` });
        }

        const unitPrice = (product.discount_price !== undefined && product.discount_price !== null && product.discount_price > 0)
          ? product.discount_price 
          : product.price;

        calculatedSubtotal += unitPrice * item.quantity;
        verifiedItems.push({
          product: product.id,
          name: product.name,
          image: product.images && product.images.length > 0 ? product.images[0] : item.image,
          price: unitPrice,
          quantity: item.quantity
        });
      }
    }

    const shippingCost = calculatedSubtotal > 499 ? 0 : 49;
    const discount = (pricing && typeof pricing.discount === 'number' && pricing.discount >= 0) ? Math.min(pricing.discount, calculatedSubtotal) : 0;
    const totalAmount = Math.max(0, calculatedSubtotal + shippingCost - discount);

    const serverPricing = {
      subtotal: calculatedSubtotal,
      shipping: shippingCost,
      discount: discount,
      total: totalAmount
    };

    const paymentDetails = {
      status: 'Pending',
      transactionId: transactionId || `TXN-${Date.now()}`,
      paidAt: null
    };

    const shippingMethod = String(req.body.shippingMethod || 'standard').toLowerCase();
    const deliveryDays = shippingMethod === 'express' ? 2 : 5;
    const expectedDeliveryDate = new Date(Date.now() + deliveryDays * 24 * 60 * 60 * 1000).toISOString();

    let newOrder = null;
    try {
      const { data: created, error: orderError } = await supabase.from('orders').insert([{
        user_id: userId,
        order_items: verifiedItems,
        shipping_address: shippingAddress,
        payment_method: paymentMethod,
        payment_result: paymentDetails,
        pricing: serverPricing,
        prescription_id: prescriptionId || null,
        shipping_status: 'Pending',
        is_paid: false,
        expected_delivery_date: expectedDeliveryDate
      }]).select().single();
      if (!orderError && created) {
        newOrder = { ...created, expectedDeliveryDate: created.expected_delivery_date || expectedDeliveryDate };
      }
    } catch (sbErr) {
      console.warn('[Orders] Supabase order insert fallback:', sbErr?.message);
    }

    if (!newOrder) {
      newOrder = {
        id: 'ord_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
        user_id: userId,
        userId: userId,
        order_items: verifiedItems,
        orderItems: verifiedItems,
        shipping_address: shippingAddress,
        payment_method: paymentMethod,
        payment_result: paymentDetails,
        pricing: serverPricing,
        prescription_id: prescriptionId || null,
        shipping_status: 'Pending',
        is_paid: false,
        expected_delivery_date: expectedDeliveryDate,
        expectedDeliveryDate,
        created_at: new Date().toISOString()
      };
      const existing = loadDiskOrders();
      saveDiskOrders([newOrder, ...existing]);
    }

    // Update product stock in both Supabase and disk storage
    if (!isPetOrder && verifiedItems.length > 0) {
      try {
        if (Array.isArray(verifiedProducts)) {
          for (const item of verifiedItems) {
            const p = verifiedProducts.find(prod => String(prod.id) === String(item.product) || String(prod._id) === String(item.product));
            if (p) {
              const nextStock = Math.max(0, (Number(p.stock) || 0) - (Number(item.quantity) || 1));
              await supabase.from('products').update({ stock: nextStock }).eq('id', item.product);
            }
          }
        }
      } catch (sbStockErr) {
        console.warn('[Orders] Supabase stock update warning:', sbStockErr?.message);
      }

      try {
        const diskProducts = loadDiskProducts();
        let diskChanged = false;
        for (const item of verifiedItems) {
          const idx = diskProducts.findIndex(prod => String(prod.id || prod._id) === String(item.product));
          if (idx > -1) {
            const currentStock = diskProducts[idx].stock !== undefined && diskProducts[idx].stock !== null
              ? Number(diskProducts[idx].stock)
              : 15;
            diskProducts[idx] = {
              ...diskProducts[idx],
              stock: Math.max(0, currentStock - (Number(item.quantity) || 1))
            };
            diskChanged = true;
          }
        }
        if (diskChanged) {
          saveDiskProducts(diskProducts);
        }
      } catch (diskStockErr) {
        console.warn('[Orders] Disk stock update warning:', diskStockErr?.message);
      }
    }

    // Clear user cart (best effort)
    try {
      await supabase.from('users').update({ cart: [] }).eq('id', userId);
    } catch {}

    // Create order confirmation & payment notification
    try {
      const orderIdShort = String(newOrder.id || newOrder._id || '').slice(-8);
      const deliveryLabel = new Date(expectedDeliveryDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
      createUserNotification({
        userId,
        userEmail: req.user?.email,
        type: 'order',
        title: `Order Confirmed (#${orderIdShort})`,
        message: `Your order of ₹${totalAmount} via ${paymentMethod || 'Online Payment'} is confirmed. Expected delivery by ${deliveryLabel}.`,
        link: req.user?.role === 'SERVICE_PROVIDER' ? '/provider-dashboard?tab=orders' : '/account?tab=orders',
        meta: { orderId: newOrder.id || newOrder._id, total: totalAmount }
      });
    } catch {}

    return res.status(201).json({ success: true, order: newOrder });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get order by ID
// @route   GET /api/orders/:id
// @access  Private
export const getOrderById = async (req, res) => {
  const { id } = req.params;

  try {
    const requesterId = (req.user._id || req.user.id).toString();
    const isAdmin = req.user && (req.user.role === 'ADMIN' || req.user.role === 'SUPERADMIN');

    const { data: order, error } = await supabase
      .from('orders')
      .select('*, user:users(name, email)')
      .eq('id', id)
      .single();

    if (error || !order) {
      const diskOrder = loadDiskOrders().find(o => String(o.id) === String(id) || String(o._id) === String(id));
      if (diskOrder) {
        if (diskOrder.user_id !== requesterId && !isAdmin) {
          return res.status(403).json({ success: false, message: 'Access denied: You are not authorized to view this order' });
        }
        return res.json({ success: true, order: diskOrder });
      }
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (order.user_id !== requesterId && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Access denied: You are not authorized to view this order' });
    }

    res.json({ success: true, order });
  } catch (error) {
    const diskOrder = loadDiskOrders().find(o => String(o.id) === String(id) || String(o._id) === String(id));
    if (diskOrder) {
      return res.json({ success: true, order: diskOrder });
    }
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Get logged in user orders
// @route   GET /api/orders/myorders
// @access  Private
export const getMyOrders = async (req, res) => {
  const userId = req.user ? (req.user._id || req.user.id) : null;
  const userEmail = req.user ? req.user.email : null;

  if (!userId && !userEmail) {
    return res.json({ success: true, orders: [] });
  }

  let allOrders = [];
  try {
    if (userId) {
      const { data: orders, error } = await supabase
        .from('orders')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(orders)) {
        allOrders = [...orders];
      }
    }
  } catch (error) {
    console.warn('[Orders] Supabase orders fallback:', error?.message);
  }

  try {
    const diskOrders = loadDiskOrders().filter(o => {
      const oUserId = String(o.user_id || o.userId || '').trim();
      if (userId && oUserId && oUserId !== 'null' && oUserId !== 'undefined' && oUserId === String(userId).trim()) {
        return true;
      }
      const oEmail = (o.userEmail || o.buyerEmail || o.customer?.email || '').toLowerCase().trim();
      if (userEmail && oEmail && oEmail === String(userEmail).toLowerCase().trim()) {
        return true;
      }
      return false;
    });
    const existingIds = new Set(allOrders.map(o => (o.id || o._id)?.toString()));
    for (const d of diskOrders) {
      const dId = (d.id || d._id)?.toString();
      if (!existingIds.has(dId)) {
        allOrders.push(d);
        existingIds.add(dId);
      }
    }
  } catch (err) {
    console.warn('[Orders] Error merging disk orders:', err);
  }

  allOrders.sort((a, b) => new Date(b.created_at || b.createdAt || 0) - new Date(a.created_at || a.createdAt || 0));
  return res.json({ success: true, orders: allOrders });
};

// @desc    Get all orders (Admin only)
// @route   GET /api/orders
// @access  Private/Admin
export const getAllOrders = async (req, res) => {
  try {
    const { data: orders, error } = await supabase
      .from('orders')
      .select('*, user:users(name, email)')
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json({ success: true, orders: orders || [] });
  } catch (error) {
    console.warn('[Orders] Supabase orders fallback:', error?.message);
    const diskOrders = loadDiskOrders();
    return res.json({ success: true, orders: diskOrders });
  }
};

// @desc    Update order status (Admin only)
// @route   PUT /api/orders/:id/status
// @access  Private/Admin
export const updateOrderStatus = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  try {
    const { data: order, error: fetchErr } = await supabase.from('orders').select('*').eq('id', id).single();
    if (fetchErr || !order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const updates = { shipping_status: status };
    if (status === 'Delivered') {
      const paymentResult = order.payment_result || {};
      paymentResult.status = 'Completed';
      paymentResult.paidAt = new Date().toISOString();
      updates.payment_result = paymentResult;
      updates.is_paid = true;
      updates.paid_at = new Date().toISOString();
    }

    const { data: updatedOrder, error: updateErr } = await supabase
      .from('orders')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (updateErr) throw updateErr;
    res.json({ success: true, order: updatedOrder });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
