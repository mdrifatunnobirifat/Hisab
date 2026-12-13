import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'hisab.sqlite');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function normalizePhone(phone) {
  return String(phone || '')
    .trim()
    .replace(/[\s\-()]/g, '');
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

export function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `HSB-${suffix}`;
}

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      preferred_lang TEXT NOT NULL DEFAULT 'en',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      title_bn TEXT DEFAULT '',
      description TEXT DEFAULT '',
      description_bn TEXT DEFAULT '',
      meal_mode TEXT NOT NULL DEFAULT 'lunch_dinner' CHECK(meal_mode IN ('lunch_dinner', 'lunch_only', 'dinner_only')),
      default_house_rent REAL NOT NULL DEFAULT 0,
      default_utilities REAL NOT NULL DEFAULT 0,
      split_mode TEXT NOT NULL DEFAULT 'equal' CHECK(split_mode IN ('equal', 'custom_rent')),
      creator_name TEXT NOT NULL DEFAULT 'Hisab',
      created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      room_password_hash TEXT NOT NULL,
      address TEXT DEFAULT '',
      description TEXT DEFAULT '',
      room_code TEXT UNIQUE NOT NULL,
      meal_mode TEXT NOT NULL DEFAULT 'lunch_dinner' CHECK(meal_mode IN ('lunch_dinner', 'lunch_only', 'dinner_only')),
      template_id INTEGER REFERENCES templates(id) ON DELETE SET NULL,
      whatsapp_group_url TEXT DEFAULT '',
      admin_user_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS room_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('admin', 'member')),
      status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected')),
      note TEXT DEFAULT '',
      joined_at TEXT NOT NULL,
      UNIQUE(room_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS bazar_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      buyer_user_id INTEGER NOT NULL REFERENCES users(id),
      added_by_user_id INTEGER NOT NULL REFERENCES users(id),
      date TEXT NOT NULL,
      month TEXT NOT NULL,
      items TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount >= 0),
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_bazar_room_month ON bazar_entries(room_id, month);

    CREATE TABLE IF NOT EXISTS meals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      month TEXT NOT NULL,
      lunch REAL NOT NULL DEFAULT 0 CHECK(lunch >= 0),
      dinner REAL NOT NULL DEFAULT 0 CHECK(dinner >= 0),
      updated_by_user_id INTEGER NOT NULL REFERENCES users(id),
      updated_at TEXT NOT NULL,
      UNIQUE(room_id, user_id, date)
    );

    CREATE INDEX IF NOT EXISTS idx_meals_room_month ON meals(room_id, month);

    CREATE TABLE IF NOT EXISTS basa_vara_settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      month TEXT NOT NULL,
      house_rent REAL NOT NULL DEFAULT 0,
      electricity REAL NOT NULL DEFAULT 0,
      gas REAL NOT NULL DEFAULT 0,
      water REAL NOT NULL DEFAULT 0,
      internet REAL NOT NULL DEFAULT 0,
      maid REAL NOT NULL DEFAULT 0,
      service_charge REAL NOT NULL DEFAULT 0,
      other_cost REAL NOT NULL DEFAULT 0,
      other_label TEXT DEFAULT '',
      split_mode TEXT NOT NULL DEFAULT 'equal' CHECK(split_mode IN ('equal', 'custom_rent')),
      updated_by_user_id INTEGER NOT NULL REFERENCES users(id),
      updated_at TEXT NOT NULL,
      UNIQUE(room_id, month)
    );

    CREATE TABLE IF NOT EXISTS basa_vara_member_shares (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      month TEXT NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      custom_rent REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      is_settled INTEGER NOT NULL DEFAULT 0,
      UNIQUE(room_id, month, user_id)
    );
  `);
}

export function seedDemoDataIfEmpty() {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM users').get();
  if (row.cnt > 0) return;

  const now = new Date().toISOString();
  const today = new Date();
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const dayStr = (d) => `${currentMonth}-${String(Math.min(d, 28)).padStart(2, '0')}`;

  const insertUser = db.prepare(
    'INSERT INTO users (name, phone, password_hash, preferred_lang, created_at) VALUES (?, ?, ?, ?, ?)'
  );

  const pw = hashPassword('123456');
  // Sharif + 7 roommates = 8 people, plus 1 pending requester (Sakib)
  const sharifId = insertUser.run('Sharif', '01700000001', pw, 'en', now).lastInsertRowid;
  const mehediId = insertUser.run('Mehedi', '01700000002', pw, 'bn', now).lastInsertRowid;
  const jakirId = insertUser.run('Jakir', '01700000003', pw, 'en', now).lastInsertRowid;
  const durjoyId = insertUser.run('Durjoy', '01700000004', pw, 'en', now).lastInsertRowid;
  const rifatId = insertUser.run('Rifat', '01700000005', pw, 'en', now).lastInsertRowid;
  const neamulId = insertUser.run('Neamul', '01700000006', pw, 'en', now).lastInsertRowid;
  const tanvirId = insertUser.run('Tanvir', '01700000007', pw, 'bn', now).lastInsertRowid;
  const sajjadId = insertUser.run('Sajjad', '01700000008', pw, 'en', now).lastInsertRowid;
  const sakibId = insertUser.run('Sakib', '01700000009', pw, 'bn', now).lastInsertRowid;

  // Starter Templates
  const insertTemplate = db.prepare(
    `INSERT INTO templates (
      title, title_bn, description, description_bn, meal_mode, default_house_rent, default_utilities, split_mode, creator_name, created_by_user_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const tpl1Id = insertTemplate.run(
    'Bachelor Mess (Lunch + Dinner + Basa Vara)',
    'ব্যাচেলর মেস (দুপুর + রাত + বাসা ভাড়া)',
    'Standard 8-person apartment sheet with daily Lunch & Dinner and equal rent/utility split.',
    '৮ জনের ব্যাচেলর ফ্ল্যাটের জন্য দুপুর ও রাতের মিল এবং সমান বাসা ভাড়া হিসাবের এক্সেল টেমপ্লেট।',
    'lunch_dinner',
    24000,
    5600,
    'equal',
    'Sharif',
    sharifId,
    now
  ).lastInsertRowid;

  insertTemplate.run(
    'Daily Meal & Bazar Sheet Only',
    'শুধুমাত্র মিল ও বাজার শীট',
    'Simple Excel sheet for tracking daily meals and bazar without Basa Vara.',
    'বাসা ভাড়া ছাড়া শুধু প্রতিদিনের মিল এবং বাজারের হিসাব রাখার সহজ টেমপ্লেট।',
    'lunch_dinner',
    0,
    0,
    'equal',
    'Mehedi',
    mehediId,
    now
  );

  insertTemplate.run(
    'Seat-Wise Rent + Dinner Only',
    'আলাদা সিট ভাড়া + শুধুমাত্র রাতের মিল',
    'For office bachelors who eat dinner at home and pay custom seat rent.',
    'চাকরিজীবী মেস যেখানে শুধু রাতের মিল চলে এবং আলাদা সিট ভাড়া দেওয়া হয়।',
    'dinner_only',
    22000,
    4200,
    'custom_rent',
    'Jakir',
    jakirId,
    now
  );

  // Rooms (Password-protected pages visible on Home)
  const insertRoom = db.prepare(
    `INSERT INTO rooms (
      name, room_password_hash, address, description, room_code, meal_mode, template_id, whatsapp_group_url, admin_user_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const room1Id = insertRoom.run(
    'Sharif Bachelor Flat (8 Members)',
    hashPassword('1234'),
    'Mirpur-10, Dhaka',
    'Sharif & 7 roommates — Lunch & Dinner mess sheet',
    'HSB-4B08',
    'lunch_dinner',
    tpl1Id,
    '',
    sharifId,
    now
  ).lastInsertRowid;

  const room2Id = insertRoom.run(
    'Dhanmondi Lake Mess',
    hashPassword('1234'),
    'Road 8A, Dhanmondi',
    'Evening mess sheet',
    'HSB-2A05',
    'dinner_only',
    tpl1Id,
    '',
    mehediId,
    now
  ).lastInsertRowid;

  const insertMember = db.prepare(
    'INSERT INTO room_members (room_id, user_id, role, status, note, joined_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  insertMember.run(room1Id, sharifId, 'admin', 'approved', 'Flat Admin', now);
  for (const uid of [mehediId, jakirId, durjoyId, rifatId, neamulId, tanvirId, sajjadId]) {
    insertMember.run(room1Id, uid, 'member', 'approved', 'Flat roommate', now);
  }
  insertMember.run(room1Id, sakibId, 'member', 'pending', 'Sharif vai, please add me to the flat sheet.', now);

  insertMember.run(room2Id, mehediId, 'admin', 'approved', 'Room creator', now);
  insertMember.run(room2Id, sharifId, 'member', 'approved', 'Member', now);

  // Sample Bazar entries matching the Excel sheet style
  const insertBazar = db.prepare(
    'INSERT INTO bazar_entries (room_id, buyer_user_id, added_by_user_id, date, month, items, amount, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  insertBazar.run(room1Id, rifatId, rifatId, dayStr(1), currentMonth, 'চাল ১০ কেজি, ডাল ২ কেজি, সয়াবিন তেল', 1180, now);
  insertBazar.run(room1Id, sharifId, sharifId, dayStr(2), currentMonth, 'মুরগি ২ কেজি, আলু, পেঁয়াজ, রসুন', 950, now);
  insertBazar.run(room1Id, jakirId, jakirId, dayStr(3), currentMonth, 'রুই মাছ, কাঁচা মরিচ, শাক-সবজি', 780, now);
  insertBazar.run(room1Id, durjoyId, durjoyId, dayStr(4), currentMonth, 'ডিম ৩ ডজন, পেঁয়াজ, আদা, মসলা', 785, now);
  insertBazar.run(room1Id, neamulId, neamulId, dayStr(5), currentMonth, 'সবজি, শসা, লেবু, বেগুন, টমেটো', 480, now);
  insertBazar.run(room1Id, mehediId, mehediId, dayStr(6), currentMonth, 'মুরগি, ডিম, চিনি, চা পাতা', 820, now);
  insertBazar.run(room1Id, tanvirId, tanvirId, dayStr(7), currentMonth, 'তেল, লবণ, আলু, পটল, ভেন্ডি', 640, now);
  insertBazar.run(room1Id, sajjadId, sajjadId, dayStr(8), currentMonth, 'মাছ, ডাল, কাঁচামরিচ, ধনেপাতা', 765, now);

  // Sample Lunch & Dinner meals for days 1..6 across all 8 members
  const insertMeal = db.prepare(
    'INSERT INTO meals (room_id, user_id, date, month, lunch, dinner, updated_by_user_id, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  const all8 = [sharifId, mehediId, jakirId, durjoyId, rifatId, neamulId, tanvirId, sajjadId];
  for (let d = 1; d <= 6; d++) {
    for (let i = 0; i < all8.length; i++) {
      const l = (d + i) % 5 === 0 ? 0 : 1;
      const dn = (d + i) % 4 === 0 ? 0 : 1;
      insertMeal.run(room1Id, all8[i], dayStr(d), currentMonth, l, dn, sharifId, now);
    }
  }

  db.prepare(`
    INSERT INTO basa_vara_settings (
      room_id, month, house_rent, electricity, gas, water, internet, maid, service_charge, other_cost, other_label, split_mode, updated_by_user_id, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(room1Id, currentMonth, 24000, 1800, 1080, 600, 1000, 1600, 800, 0, '', 'equal', sharifId, now);
}
