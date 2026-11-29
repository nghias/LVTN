// client/src/components/common/GlobalLoadingProvider.tsx
'use client';

import React, {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

function readClientAccessToken(): string | null {
  if (typeof window === 'undefined') return null;

  const storageToken =
    localStorage.getItem('accessToken') ||
    localStorage.getItem('token') ||
    sessionStorage.getItem('accessToken') ||
    sessionStorage.getItem('token');

  if (storageToken && storageToken !== 'undefined' && storageToken !== 'null') {
    return storageToken;
  }

  const match = document.cookie.match(/(?:^|;\s*)accessToken=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : null;
}

function normalizePathname(path: string): string {
  if (!path) return '/';
  return path.length > 1 ? path.replace(/\/+$/, '') : path;
}

interface GlobalLoadingContextType {
  isLoading: boolean;
  isNavigating: boolean;
  setIsLoading: (loading: boolean, customMessage?: string) => void;
  startLoading: (customMessage?: string) => void;
  stopLoading: () => void;
  startNavigation: (customMessage?: string) => void;
}

const GlobalLoadingContext = createContext<
  GlobalLoadingContextType | undefined
>(undefined);

// Theo dõi đổi route (pathname + query) bên trong Suspense để tránh lỗi build Next.js
function RouteChangeWatcher({
  onRouteSettled,
}: {
  onRouteSettled: () => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams?.toString() || '';

  useEffect(() => {
    // Chờ 1 khung hình để trang đích render xong rồi mới tắt lớp phủ chờ
    const rafId = window.requestAnimationFrame(() => {
      onRouteSettled();
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [pathname, searchKey, onRouteSettled]);

  return null;
}

export function GlobalLoadingProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [manualLoading, setManualLoading] = useState<boolean>(false);
  const [activeRequests, setActiveRequests] = useState<number>(0);
  const [isRouteTransitioning, setIsRouteTransitioning] =
    useState<boolean>(false);
  const [activeNavRsc, setActiveNavRsc] = useState<number>(0);
  const [message, setMessage] = useState<string>('Đang xử lý dữ liệu...');
  const [navMessage, setNavMessage] = useState<string>('Đang chuyển trang...');
  const [showForceClose, setShowForceClose] = useState<boolean>(false);

  const activeCountRef = useRef<number>(0);
  const activeNavRscRef = useRef<number>(0);

  const isNavigating = isRouteTransitioning || activeNavRsc > 0;
  const isLoading = manualLoading || activeRequests > 0 || isNavigating;

  const resetAllLoading = useCallback(() => {
    activeCountRef.current = 0;
    activeNavRscRef.current = 0;
    setActiveRequests(0);
    setActiveNavRsc(0);
    setManualLoading(false);
    setIsRouteTransitioning(false);
    setShowForceClose(false);
    setMessage('Đang xử lý dữ liệu...');
    setNavMessage('Đang chuyển trang...');
  }, []);

  const startLoading = useCallback((customMessage?: string) => {
    if (customMessage) setMessage(customMessage);
    setManualLoading(true);
  }, []);

  const stopLoading = useCallback(() => {
    setManualLoading(false);
    setIsRouteTransitioning(false);
    setMessage('Đang xử lý dữ liệu...');
  }, []);

  const startNavigation = useCallback((customMessage?: string) => {
    setNavMessage(customMessage || 'Đang chuyển trang...');
    setIsRouteTransitioning(true);
  }, []);

  const setIsLoading = useCallback(
    (loading: boolean, customMessage?: string) => {
      if (loading) {
        if (customMessage) setMessage(customMessage);
        setManualLoading(true);
      } else {
        setManualLoading(false);
        setIsRouteTransitioning(false);
        setMessage('Đang xử lý dữ liệu...');
      }
    },
    []
  );

  // 1. Bắt sự kiện bấm vào <Link> / <a> nội bộ (capture phase) để bật chờ chuyển trang ngay lập tức
  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    const handleDocumentClick = (event: MouseEvent) => {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;

      const rawHref = anchor.getAttribute('href') || '';
      if (
        !rawHref ||
        rawHref.startsWith('#') ||
        rawHref.startsWith('mailto:') ||
        rawHref.startsWith('tel:') ||
        rawHref.startsWith('javascript:') ||
        rawHref.startsWith('blob:')
      ) {
        return;
      }

      if (
        (anchor.target && anchor.target !== '_self') ||
        anchor.hasAttribute('download') ||
        anchor.getAttribute('data-no-loading') === 'true'
      ) {
        return;
      }

      let currentUrl: URL;
      let targetUrl: URL;
      try {
        currentUrl = new URL(window.location.href);
        targetUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      // Chỉ bật với điều hướng trong cùng website
      if (targetUrl.origin !== currentUrl.origin) return;

      // Bỏ qua nếu bấm lại đúng trang đang mở
      if (
        normalizePathname(targetUrl.pathname) ===
          normalizePathname(currentUrl.pathname) &&
        targetUrl.search === currentUrl.search
      ) {
        return;
      }

      setNavMessage('Đang chuyển trang...');
      setIsRouteTransitioning(true);
    };

    const handlePageShow = () => {
      setIsRouteTransitioning(false);
    };

    document.addEventListener('click', handleDocumentClick, true);
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      document.removeEventListener('click', handleDocumentClick, true);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  // 2. Khóa cuộn trang khi đang mở màn hình Loading
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.style.overflow = isLoading ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isLoading]);

  // 3. Đánh chặn fetch:
  //    - Gắn Bearer Token cho mọi API, chỉ bật Loading API cho POST/PUT/PATCH/DELETE
  //    - Tự bắt điều hướng chuyển trang RSC của Next.js (cho cả nút dùng router.push)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const originalFetch = window.fetch.bind(window);

    window.fetch = async (
      input: RequestInfo | URL,
      init?: RequestInit
    ): Promise<Response> => {
      const urlString =
        typeof input === 'string'
          ? input
          : input instanceof URL
          ? input.toString()
          : input.url || '';

      const reqHeaders = new Headers(
        init?.headers ||
          (typeof Request !== 'undefined' && input instanceof Request
            ? input.headers
            : undefined)
      );

      // Phân biệt yêu cầu chuyển trang thật của Next.js với prefetch ngầm
      const isPrefetch =
        reqHeaders.has('next-router-prefetch') ||
        reqHeaders.has('next-router-segment-prefetch') ||
        reqHeaders.get('purpose') === 'prefetch';

      const isRscRequest =
        reqHeaders.get('rsc') === '1' || urlString.includes('?_rsc=');

      let isNavToDifferentPath = false;
      if (!isPrefetch && isRscRequest) {
        try {
          const targetUrl = new URL(urlString, window.location.href);
          if (
            targetUrl.origin === window.location.origin &&
            normalizePathname(targetUrl.pathname) !==
              normalizePathname(window.location.pathname)
          ) {
            isNavToDifferentPath = true;
          }
        } catch {
          // Bỏ qua nếu URL không hợp lệ
        }
      }

      const isNextInternal =
        urlString.includes('/_next/') ||
        urlString.includes('?_rsc=') ||
        urlString.includes('&__nextjs') ||
        isRscRequest;

      const isApiCall =
        !isNextInternal &&
        (urlString.includes('/api/') ||
          urlString.includes('onrender.com') ||
          urlString.includes('localhost:5000'));

      // Xác định HTTP Method (Mặc định là GET)
      const rawMethod =
        init?.method ||
        (typeof Request !== 'undefined' && input instanceof Request
          ? input.method
          : 'GET');
      const method = String(rawMethod || 'GET').toUpperCase();

      // Chỉ bật Loading cho các thao tác ghi dữ liệu (POST, PUT, PATCH, DELETE)
      const isMutationMethod = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(
        method
      );

      const isSilentRequest =
        !isMutationMethod ||
        reqHeaders.get('x-silent-fetch') === '1' ||
        reqHeaders.get('x-skip-global-loading') === '1' ||
        urlString.includes('/ai-chat') ||
        urlString.includes('/kiem-tra-payos/') ||
        urlString.includes('/tao-link-payos');

      let modifiedInit = init;
      const shouldTrackLoading = isApiCall && !isSilentRequest;

      if (isApiCall) {
        const token = readClientAccessToken();
        if (token && !reqHeaders.has('Authorization')) {
          reqHeaders.set('Authorization', `Bearer ${token}`);
        }
        modifiedInit = {
          ...init,
          headers: reqHeaders,
        };

        if (shouldTrackLoading) {
          activeCountRef.current += 1;
          setActiveRequests(activeCountRef.current);
        }
      }

      if (isNavToDifferentPath) {
        activeNavRscRef.current += 1;
        setActiveNavRsc(activeNavRscRef.current);
        setNavMessage('Đang chuyển trang...');
        setIsRouteTransitioning(true);
      }

      try {
        const response = await originalFetch(input, modifiedInit);

        // Nếu middleware redirect ngược về đúng trang đang đứng -> tắt cờ chờ
        if (isNavToDifferentPath && response.redirected && response.url) {
          try {
            const finalUrl = new URL(response.url);
            if (
              normalizePathname(finalUrl.pathname) ===
              normalizePathname(window.location.pathname)
            ) {
              setIsRouteTransitioning(false);
            }
          } catch {
            // Bỏ qua
          }
        }

        return response;
      } catch (err) {
        if (isNavToDifferentPath) {
          setIsRouteTransitioning(false);
        }
        throw err;
      } finally {
        if (shouldTrackLoading) {
          activeCountRef.current = Math.max(0, activeCountRef.current - 1);
          setActiveRequests(activeCountRef.current);
        }
        if (isNavToDifferentPath) {
          activeNavRscRef.current = Math.max(0, activeNavRscRef.current - 1);
          setActiveNavRsc(activeNavRscRef.current);
        }
      }
    };

    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  // 4. Chốt an toàn chống treo màn hình chờ
  useEffect(() => {
    if (!isLoading) {
      setShowForceClose(false);
      return;
    }

    const slowTimer = setTimeout(() => {
      setShowForceClose(true);
    }, 8000);

    const safetyTimeoutMs = isNavigating && activeRequests === 0 ? 15000 : 30000;
    const safetyTimer = setTimeout(() => {
      resetAllLoading();
    }, safetyTimeoutMs);

    return () => {
      clearTimeout(slowTimer);
      clearTimeout(safetyTimer);
    };
  }, [isLoading, isNavigating, activeRequests, resetAllLoading]);

  const isPureNavigation =
    isNavigating && !manualLoading && activeRequests === 0;
  const displayTitle = isPureNavigation ? navMessage : message;
  const displaySubtitle = isPureNavigation
    ? 'Đang tải giao diện trang mới, vui lòng chờ trong giây lát...'
    : 'Hệ thống đang đồng bộ với máy chủ, vui lòng chờ trong giây lát...';

  return (
    <GlobalLoadingContext.Provider
      value={{
        isLoading,
        isNavigating,
        setIsLoading,
        startLoading,
        stopLoading,
        startNavigation,
      }}
    >
      <Suspense fallback={null}>
        <RouteChangeWatcher onRouteSettled={resetAllLoading} />
      </Suspense>

      {children}

      {isLoading && (
        <div
          role="dialog"
          aria-modal="true"
          aria-busy="true"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] select-none cursor-wait pointer-events-auto"
        >
          {/* Thanh tiến trình mỏng trên đỉnh màn hình */}
          <div className="fixed top-0 left-0 right-0 h-1 bg-slate-200/40 overflow-hidden">
            <div className="h-full w-full bg-[#00FFCC] animate-pulse" />
          </div>

          <div className="w-full max-w-xs sm:max-w-sm mx-4 bg-white text-slate-900 rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="w-full h-1.5 bg-[#00FFCC] relative overflow-hidden">
              <div className="absolute inset-0 bg-white/60 animate-pulse" />
            </div>

            <div className="p-6 sm:p-7 flex flex-col items-center text-center">
              <div className="relative w-16 h-16 flex items-center justify-center mb-4">
                <div className="absolute inset-0 rounded-full border-4 border-slate-100 border-t-[#00FFCC] border-r-[#00FFCC] animate-spin" />
                <div className="w-10 h-10 rounded-full bg-[#00FFCC]/20 border border-[#00FFCC]/50 flex items-center justify-center text-teal-800">
                  <svg
                    width="20"
                    height="20"
                    className="w-5 h-5 animate-pulse"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2.2}
                      d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                    />
                  </svg>
                </div>
              </div>

              <h3 className="text-base font-bold text-slate-900">
                {displayTitle}
              </h3>
              <p className="text-xs font-medium text-slate-500 mt-1.5 leading-relaxed">
                {displaySubtitle}
              </p>

              {showForceClose && (
                <button
                  type="button"
                  onClick={resetAllLoading}
                  className="mt-4 px-4 py-1.5 rounded-full border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-600 transition cursor-pointer"
                >
                  Máy chủ phản hồi chậm — Nhấn để ẩn chờ
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </GlobalLoadingContext.Provider>
  );
}

export function useGlobalLoading() {
  const context = useContext(GlobalLoadingContext);
  if (!context) {
    throw new Error(
      'useGlobalLoading phải được sử dụng bên trong GlobalLoadingProvider'
    );
  }
  return context;
}