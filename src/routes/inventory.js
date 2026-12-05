const router = require('express').Router();
const Ingredient = require('../models/Ingredient');
const { allow } = require('../middleware/auth');
const { wrap, HttpError } = require('../middleware/errors');

const fields = ['name', 'unit', 'stock', 'reorderLevel', 'costPerUnit', 'supplier'];
const pick = (b) => Object.fromEntries(fields.filter(f => b[f] !== undefined).map(f => [f, b[f]]));

router.use(allow('admin', 'chef'));

router.get('/', wrap(async (req, res) => res.json(await Ingredient.find().sort({ name: 1 }))));
router.post('/', wrap(async (req, res) => res.status(201).json(await Ingredient.create(pick(req.body)))));
router.put('/:id', wrap(async (req, res) => {
  const i = await Ingredient.findByIdAndUpdate(req.params.id, pick(req.body), { new: true, runValidators: true });
  if (!i) throw new HttpError(404, 'Ingredient not found');
  res.json(i);
}));

router.patch('/:id/adjust', wrap(async (req, res) => {
  const delta = Number(req.body.delta);
  if (!Number.isFinite(delta)) throw new HttpError(400, 'delta must be a number');
  const i = await Ingredient.findById(req.params.id);
  if (!i) throw new HttpError(404, 'Ingredient not found');
  i.stock = Math.max(0, Math.round((i.stock + delta) * 100) / 100);
  await i.save();
  res.json(i);
}));

router.delete('/:id', allow('admin'), wrap(async (req, res) => {
  await Ingredient.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));

module.exports = router;
