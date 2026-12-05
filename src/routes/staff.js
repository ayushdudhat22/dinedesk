const router = require('express').Router();
const User = require('../models/User');
const { allow } = require('../middleware/auth');
const { wrap, HttpError } = require('../middleware/errors');

router.use(allow('admin'));

router.get('/', wrap(async (req, res) => res.json(await User.find().sort({ role: 1, name: 1 }))));

router.post('/', wrap(async (req, res) => {
  const { name, username, password, role } = req.body;
  if (!password || String(password).length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
  const u = await User.create({ name, username, role, passwordHash: await User.hash(String(password)) });
  res.status(201).json({ _id: u._id, name: u.name, username: u.username, role: u.role, active: u.active });
}));

router.patch('/:id', wrap(async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u) throw new HttpError(404, 'User not found');
  if (String(u._id) === req.user.id && req.body.active === false) throw new HttpError(400, 'You cannot deactivate yourself');
  if (req.body.name) u.name = req.body.name;
  if (req.body.role) u.role = req.body.role;
  if (typeof req.body.active === 'boolean') u.active = req.body.active;
  if (req.body.password) {
    if (String(req.body.password).length < 6) throw new HttpError(400, 'Password must be at least 6 characters');
    u.passwordHash = await User.hash(String(req.body.password));
  }
  await u.save();
  res.json({ _id: u._id, name: u.name, username: u.username, role: u.role, active: u.active });
}));

module.exports = router;
