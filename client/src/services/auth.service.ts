// client/src/services/auth.service.ts
import {
  ApiResponse,
  GenderType,
  LoginPayload,
  UserProfile,
} from '@/types/auth.type';

const getAuthApiUrl = () => {
  const raw = (
    process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api'
  ).replace(/\/+$/, '');
  if (raw.endsWith('/auth')) return raw;
  const apiBase = raw.endsWith('/api') ? raw : `${raw}/api`;
  return `${apiBase}/auth`;
};

const API_URL = getAuthApiUrl();

// 1. Lưu Token vào Cookie của tên miền Frontend & localStorage
export function setClientAuthToken(token?: string) {
  if (!token || typeof window === 'undefined') return;

  localStorage.setItem('accessToken', token);
  localStorage.setItem('token', token);

  const isHttps = window.location.protocol === 'https:';
  const maxAge = 7 * 24 * 60 * 60; // 7 ngày
  document.cookie = `accessToken=${encodeURIComponent(
    token
  )}; path=/; max-age=${maxAge}; SameSite=Lax${isHttps ? '; Secure' : ''}`;
}

// 2. Xóa sạch Token khỏi Cookie và storage khi đăng xuất / bị thu hồi phiên
export function clearClientAuthToken() {
  if (typeof window === 'undefined') return;

  localStorage.removeItem('accessToken');
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem('userProfile');
  sessionStorage.removeItem('accessToken');
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('user');

  document.cookie =
    'accessToken=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  document.cookie =
    'refreshToken=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT';
}

// 3. Lấy Token từ storage hoặc Cookie để đính kèm vào Header Authorization
export function getClientAuthToken(): string | null {
  if (typeof window === 'undefined') return null;

  const storageToken =
    localStorage.getItem('accessToken') ||
    localStorage.getItem('token') ||
    sessionStorage.getItem('accessToken') ||
    sessionStorage.getItem('token');

  if (
    storageToken &&
    storageToken !== 'undefined' &&
    storageToken !== 'null'
  ) {
    return storageToken;
  }

  const match = document.cookie.match(/(?:^|;\s*)accessToken=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function getAuthHeaders(includeJsonContentType = true): HeadersInit {
  const headers: Record<string, string> = {};
  if (includeJsonContentType) {
    headers['Content-Type'] = 'application/json';
  }

  const token = getClientAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
}

// Hàm đọc JSON an toàn, tự dọn phiên phía Client nếu gặp 401 khi clearOn401 = true
async function parseJsonResponse<T>(
  res: Response,
  defaultErrorMsg: string,
  { clearOn401 = false }: { clearOn401?: boolean } = {}
): Promise<T> {
  if (clearOn401 && res.status === 401) {
    clearClientAuthToken();
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      `Không tìm thấy đường dẫn API (${res.status} ${res.statusText})!`
    );
  }

  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || defaultErrorMsg);
  }
  return data as T;
}

