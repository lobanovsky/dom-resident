import { el } from './dom.js';

const icons = {
  debts: '<path d="M4 19V5m0 14h16M8 15l3-4 3 2 5-7"/><circle cx="19" cy="6" r="1"/>',
  payments: '<path d="M4 5h16v14H4zM8 9h8M8 13h3"/><path d="M15 16h3"/>',
  meters: '<circle cx="12" cy="12" r="9"/><path d="M12 12l4-4M7 12h1M12 7v1M17 12h-1"/>',
  properties: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4"/>',
  access: '<path d="M4 4h16v16H4zM8 9h8M8 13h8M8 17h5"/>',
  board: '<path d="M3 4h18v16H3zM7 9h10M7 14h6"/>',
  requests: '<path d="M4 4h16v13H9l-5 4zM8 8h8M8 12h8"/>',
  profile: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  finance: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.2c-.4-.8-1.300-1.200-2.500-1.200-1.500 0-2.500.8-2.500 1.900 0 2.600 5.200 1.300 5.200 4 0 1.100-1.100 1.900-2.700 1.900-1.300 0-2.300-.5-2.700-1.400M12 6v1.500M12 16.500V18"/>',
  gate: '<path d="M3 21V5h18v16M7 21V9h10v12M12 9v12"/>',
  vehicles: '<path d="M5 17v2m14-2v2M3 17v-5l2-5h14l2 5v5H3zm0-5h18M7 15h1m8 0h1"/>',
};

export function navIcon(key) {
  const icon = el('span', { class: 'nav-icon', 'aria-hidden': 'true' });
  icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false">${icons[key]}</svg>`;
  return icon;
}
