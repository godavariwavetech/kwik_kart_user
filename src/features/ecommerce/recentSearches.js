import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "ecommerce_recent_searches";
const MAX = 10;

// Newest first, case-insensitive de-duplicated, capped at MAX. Storage failures are swallowed:
// history is a convenience and must never break searching.
export async function getRecentSearches() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function save(list) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
  return list;
}

export async function addRecentSearch(term) {
  const t = (term || "").trim();
  if (!t) return getRecentSearches();
  const rest = (await getRecentSearches()).filter((s) => s.toLowerCase() !== t.toLowerCase());
  return save([t, ...rest].slice(0, MAX));
}

export async function removeRecentSearch(term) {
  return save((await getRecentSearches()).filter((s) => s !== term));
}

export async function clearRecentSearches() {
  return save([]);
}
