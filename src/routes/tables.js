const router = require('express').Router();
const Table = require('../models/Table');
const { allow } = require('../middleware/auth');
const { wrap, HttpError } = require('../middleware/errors');
const { emit } = require('../events');

router.get('/', wrap(async (req, res) => {
  res.json(await Table.find().sort({ number: 1 }).populate('currentOrder', 'number total items.status createdAt guests'));
}));

router.post('/', allow('admin'), wrap(async (req, res) => {
  const { number, seats, zone } = req.body;
  res.status(201).json(await Table.create({ number, seats, zone }));
}));

router.put('/:id', allow('admin'), wrap(async (req, res) => {
  const { number, seats, zone } = req.body;
  const t = await Table.findByIdAndUpdate(req.params.id, { number, seats, zone }, { new: true, runValidators: true });
  if (!t) throw new HttpError(404, 'Table not found');
  res.json(t);
}));

router.patch('/:id/status', wrap(async (req, res) => {
  const t = await Table.findById(req.params.id);
  if (!t) throw new HttpError(404, 'Table not found');
  if (t.status === 'occupied') throw new HttpError(400, 'Table has a running order');
  if (!['free', 'reserved'].includes(req.body.status)) throw new HttpError(400, 'Status must be free or reserved');
  t.status = req.body.status;
  await t.save();
  emit('tables');
  res.json(t);
}));

router.delete('/:id', allow('admin'), wrap(async (req, res) => {
  const t = await Table.findById(req.params.id);
  if (!t) throw new HttpError(404, 'Table not found');
  if (t.status === 'occupied') throw new HttpError(400, 'Cannot delete an occupied table');
  await t.deleteOne();
  res.json({ ok: true });
}));

module.exports = router;
