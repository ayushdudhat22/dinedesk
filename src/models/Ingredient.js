const { Schema, model } = require('mongoose');

const ingredientSchema = new Schema({
  name: { type: String, required: true, unique: true, trim: true },
  unit: { type: String, default: 'kg' },
  stock: { type: Number, default: 0, min: 0 },
  reorderLevel: { type: Number, default: 5, min: 0 },
  costPerUnit: { type: Number, default: 0, min: 0 },
  supplier: { type: String, default: '' },
}, { timestamps: true });

module.exports = model('Ingredient', ingredientSchema);
