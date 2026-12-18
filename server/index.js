import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  db,
  initSchema,
  seedDemoDataIfEmpty,
  normalizePhone,
  hashPassword,
  verifyPassword,
  generateToken,
  generateRoomCode,
} from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

initSchema();
seedDemoDataIfEmpty();

const app = express();
app.use(express.json({ limit: '1mb' }));

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const session = db
    .prepare(
      `SELECT u.id, u.name, u.phone, u.preferred_lang
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);
  if (!session) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
  req.user = session;
  req.token = token;
  next();
}

function getMembership(roomId, userId) {
  return db
    .prepare('SELECT * FROM room_members WHERE room_id = ? AND user_id = ?')
    .get(roomId, userId);
}

function requireRoomMember(req, res, next) {
  requireAuth(req, res, () => {
    const roomId = Number(req.params.roomId);
    if (!Number.isInteger(roomId) || roomId <= 0) {
      return res.status(400).json({ error: 'Invalid room ID' });
    }
    const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(roomId);
    if (!room) {
      return res.status(404).json({ error: 'Room not found' });
    }
    const membership = getMembership(roomId, req.user.id);
    if (!membership || membership.status !== 'approved') {
      return res.status(403).json({ error: 'You are not an approved member of this room' });
    }
    req.room = room;
    req.membership = membership;
    next();
  });
}

function requireRoomAdmin(req, res, next) {
  requireRoomMember(req, res, () => {
    if (req.membership.role !== 'admin' && req.room.admin_user_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the room admin can perform this action' });
    }
    next();
  });
}

function getCurrentMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function isValidMonth(month) {
  return typeof month === 'string' && /^\d{4}-\d{2}$/.test(month);
}

function isValidDate(dateStr) {
  return typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

// ---------------- PUBLIC HOME (PAGES & TEMPLATES) ----------------

app.get('/api/public/home', (req, res) => {
  const rooms = db
    .prepare(
      `SELECT r.id, r.name, r.room_code, r.meal_mode, r.address, r.description,
              u.name as admin_name,
              (SELECT COUNT(*) FROM room_members rm WHERE rm.room_id = r.id AND rm.status = 'approved') as member_count
       FROM rooms r
       JOIN users u ON u.id = r.admin_user_id
       ORDER BY r.id ASC`
    )
    .all();

  const templates = db
    .prepare(
      `SELECT id, title, title_bn, description, description_bn, meal_mode,
              default_house_rent, default_utilities, split_mode, creator_name, created_at
       FROM templates
       ORDER BY id ASC`
    )
    .all();

  res.json({ rooms, templates });
});

app.post('/api/templates', requireAuth, (req, res) => {
  const title = String(req.body?.title || '').trim();
  const titleBn = String(req.body?.title_bn || '').trim();
  const description = String(req.body?.description || '').trim();
  const descriptionBn = String(req.body?.description_bn || '').trim();
  const mealMode = ['lunch_dinner', 'lunch_only', 'dinner_only'].includes(req.body?.meal_mode)
    ? req.body.meal_mode
    : 'lunch_dinner';
  const splitMode = req.body?.split_mode === 'custom_rent' ? 'custom_rent' : 'equal';
  const defaultRent = Math.max(0, Number(req.body?.default_house_rent || 0));
  const defaultUtil = Math.max(0, Number(req.body?.default_utilities || 0));

  if (!title) {
    return res.status(400).json({ error: 'Template title is required' });
  }

  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO templates (
        title, title_bn, description, description_bn, meal_mode, default_house_rent, default_utilities, split_mode, creator_name, created_by_user_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      title,
      titleBn || title,
      description,
      descriptionBn || description,
      mealMode,
      round2(defaultRent),
      round2(defaultUtil),
      splitMode,
      req.user.name,
      req.user.id,
      now
    );

  const template = db.prepare('SELECT * FROM templates WHERE id = ?').get(Number(info.lastInsertRowid));
  res.status(201).json({ template });
});

// ---------------- AUTH ROUTES ----------------

app.post('/api/auth/register', (req, res) => {
  const name = String(req.body?.name || '').trim();
  const phone = normalizePhone(req.body?.phone);
  const password = String(req.body?.password || '');
  const preferredLang = req.body?.preferred_lang === 'bn' ? 'bn' : 'en';

  if (!name || !phone || phone.length < 6 || password.length < 4) {
    return res.status(400).json({
      error: 'Full name, valid phone number, and password (min 4 chars) are required',
    });
  }

  const existing = db.prepare('SELECT id FROM users WHERE phone = ?').get(phone);
  if (existing) {
    return res.status(409).json({ error: 'An account with this phone number already exists' });
  }

  const now = new Date().toISOString();
  const pwHash = hashPassword(password);
  const info = db
    .prepare(
      'INSERT INTO users (name, phone, password_hash, preferred_lang, created_at) VALUES (?, ?, ?, ?, ?)'
    )
    .run(name, phone, pwHash, preferredLang, now);

  const userId = Number(info.lastInsertRowid);
  const token = generateToken();
  db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(token, userId, now);

  res.status(201).json({
    token,
    user: { id: userId, name, phone, preferred_lang: preferredLang },
  });
});

app.post('/api/auth/login', (req, res) => {
  const phone = normalizePhone(req.body?.phone);
  const password = String(req.body?.password || '');

  const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid phone number or password' });
  }

  const token = generateToken();
  db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').run(
    token,
    user.id,
    new Date().toISOString()
  );

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      preferred_lang: user.preferred_lang,
    },
  });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.patch('/api/auth/lang', requireAuth, (req, res) => {
  const lang = req.body?.preferred_lang === 'bn' ? 'bn' : 'en';
  db.prepare('UPDATE users SET preferred_lang = ? WHERE id = ?').run(lang, req.user.id);
  res.json({ preferred_lang: lang });
});

// ---------------- ROOM ROUTES ----------------

app.get('/api/rooms', requireAuth, (req, res) => {
  const myRooms = db
    .prepare(
      `SELECT r.id, r.name, r.address, r.description, r.room_code, r.meal_mode, r.whatsapp_group_url,
              r.admin_user_id, r.created_at,
              u.name as admin_name,
              rm.role as my_role, rm.status as my_status, rm.joined_at,
              (SELECT COUNT(*) FROM room_members rm2 WHERE rm2.room_id = r.id AND rm2.status = 'approved') as member_count,
              (SELECT COUNT(*) FROM room_members rm3 WHERE rm3.room_id = r.id AND rm3.status = 'pending') as pending_count
       FROM room_members rm
       JOIN rooms r ON r.id = rm.room_id
       JOIN users u ON u.id = r.admin_user_id
       WHERE rm.user_id = ?
       ORDER BY CASE rm.status WHEN 'approved' THEN 1 WHEN 'pending' THEN 2 ELSE 3 END, r.id DESC`
    )
    .all(req.user.id);

  const discoverRooms = db
    .prepare(
      `SELECT r.id, r.name, r.address, r.description, r.room_code, r.meal_mode, u.name as admin_name,
              (SELECT COUNT(*) FROM room_members rm2 WHERE rm2.room_id = r.id AND rm2.status = 'approved') as member_count
       FROM rooms r
       JOIN users u ON u.id = r.admin_user_id
       WHERE r.id NOT IN (SELECT room_id FROM room_members WHERE user_id = ?)
       ORDER BY r.id DESC
       LIMIT 30`
    )
    .all(req.user.id);

  res.json({ myRooms, discoverRooms });
});

app.post('/api/rooms', requireAuth, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const roomPassword = String(req.body?.roomPassword || '');
  const address = String(req.body?.address || '').trim();
  const description = String(req.body?.description || '').trim();
  const whatsappGroupUrl = String(req.body?.whatsappGroupUrl || '').trim();
  const templateId = req.body?.templateId ? Number(req.body.templateId) : null;

  let template = null;
  if (templateId) {
    template = db.prepare('SELECT * FROM templates WHERE id = ?').get(templateId);
  }

  const mealMode = ['lunch_dinner', 'lunch_only', 'dinner_only'].includes(req.body?.mealMode)
    ? req.body.mealMode
    : template?.meal_mode || 'lunch_dinner';

  if (!name || roomPassword.length < 3) {
    return res.status(400).json({ error: 'Room name and room password (min 3 chars) are required' });
  }

  let roomCode = generateRoomCode();
  while (db.prepare('SELECT id FROM rooms WHERE room_code = ?').get(roomCode)) {
    roomCode = generateRoomCode();
  }

  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO rooms (
        name, room_password_hash, address, description, room_code, meal_mode, template_id, whatsapp_group_url, admin_user_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      name,
      hashPassword(roomPassword),
      address,
      description,
      roomCode,
      mealMode,
      template?.id || null,
      whatsappGroupUrl,
      req.user.id,
      now
    );

  const roomId = Number(info.lastInsertRowid);
  db.prepare(
    'INSERT INTO room_members (room_id, user_id, role, status, note, joined_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(roomId, req.user.id, 'admin', 'approved', 'Room creator', now);

  // If created from a template with default rent/utilities, initialize current month Basa Vara
  if (template && (template.default_house_rent > 0 || template.default_utilities > 0)) {
    db.prepare(
      `INSERT INTO basa_vara_settings (
        room_id, month, house_rent, other_cost, other_label, split_mode, updated_by_user_id, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      roomId,
      getCurrentMonth(),
      template.default_house_rent,
      template.default_utilities,
      'Template Utilities',
      template.split_mode,
      req.user.id,
      now
    );
  }

  const room = db
    .prepare(
      'SELECT id, name, address, description, room_code, meal_mode, template_id, whatsapp_group_url, admin_user_id, created_at FROM rooms WHERE id = ?'
    )
    .get(roomId);
  res.status(201).json({ room });
});

