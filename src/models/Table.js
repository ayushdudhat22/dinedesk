const { Schema, model } = require('mongoose');

const tableSchema = new Schema({
  number: { type: Number, required: true, unique: true },
  seats: { type: Number, required: true, min: 1 },
  zone: { type: String, default: 'Main Hall' },
  status: { type: String, enum: ['free', 'occupied', 'reserved'], default: 'free' },
  currentOrder: { type: Schema.Types.ObjectId, ref: 'Order', default: null },
}, { timestamps: true });

module.exports = model('Table', tableSchema);
