const { Schema, model } = require('mongoose');

const reservationSchema = new Schema({
  guestName: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  guests: { type: Number, required: true, min: 1 },
  time: { type: Date, required: true },
  table: { type: Schema.Types.ObjectId, ref: 'Table', default: null },
  notes: { type: String, default: '' },
  status: { type: String, enum: ['booked', 'seated', 'cancelled', 'no-show'], default: 'booked' },
}, { timestamps: true });

reservationSchema.index({ time: 1 });
module.exports = model('Reservation', reservationSchema);
