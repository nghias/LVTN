// client/src/app/phong/[id]/page.tsx
"use client";

import { useParams } from "next/navigation";
import ChiTietPhongClient from "@/components/home/ChiTietPhongClient";

export default function ChiTietPhongCongKhaiPage() {
  const params = useParams<{ id: string }>();
  const maPhong = Number(params?.id);

  return <ChiTietPhongClient maPhong={maPhong} />;
}