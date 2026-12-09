// client/src/utils/http.ts
const getAuthBaseUrl = (): string => {
  const raw = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api')
    .trim()
    .replace(/\/+$/, '');

  if (raw.endsWith('/auth')) return raw;
  if (raw.endsWith('/api')) return `${raw}/auth`;
  return `${raw}/api/auth`;
};

const BASE_URL = getAuthBaseUrl();

const getClientToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  const stored =
    localStorage.getItem('accessToken') ||
    localStorage.getItem('token') ||
    sessionStorage.getItem('accessToken') ||
    sessionStorage.getItem('token');

  if (stored && stored !== 'undefined' && stored !== 'null') {
    return stored.trim();
  }
  return null;
};

export async function httpRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getClientToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const normalizedEndpoint = endpoint.startsWith('/')
    ? endpoint
    : `/${endpoint}`;

  const response = await fetch(`${BASE_URL}${normalizedEndpoint}`, {
    ...options,
    credentials: 'include',
    headers,
  });

  const result = await response.json().catch(() => ({
    success: false,
    message: 'Lỗi kết nối đến máy chủ!',
  }));

  if (!response.ok || !result.success) {
    throw new Error(result.message || 'Yêu cầu thất bại!');
  }

  return result;
}