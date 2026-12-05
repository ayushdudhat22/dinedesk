require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');
const MenuItem = require('../src/models/MenuItem');
const Table = require('../src/models/Table');
const Ingredient = require('../src/models/Ingredient');
const Reservation = require('../src/models/Reservation');
const Order = require('../src/models/Order');
const Counter = require('../src/models/Counter');

const menu = [
  ['Starters', 'Paneer Tikka', 240, true, 15], ['Starters', 'Hara Bhara Kebab', 200, true, 12],
  ['Starters', 'Chicken 65', 260, false, 15], ['Starters', 'Crispy Corn', 180, true, 10],
  ['Mains', 'Dal Makhani', 220, true, 15], ['Mains', 'Paneer Butter Masala', 260, true, 15],
  ['Mains', 'Kadai Veg', 230, true, 15], ['Mains', 'Butter Chicken', 320, false, 18],
  ['Mains', 'Mutton Rogan Josh', 420, false, 25], ['Mains', 'Veg Biryani', 250, true, 20],
  ['Breads & Rice', 'Butter Naan', 50, true, 6], ['Breads & Rice', 'Garlic Naan', 65, true, 6],
  ['Breads & Rice', 'Tandoori Roti', 30, true, 5], ['Breads & Rice', 'Jeera Rice', 140, true, 8],
  ['Desserts', 'Gulab Jamun', 110, true, 5], ['Desserts', 'Rasmalai', 140, true, 5], ['Desserts', 'Kulfi Falooda', 160, true, 5],
  ['Drinks', 'Masala Chai', 40, true, 5], ['Drinks', 'Sweet Lassi', 90, true, 4],
  ['Drinks', 'Fresh Lime Soda', 80, true, 4], ['Drinks', 'Cold Coffee', 120, true, 6],
];
const ingredients = [
  ['Paneer', 'kg', 4, 5, 380], ['Basmati Rice', 'kg', 40, 15, 110], ['Chicken', 'kg', 12, 8, 220],
  ['Onion', 'kg', 25, 10, 35], ['Tomato', 'kg', 3, 8, 40], ['Butter', 'kg', 6, 3, 520],
  ['Milk', 'litre', 30, 15, 62], ['Wheat Flour', 'kg', 50, 20, 38], ['Tea Leaves', 'kg', 2, 1, 480],
  ['Cooking Oil', 'litre', 18, 10, 140],
];

(async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/dinedesk');
  if (process.argv.includes('--reset')) await mongoose.connection.dropDatabase();

  if (await User.countDocuments()) { console.log('Database already has data. Use --reset to start fresh.'); return mongoose.disconnect(); }

  await User.insertMany([
    { name: 'Owner', username: 'admin', role: 'admin', passwordHash: await User.hash('admin123') },
    { name: 'Ravi (Waiter)', username: 'waiter', role: 'waiter', passwordHash: await User.hash('waiter123') },
    { name: 'Chef Meena', username: 'chef', role: 'chef', passwordHash: await User.hash('chef123') },
  ]);
  const items = await MenuItem.insertMany(menu.map(([category, name, price, veg, prepMinutes]) => ({ category, name, price, veg, prepMinutes })));
  const tables = await Table.insertMany(Array.from({ length: 12 }, (_, i) => ({
    number: i + 1, seats: [2, 2, 4, 4, 4, 4, 6, 6, 2, 4, 8, 8][i], zone: i < 8 ? 'Main Hall' : i < 10 ? 'Terrace' : 'Family Room',
  })));
  await Ingredient.insertMany(ingredients.map(([name, unit, stock, reorderLevel, costPerUnit]) => ({ name, unit, stock, reorderLevel, costPerUnit })));

  const at = (h, m = 0, addDays = 0) => { const d = new Date(); d.setDate(d.getDate() + addDays); d.setHours(h, m, 0, 0); return d; };
  await Reservation.insertMany([
    { guestName: 'Mehta Family', phone: '9898012345', guests: 5, time: at(20, 0), table: tables[6]._id, notes: 'Birthday - bring cake at 9' },
    { guestName: 'Aarav Shah', phone: '9825098250', guests: 2, time: at(21, 0), table: tables[0]._id },
    { guestName: 'Priya Desai', phone: '9712345678', guests: 4, time: at(13, 30, 1), notes: 'Window seat' },
  ]);

  const waiter = await User.findOne({ username: 'waiter' });
  let n = 0;
  for (let day = 6; day >= 0; day--) {
    const count = 8 + Math.floor(Math.random() * 10);
    for (let k = 0; k < count; k++) {
      const picks = Array.from({ length: 2 + Math.floor(Math.random() * 4) }, () => items[Math.floor(Math.random() * items.length)]);
      const when = at(12 + Math.floor(Math.random() * 10), Math.floor(Math.random() * 60), -day);
      const t = tables[Math.floor(Math.random() * tables.length)];
      const o = new Order({
        number: ++n, table: t._id, tableNumber: t.number, waiter: waiter._id, guests: 1 + Math.floor(Math.random() * 5),
        items: picks.map(m => ({ menuItem: m._id, name: m.name, price: m.price, qty: 1 + Math.floor(Math.random() * 3), status: 'served', sentAt: when })),
        status: 'paid', paymentMethod: ['cash', 'card', 'upi', 'upi'][Math.floor(Math.random() * 4)], paidAt: when,
      });
      o.recalc(Number(process.env.GST_PERCENT ?? 5));
      o.createdAt = when; o.updatedAt = when;
      await o.save({ timestamps: false });
    }
  }
  await Counter.findByIdAndUpdate('order', { seq: n }, { upsert: true });

  console.log('Seeded. Logins -> admin/admin123 , waiter/waiter123 , chef/chef123');
  await mongoose.disconnect();
})().catch(e => { console.error(e); process.exit(1); });
