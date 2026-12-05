require('dotenv').config();
const path = require('path');
const express = require('express');
const connectDB = require('./src/config/db');
const { requireAuth } = require('./src/middleware/auth');
const { notFound, handler } = require('./src/middleware/errors');
const events = require('./src/events');

function buildApp() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));
  app.use(express.static(path.join(__dirname, 'public')));

  app.get('/api/config', (req, res) => res.json({
    name: process.env.RESTAURANT_NAME || 'DineDesk',
    gst: Number(process.env.GST_PERCENT ?? 5),
  }));

  app.use('/api/auth', require('./src/routes/auth'));
  app.get('/api/events', requireAuth, events.subscribe);
  app.use('/api/menu', requireAuth, require('./src/routes/menu'));
  app.use('/api/tables', requireAuth, require('./src/routes/tables'));
  app.use('/api/orders', requireAuth, require('./src/routes/orders'));
  app.use('/api/reservations', requireAuth, require('./src/routes/reservations'));
  app.use('/api/inventory', requireAuth, require('./src/routes/inventory'));
  app.use('/api/staff', requireAuth, require('./src/routes/staff'));
  app.use('/api/reports', requireAuth, require('./src/routes/reports'));

  app.use('/api', notFound);
  app.use(handler);
  return app;
}

async function start() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/dinedesk';
  try {
    await connectDB(uri);
  } catch (err) {
    console.error('\nCould not connect to MongoDB at', uri);
    console.error('-> Start MongoDB (or put your Atlas URI in .env as MONGODB_URI) and try again.\n');
    process.exit(1);
  }
  const port = process.env.PORT || 3000;
  buildApp().listen(port, () => console.log(`DineDesk running -> http://localhost:${port}`));
}

if (require.main === module) start();
module.exports = { buildApp };
