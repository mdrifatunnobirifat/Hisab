import { isSupabaseConfigured, supabaseRpc } from './lib/supabase.js';

const TOKEN_KEY = 'hisab_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(url, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 404 && !isSupabaseConfigured && url.startsWith('/api/')) {
      throw new Error(
        'Server /api not found (404). On Vercel, add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Project Settings → Environment Variables and Redeploy.'
      );
    }
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  isSupabaseConfigured,

  getPublicHome: () =>
    isSupabaseConfigured ? supabaseRpc('hisab_public_home') : request('/api/public/home'),

  createTemplate: (payload) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_create_template', {
          p_token: getToken(),
          p_title: payload.title,
          p_meal_mode: payload.meal_mode || 'lunch_dinner',
          p_default_house_rent: Number(payload.default_house_rent || 0),
          p_default_utilities: Number(payload.default_utilities || 0),
          p_split_mode: payload.split_mode || 'equal',
          p_description: payload.description || '',
        })
      : request('/api/templates', { method: 'POST', body: JSON.stringify(payload) }),

  register: (payload) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_register', {
          p_name: payload.name,
          p_phone: payload.phone,
          p_password: payload.password,
          p_lang: payload.preferred_lang || 'en',
        })
      : request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),

  login: (payload) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_login', {
          p_phone: payload.phone,
          p_password: payload.password,
        })
      : request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),

  logout: () =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_logout', { p_token: getToken() })
      : request('/api/auth/logout', { method: 'POST' }),

  me: () =>
    isSupabaseConfigured ? supabaseRpc('hisab_me', { p_token: getToken() }) : request('/api/auth/me'),

  setLang: (preferred_lang) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_set_lang', { p_token: getToken(), p_lang: preferred_lang })
      : request('/api/auth/lang', { method: 'PATCH', body: JSON.stringify({ preferred_lang }) }),

  getRooms: () =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_get_rooms', { p_token: getToken() })
      : request('/api/rooms'),

  createRoom: (payload) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_create_room', {
          p_token: getToken(),
          p_name: payload.name,
          p_room_password: payload.roomPassword,
          p_meal_mode: payload.mealMode || 'lunch_dinner',
          p_template_id: payload.templateId ? Number(payload.templateId) : null,
          p_address: payload.address || '',
          p_description: payload.description || '',
          p_whatsapp_url: payload.whatsappGroupUrl || '',
        })
      : request('/api/rooms', { method: 'POST', body: JSON.stringify(payload) }),

  updateRoomSettings: (roomId, payload) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_update_room_settings', {
          p_token: getToken(),
          p_room_id: Number(roomId),
          p_meal_mode: payload.meal_mode,
          p_whatsapp_url: payload.whatsapp_group_url || '',
        })
      : request(`/api/rooms/${roomId}/settings`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }),

  joinRoom: (payload) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_join_room', {
          p_token: getToken(),
          p_identifier: payload.roomIdentifier || payload.roomCode,
          p_room_password: payload.roomPassword,
          p_note: payload.note || '',
        })
      : request('/api/rooms/join', { method: 'POST', body: JSON.stringify(payload) }),

  decideRequest: (roomId, memberId, decision) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_decide_request', {
          p_token: getToken(),
          p_room_id: Number(roomId),
          p_member_id: Number(memberId),
          p_decision: decision,
        })
      : request(`/api/rooms/${roomId}/requests/${memberId}/decide`, {
          method: 'POST',
          body: JSON.stringify({ decision }),
        }),

  removeMember: (roomId, memberId) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_remove_member', {
          p_token: getToken(),
          p_room_id: Number(roomId),
          p_member_id: Number(memberId),
        })
      : request(`/api/rooms/${roomId}/members/${memberId}`, { method: 'DELETE' }),

  getRoomSummary: (roomId, month) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_room_summary', {
          p_token: getToken(),
          p_room_id: Number(roomId),
          p_month: month,
        })
      : request(`/api/rooms/${roomId}/summary?month=${encodeURIComponent(month)}`),

  addBazar: (roomId, payload) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_add_bazar', {
          p_token: getToken(),
          p_room_id: Number(roomId),
          p_buyer_user_id: Number(payload.buyerUserId),
          p_date: payload.date,
          p_items: payload.items,
          p_amount: Number(payload.amount),
        })
      : request(`/api/rooms/${roomId}/bazar`, { method: 'POST', body: JSON.stringify(payload) }),

  updateBazar: (roomId, entryId, payload) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_update_bazar', {
          p_token: getToken(),
          p_room_id: Number(roomId),
          p_entry_id: Number(entryId),
          p_buyer_user_id: Number(payload.buyerUserId),
          p_date: payload.date,
          p_items: payload.items,
          p_amount: Number(payload.amount),
        })
      : request(`/api/rooms/${roomId}/bazar/${entryId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        }),

  deleteBazar: (roomId, entryId) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_delete_bazar', {
          p_token: getToken(),
          p_room_id: Number(roomId),
          p_entry_id: Number(entryId),
        })
      : request(`/api/rooms/${roomId}/bazar/${entryId}`, { method: 'DELETE' }),

  saveMeals: (roomId, entries) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_save_meals', {
          p_token: getToken(),
          p_room_id: Number(roomId),
          p_entries: entries,
        })
      : request(`/api/rooms/${roomId}/meals`, { method: 'PUT', body: JSON.stringify({ entries }) }),

  saveBasaVara: (roomId, payload) =>
    isSupabaseConfigured
      ? supabaseRpc('hisab_save_basa_vara', {
          p_token: getToken(),
          p_room_id: Number(roomId),
          p_payload: payload,
        })
      : request(`/api/rooms/${roomId}/basa-vara`, { method: 'PUT', body: JSON.stringify(payload) }),
};
