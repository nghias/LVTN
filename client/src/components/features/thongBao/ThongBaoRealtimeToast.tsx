// client/src/components/features/thongBao/ThongBaoRealtimeToast.tsx
"use client";

import { Bell, X } from "lucide-react";
import { ThongBaoItem } from "../../../types/thongBao.type";

interface ThongBaoRealtimeToastProps {
  notification: ThongBaoItem | null;
  onClose: () => void;
}

export default function ThongBaoRealtimeToast({
  notification,
  onClose,
}: ThongBaoRealtimeToastProps) {
  if (!notification) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 max-w-sm w-full bg-white text-slate-900 border-2 border-[#00FFCC] rounded-3xl p-4 sm:p-5 shadow-2xl space-y-2 animate-in fade-in slide-in-from-bottom-4 duration-200">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#00FFCC] text-slate-900 border border-teal-300">
          <Bell className="w-3 h-3 shrink-0" />
          <span>Thông báo mới • {notification.TenLTB}</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng thông báo"
          className="w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 flex items-center justify-center transition cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <h4 className="text-sm font-bold text-slate-900 line-clamp-1">
        {notification.TieuDe}
      </h4>
      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
        {notification.NoiDung}
      </p>
      <p className="text-[11px] text-teal-700 font-semibold pt-0.5">
        Từ: {notification.TenNguoiGui}
      </p>
    </div>
  );
}