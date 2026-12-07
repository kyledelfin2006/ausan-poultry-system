/** MSW server with fixtures for the two roles; tests override handlers per case. */
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { Me } from '@/api/types';
import { stockHandlers } from './stockFixtures';
import { deliveryHandlers } from './deliveryFixtures';
import { financeHandlers } from './financeFixtures';
import { reportHandlers } from './reportFixtures';
import { adminHandlers } from './adminFixtures';

export const ownerMe: Me = {
  id: 1,
  username: 'owner',
  displayName: 'Ana Owner',
  role: 'OWNER',
  mustChangePassword: false,
  tokenExpiresAt: '2099-01-01T00:00:00Z',
  capabilities: [
    'CANCEL_DELIVERY',
    'RETURN_DELIVERY',
    'RECORD_REFUND',
    'ADJUST_STOCK',
    'SET_REORDER_LEVELS',
    'BACKDATE_FREELY',
    'VIEW_COST_AND_PROFIT',
    'MANAGE_CATALOG',
    'MANAGE_USERS',
    'VIEW_AUDIT_LOG',
  ],
};

export const assistantMe: Me = { ...ownerMe, id: 2, username: 'assistant', displayName: 'Ben Assistant', role: 'ASSISTANT', capabilities: [] };

/** Login succeeds and /me returns the given profile. */
export function signInAs(me: Me) {
  return [
    http.post('*/api/auth/login', () =>
      HttpResponse.json({ token: 'test-token', expiresAt: '2099-01-01T00:00:00Z', role: me.role, displayName: me.displayName }),
    ),
    http.get('*/api/auth/me', ({ request }) =>
      request.headers.get('Authorization') === 'Bearer test-token' ? HttpResponse.json(me) : new HttpResponse(null, { status: 401 }),
    ),
    http.post('*/api/auth/logout', () => new HttpResponse(null, { status: 204 })),
  ];
}

/** Demo mode off, as on a real server. */
export const demoOff = http.get('*/api/demo', () => HttpResponse.json({ enabled: false, accounts: [] }));

/** Demo mode on, with the documented accounts. */
export const demoOn = http.get('*/api/demo', () =>
  HttpResponse.json({
    enabled: true,
    accounts: [
      { username: 'owner', password: 'demo-owner-pass', displayName: 'Demo Owner', role: 'OWNER' },
      { username: 'assistant', password: 'demo-assistant-pass', displayName: 'Demo Assistant', role: 'ASSISTANT' },
    ],
  }),
);

export const server = setupServer(...signInAs(ownerMe), demoOff, ...stockHandlers, ...deliveryHandlers, ...reportHandlers, ...financeHandlers, ...adminHandlers);
