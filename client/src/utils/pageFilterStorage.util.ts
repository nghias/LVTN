// client/src/utils/pageFilterStorage.util.ts
const PREFIX = 'qlTro:pageFilter:';

export function savePageFilter<T>(key: string, data: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(`${PREFIX}${key}`, JSON.stringify(data));
  } catch {
    // Bỏ qua nếu trình duyệt chặn hoặc đầy bộ nhớ session
  }
}

export function loadPageFilter<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(`${PREFIX}${key}`);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function clearPageFilter(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(`${PREFIX}${key}`);
  } catch {
    // Bỏ qua lỗi
  }
}