export const AuthService = {
  // 1. Đăng nhập
  async login(
    payload: LoginPayload
  ): Promise<ApiResponse<{ user: UserProfile; accessToken?: string }>> {
    const res = await fetch(`${API_URL}/login`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const result = await parseJsonResponse<
      ApiResponse<{ user: UserProfile; accessToken?: string; token?: string }>
    >(res, 'Đăng nhập thất bại!');

    const rawResult = result as unknown as {
      accessToken?: string;
      token?: string;
    };
    const token =
      result?.data?.accessToken ||
      result?.data?.token ||
      rawResult?.accessToken ||
      rawResult?.token;

    if (token) {
      setClientAuthToken(token);
    }

    if (typeof window !== 'undefined' && result?.data?.user) {
      localStorage.setItem('user', JSON.stringify(result.data.user));
    }

    return result;
  },

  // 2. Đăng xuất (Backend tăng TokenVersion để thu hồi ngay JWT cũ + xóa Cookie)
  async logout(): Promise<ApiResponse<null>> {
    try {
      const res = await fetch(`${API_URL}/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(false),
      });

      return await parseJsonResponse<ApiResponse<null>>(
        res,
        'Đăng xuất thất bại!'
      );
    } catch {
      return {
        success: true,
        message: 'Đăng xuất thành công!',
        data: null,
      };
    } finally {
      clearClientAuthToken();
    }
  },

  // 2b. Đăng xuất khỏi tất cả thiết bị (tăng TokenVersion + 1 trên Backend)
  async logoutAll(): Promise<ApiResponse<{ requireRelogin?: boolean } | null>> {
    try {
      const res = await fetch(`${API_URL}/logout-all`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(false),
      });

      return await parseJsonResponse<
        ApiResponse<{ requireRelogin?: boolean } | null>
      >(res, 'Không thể đăng xuất khỏi các thiết bị lúc này!', {
        clearOn401: true,
      });
    } finally {
      clearClientAuthToken();
    }
  },

  // 3. Làm mới Access Token (/api/auth/refresh-token)
  async refreshToken(): Promise<
    ApiResponse<{ user: UserProfile; accessToken: string }>
  > {
    const res = await fetch(`${API_URL}/refresh-token`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });

    const result = await parseJsonResponse<
      ApiResponse<{ user: UserProfile; accessToken: string }>
    >(res, 'Phiên đăng nhập đã hết hạn!', { clearOn401: true });

    if (result?.data?.accessToken) {
      setClientAuthToken(result.data.accessToken);
    }
    if (typeof window !== 'undefined' && result?.data?.user) {
      localStorage.setItem('user', JSON.stringify(result.data.user));
    }

    return result;
  },

  // 4. Lấy thông tin phiên đăng nhập hiện tại
  async getMe(): Promise<ApiResponse<{ user: UserProfile }>> {
    const res = await fetch(`${API_URL}/me`, {
      method: 'GET',
      credentials: 'include',
      headers: getAuthHeaders(false),
      cache: 'no-store',
    });

    const result = await parseJsonResponse<ApiResponse<{ user: UserProfile }>>(
      res,
      'Phiên đăng nhập đã hết hạn!',
      { clearOn401: true }
    );

    if (typeof window !== 'undefined' && result?.data?.user) {
      localStorage.setItem('user', JSON.stringify(result.data.user));
    }

    return result;
  },

  // 5. Lấy thông tin cá nhân mới nhất từ Backend (/api/auth/profile)
  async getProfile(): Promise<ApiResponse<{ user: UserProfile }>> {
    const res = await fetch(`${API_URL}/profile`, {
      method: 'GET',
      credentials: 'include',
      headers: getAuthHeaders(false),
      cache: 'no-store',
    });

    return parseJsonResponse<ApiResponse<{ user: UserProfile }>>(
      res,
      'Không thể tải thông tin tài khoản!',
      { clearOn401: true }
    );
  },

  // 6. Gửi dữ liệu cập nhật thông tin cá nhân về Backend (/api/auth/profile)
  async updateProfile(payload: {
    HoTen: string;
    CCCD?: string | null;
    SDT: string;
    NamSinh?: number | null;
    Email?: string | null;
    DiaChi?: string | null;
    GioiTinh?: GenderType | string;
    NgayCap?: string | null;
    NoiCap?: string | null;
    NgheNghiep?: string | null;
  }): Promise<ApiResponse<{ user: UserProfile }>> {
    const res = await fetch(`${API_URL}/profile`, {
      method: 'PUT',
      credentials: 'include',
      headers: getAuthHeaders(true),
      body: JSON.stringify(payload),
    });

    const result = await parseJsonResponse<ApiResponse<{ user: UserProfile }>>(
      res,
      'Cập nhật thông tin thất bại!',
      { clearOn401: true }
    );

    if (typeof window !== 'undefined' && result?.data?.user) {
      localStorage.setItem('user', JSON.stringify(result.data.user));
    }

    return result;
  },

  // 7. Đổi mật khẩu tài khoản (Backend tăng TokenVersion -> xóa phiên cũ phía Client)
  async changePassword(payload: {
    matKhauCu: string;
    matKhauMoi: string;
  }): Promise<ApiResponse<{ requireRelogin?: boolean } | null>> {
    let res: Response;
    try {
      res = await fetch(`${API_URL}/change-password`, {
        method: 'PUT',
        credentials: 'include',
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload),
      });
    } catch {
      throw new Error('Không thể kết nối đến hệ thống, vui lòng thử lại sau!');
    }

    const result = await parseJsonResponse<
      ApiResponse<{ requireRelogin?: boolean } | null>
    >(res, 'Đổi mật khẩu không thành công, vui lòng kiểm tra lại!', {
      clearOn401: true,
    });

    // Token cũ đã bị thu hồi qua TokenVersion trên Backend -> dọn sạch ở trình duyệt
    clearClientAuthToken();
    return result;
  },

  // 8. Gửi mã OTP khôi phục mật khẩu về Email thật
  async sendForgotPasswordOtp(email: string): Promise<ApiResponse<null>> {
    const res = await fetch(`${API_URL}/forgot-password/send-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    return parseJsonResponse<ApiResponse<null>>(
      res,
      'Không thể gửi mã xác thực!'
    );
  },

  // 9. Kiểm tra mã OTP người dùng nhập
  async verifyForgotPasswordOtp(
    email: string,
    otp: string
  ): Promise<ApiResponse<null>> {
    const res = await fetch(`${API_URL}/forgot-password/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp }),
    });
    return parseJsonResponse<ApiResponse<null>>(
      res,
      'Mã xác thực không chính xác!'
    );
  },

  // 10. Đặt lại mật khẩu mới sau khi xác thực OTP đúng
  async resetPasswordWithOtp(payload: {
    email: string;
    otp: string;
    matKhauMoi: string;
  }): Promise<ApiResponse<null>> {
    const res = await fetch(`${API_URL}/forgot-password/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonResponse<ApiResponse<null>>(
      res,
      'Không thể đặt lại mật khẩu mới!'
    );
  },
};