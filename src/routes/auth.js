const router = require('express').Router();
const User = require('../models/User');
const { sign, requireAuth } = require('../middleware/auth');
const { wrap, HttpError } = require('../middleware/errors');

router.post('/login', wrap(async (req, res) => {
  const { username, password } = req.body;
  const user = await User.findOne({ username: String(username || '').toLowerCase(), active: true }).select('+passwordHash');
  if (!user || !(await user.verify(String(password || '')))) throw new HttpError(401, 'Wrong username or password');
  res.json({ token: sign(user), user: { id: user._id, name: user.name, role: user.role } });
}));

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

module.exports = router;
