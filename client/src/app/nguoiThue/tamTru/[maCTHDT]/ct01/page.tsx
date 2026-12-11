// client/src/app/nguoiThue/tamTru/[maCTHDT]/ct01/page.tsx
"use client";

import React from "react";
import { useParams } from "next/navigation";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import NguoiThueHeader from "@/components/layout/NguoiThueHeader";
import ToKhaiCT01PageView from "@/components/features/tamTru/ToKhaiCT01PageView";

export default function NguoiThueXuatToKhaiCT01Page() {
  const params = useParams();
  const maCTHDT = Number(params?.maCTHDT || 0);

  return (
    <ProtectedRoute allowedRoles={["KhachThue"]}>
      {(user) => (
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <NguoiThueHeader user={user} />
          <ToKhaiCT01PageView
            maCTHDT={maCTHDT}
            backHref="/nguoiThue/tamTru"
            backLabel="← Quay lại Tạm trú của tôi"
          />
        </div>
      )}
    </ProtectedRoute>
  );
}