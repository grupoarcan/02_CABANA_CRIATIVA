import { safeJsonParse } from '../shared/utils.js';

const CACHE_KEY = 'cabana_site_cache_v1';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function loadSiteCache() {
  return safeJsonParse(localStorage.getItem(CACHE_KEY), null);
}

export function saveSiteCache(snapshot) {
  localStorage.setItem(CACHE_KEY, JSON.stringify({ ...snapshot, timestamp: Date.now() }));
}

export function clearSiteCache() {
  localStorage.removeItem(CACHE_KEY);
}

export function isCacheUsable(cache) {
  if (!cache || !cache.timestamp) return false;
  return (Date.now() - Number(cache.timestamp)) < MAX_AGE_MS;
}
