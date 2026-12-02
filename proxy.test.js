jest.mock('next/server', () => {
  class MockCookies {
    constructor(initial = {}) {
      this.store = new Map(Object.entries(initial));
    }

    get(name) {
      return this.store.get(name);
    }

    set(name, value, options = {}) {
      this.store.set(name, { name, value, ...options });
    }
  }

  class MockNextResponse {
    constructor(body, init = {}) {
      this.body = body;
      this.status = init.status ?? 200;
      this.cookies = new MockCookies();
    }

    static next() {
      return new MockNextResponse(null, { status: 200 });
    }
  }

  return { NextResponse: MockNextResponse };
});

import { proxy } from './proxy';

function makeRequest(url, cookieMap = {}) {
  const parsedUrl = new URL(url);
  return {
    nextUrl: parsedUrl,
    cookies: {
      get: (name) => (name in cookieMap ? { name, value: cookieMap[name] } : undefined),
      has: (name) => name in cookieMap,
    },
  };
}

describe('proxy', () => {
  const originalAdminKey = process.env.ADMIN_KEY;

  afterEach(() => {
    if (originalAdminKey === undefined) {
      delete process.env.ADMIN_KEY;
    } else {
      process.env.ADMIN_KEY = originalAdminKey;
    }
  });

  it('rejects with 404 when ADMIN_KEY is unset or empty', () => {
    delete process.env.ADMIN_KEY;
    expect(proxy(makeRequest('http://localhost:3000/')).status).toBe(404);
    expect(proxy(makeRequest('http://localhost:3000/?token=')).status).toBe(404);
    expect(proxy(makeRequest('http://localhost:3000/', { site_access: 'true' })).status).toBe(404);

    process.env.ADMIN_KEY = '';
    expect(proxy(makeRequest('http://localhost:3000/?token=')).status).toBe(404);
    expect(proxy(makeRequest('http://localhost:3000/', { site_access: '' })).status).toBe(404);
  });

  it('issues a signed site_access cookie for a valid token and accepts that cookie', () => {
    process.env.ADMIN_KEY = 'super-secret-key';

    const authResponse = proxy(makeRequest('http://localhost:3000/?token=super-secret-key'));
    expect(authResponse.status).toBe(200);

    const cookie = authResponse.cookies.get('site_access');
    expect(cookie).toBeDefined();
    expect(cookie.value).toBeTruthy();
    expect(cookie.value).not.toBe('true');
    expect(cookie.value).not.toBe('super-secret-key');
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.secure).toBe(true);
    expect(cookie.maxAge).toBe(60 * 60 * 24 * 7);

    const followUpResponse = proxy(
      makeRequest('http://localhost:3000/', { site_access: cookie.value }),
    );
    expect(followUpResponse.status).toBe(200);
  });

  it('rejects missing, forged, or rotated site_access cookies', () => {
    process.env.ADMIN_KEY = 'super-secret-key';

    expect(proxy(makeRequest('http://localhost:3000/')).status).toBe(404);
    expect(proxy(makeRequest('http://localhost:3000/?token=wrong')).status).toBe(404);
    expect(proxy(makeRequest('http://localhost:3000/', { site_access: 'true' })).status).toBe(404);
    expect(
      proxy(makeRequest('http://localhost:3000/', { site_access: 'super-secret-key' })).status,
    ).toBe(404);

    const authResponse = proxy(makeRequest('http://localhost:3000/?token=super-secret-key'));
    const issuedCookie = authResponse.cookies.get('site_access').value;

    process.env.ADMIN_KEY = 'rotated-secret-key';
    expect(proxy(makeRequest('http://localhost:3000/', { site_access: issuedCookie })).status).toBe(
      404,
    );
  });
});
