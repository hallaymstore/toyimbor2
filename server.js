require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const path = require('path');

const app = express();

mongoose.set('bufferCommands', false);

const DAILY_SLOTS = [
  {
    key: 'morning',
    label: "09:00 - 13:00",
    shortLabel: "Ertalab",
    description: "Ertalabgi nikoh va dastur uchun",
  },
  {
    key: 'afternoon',
    label: "14:00 - 18:00",
    shortLabel: "Kunduz",
    description: "Kunduzgi marosim va dasturxon uchun",
  },
  {
    key: 'evening',
    label: "19:00 - 23:30",
    shortLabel: "Kechki bazm",
    description: "Kechki bazm va mehmonlar kutuvi uchun",
  },
];

const SLOT_KEYS = DAILY_SLOTS.map((slot) => slot.key);
const SLOT_LOOKUP = Object.fromEntries(DAILY_SLOTS.map((slot) => [slot.key, slot]));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/api', (req, res, next) => {
  if (req.path === '/health') {
    return next();
  }

  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      error: "Ma'lumotlar bazasi ulanmagan. MONGODB_URI va tarmoq holatini tekshiring.",
    });
  }

  return next();
});

mongoose
  .connect(
    process.env.MONGODB_URI ||
      'mongodb+srv://abumafia0:abumafia0@abumafia.h1trttg.mongodb.net/toyimbor2?appName=abumafia',
    {
      serverSelectionTimeoutMS: 5000,
    }
  )
  .then(async () => {
    console.log('MongoDB connected');
    await ensureDefaultAdmin();
  })
  .catch((err) => console.error('MongoDB connection error:', err));

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true },
  password: { type: String, required: true },
  role: { type: String, enum: ['user', 'owner', 'admin'], default: 'owner' },
  phone: { type: String, default: '' },
  avatarUrl: { type: String, default: '' },
  bio: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
});

const hallSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    name: { type: String, required: true, trim: true },
    tagline: { type: String, default: '' },
    location: { type: String, required: true, trim: true },
    district: { type: String, default: '' },
    address: { type: String, default: '' },
    priceFrom: { type: Number, default: 0 },
    capacity: { type: Number, default: 0 },
    description: { type: String, default: '' },
    amenities: [{ type: String }],
    gallery: [{ type: String }],
    coverImage: { type: String, default: '' },
    phone: { type: String, default: '' },
    telegram: { type: String, default: '' },
    isPublished: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const postSchema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  hall: { type: mongoose.Schema.Types.ObjectId, ref: 'Hall', required: true },
  title: { type: String, required: true, trim: true },
  excerpt: { type: String, default: '' },
  content: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now },
});

const bookingRequestSchema = new mongoose.Schema({
  hall: { type: mongoose.Schema.Types.ObjectId, ref: 'Hall', required: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  eventDate: { type: String, required: true },
  slotKey: { type: String, enum: SLOT_KEYS, required: true },
  applicantName: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  guestCount: { type: Number, required: true },
  eventType: { type: String, default: "To'y marosimi" },
  brideName: { type: String, default: '' },
  groomName: { type: String, default: '' },
  note: { type: String, default: '' },
  status: {
    type: String,
    enum: ['pending', 'confirmed', 'rejected', 'cancelled', 'expired'],
    default: 'pending',
  },
  responseNote: { type: String, default: '' },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewedAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
});

bookingRequestSchema.index({ hall: 1, eventDate: 1, slotKey: 1, status: 1 });

const User = mongoose.model('User', userSchema);
const Hall = mongoose.model('Hall', hallSchema);
const Post = mongoose.model('Post', postSchema);
const BookingRequest = mongoose.model('BookingRequest', bookingRequestSchema);

function sanitizeString(value) {
  return String(value || '').trim();
}

function sanitizePhone(value) {
  return sanitizeString(value).replace(/\s+/g, ' ');
}

function parseNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function parseList(value) {
  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeString(item))
      .filter(Boolean)
      .filter((item, index, all) => all.indexOf(item) === index);
  }

  return sanitizeString(value)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .filter((item, index, all) => all.indexOf(item) === index);
}

function localToday() {
  const now = new Date();
  const offsetNow = new Date(now.getTime() - now.getTimezoneOffset() * 60 * 1000);
  return offsetNow.toISOString().slice(0, 10);
}

