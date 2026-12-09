// client/src/app/chuTro/thongBao/xoa/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export interface DeleteTarget {
  MaTB: number;
  TieuDe: string;
  SoPhanHoi?: number;
}

export interface ThongBaoXoaModalProps {
  target: DeleteTarget | null;
  onClose: () => void;
  onConfirm: (maTB: number, tieuDe: string) => Promise<void> | void;
}

export function ThongBaoXoaModal({
  target,
  onClose,
  onConfirm,
}: ThongBaoXoaModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [isConflictReplies, setIsConflictReplies] = useState(false);

  useEffect(() => {
    setDeleteError("");
    setDeleting(false);
    setIsConflictReplies(false);
  }, [target?.MaTB]);

  if (!target) return null;

  const handleConfirmDelete = async () => {
    try {
      setDeleting(true);
      setDeleteError("");
      setIsConflictReplies(false);
      await onConfirm(target.MaTB, target.TieuDe);
      onClose();
    } catch (err: any) {
      const msg =
        err?.message || "Xóa thông báo thất bại.";
      setDeleteError(msg);
      if (err?.httpStatus === 409 || err?.code === "CONFLICT_HAS_REPLIES") {
        setIsConflictReplies(true);
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => !deleting && onClose()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full max-w-md rounded-2xl shadow-xl border border-slate-200 overflow-hidden"
      >
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">
            Xác nhận xóa thông báo
          </h3>
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="w-8 h-8 rounded-full bg-slate-200/70 hover:bg-slate-300 flex items-center justify-center text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <div className="p-5 space-y-4">
          {deleteError && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold space-y-2 leading-relaxed">
              <p>{deleteError}</p>
              {isConflictReplies && (
                <Link
                  href={`/chuTro/thongBao/guiTin?maTB=${target.MaTB}`}
                  onClick={onClose}
                  className="inline-block px-3 py-1.5 rounded-lg bg-[#00FFCC] hover:bg-[#00e6b8] text-slate-900 border border-teal-300 text-[11px] font-bold no-underline"
                >
                  Mở luồng trao đổi để xóa phản hồi con →
                </Link>
              )}
            </div>
          )}

          <p className="text-xs text-slate-600 leading-relaxed">
            Bạn có chắc chắn muốn xóa vĩnh viễn thông báo{" "}
            <strong className="text-slate-900">
              &ldquo;{target.TieuDe}&rdquo;
            </strong>
            ? Hành động này không thể hoàn tác.
          </p>

          {Number(target.SoPhanHoi || 0) > 0 && !deleteError && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 leading-relaxed">
              Lưu ý: Thông báo gốc này hiện có{" "}
              <b>{target.SoPhanHoi} phản hồi</b>. Hệ thống yêu cầu xóa các phản
              hồi con trong luồng trao đổi trước khi xóa thông báo gốc.
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={deleting}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition"
            >
              {deleting ? "Đang xóa..." : "Xóa vĩnh viễn"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ThongBaoXoaModal;