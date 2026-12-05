const { Schema, model } = require('mongoose');

const lineSchema = new Schema({
  menuItem: { type: Schema.Types.ObjectId, ref: 'MenuItem', required: true },
  name: String,            
  price: Number,           
  qty: { type: Number, min: 1, required: true },
  note: { type: String, default: '' },
  status: { type: String, enum: ['new', 'preparing', 'ready', 'served'], default: 'new' },
  sentAt: { type: Date, default: Date.now },
});

const orderSchema = new Schema({
  number: { type: Number, unique: true },
  table: { type: Schema.Types.ObjectId, ref: 'Table', required: true },
  tableNumber: Number,
  waiter: { type: Schema.Types.ObjectId, ref: 'User' },
  guests: { type: Number, default: 1 },
  items: [lineSchema],
  status: { type: String, enum: ['open', 'paid', 'cancelled'], default: 'open' },
  discountPercent: { type: Number, default: 0, min: 0, max: 100 },
  subtotal: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  tax: { type: Number, default: 0 },
  total: { type: Number, default: 0 },
  paymentMethod: { type: String, enum: ['cash', 'card', 'upi', null], default: null },
  paidAt: Date,
}, { timestamps: true });

orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ paidAt: -1 });

orderSchema.methods.recalc = function (gstPercent) {
  const live = this.items;
  this.subtotal = round(live.reduce((s, i) => s + i.price * i.qty, 0));
  this.discount = round(this.subtotal * this.discountPercent / 100);
  this.tax = round((this.subtotal - this.discount) * gstPercent / 100);
  this.total = round(this.subtotal - this.discount + this.tax);
};
const round = n => Math.round(n * 100) / 100;

module.exports = model('Order', orderSchema);
