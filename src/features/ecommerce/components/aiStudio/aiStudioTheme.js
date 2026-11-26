// Shared look for the seller AI Photo Studio (card, sheet, credits screen) -- the purple of the
// AI designs next to the Add Product form's own green.
export const AI_PURPLE = '#6D3AE8';
export const AI_PURPLE_SOFT = '#F1EBFF';
export const AI_GREEN = '#0F8A3C';
export const AI_RED = '#D32F2F';
export const AI_DARK = '#1A1A1A';
export const AI_LIGHT = '#666666';

// New try = new key. Reused for retries of the SAME action so the server never charges twice.
export const newAiRequestKey = () => `studio-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
