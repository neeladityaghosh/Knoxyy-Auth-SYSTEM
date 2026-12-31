export const products = { emulator: 'Emulator', optimizer: 'Optimizer', injector: 'Injector' };
export const labels = { ...products, all: 'All products' };

export function productOf(row) {
  const value = (row.product || 'emulator').toLowerCase();
  return value === 'vip' ? 'all' : value;
}

export function inHub(row, hub) {
  return hub === 'overview' || productOf(row) === hub || productOf(row) === 'all';
}

export function licenseStatus(row, now) {
  if (!row.is_active) return 'Banned';
  if (Date.parse(row.expires_at) <= now) return 'Expired';
  return 'Active';
}

export function online(row, now) {
  return licenseStatus(row, now) === 'Active' && !row.force_logout && now - Date.parse(row.last_seen) < 75000;
}

export function formatExpiry(value) {
  if (!value || value.toUpperCase() === 'LIFETIME') return 'Lifetime';
  if (Number.isNaN(Date.parse(value))) return value;
  return new Date(value).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'});
}

export function matches(row, query, filter, now) {
  const values = [row.username, row.key, row.hwid, productOf(row), labels[productOf(row)]];
  if (!values.some(v => v?.toLowerCase().includes(query.trim().toLowerCase()))) return false;
  switch (filter) {
    case 'Online': return online(row, now);
    case 'Bound': return !!row.hwid?.trim();
    case 'Unbound': return !row.hwid?.trim();
    case 'VIP': return productOf(row) === 'all';
    case 'All': return true;
    default: return filter === licenseStatus(row, now) || filter === labels[productOf(row)];
  }
}
