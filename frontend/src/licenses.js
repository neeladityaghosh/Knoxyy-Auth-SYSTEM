export const products = { emulator: 'Emulator', optimizer: 'Optimizer', injector: 'Injector', all: 'VIP Both' };
export const filterNames = {
  any: 'All licenses', active: 'Active', online: 'Online', bound: 'Bound', unbound: 'Unbound',
  expired: 'Expired', banned: 'Banned', all: 'All products (VIP)', emulator: 'Emulator', optimizer: 'Optimizer', injector: 'Injector'
};

export function describe(license, now) {
  const product = license.product || 'emulator';
  const expiry = license.expires_at === 'LIFETIME' ? Infinity : Date.parse(license.expires_at);
  const status = !license.is_active ? 'Banned' : expiry > now ? 'Active' : 'Expired';
  const elapsed = now - Date.parse(license.last_seen);
  const online = elapsed >= 0 && elapsed < 75000;
  const bound = Boolean(license.hwid?.trim());
  const text = [license.username, license.key, product, products[product], license.hwid].join(' ').toLowerCase();
  return { ...license, product, expiry, status, online, bound, text };
}

export function matches(row, query, filter) {
  if (query && !row.text.includes(query)) return false;
  if (filter === 'any') return true;
  if (filter === 'online') return row.online;
  if (filter === 'bound') return row.bound;
  if (filter === 'unbound') return !row.bound;
  return filter === row.status.toLowerCase() || filter === row.product;
}

export function summarize(rows) {
  return {
    online: rows.filter(row => row.online).length,
    active: rows.filter(row => row.status === 'Active').length,
    bound: rows.filter(row => row.bound).length
  };
}