app.patch('/api/rooms/:roomId/settings', requireRoomAdmin, (req, res) => {
  const mealMode = ['lunch_dinner', 'lunch_only', 'dinner_only'].includes(req.body?.meal_mode)
    ? req.body.meal_mode
    : req.room.meal_mode;
  const whatsappGroupUrl =
    req.body?.whatsapp_group_url !== undefined
      ? String(req.body.whatsapp_group_url || '').trim()
      : req.room.whatsapp_group_url;

  db.prepare('UPDATE rooms SET meal_mode = ?, whatsapp_group_url = ? WHERE id = ?').run(
    mealMode,
    whatsappGroupUrl,
    req.room.id
  );
  res.json({ ok: true, meal_mode: mealMode, whatsapp_group_url: whatsappGroupUrl });
});

app.post('/api/rooms/join', requireAuth, (req, res) => {
  const identifier = String(req.body?.roomIdentifier || req.body?.roomCode || '').trim();
  const roomPassword = String(req.body?.roomPassword || '');
  const note = String(req.body?.note || '').trim();

  if (!identifier || !roomPassword) {
    return res.status(400).json({ error: 'Room name/code and room password are required' });
  }

  const candidates = db
    .prepare('SELECT * FROM rooms WHERE UPPER(room_code) = UPPER(?) OR LOWER(name) = LOWER(?)')
    .all(identifier, identifier);

  if (candidates.length === 0) {
    return res.status(404).json({ error: 'No room found with this name or code' });
  }

  const room = candidates.find((r) => verifyPassword(roomPassword, r.room_password_hash));
  if (!room) {
    return res.status(401).json({ error: 'Incorrect room password' });
  }

  const existing = getMembership(room.id, req.user.id);
  const now = new Date().toISOString();
  const safeRoom = {
    id: room.id,
    name: room.name,
    address: room.address,
    description: room.description,
    room_code: room.room_code,
    meal_mode: room.meal_mode,
    admin_user_id: room.admin_user_id,
    created_at: room.created_at,
  };

  if (existing) {
    if (existing.status === 'approved') {
      return res.status(400).json({ error: 'You are already a member of this room' });
    }
    if (existing.status === 'pending') {
      return res.status(400).json({ error: 'Your join request is already pending approval' });
    }
    db.prepare(
      "UPDATE room_members SET status = 'pending', note = ?, joined_at = ? WHERE id = ?"
    ).run(note, now, existing.id);
    return res.json({ status: 'pending', room: safeRoom });
  }

  db.prepare(
    'INSERT INTO room_members (room_id, user_id, role, status, note, joined_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(room.id, req.user.id, 'member', 'pending', note, now);

  res.status(201).json({ status: 'pending', room: safeRoom });
});

app.post('/api/rooms/:roomId/requests/:memberId/decide', requireRoomAdmin, (req, res) => {
  const memberId = Number(req.params.memberId);
  const decision =
    req.body?.decision === 'approved'
      ? 'approved'
      : req.body?.decision === 'rejected'
        ? 'rejected'
        : null;
  if (!decision) {
    return res.status(400).json({ error: 'Decision must be approved or rejected' });
  }

  const target = db
    .prepare('SELECT * FROM room_members WHERE id = ? AND room_id = ?')
    .get(memberId, req.room.id);
  if (!target) {
    return res.status(404).json({ error: 'Member request not found' });
  }
  if (target.role === 'admin') {
    return res.status(400).json({ error: 'Cannot change admin status' });
  }

  db.prepare('UPDATE room_members SET status = ? WHERE id = ?').run(decision, target.id);
  res.json({ ok: true, status: decision });
});

app.delete('/api/rooms/:roomId/members/:memberId', requireRoomAdmin, (req, res) => {
  const memberId = Number(req.params.memberId);
  const target = db
    .prepare('SELECT * FROM room_members WHERE id = ? AND room_id = ?')
    .get(memberId, req.room.id);
  if (!target) {
    return res.status(404).json({ error: 'Member not found' });
  }
  if (target.user_id === req.room.admin_user_id || target.role === 'admin') {
    return res.status(400).json({ error: 'Cannot remove the room admin' });
  }
  db.prepare('DELETE FROM room_members WHERE id = ?').run(target.id);
  res.json({ ok: true });
});

// ---------------- ROOM MONTHLY SUMMARY & CALCULATIONS ----------------

app.get('/api/rooms/:roomId/summary', requireRoomMember, (req, res) => {
  const month = isValidMonth(req.query.month) ? req.query.month : getCurrentMonth();
  const roomId = req.room.id;

  const adminUser = db
    .prepare('SELECT id, name, phone FROM users WHERE id = ?')
    .get(req.room.admin_user_id);

  const members = db
    .prepare(
      `SELECT rm.id as membership_id, rm.role, rm.status, rm.note, rm.joined_at,
              u.id as user_id, u.name, u.phone
       FROM room_members rm
       JOIN users u ON u.id = rm.user_id
       WHERE rm.room_id = ? AND rm.status = 'approved'
       ORDER BY CASE rm.role WHEN 'admin' THEN 0 ELSE 1 END, u.name ASC`
    )
    .all(roomId);

  const isAdmin = req.membership.role === 'admin' || req.room.admin_user_id === req.user.id;
  const pendingRequests = isAdmin
    ? db
      .prepare(
        `SELECT rm.id as membership_id, rm.note, rm.joined_at,
                  u.id as user_id, u.name, u.phone
           FROM room_members rm
           JOIN users u ON u.id = rm.user_id
           WHERE rm.room_id = ? AND rm.status = 'pending'
           ORDER BY rm.joined_at ASC`
      )
      .all(roomId)
    : [];

  const bazarEntries = db
    .prepare(
      `SELECT b.*, buyer.name as buyer_name, adder.name as added_by_name
       FROM bazar_entries b
       JOIN users buyer ON buyer.id = b.buyer_user_id
       JOIN users adder ON adder.id = b.added_by_user_id
       WHERE b.room_id = ? AND b.month = ?
       ORDER BY b.date DESC, b.id DESC`
    )
    .all(roomId, month);

  const meals = db
    .prepare(
      `SELECT m.*, u.name as user_name, upd.name as updated_by_name
       FROM meals m
       JOIN users u ON u.id = m.user_id
       JOIN users upd ON upd.id = m.updated_by_user_id
       WHERE m.room_id = ? AND m.month = ?
       ORDER BY m.date ASC`
    )
    .all(roomId, month);

  const basaVaraRow = db
    .prepare('SELECT * FROM basa_vara_settings WHERE room_id = ? AND month = ?')
    .get(roomId, month);

  const basaVara = basaVaraRow || {
    room_id: roomId,
    month,
    house_rent: 0,
    electricity: 0,
    gas: 0,
    water: 0,
    internet: 0,
    maid: 0,
    service_charge: 0,
    other_cost: 0,
    other_label: '',
    split_mode: 'equal',
    updated_at: null,
  };

  const shareRows = db
    .prepare('SELECT * FROM basa_vara_member_shares WHERE room_id = ? AND month = ?')
    .all(roomId, month);
  const shareByUser = new Map(shareRows.map((s) => [s.user_id, s]));

  const totalBazar = round2(bazarEntries.reduce((sum, e) => sum + Number(e.amount || 0), 0));
  const totalLunch = round2(meals.reduce((sum, m) => sum + Number(m.lunch || 0), 0));
  const totalDinner = round2(meals.reduce((sum, m) => sum + Number(m.dinner || 0), 0));
  const totalMeals = round2(totalLunch + totalDinner);
  const mealRate = totalMeals > 0 ? round2(totalBazar / totalMeals) : 0;

  const totalUtilities = round2(
    Number(basaVara.electricity || 0) +
    Number(basaVara.gas || 0) +
    Number(basaVara.water || 0) +
    Number(basaVara.internet || 0) +
    Number(basaVara.maid || 0) +
    Number(basaVara.service_charge || 0) +
    Number(basaVara.other_cost || 0)
  );
  const totalHouseRent = round2(Number(basaVara.house_rent || 0));
  const totalBasaVara = round2(totalHouseRent + totalUtilities);

  const memberCount = members.length || 1;
  const equalUtilitiesShare = round2(totalUtilities / memberCount);
  const equalRentShare = round2(totalHouseRent / memberCount);

  const memberSummaries = members.map((m) => {
    const myBazar = bazarEntries.filter((b) => b.buyer_user_id === m.user_id);
    const bazarSpent = round2(myBazar.reduce((s, b) => s + Number(b.amount || 0), 0));

    const myMeals = meals.filter((ml) => ml.user_id === m.user_id);
    const lunchCount = round2(myMeals.reduce((s, ml) => s + Number(ml.lunch || 0), 0));
    const dinnerCount = round2(myMeals.reduce((s, ml) => s + Number(ml.dinner || 0), 0));
    const memberTotalMeals = round2(lunchCount + dinnerCount);

    const exactMealRate = totalMeals > 0 ? totalBazar / totalMeals : 0;
    const mealCost = round2(memberTotalMeals * exactMealRate);
    const mealBalance = round2(bazarSpent - mealCost);

    const shareRow = shareByUser.get(m.user_id);
    const rentShare =
      basaVara.split_mode === 'custom_rent'
        ? round2(Number(shareRow?.custom_rent || 0))
        : equalRentShare;
    const utilitiesShare = equalUtilitiesShare;
    const totalBasaVaraShare = round2(rentShare + utilitiesShare);
    const paidAmount = round2(Number(shareRow?.paid_amount || 0));
    const isSettled = Boolean(shareRow?.is_settled);

    const netTotalBalance = round2(mealBalance - totalBasaVaraShare + paidAmount);

    return {
      membershipId: m.membership_id,
      userId: m.user_id,
      name: m.name,
      phone: m.phone,
      role: m.role,
      bazarSpent,
      bazarCount: myBazar.length,
      lunchCount,
      dinnerCount,
      totalMeals: memberTotalMeals,
      mealCost,
      mealBalance,
      rentShare,
      utilitiesShare,
      totalBasaVaraShare,
      customRent: round2(Number(shareRow?.custom_rent || 0)),
      paidAmount,
      isSettled,
      netTotalBalance,
    };
  });

  const { room_password_hash: _ignoredHash, ...safeRoom } = req.room;

  res.json({
    month,
    room: {
      ...safeRoom,
      admin_name: adminUser?.name || '',
      my_role: req.membership.role,
      is_admin: isAdmin,
    },
    members,
    pendingRequests,
    bazarEntries,
    meals,
    basaVara: {
      ...basaVara,
      total_utilities: totalUtilities,
      total_basa_vara: totalBasaVara,
    },
    calculations: {
      totalBazar,
      totalLunch,
      totalDinner,
      totalMeals,
      mealRate,
      totalHouseRent,
      totalUtilities,
      totalBasaVara,
      memberSummaries,
    },
  });
});

// ---------------- BAZAR ROUTES ----------------

app.post('/api/rooms/:roomId/bazar', requireRoomMember, (req, res) => {
  const buyerUserId = Number(req.body?.buyerUserId || req.user.id);
  const date = String(req.body?.date || '').trim();
  const items = String(req.body?.items || '').trim();
  const amount = Number(req.body?.amount);

  if (!isValidDate(date) || !items || !Number.isFinite(amount) || amount < 0) {
    return res
      .status(400)
      .json({ error: 'Valid date, items description, and non-negative amount are required' });
  }

  const buyerMember = getMembership(req.room.id, buyerUserId);
  if (!buyerMember || buyerMember.status !== 'approved') {
    return res.status(400).json({ error: 'Buyer must be an approved member of this room' });
  }

  const month = date.slice(0, 7);
  const now = new Date().toISOString();
  const info = db
    .prepare(
      'INSERT INTO bazar_entries (room_id, buyer_user_id, added_by_user_id, date, month, items, amount, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(req.room.id, buyerUserId, req.user.id, date, month, items, round2(amount), now);

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.put('/api/rooms/:roomId/bazar/:entryId', requireRoomMember, (req, res) => {
  const entryId = Number(req.params.entryId);
  const entry = db
    .prepare('SELECT * FROM bazar_entries WHERE id = ? AND room_id = ?')
    .get(entryId, req.room.id);
  if (!entry) {
    return res.status(404).json({ error: 'Bazar entry not found' });
  }

  const isAdmin = req.membership.role === 'admin' || req.room.admin_user_id === req.user.id;
  if (!isAdmin && entry.added_by_user_id !== req.user.id && entry.buyer_user_id !== req.user.id) {
    return res
      .status(403)
      .json({ error: 'You can only edit your own bazar entries unless you are room admin' });
  }

  const buyerUserId = Number(req.body?.buyerUserId || entry.buyer_user_id);
  const date = String(req.body?.date || entry.date).trim();
  const items = String(req.body?.items || entry.items).trim();
  const amount = req.body?.amount !== undefined ? Number(req.body.amount) : entry.amount;

  if (!isValidDate(date) || !items || !Number.isFinite(amount) || amount < 0) {
    return res.status(400).json({ error: 'Invalid bazar entry fields' });
  }

  const buyerMember = getMembership(req.room.id, buyerUserId);
  if (!buyerMember || buyerMember.status !== 'approved') {
    return res.status(400).json({ error: 'Buyer must be an approved member of this room' });
  }

  db.prepare(
    'UPDATE bazar_entries SET buyer_user_id = ?, date = ?, month = ?, items = ?, amount = ? WHERE id = ?'
  ).run(buyerUserId, date, date.slice(0, 7), items, round2(amount), entryId);

  res.json({ ok: true });
});

app.delete('/api/rooms/:roomId/bazar/:entryId', requireRoomMember, (req, res) => {
  const entryId = Number(req.params.entryId);
  const entry = db
    .prepare('SELECT * FROM bazar_entries WHERE id = ? AND room_id = ?')
    .get(entryId, req.room.id);
  if (!entry) {
    return res.status(404).json({ error: 'Bazar entry not found' });
  }

  const isAdmin = req.membership.role === 'admin' || req.room.admin_user_id === req.user.id;
  if (!isAdmin && entry.added_by_user_id !== req.user.id && entry.buyer_user_id !== req.user.id) {
    return res
      .status(403)
      .json({ error: 'You can only delete your own bazar entries unless you are room admin' });
  }

  db.prepare('DELETE FROM bazar_entries WHERE id = ?').run(entryId);
  res.json({ ok: true });
});

// ---------------- MEAL ROUTES ----------------

app.put('/api/rooms/:roomId/meals', requireRoomMember, (req, res) => {
  const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
  if (entries.length === 0) {
    return res.status(400).json({ error: 'No meal entries provided' });
  }

  const approvedIds = new Set(
    db
      .prepare("SELECT user_id FROM room_members WHERE room_id = ? AND status = 'approved'")
      .all(req.room.id)
      .map((r) => r.user_id)
  );

  const upsert = db.prepare(`
    INSERT INTO meals (room_id, user_id, date, month, lunch, dinner, updated_by_user_id, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(room_id, user_id, date) DO UPDATE SET
      lunch = excluded.lunch,
      dinner = excluded.dinner,
      updated_by_user_id = excluded.updated_by_user_id,
      updated_at = excluded.updated_at
  `);

  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    for (const item of entries) {
      const userId = Number(item.userId);
      const date = String(item.date || '').trim();
      const lunch = Number(item.lunch ?? 0);
      const dinner = Number(item.dinner ?? 0);

      if (!approvedIds.has(userId)) {
        throw new Error('All meal entries must belong to approved room members');
      }
      if (!isValidDate(date)) {
        throw new Error('Invalid date in meal entry');
      }
      if (!Number.isFinite(lunch) || lunch < 0 || !Number.isFinite(dinner) || dinner < 0) {
        throw new Error('Meal counts must be non-negative numbers');
      }

      upsert.run(
        req.room.id,
        userId,
        date,
        date.slice(0, 7),
        round2(lunch),
        round2(dinner),
        req.user.id,
        now
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.status(400).json({ error: err.message || 'Failed to update meals' });
  }

  res.json({ ok: true, count: entries.length });
});

// ---------------- BASA VARA (ADMIN ONLY) ROUTES ----------------

app.put('/api/rooms/:roomId/basa-vara', requireRoomAdmin, (req, res) => {
  const month = String(req.body?.month || '').trim();
  if (!isValidMonth(month)) {
    return res.status(400).json({ error: 'Valid month (YYYY-MM) is required' });
  }

  const num = (v) => {
    const n = Number(v || 0);
    return Number.isFinite(n) && n >= 0 ? round2(n) : 0;
  };

  const splitMode = req.body?.split_mode === 'custom_rent' ? 'custom_rent' : 'equal';
  const otherLabel = String(req.body?.other_label || '').trim();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO basa_vara_settings (
      room_id, month, house_rent, electricity, gas, water, internet, maid, service_charge, other_cost, other_label, split_mode, updated_by_user_id, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(room_id, month) DO UPDATE SET
      house_rent = excluded.house_rent,
      electricity = excluded.electricity,
      gas = excluded.gas,
      water = excluded.water,
      internet = excluded.internet,
      maid = excluded.maid,
      service_charge = excluded.service_charge,
      other_cost = excluded.other_cost,
      other_label = excluded.other_label,
      split_mode = excluded.split_mode,
      updated_by_user_id = excluded.updated_by_user_id,
      updated_at = excluded.updated_at
  `).run(
    req.room.id,
    month,
    num(req.body?.house_rent),
    num(req.body?.electricity),
    num(req.body?.gas),
    num(req.body?.water),
    num(req.body?.internet),
    num(req.body?.maid),
    num(req.body?.service_charge),
    num(req.body?.other_cost),
    otherLabel,
    splitMode,
    req.user.id,
    now
  );

  if (Array.isArray(req.body?.memberShares)) {
    const upsertShare = db.prepare(`
      INSERT INTO basa_vara_member_shares (room_id, month, user_id, custom_rent, paid_amount, is_settled)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(room_id, month, user_id) DO UPDATE SET
        custom_rent = excluded.custom_rent,
        paid_amount = excluded.paid_amount,
        is_settled = excluded.is_settled
    `);
    for (const share of req.body.memberShares) {
      const uid = Number(share.userId);
      if (!Number.isInteger(uid)) continue;
      upsertShare.run(
        req.room.id,
        month,
        uid,
        num(share.custom_rent),
        num(share.paid_amount),
        share.is_settled ? 1 : 0
      );
    }
  }

  res.json({ ok: true });
});

// ---------------- STATIC FRONTEND SERVING ----------------

const DIST_DIR = path.join(__dirname, '..', 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => {
  console.log(`Hisab server listening on http://localhost:${PORT}`);
});
