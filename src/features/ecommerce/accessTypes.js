// Access type of a store, organisation or exhibition: who may join it and how.
//   public      -- listed, anyone joins instantly as a member           -> "Join"
//   private     -- listed, visitor sends a request, admin approves      -> "Request to Join"
//   invite_only -- listed, visitor needs the join code / invite link    -> "Enter Code"
// The admin/vendor app sets it (`access_type`) when creating a store or exhibition. Missing or
// unknown values mean 'public', which is how everything behaved before this existed.
// Keep in sync with kwik_kart_adminvendor/src/features/ecommerce/accessTypes.js.
export const ACCESS_PUBLIC = 'public';
export const ACCESS_PRIVATE = 'private';
export const ACCESS_INVITE = 'invite_only';
export const DEFAULT_ACCESS = ACCESS_PUBLIC;

export const ACCESS_META = {
  [ACCESS_PUBLIC]: { label: 'Public', cta: 'Join', icon: 'earth-outline', fg: '#2E7D32', bg: '#EAF8EE' },
  [ACCESS_PRIVATE]: { label: 'Private', cta: 'Request to Join', icon: 'lock-closed-outline', fg: '#0F172A', bg: '#F1F5F9' },
  [ACCESS_INVITE]: { label: 'Invite only', cta: 'Enter Code', icon: 'key-outline', fg: '#6D28D9', bg: '#F5F3FF' },
};

export const normalizeAccess = (v) => (ACCESS_META[v] ? v : DEFAULT_ACCESS);
export const accessMeta = (v) => ACCESS_META[normalizeAccess(v)];
