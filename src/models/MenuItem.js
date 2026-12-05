const { Schema, model } = require('mongoose');

const menuItemSchema = new Schema({
  name: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
  veg: { type: Boolean, default: true },
  description: { type: String, trim: true, default: '' },
  prepMinutes: { type: Number, default: 10, min: 1 },
  available: { type: Boolean, default: true },
}, { timestamps: true });

menuItemSchema.index({ category: 1, name: 1 });
module.exports = model('MenuItem', menuItemSchema);
