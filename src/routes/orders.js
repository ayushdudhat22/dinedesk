const router = require('express').Router();
const Order = require('../models/Order');
const Table = require('../models/Table');
const MenuItem = require('../models/MenuItem');
const Counter = require('../models/Counter');
const { allow } = require('../middleware/auth');
const { wrap, HttpError } = require('../middleware/errors');
const { emit } = require('../events');

const gst = () => Number(process.env.GST_PERCENT ?? 5);

async function loadOpen(id) {
  const order = await Order.findById(id);
  if (!order) throw new HttpError(404, 'Order not found');
  if (order.status !== 'open') throw new HttpError(400, `Order is already ${order.status}`);
  return order;
}

router.get('/', wrap(async (req, res) => {
  const q = {};
  if (req.query.status) q.status = req.query.status;
  if (req.query.today) { const d = new Date(); d.setHours(0, 0, 0, 0); q.createdAt = { $gte: d }; }
  res.json(await Order.find(q).sort({ createdAt: -1 }).limit(200));
}));

router.get('/:id', wrap(async (req, res) => {
  const o = await Order.findById(req.params.id);
  if (!o) throw new HttpError(404, 'Order not found');
  res.json(o);
}));

router.get('/kitchen/board', wrap(async (req, res) => {
  const orders = await Order.find({ status: 'open', 'items.status': { $in: ['new', 'preparing', 'ready'] } }).sort({ createdAt: 1 });
  const lines = [];
  for (const o of orders) {
    for (const it of o.items) {
      if (it.status !== 'served') {
        lines.push({
          orderId: o._id, orderNumber: o.number, tableNumber: o.tableNumber,
          lineId: it._id, name: it.name, qty: it.qty, note: it.note, status: it.status, sentAt: it.sentAt,
        });
      }
    }
  }
  res.json(lines);
}));

router.post('/', allow('admin', 'waiter'), wrap(async (req, res) => {
  const table = await Table.findById(req.body.table);
  if (!table) throw new HttpError(404, 'Table not found');
  if (table.status === 'occupied') throw new HttpError(409, 'Table already has a running order');
  const order = await Order.create({
    number: await Counter.next('order'),
    table: table._id,
    tableNumber: table.number,
    waiter: req.user.id,
    guests: Number(req.body.guests) || 1,
  });
  table.status = 'occupied';
  table.currentOrder = order._id;
  await table.save();
  emit('tables');
  res.status(201).json(order);
}));

router.post('/:id/items', allow('admin', 'waiter'), wrap(async (req, res) => {
  const order = await loadOpen(req.params.id);
  const incoming = Array.isArray(req.body.items) ? req.body.items : [];
  if (!incoming.length) throw new HttpError(400, 'Add at least one item');
  const menu = await MenuItem.find({ _id: { $in: incoming.map(i => i.menuItem) } });
  const byId = new Map(menu.map(m => [String(m._id), m]));
  for (const i of incoming) {
    const m = byId.get(String(i.menuItem));
    if (!m) throw new HttpError(404, 'A menu item no longer exists');
    if (!m.available) throw new HttpError(400, `${m.name} is not available right now`);
    const qty = Math.max(1, parseInt(i.qty, 10) || 1);
    order.items.push({ menuItem: m._id, name: m.name, price: m.price, qty, note: String(i.note || '').slice(0, 120) });
  }
  order.recalc(gst());
  await order.save();
  emit('kitchen');
  emit('tables');
  res.json(order);
}));

router.delete('/:id/items/:lineId', allow('admin', 'waiter'), wrap(async (req, res) => {
  const order = await loadOpen(req.params.id);
  const line = order.items.id(req.params.lineId);
  if (!line) throw new HttpError(404, 'Item not found on this order');
  if (line.status !== 'new') throw new HttpError(400, 'Kitchen has already started this item');
  line.deleteOne();
  order.recalc(gst());
  await order.save();
  emit('kitchen');
  res.json(order);
}));

const flow = { new: 'preparing', preparing: 'ready', ready: 'served' };
router.patch('/:id/items/:lineId/advance', wrap(async (req, res) => {
  const order = await loadOpen(req.params.id);
  const line = order.items.id(req.params.lineId);
  if (!line) throw new HttpError(404, 'Item not found on this order');
  const next = flow[line.status];
  if (!next) throw new HttpError(400, 'Item already served');
  const isServe = next === 'served';
  if (isServe && req.user.role === 'chef') throw new HttpError(403, 'Only waiters mark items as served');
  if (!isServe && req.user.role === 'waiter') throw new HttpError(403, 'Only the kitchen updates cooking status');
  line.status = next;
  await order.save();
  emit('kitchen');
  emit('tables');
  res.json(order);
}));

router.patch('/:id/discount', allow('admin'), wrap(async (req, res) => {
  const order = await loadOpen(req.params.id);
  order.discountPercent = Math.min(100, Math.max(0, Number(req.body.percent) || 0));
  order.recalc(gst());
  await order.save();
  res.json(order);
}));

router.post('/:id/pay', allow('admin', 'waiter'), wrap(async (req, res) => {
  const order = await loadOpen(req.params.id);
  const method = req.body.method;
  if (!['cash', 'card', 'upi'].includes(method)) throw new HttpError(400, 'Choose cash, card or upi');
  if (!order.items.length) throw new HttpError(400, 'Nothing to bill');
  order.recalc(gst());
  order.status = 'paid';
  order.paymentMethod = method;
  order.paidAt = new Date();
  await order.save();
  await Table.findByIdAndUpdate(order.table, { status: 'free', currentOrder: null });
  emit('tables');
  emit('kitchen');
  res.json(order);
}));

router.post('/:id/cancel', allow('admin'), wrap(async (req, res) => {
  const order = await loadOpen(req.params.id);
  order.status = 'cancelled';
  await order.save();
  await Table.findByIdAndUpdate(order.table, { status: 'free', currentOrder: null });
  emit('tables');
  emit('kitchen');
  res.json(order);
}));

module.exports = router;
