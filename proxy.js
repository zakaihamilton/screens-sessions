// proxy.js
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

const SITE_ACCESS_COOKIE = 'site_access';

function getExpectedCookieToken(adminKey) {
  return createHmac('sha256', adminKey).update(SITE_ACCESS_COOKIE).digest('hex');
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }
  const digestA = createHash('sha256').update(a, 'utf8').digest();
  const digestB = createHash('sha256').update(b, 'utf8').digest();
  return timingSafeEqual(digestA, digestB);
}

export function proxy(request) {
  const adminKey = process.env.ADMIN_KEY;
  if (!adminKey) {
    return new NextResponse(null, { status: 404 });
  }

  const { nextUrl, cookies } = request;
  const token = nextUrl.searchParams.get('token');
  const expectedCookieToken = getExpectedCookieToken(adminKey);

  // 1. If the URL has ?token=your_secret, set a cookie and let them in
  if (safeEqual(token, adminKey)) {
    const response = NextResponse.next();
    response.cookies.set(SITE_ACCESS_COOKIE, expectedCookieToken, {
      httpOnly: true, // Invisible to browser JS (Safe from XSS)
      secure: true,
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });
    return response;
  }

  // 2. If they have a valid site_access cookie, proceed to the app
  const cookieToken = cookies.get(SITE_ACCESS_COOKIE)?.value;
  if (safeEqual(cookieToken, expectedCookieToken)) {
    return NextResponse.next();
  }

  // 3. Otherwise, show a 404 (Security through obscurity)
  return new NextResponse(null, { status: 404 });
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
