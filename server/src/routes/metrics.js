/**
 * routes/metrics.js - Dashboard KPI calculations
 * Supports date range filtering via query params: from, to (dd/mm/yyyy), dateField (order_date|delivery_date)
 */
const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { authenticateToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/rbac');

// Bảo vệ: Chỉ Admin và Quản trị mới được truy cập dữ liệu KPI tổng quan
router.use(authenticateToken);
router.use(requireRole(['admin', 'manager']));

/**
 * Parse dd/mm/yyyy string to Date object
 * @param {string} str - Date string in dd/mm/yyyy format
 * @returns {Date|null}
 */
const parseDMY = (str) => {
  if (!str) return null;
  const parts = str.split('/');
  if (parts.length !== 3) return null;
  const [d, m, y] = parts.map(Number);
  if (isNaN(d) || isNaN(m) || isNaN(y)) return null;
  return new Date(y, m - 1, d);
};

/**
 * Format Date object to dd/mm/yyyy string
 * @param {Date} date
 * @returns {string}
 */
const formatDMY = (date) => {
  if (!date) return null;
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
};

// GET /api/metrics?from=11/10/2026&to=28/10/2026&dateField=order_date
router.get('/', (req, res) => {
  try {
    const { from, to, dateField } = req.query;

    const fromDate = parseDMY(from);
    const toDate = parseDMY(to);
    // Validate dateField: only allow 'order_date' or 'delivery_date'
    const filterField = dateField === 'delivery_date' ? 'delivery_date' : 'order_date';

    let orders = db.prepare('SELECT * FROM orders').all();
    let expenses = db.prepare('SELECT * FROM expenses').all();

    // Filter orders & expenses by date range
    if (fromDate || toDate) {
      orders = orders.filter(o => {
        const d = parseDMY(o[filterField]);
        if (!d) return true; // Giữ lại nếu không có ngày
        if (fromDate && d < fromDate) return false;
        if (toDate && d > toDate) return false;
        return true;
      });
      // Expenses always filter by expense date (expenses.date)
      expenses = expenses.filter(e => {
        const d = parseDMY(e.date);
        if (!d) return true;
        if (fromDate && d < fromDate) return false;
        if (toDate && d > toDate) return false;
        return true;
      });
    }

    // Calculate minOrderDate from ALL orders (unfiltered) for default range
    const allOrders = db.prepare("SELECT order_date FROM orders WHERE status != 'cancelled'").all();
    let minOrderDate = null;
    for (const o of allOrders) {
      const d = parseDMY(o.order_date);
      if (d && (!minOrderDate || d < minOrderDate)) minOrderDate = d;
    }

    const activeOrders = orders.filter(o => o.status !== 'cancelled');

    // Capital
    const totalCapital = expenses.reduce((sum, e) => sum + (e.total_cost || 0), 0);

    // Revenue (chỉ tính đơn hiệu lực không hủy)
    const totalPotentialRevenue = activeOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
    const deliveredRevenue = activeOrders
      .filter(o => o.status === 'completed')
      .reduce((sum, o) => sum + (o.total_amount || 0), 0);

    // Cash collected (chỉ tính đơn hiệu lực)
    const actualCollectedCash = activeOrders.reduce((sum, o) => {
      if (o.status === 'completed') return sum + o.total_amount;
      if (o.status === 'pending' || o.status === 'ready' || o.status === 'delivering') return sum + (o.deposit_amount || 0);
      return sum;
    }, 0);

    // Pending orders metrics (chỉ tính đơn hiệu lực)
    const pendingOrders = activeOrders.filter(o => o.status === 'pending' || o.status === 'ready' || o.status === 'delivering');
    const pendingDeposit = pendingOrders.reduce((sum, o) => sum + (o.deposit_amount || 0), 0);
    const pendingRevenue = pendingOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
    const pendingCollection = pendingOrders.reduce((sum, o) => sum + (o.remaining_amount || 0), 0);

    // Profit
    const profit = actualCollectedCash - totalCapital;
    const expectedProfit = totalPotentialRevenue - totalCapital;

    // Status counts (all chỉ tính đơn có hiệu lực)
    const statusCounts = {
      all: activeOrders.length,
      totalAll: orders.length,
      pending: activeOrders.filter(o => o.status === 'pending').length,
      ready: activeOrders.filter(o => o.status === 'ready').length,
      delivering: activeOrders.filter(o => o.status === 'delivering').length,
      completed: activeOrders.filter(o => o.status === 'completed').length,
      cancelled: orders.filter(o => o.status === 'cancelled').length
    };

    // Top products
    const productMap = {};
    activeOrders.forEach(o => {
      const p = o.product_name || 'Bó hoa tươi';
      productMap[p] = (productMap[p] || 0) + (o.quantity || 1);
    });
    const topProducts = Object.entries(productMap)
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    // Channels
    const channelMap = {};
    activeOrders.forEach(o => {
      const c = o.channel || 'Khác';
      channelMap[c] = (channelMap[c] || 0) + 1;
    });

    // Recent orders (last 10 active)
    const recentOrders = activeOrders
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 10)
      .map(o => ({
        id: o.id,
        customerName: o.customer_name,
        productName: o.product_name,
        totalAmount: o.total_amount,
        status: o.status,
        deliveryDate: o.delivery_date
      }));

    res.json({
      totalCapital,
      totalExpensesCount: expenses.length,
      totalPotentialRevenue,
      deliveredRevenue,
      actualCollectedCash,
      pendingDeposit,
      pendingRevenue,
      pendingCollection,
      profit,
      expectedProfit,
      statusCounts,
      minOrderDate: formatDMY(minOrderDate),
      topProducts,
      channelMap,
      recentOrders
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