function normalizeDateInput(value) {
  const date = sanitizeString(value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
}

function addDays(dateString, daysToAdd) {
  const date = new Date(`${dateString}T00:00:00`);
  date.setDate(date.getDate() + daysToAdd);
  const offsetDate = new Date(date.getTime() - date.getTimezoneOffset() * 60 * 1000);
  return offsetDate.toISOString().slice(0, 10);
}

function escapeRegex(value) {
  return sanitizeString(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function createTempPassword(length = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let password = '';
  for (let index = 0; index < length; index += 1) {
    password += chars[Math.floor(Math.random() * chars.length)];
  }
  return password;
}

function serializeUser(user) {
  if (!user) {
    return null;
  }

  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone || '',
    avatarUrl: user.avatarUrl || '',
    bio: user.bio || '',
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

function serializeHallSummary(hall) {
  if (!hall) {
    return null;
  }

  const ownerDetails =
    hall.owner && hall.owner.name
      ? {
          id: hall.owner._id,
          name: hall.owner.name,
          phone: hall.owner.phone || hall.phone || '',
          avatarUrl: hall.owner.avatarUrl || '',
        }
      : null;

  return {
    id: hall._id,
    name: hall.name,
    tagline: hall.tagline || '',
    location: hall.location,
    district: hall.district || '',
    priceFrom: hall.priceFrom || 0,
    capacity: hall.capacity || 0,
    description: hall.description || '',
    amenities: Array.isArray(hall.amenities) ? hall.amenities.slice(0, 5) : [],
    coverImage: hall.coverImage || (hall.gallery && hall.gallery[0]) || '',
    isPublished: hall.isPublished,
    owner: ownerDetails,
    updatedAt: hall.updatedAt,
  };
}

function serializeHallDetail(hall) {
  const summary = serializeHallSummary(hall);
  if (!summary) {
    return null;
  }

  return {
    ...summary,
    address: hall.address || '',
    phone: hall.phone || (hall.owner && hall.owner.phone) || '',
    telegram: hall.telegram || '',
    gallery: Array.isArray(hall.gallery) ? hall.gallery : [],
    amenities: Array.isArray(hall.amenities) ? hall.amenities : [],
    ownerBio: hall.owner?.bio || '',
  };
}

function serializePost(post) {
  return {
    id: post._id,
    title: post.title,
    excerpt: post.excerpt || '',
    content: post.content || '',
    imageUrl: post.imageUrl || '',
    createdAt: post.createdAt,
  };
}

function serializeBooking(booking) {
  return {
    id: booking._id,
    eventDate: booking.eventDate,
    slotKey: booking.slotKey,
    slotLabel: SLOT_LOOKUP[booking.slotKey]?.label || booking.slotKey,
    applicantName: booking.applicantName,
    phone: booking.phone,
    guestCount: booking.guestCount,
    eventType: booking.eventType,
    brideName: booking.brideName || '',
    groomName: booking.groomName || '',
    note: booking.note || '',
    status: booking.status,
    responseNote: booking.responseNote || '',
    createdAt: booking.createdAt,
    reviewedAt: booking.reviewedAt || null,
    hall: booking.hall
      ? {
          id: booking.hall._id,
          name: booking.hall.name,
          location: booking.hall.location,
        }
      : null,
    owner: booking.owner && booking.owner.name
      ? {
          id: booking.owner._id,
          name: booking.owner.name,
          email: booking.owner.email,
        }
      : null,
  };
}

async function ensureDefaultAdmin() {
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@toyimbor.uz').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin123!';

  const existingAdmin = await User.findOne({ email: adminEmail });
  if (existingAdmin) {
    return;
  }

  const hashedPassword = await bcrypt.hash(adminPassword, 10);
  await User.create({
    name: 'Platform Admin',
    email: adminEmail,
    password: hashedPassword,
    role: 'admin',
    isActive: true,
  });

  console.log(`Default admin created: ${adminEmail} / ${adminPassword}`);
}

function authMiddleware(req, res, next) {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  if (!token) {
    return res.status(401).json({ error: 'Kirish talab qilinadi.' });
  }

  try {
    const verified = jwt.verify(token, process.env.JWT_SECRET || 'secret');
    req.user = verified;
    return next();
  } catch (error) {
    return res.status(401).json({ error: 'Token yaroqsiz yoki muddati tugagan.' });
  }
}

function roleMiddleware(roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Bu amal uchun ruxsat yetarli emas." });
    }
    return next();
  };
}

async function buildAvailability(hallId, fromDate, days) {
  const safeDays = clamp(days, 1, 31);
  const startDate = normalizeDateInput(fromDate) || localToday();
  const endDate = addDays(startDate, safeDays - 1);

  const [confirmedBookings, pendingBookings] = await Promise.all([
    BookingRequest.find({
      hall: hallId,
      eventDate: { $gte: startDate, $lte: endDate },
      status: 'confirmed',
    }).lean(),
    BookingRequest.find({
      hall: hallId,
      eventDate: { $gte: startDate, $lte: endDate },
      status: 'pending',
    }).lean(),
  ]);

  const confirmedMap = new Set(
    confirmedBookings.map((booking) => `${booking.eventDate}-${booking.slotKey}`)
  );
  const pendingMap = pendingBookings.reduce((accumulator, booking) => {
    const key = `${booking.eventDate}-${booking.slotKey}`;
    accumulator[key] = (accumulator[key] || 0) + 1;
    return accumulator;
  }, {});

  return Array.from({ length: safeDays }, (_, index) => {
    const currentDate = addDays(startDate, index);
    return {
      date: currentDate,
      slots: DAILY_SLOTS.map((slot) => {
        const compoundKey = `${currentDate}-${slot.key}`;
        const pendingCount = pendingMap[compoundKey] || 0;
        const isBooked = confirmedMap.has(compoundKey);

        return {
          key: slot.key,
          label: slot.label,
          shortLabel: slot.shortLabel,
          description: slot.description,
          status: isBooked ? 'booked' : 'available',
          pendingCount,
        };
      }),
    };
  });
}

async function reviewBookingRequest({ reviewerId, reviewerRole, bookingId, status, responseNote }) {
  const booking = await BookingRequest.findById(bookingId);
  if (!booking) {
    const error = new Error('Ariza topilmadi.');
    error.statusCode = 404;
    throw error;
  }

  if (reviewerRole === 'owner' && String(booking.owner) !== String(reviewerId)) {
    const error = new Error('Siz bu arizani boshqara olmaysiz.');
    error.statusCode = 403;
    throw error;
  }

  if (!['confirmed', 'rejected', 'cancelled'].includes(status)) {
    const error = new Error("Status faqat 'confirmed', 'rejected' yoki 'cancelled' bo'lishi mumkin.");
    error.statusCode = 400;
    throw error;
  }

  if (status === 'confirmed') {
    const existingConfirmed = await BookingRequest.findOne({
      _id: { $ne: booking._id },
      hall: booking.hall,
      eventDate: booking.eventDate,
      slotKey: booking.slotKey,
      status: 'confirmed',
    }).lean();

    if (existingConfirmed) {
      const error = new Error("Bu slot allaqachon boshqa to'y uchun tasdiqlangan.");
      error.statusCode = 409;
      throw error;
    }
  }

  booking.status = status;
  booking.responseNote = sanitizeString(responseNote);
  booking.reviewedBy = reviewerId;
  booking.reviewedAt = new Date();
  await booking.save();

  if (status === 'confirmed') {
    await BookingRequest.updateMany(
      {
        _id: { $ne: booking._id },
        hall: booking.hall,
        eventDate: booking.eventDate,
        slotKey: booking.slotKey,
        status: 'pending',
      },
      {
        status: 'expired',
        responseNote: 'Mazkur slot boshqa ariza orqali band qilindi.',
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
      }
    );
  }

  return booking;
}

app.get('/api/public/summary', async (req, res) => {
  try {
    const [featuredHalls, hallsCount, ownersCount, confirmedCount, pendingCount] = await Promise.all([
      Hall.find({ isPublished: true })
        .populate('owner', 'name phone avatarUrl')
        .sort({ updatedAt: -1, createdAt: -1 })
        .limit(3)
        .lean(),
      Hall.countDocuments({ isPublished: true }),
      User.countDocuments({ role: 'owner', isActive: true }),
      BookingRequest.countDocuments({ status: 'confirmed' }),
      BookingRequest.countDocuments({ status: 'pending' }),
    ]);

    res.json({
      slots: DAILY_SLOTS,
      stats: {
        hallsCount,
        ownersCount,
        confirmedCount,
        pendingCount,
      },
      featuredHalls: featuredHalls.map(serializeHallSummary),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/public/halls', async (req, res) => {
  try {
    const filter = { isPublished: true };
    const search = sanitizeString(req.query.q);
    const district = sanitizeString(req.query.district);
    const minCapacity = parseNumber(req.query.minCapacity, 0);
    const limit = clamp(parseNumber(req.query.limit, 0), 0, 24);

    if (district) {
      filter.district = district;
    }

    if (minCapacity > 0) {
      filter.capacity = { $gte: minCapacity };
    }

    if (search) {
      const searchRegex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { name: searchRegex },
        { location: searchRegex },
        { district: searchRegex },
        { description: searchRegex },
      ];
    }

    let query = Hall.find(filter)
      .populate('owner', 'name phone avatarUrl')
      .sort({ updatedAt: -1, createdAt: -1 });

    if (limit > 0) {
      query = query.limit(limit);
    }

    const halls = await query.lean();

    res.json({
      slots: DAILY_SLOTS,
      items: halls.map(serializeHallSummary),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/public/halls/:id', async (req, res) => {
  try {
    const hall = await Hall.findOne({ _id: req.params.id, isPublished: true })
      .populate('owner', 'name phone avatarUrl bio')
      .lean();

    if (!hall) {
      return res.status(404).json({ error: "To'yxona topilmadi." });
    }

    const [posts, availability] = await Promise.all([
      Post.find({ hall: hall._id }).sort({ createdAt: -1 }).limit(6).lean(),
      buildAvailability(hall._id, localToday(), 7),
    ]);

    return res.json({
      slots: DAILY_SLOTS,
      hall: serializeHallDetail(hall),
      posts: posts.map(serializePost),
      availability,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/public/halls/:id/availability', async (req, res) => {
  try {
    const hall = await Hall.findOne({ _id: req.params.id, isPublished: true }).select('_id').lean();
    if (!hall) {
      return res.status(404).json({ error: "To'yxona topilmadi." });
    }

    const fromDate = normalizeDateInput(req.query.from) || localToday();
    const days = clamp(parseNumber(req.query.days, 10), 1, 21);
    const availability = await buildAvailability(hall._id, fromDate, days);

    return res.json({
      slots: DAILY_SLOTS,
      fromDate,
      availability,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/public/booking-requests', async (req, res) => {
  try {
    const hallId = sanitizeString(req.body.hallId);
    const hall = await Hall.findOne({ _id: hallId, isPublished: true }).lean();

    if (!hall) {
      return res.status(404).json({ error: "Tanlangan to'yxona topilmadi." });
    }

    const applicantName = sanitizeString(req.body.applicantName);
    const phone = sanitizePhone(req.body.phone);
    const eventDate = normalizeDateInput(req.body.eventDate);
    const slotKey = sanitizeString(req.body.slotKey);
    const guestCount = parseNumber(req.body.guestCount, 0);

    if (!applicantName || !phone || !eventDate || !slotKey || guestCount <= 0) {
      return res.status(400).json({
        error: "Ism, telefon, sana, slot va mehmonlar soni to'g'ri to'ldirilishi kerak.",
      });
    }

    if (!SLOT_LOOKUP[slotKey]) {
      return res.status(400).json({ error: "Kuniga faqat 3 ta ruxsat etilgan slotdan birini tanlang." });
    }

    if (eventDate < localToday()) {
      return res.status(400).json({ error: "O'tgan sana uchun ariza yuborib bo'lmaydi." });
    }

    if (hall.capacity > 0 && guestCount > hall.capacity) {
      return res.status(400).json({
        error: `Bu to'yxona sig'imi ${hall.capacity} mehmon. Kiritilgan son sig'imdan katta.`,
      });
    }

    const [existingConfirmed, existingPending] = await Promise.all([
      BookingRequest.findOne({
        hall: hall._id,
        eventDate,
        slotKey,
        status: 'confirmed',
      }).lean(),
      BookingRequest.findOne({
        hall: hall._id,
        eventDate,
        slotKey,
        phone,
        status: { $in: ['pending', 'confirmed'] },
      }).lean(),
    ]);

    if (existingConfirmed) {
      return res.status(409).json({ error: "Bu slot allaqachon tasdiqlanib bo'lgan." });
    }

    if (existingPending) {
      return res.status(409).json({
        error: "Siz shu slot uchun avval ham ariza qoldirgansiz. Owner javobini kuting.",
      });
    }

    const bookingRequest = await BookingRequest.create({
      hall: hall._id,
      owner: hall.owner,
      eventDate,
      slotKey,
      applicantName,
      phone,
      guestCount,
      eventType: sanitizeString(req.body.eventType) || "To'y marosimi",
      brideName: sanitizeString(req.body.brideName),
      groomName: sanitizeString(req.body.groomName),
      note: sanitizeString(req.body.note),
      status: 'pending',
    });

    return res.status(201).json({
      message: 'Arizangiz yuborildi. To‘yxona egasi tasdiqlagach slot band qilinadi.',
      requestId: bookingRequest._id,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/auth/register', async (req, res) => {
  return res.status(403).json({
    error: "Mijozlar uchun ro'yxatdan o'tish yopilgan. Bron qilish uchun to'yxona sahifasidan ariza yuboring.",
  });
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = sanitizeString(req.body.email).toLowerCase();
    const password = sanitizeString(req.body.password);

    const user = await User.findOne({ email });
    if (!user || !user.isActive) {
      return res.status(400).json({ error: 'Login yoki parol noto‘g‘ri.' });
    }

    if (user.role === 'user') {
      return res.status(403).json({
        error: "Mijozlar uchun login kerak emas. To'yxona sahifasidan to'g'ridan-to'g'ri ariza yuboring.",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Login yoki parol noto‘g‘ri.' });
    }

    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET || 'secret',
      { expiresIn: '1d' }
    );

    return res.json({
      token,
      user: serializeUser(user),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/users/profile', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).lean();
    if (!user) {
      return res.status(404).json({ error: 'Foydalanuvchi topilmadi.' });
    }
    return res.json(serializeUser(user));
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.put('/api/users/profile', authMiddleware, async (req, res) => {
  try {
    const updateData = {
      name: sanitizeString(req.body.name),
      phone: sanitizePhone(req.body.phone),
      avatarUrl: sanitizeString(req.body.avatarUrl),
      bio: sanitizeString(req.body.bio),
    };

    if (!updateData.name) {
      return res.status(400).json({ error: 'Ism bo‘sh bo‘lishi mumkin emas.' });
    }

    const updatedUser = await User.findByIdAndUpdate(req.user.id, updateData, {
      new: true,
      runValidators: true,
    }).lean();

    return res.json(serializeUser(updatedUser));
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/owner/overview', authMiddleware, roleMiddleware(['owner']), async (req, res) => {
  try {
    const hall = await Hall.findOne({ owner: req.user.id }).lean();

    const [pendingRequests, confirmedRequests, totalRequests, postCount] = await Promise.all([
      BookingRequest.countDocuments({ owner: req.user.id, status: 'pending' }),
      BookingRequest.countDocuments({ owner: req.user.id, status: 'confirmed' }),
      BookingRequest.countDocuments({ owner: req.user.id }),
      hall ? Post.countDocuments({ hall: hall._id }) : Promise.resolve(0),
    ]);

    return res.json({
      hall: hall ? serializeHallDetail(hall) : null,
      metrics: {
        pendingRequests,
        confirmedRequests,
        totalRequests,
        postCount,
        isPublished: hall?.isPublished || false,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/owner/hall', authMiddleware, roleMiddleware(['owner']), async (req, res) => {
  try {
    const hall = await Hall.findOne({ owner: req.user.id }).lean();
    return res.json({ hall: hall ? serializeHallDetail(hall) : null, slots: DAILY_SLOTS });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.put('/api/owner/hall', authMiddleware, roleMiddleware(['owner']), async (req, res) => {
  try {
    const hallData = {
      owner: req.user.id,
      name: sanitizeString(req.body.name),
      tagline: sanitizeString(req.body.tagline),
      location: sanitizeString(req.body.location),
      district: sanitizeString(req.body.district),
      address: sanitizeString(req.body.address),
      priceFrom: parseNumber(req.body.priceFrom, 0),
      capacity: parseNumber(req.body.capacity, 0),
      description: sanitizeString(req.body.description),
      amenities: parseList(req.body.amenities),
      gallery: parseList(req.body.gallery),
      coverImage: sanitizeString(req.body.coverImage),
      phone: sanitizePhone(req.body.phone),
      telegram: sanitizeString(req.body.telegram),
      isPublished: Boolean(req.body.isPublished),
    };

    if (!hallData.name || !hallData.location || hallData.capacity <= 0) {
      return res.status(400).json({
        error: "To'yxona nomi, joylashuv va sig'im majburiy maydonlar hisoblanadi.",
      });
    }

    if (!hallData.coverImage && hallData.gallery.length > 0) {
      hallData.coverImage = hallData.gallery[0];
    }

    const hall = await Hall.findOneAndUpdate(
      { owner: req.user.id },
      hallData,
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    ).lean();

    return res.json({
      message: "To'yxona profili saqlandi.",
      hall: serializeHallDetail(hall),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/owner/posts', authMiddleware, roleMiddleware(['owner']), async (req, res) => {
  try {
    const hall = await Hall.findOne({ owner: req.user.id }).lean();
    if (!hall) {
      return res.json({ items: [] });
    }

    const posts = await Post.find({ hall: hall._id }).sort({ createdAt: -1 }).lean();
    return res.json({ items: posts.map(serializePost) });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/owner/posts', authMiddleware, roleMiddleware(['owner']), async (req, res) => {
  try {
    const hall = await Hall.findOne({ owner: req.user.id }).lean();
    if (!hall) {
      return res.status(400).json({ error: "Avval to'yxona profilingizni yaratib oling." });
    }

    const title = sanitizeString(req.body.title);
    if (!title) {
      return res.status(400).json({ error: 'Post sarlavhasi majburiy.' });
    }

    const post = await Post.create({
      owner: req.user.id,
      hall: hall._id,
      title,
      excerpt: sanitizeString(req.body.excerpt),
      content: sanitizeString(req.body.content),
      imageUrl: sanitizeString(req.body.imageUrl),
    });

    return res.status(201).json({
      message: 'Post joylandi.',
      post: serializePost(post),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.put('/api/owner/posts/:id', authMiddleware, roleMiddleware(['owner']), async (req, res) => {
  try {
    const title = sanitizeString(req.body.title);
    if (!title) {
      return res.status(400).json({ error: 'Post sarlavhasi majburiy.' });
    }

    const post = await Post.findOneAndUpdate(
      { _id: req.params.id, owner: req.user.id },
      {
        title,
        excerpt: sanitizeString(req.body.excerpt),
        content: sanitizeString(req.body.content),
        imageUrl: sanitizeString(req.body.imageUrl),
      },
      { new: true, runValidators: true }
    ).lean();

    if (!post) {
      return res.status(404).json({ error: 'Post topilmadi.' });
    }

    return res.json({
      message: 'Post yangilandi.',
      post: serializePost(post),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.delete('/api/owner/posts/:id', authMiddleware, roleMiddleware(['owner']), async (req, res) => {
  try {
    const deleted = await Post.findOneAndDelete({ _id: req.params.id, owner: req.user.id }).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Post topilmadi.' });
    }

    return res.json({ message: "Post o'chirildi." });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.get('/api/owner/bookings', authMiddleware, roleMiddleware(['owner']), async (req, res) => {
  try {
    const status = sanitizeString(req.query.status);
    const filter = { owner: req.user.id };
    if (status) {
      filter.status = status;
    }

    const bookings = await BookingRequest.find(filter)
      .populate('hall', 'name location')
      .sort({ eventDate: 1, createdAt: -1 })
      .lean();

    return res.json({
      items: bookings.map(serializeBooking),
      slots: DAILY_SLOTS,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.put('/api/owner/bookings/:id/status', authMiddleware, roleMiddleware(['owner']), async (req, res) => {
  try {
    const booking = await reviewBookingRequest({
      reviewerId: req.user.id,
      reviewerRole: req.user.role,
      bookingId: req.params.id,
      status: sanitizeString(req.body.status),
      responseNote: sanitizeString(req.body.responseNote),
    });

    return res.json({
      message: 'Ariza statusi yangilandi.',
      booking: serializeBooking(booking),
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ error: error.message });
  }
});

app.get('/api/admin/dashboard', authMiddleware, roleMiddleware(['admin']), async (req, res) => {
  try {
    const [owners, halls, pendingBookings, recentBookings, stats] = await Promise.all([
      User.find({ role: 'owner' }).sort({ createdAt: -1 }).lean(),
      Hall.find({}).sort({ updatedAt: -1 }).lean(),
      BookingRequest.find({ status: 'pending' })
        .populate('hall', 'name location')
        .populate('owner', 'name email')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      BookingRequest.find({})
        .populate('hall', 'name location')
        .populate('owner', 'name email')
        .sort({ createdAt: -1 })
        .limit(12)
        .lean(),
      Promise.all([
        User.countDocuments({ role: 'owner' }),
        Hall.countDocuments({ isPublished: true }),
        BookingRequest.countDocuments({ status: 'pending' }),
        BookingRequest.countDocuments({ status: 'confirmed' }),
      ]),
    ]);

    const hallMap = new Map(halls.map((hall) => [String(hall.owner), hall]));

    return res.json({
      stats: {
        ownersCount: stats[0],
        publishedHallsCount: stats[1],
        pendingRequests: stats[2],
        confirmedBookings: stats[3],
      },
      owners: owners.map((owner) => ({
        ...serializeUser(owner),
        hall: hallMap.get(String(owner._id)) ? serializeHallSummary(hallMap.get(String(owner._id))) : null,
      })),
      pendingBookings: pendingBookings.map(serializeBooking),
      recentBookings: recentBookings.map(serializeBooking),
      slots: DAILY_SLOTS,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.post('/api/admin/owners', authMiddleware, roleMiddleware(['admin']), async (req, res) => {
  try {
    const name = sanitizeString(req.body.name);
    const email = sanitizeString(req.body.email).toLowerCase();
    const phone = sanitizePhone(req.body.phone);
    const rawPassword = sanitizeString(req.body.password) || createTempPassword();

    if (!name || !email) {
      return res.status(400).json({ error: 'Ism va email majburiy.' });
    }

    const existingUser = await User.findOne({ email }).lean();
    if (existingUser) {
      return res.status(400).json({ error: 'Bu email allaqachon mavjud.' });
    }

    const password = await bcrypt.hash(rawPassword, 10);
    const owner = await User.create({
      name,
      email,
      phone,
      password,
      role: 'owner',
      isActive: true,
    });

    return res.status(201).json({
      message: 'Owner akkaunti yaratildi.',
      owner: serializeUser(owner),
      credentials: {
        email,
        password: rawPassword,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.put('/api/admin/owners/:id/reset-password', authMiddleware, roleMiddleware(['admin']), async (req, res) => {
  try {
    const owner = await User.findOne({ _id: req.params.id, role: 'owner' });
    if (!owner) {
      return res.status(404).json({ error: 'Owner topilmadi.' });
    }

    const rawPassword = sanitizeString(req.body.password) || createTempPassword();
    owner.password = await bcrypt.hash(rawPassword, 10);
    await owner.save();

    return res.json({
      message: 'Parol yangilandi.',
      credentials: {
        email: owner.email,
        password: rawPassword,
      },
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
});

app.put('/api/admin/bookings/:id/status', authMiddleware, roleMiddleware(['admin']), async (req, res) => {
  try {
    const booking = await reviewBookingRequest({
      reviewerId: req.user.id,
      reviewerRole: req.user.role,
      bookingId: req.params.id,
      status: sanitizeString(req.body.status),
      responseNote: sanitizeString(req.body.responseNote),
    });

    return res.json({
      message: 'Ariza statusi yangilandi.',
      booking: serializeBooking(booking),
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ error: error.message });
  }
});

app.get('/api/health', async (req, res) => {
  return res.json({
    ok: true,
    mongoState: mongoose.connection.readyState,
    slots: DAILY_SLOTS,
  });
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: "Kechirasiz, bunday API manzili topilmadi." });
});

app.use((err, req, res, next) => {
  console.error(err.stack);

  if (req.path.startsWith('/api')) {
    return res.status(500).json({ error: 'Serverda ichki xatolik yuz berdi.' });
  }

  return next(err);
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
