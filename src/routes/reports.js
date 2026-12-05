const router = require('express').Router();
const Order = require('../models/Order');
const Table = require('../models/Table');
const Ingredient = require('../models/Ingredient');
const Reservation = require('../models/Reservation');
const { allow } = require('../middleware/auth');
const { wrap } = require('../middleware/errors');

const startOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

router.get('/summary', allow('admin'), wrap(async (req, res) => {
  const today = startOfDay();
  const week = startOfDay(new Date(Date.now() - 6 * 86400000));

  const [todayAgg, daily, topItems, payments, tables, openOrders, lowStock, upcoming] = await Promise.all([
    Order.aggregate([
      { $match: { status: 'paid', paidAt: { $gte: today } } },
      { $group: { _id: null, revenue: { $sum: '$total' }, orders: { $sum: 1 }, guests: { $sum: '$guests' } } },
    ]),
    Order.aggregate([
      { $match: { status: 'paid', paidAt: { $gte: week } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$paidAt' } }, revenue: { $sum: '$total' }, orders: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      { $match: { status: 'paid', paidAt: { $gte: week } } },
      { $unwind: '$items' },
      { $group: { _id: '$items.name', qty: { $sum: '$items.qty' }, revenue: { $sum: { $multiply: ['$items.qty', '$items.price'] } } } },
      { $sort: { qty: -1 } }, { $limit: 5 },
    ]),
    Order.aggregate([
      { $match: { status: 'paid', paidAt: { $gte: week } } },
      { $group: { _id: '$paymentMethod', total: { $sum: '$total' }, count: { $sum: 1 } } },
    ]),
    Table.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Order.countDocuments({ status: 'open' }),
    Ingredient.find({ $expr: { $lte: ['$stock', '$reorderLevel'] } }).sort({ stock: 1 }).limit(8),
    Reservation.find({ status: 'booked', time: { $gte: new Date() } }).sort({ time: 1 }).limit(5).populate('table', 'number'),
  ]);

  const map = new Map(daily.map(d => [d._id, d]));
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = startOfDay(new Date(Date.now() - i * 86400000));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    days.push({ date: key, revenue: map.get(key)?.revenue || 0, orders: map.get(key)?.orders || 0 });
  }

  const t = todayAgg[0] || { revenue: 0, orders: 0, guests: 0 };
  res.json({
    today: { revenue: t.revenue, orders: t.orders, guests: t.guests, avgBill: t.orders ? t.revenue / t.orders : 0 },
    openOrders,
    tables: Object.fromEntries(tables.map(x => [x._id, x.n])),
    days, topItems, payments, lowStock, upcoming,
  });
}));

router.get('/live', wrap(async (req, res) => {
  const [tables, openOrders] = await Promise.all([
    Table.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Order.countDocuments({ status: 'open' }),
  ]);
  res.json({ tables: Object.fromEntries(tables.map(x => [x._id, x.n])), openOrders });
}));

module.exports = router;
