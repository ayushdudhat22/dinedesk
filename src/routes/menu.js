const router = require('express').Router();
const MenuItem = require('../models/MenuItem');
const { allow } = require('../middleware/auth');
const { wrap, HttpError } = require('../middleware/errors');

const fields = ['name', 'category', 'price', 'veg', 'description', 'prepMinutes', 'available'];
const pick = (body) => Object.fromEntries(fields.filter(f => body[f] !== undefined).map(f => [f, body[f]]));

router.get('/', wrap(async (req, res) => {
  const q = {};
  if (req.query.category) q.category = req.query.category;
  if (req.query.available === 'true') q.available = true;
  res.json(await MenuItem.find(q).sort({ category: 1, name: 1 }));
}));

router.post('/', allow('admin'), wrap(async (req, res) => res.status(201).json(await MenuItem.create(pick(req.body)))));

router.put('/:id', allow('admin', 'chef'), wrap(async (req, res) => {
  const item = await MenuItem.findByIdAndUpdate(req.params.id, pick(req.body), { new: true, runValidators: true });
  if (!item) throw new HttpError(404, 'Menu item not found');
  res.json(item);
}));

router.delete('/:id', allow('admin'), wrap(async (req, res) => {
  const item = await MenuItem.findByIdAndDelete(req.params.id);
  if (!item) throw new HttpError(404, 'Menu item not found');
  res.json({ ok: true });
}));

module.exports = router;
