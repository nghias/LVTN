// client/src/components/home/KhuTroSection.tsx
"use client";

import { Building2, MapPin, User, ArrowRight } from "lucide-react";
import { KhuTroWithContact } from "./home.data";

interface KhuTroSectionProps {
  khuTroList: KhuTroWithContact[];
  onSelectKhuAndScroll: (maKhu: string) => void;
}

export default function KhuTroSection({
  khuTroList,
  onSelectKhuAndScroll,
}: KhuTroSectionProps) {
  return (
    <section id="khu-tro" className="space-y-5 scroll-mt-20">
      <div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#00FFCC]/30 text-slate-900 border border-teal-300/70 mb-1.5">
          <Building2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
          <span>Hệ thống cơ sở Xóm Trọ</span>
        </span>
        <h2 className="text-xl sm:text-2xl font-bold text-slate-900">
          Các Khu Trọ Đang Hoạt Động
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {khuTroList.map((khu) => {
          const soPhongTrong = Number(khu.SoPhongTrong || 0);
          const tongSoPhong = Number(khu.TongSoPhong || 0);

          return (
            <div
              key={khu.MaKhu}
              className="bg-white border border-slate-200 hover:border-teal-300 rounded-3xl p-6 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-bold text-slate-900">
                    {khu.TenKhu}
                  </h3>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#00FFCC] text-slate-900 border border-teal-300 shrink-0">
                    Trống {soPhongTrong}/{tongSoPhong} phòng
                  </span>
                </div>

                <p className="flex items-start gap-1.5 text-xs font-semibold text-slate-600">
                  <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                  <span>{khu.DiaChi}</span>
                </p>

                {khu.MoTa && (
                  <p className="text-xs text-slate-600 leading-relaxed pt-1">
                    {khu.MoTa}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                  <User className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>
                    Quản lý:{" "}
                    <strong className="text-slate-900">
                      {khu.TenQuanLy || "Ban quản lý"}
                    </strong>
                  </span>
                </span>

                <button
                  type="button"
                  onClick={() => onSelectKhuAndScroll(String(khu.MaKhu))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-slate-100 hover:bg-[#00FFCC] text-slate-900 border border-slate-200 hover:border-teal-300 transition cursor-pointer"
                >
                  <span>Lọc phòng cơ sở này</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}