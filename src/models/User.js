const { Schema, model } = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new Schema({
  name: { type: String, required: true, trim: true },
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin', 'waiter', 'chef'], default: 'waiter' },
  active: { type: Boolean, default: true },
}, { timestamps: true });

userSchema.methods.verify = function (plain) { return bcrypt.compare(plain, this.passwordHash); };
userSchema.statics.hash = (plain) => bcrypt.hash(plain, 10);

module.exports = model('User', userSchema);
