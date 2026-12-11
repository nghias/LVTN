// client/src/app/chuTro/tamTru/[maCTHDT]/ct01/page.tsx
"use client";

import React from "react";
import { useParams } from "next/navigation";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import QuanLyHeader from "@/components/layout/QuanLyHeader";
import ToKhaiCT01PageView from "@/components/features/tamTru/ToKhaiCT01PageView";

export default function ChuTroXuatToKhaiCT01Page() {
  const params = useParams();
  const maCTHDT = Number(params?.maCTHDT || 0);

  return (
    <ProtectedRoute allowedRoles={["ChuTro", "QuanLy"]}>
      {(user) => (
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <QuanLyHeader user={user} />
          <ToKhaiCT01PageView
            maCTHDT={maCTHDT}
            backHref={maCTHDT > 0 ? `/chuTro/tamTru/${maCTHDT}` : "/chuTro/tamTru"}
            backLabel="← Quay lại hồ sơ tạm trú"
          />
        </div>
      )}
    </ProtectedRoute>
  );
}