// client/src/hooks/useSessionState.ts
'use client';

import {
  useState,
  useEffect,
  useCallback,
  useRef,
  Dispatch,
  SetStateAction,
} from 'react';
import { usePathname } from 'next/navigation';

const PREFIX = 'qlTro:filter:';

export function useSessionState<T>(fieldKey: string, initialValue: T) {
  const pathname = usePathname();
  const storageKey = `${PREFIX}${pathname}:${fieldKey}`;

  const [value, setValue] = useState<T>(initialValue);
  const valueRef = useRef<T>(initialValue);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(storageKey);
      if (raw !== null) {
        const parsed = JSON.parse(raw) as T;
        valueRef.current = parsed;
        setValue(parsed);
      }
    } catch {
      // Bỏ qua lỗi đọc JSON hoặc trình duyệt chặn storage
    } finally {
      setIsReady(true);
    }
  }, [storageKey]);

  const setPersistedValue: Dispatch<SetStateAction<T>> = useCallback(
    (next) => {
      const resolved =
        typeof next === 'function'
          ? (next as (prev: T) => T)(valueRef.current)
          : next;
      valueRef.current = resolved;
      setValue(resolved);
      try {
        window.sessionStorage.setItem(storageKey, JSON.stringify(resolved));
      } catch {
        // Bỏ qua nếu đầy bộ nhớ session
      }
    },
    [storageKey]
  );

  return [value, setPersistedValue, isReady] as const;
}

export function hasPageSessionFilters(pathname: string): boolean {
  if (typeof window === 'undefined') return false;
  const targetPrefix = `${PREFIX}${pathname}:`;
  for (let i = 0; i < window.sessionStorage.length; i++) {
    const k = window.sessionStorage.key(i);
    if (k && k.startsWith(targetPrefix)) return true;
  }
  return false;
}

export function clearPageSessionFilters(pathname?: string): void {
  if (typeof window === 'undefined') return;
  const targetPrefix = pathname ? `${PREFIX}${pathname}:` : PREFIX;
  for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
    const k = window.sessionStorage.key(i);
    if (k && k.startsWith(targetPrefix)) {
      window.sessionStorage.removeItem(k);
    }
  }
}