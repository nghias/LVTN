// client/src/middleware.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const RAW_ENV_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api'
)
  .trim()
  .replace(/\/auth\/?$/, '')
  .replace(/\/+$/, '');

const AUTH_ME_URL = RAW_ENV_URL.endsWith('/api')
  ? `${RAW_ENV_URL}/auth/me`
  : `${RAW_ENV_URL}/api/auth/me`;

// Giải mã nhanh payload JWT ở tầng Edge để kiểm tra định dạng & hạn dùng (exp)
function parseJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      '='
    );
    const jsonPayload = decodeURIComponent(
      atob(padded)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const payload = JSON.parse(jsonPayload);

    if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

// Xóa sạch Cookie giả mạo / hết hạn / bị thu hồi TokenVersion và đẩy về /auth
function redirectToLoginAndClearCookie(request: NextRequest) {
  const response = NextResponse.redirect(new URL('/auth', request.url));
  response.cookies.delete('accessToken');
  response.cookies.delete('refreshToken');
  return response;
}

export async function middleware(request: NextRequest) {
  const token = request.cookies.get('accessToken')?.value;
  const { pathname } = request.nextUrl;

  // 1. Các route công khai không yêu cầu đăng nhập
  const publicRoutes = ['/', '/auth', '/taiKhoan/quenMatKhau'];
  if (publicRoutes.includes(pathname)) {
    return NextResponse.next();
  }

  const isChuTroRoute = pathname.startsWith('/chuTro');
  const isNguoiThueRoute = pathname.startsWith('/nguoiThue');
  const isTaiKhoanRoute = pathname.startsWith('/taiKhoan');
  const isProtectedPage = isChuTroRoute || isNguoiThueRoute || isTaiKhoanRoute;

  if (!isProtectedPage) {
    return NextResponse.next();
  }

  // 2. Chặn ngay nếu chưa có token
  if (!token) {
    return NextResponse.redirect(new URL('/auth', request.url));
  }

  // 3. Kiểm tra cấu trúc JWT hợp lệ & chưa hết hạn
  const jwtPayload = parseJwtPayload(token);
  if (!jwtPayload) {
    return redirectToLoginAndClearCookie(request);
  }

  let userRole = String(
    jwtPayload.quyen || jwtPayload.Quyen || jwtPayload.role || ''
  );

  // 4. Xác thực chữ ký JWT, TokenVersion và quyền thực tế trực tiếp với Backend
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const verifyRes = await fetch(AUTH_ME_URL, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Cookie: request.headers.get('cookie') || `accessToken=${token}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
      signal: controller.signal,
    });

    if (verifyRes.status === 401 || verifyRes.status === 403) {
      return redirectToLoginAndClearCookie(request);
    }

    if (verifyRes.ok) {
      const verifyData = await verifyRes.json();
      const verifiedUser =
        verifyData?.data?.user || verifyData?.data || verifyData?.user;
      if (!verifyData?.success || !verifiedUser) {
        return redirectToLoginAndClearCookie(request);
      }
      userRole = String(verifiedUser.Quyen || verifiedUser.quyen || userRole);
    }
  } catch {
    // Mất kết nối tạm thời / cold-start Render -> chỉ cho đi tiếp nếu payload có role hợp lệ (ProtectedRoute sẽ kiểm tra lại)
    if (!['ChuTro', 'QuanLy', 'KhachThue'].includes(userRole)) {
      return redirectToLoginAndClearCookie(request);
    }
  } finally {
    clearTimeout(timeoutId);
  }

  // 5. Phân quyền cứng theo từng nhánh URL (RBAC)
  if (isChuTroRoute && userRole !== 'ChuTro' && userRole !== 'QuanLy') {
    return NextResponse.redirect(new URL('/nguoiThue/thongKe', request.url));
  }

  const chuTroOnlyPaths = [
    '/chuTro/khuTro/them',
    '/chuTro/phongTro/khuTro/them',
  ];
  if (
    userRole === 'QuanLy' &&
    chuTroOnlyPaths.some((p) => pathname.startsWith(p))
  ) {
    return NextResponse.redirect(new URL('/chuTro/phongTro', request.url));
  }

  if (isNguoiThueRoute && userRole !== 'KhachThue') {
    return NextResponse.redirect(new URL('/chuTro/thongKe', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/chuTro/:path*', '/nguoiThue/:path*', '/taiKhoan/:path*'],
};