import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const LS_URL_KEY = 'rdc_supabase_url';
const LS_ANON_KEY = 'rdc_supabase_anon_key';

export function getSupabaseCredentials(): {
  url: string;
  anonKey: string;
  source: 'env' | 'localStorage' | 'none';
} {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey, source: 'env' };
  }

  if (typeof window !== 'undefined') {
    const lsUrl = window.localStorage.getItem(LS_URL_KEY)?.trim() || '';
    const lsKey = window.localStorage.getItem(LS_ANON_KEY)?.trim() || '';
    if (lsUrl && lsKey) {
      return { url: lsUrl, anonKey: lsKey, source: 'localStorage' };
    }
  }

  return { url: '', anonKey: '', source: 'none' };
}

export function saveLocalSupabaseCredentials(url: string, anonKey: string): void {
  if (typeof window === 'undefined') return;
  if (url.trim() && anonKey.trim()) {
    window.localStorage.setItem(LS_URL_KEY, url.trim());
    window.localStorage.setItem(LS_ANON_KEY, anonKey.trim());
  } else {
    window.localStorage.removeItem(LS_URL_KEY);
    window.localStorage.removeItem(LS_ANON_KEY);
  }
  cachedClient = null;
  cachedCredsKey = '';
}

let cachedClient: SupabaseClient | null = null;
let cachedCredsKey = '';

export function getSupabaseClient(): SupabaseClient | null {
  const { url, anonKey } = getSupabaseCredentials();
  if (!url || !anonKey) return null;

  const key = `${url}::${anonKey}`;
  if (!cachedClient || cachedCredsKey !== key) {
    cachedClient = createClient(url, anonKey);
    cachedCredsKey = key;
  }
  return cachedClient;
}

