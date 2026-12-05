const { Schema, model } = require('mongoose');

const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });
const Counter = model('Counter', counterSchema);

Counter.next = async (name) =>
  (await Counter.findByIdAndUpdate(name, { $inc: { seq: 1 } }, { new: true, upsert: true })).seq;

module.exports = Counter;
