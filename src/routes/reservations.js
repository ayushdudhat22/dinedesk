const router = require('express').Router();
const Reservation = require('../models/Reservation');
const Table = require('../models/Table');
const { allow } = require('../middleware/auth');
const { wrap, HttpError } = require('../middleware/errors');
const { emit } = require('../events');

router.get('/', wrap(async (req, res) => {
  const q = {};
  if (req.query.from) q.time = { $gte: new Date(req.query.from) };
  if (req.query.status) q.status = req.query.status;
  res.json(await Reservation.find(q).sort({ time: 1 }).populate('table', 'number seats'));
}));

router.post('/', allow('admin', 'waiter'), wrap(async (req, res) => {
  const { guestName, phone, guests, time, table, notes } = req.body;
  if (table) {
    const clash = await Reservation.findOne({
      table, status: 'booked',
      time: { $gte: new Date(new Date(time).getTime() - 90 * 60000), $lte: new Date(new Date(time).getTime() + 90 * 60000) },
    });
    if (clash) throw new HttpError(409, 'That table is already booked within 90 minutes of this time');
  }
  res.status(201).json(await Reservation.create({ guestName, phone, guests, time, table: table || null, notes }));
}));

router.patch('/:id/status', allow('admin', 'waiter'), wrap(async (req, res) => {
  const r = await Reservation.findById(req.params.id);
  if (!r) throw new HttpError(404, 'Reservation not found');
  if (!['booked', 'seated', 'cancelled', 'no-show'].includes(req.body.status)) throw new HttpError(400, 'Invalid status');
  r.status = req.body.status;
  await r.save();
  emit('tables');
  res.json(r);
}));

router.delete('/:id', allow('admin'), wrap(async (req, res) => {
  await Reservation.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));

module.exports = router;
