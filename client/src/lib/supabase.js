// Lightweight Supabase REST/RPC helper (no extra npm dependency required).
// Uses VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY when configured.

const RAW_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim();
export const SUPABASE_URL = RAW_URL.replace(/\/rest\/v1\/?$/i, '').replace(/\/$/, '');
export const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export async function supabaseRpc(fnName, params = {}) {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase env vars not configured');
  }
  const url = `${SUPABASE_URL}/rest/v1/rpc/${fnName}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.hint || `Supabase RPC failed (${res.status})`);
  }
  return data;
}
