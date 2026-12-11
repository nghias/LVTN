// client/src/components/features/tamTru/ToKhaiCT01PageView.tsx
"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  TamTruItem,
  ThanhVienTamTruCT01,
  tamTruService,
} from "@/services/tamTru.service";
import { useAlertModal } from "@/components/common/AlertModalProvider";

interface ToKhaiCT01PageViewProps {
  maCTHDT: number;
  backHref: string;
  backLabel?: string;
}

type LoaiDeNghiCT01 =
  | "DANG_KY_2_NAM"
  | "DANG_KY_THEO_HD"
  | "GIA_HAN"
  | "CAP_NHAT_CHU_HO"
  | "XOA_TAM_TRU";

interface CT01MemberRow {
  hoTen: string;
  ngaySinh: string;
  gioiTinh: string;
  cccd: string;
  ngheNghiep: string;
  quanHeNguoiThayDoi: string;
  quanHeChuHo: string;
}

interface CT01FormData {
  kinhGui: string;
  hoTen: string;
  ngaySinh: string;
  thangSinh: string;
  namSinh: string;
  gioiTinh: string;
  cccd: string;
  sdt: string;
  email: string;
  noiThuongTru: string;
  noiTamTru: string;
  noiOHienTai: string;
  ngheNghiep: string;
  hoTenChuHo: string;
  quanHeVoiChuHo: string;
  cccdChuHo: string;
  noiDungDeNghi: string;
  diaDanhKy: string;
  ngayKy: string;
  thangKy: string;
  namKy: string;
  thanhVienCungThayDoi: CT01MemberRow[];
}

const formatDateVN = (dateStr?: string | null) => {
  if (!dateStr) return "";
  const parts = String(dateStr).slice(0, 10).split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
};

// Tách linh hoạt YYYY-MM-DD hoặc năm 4 chữ số
const parseBirthParts = (raw?: string | number | null) => {
  if (raw === null || raw === undefined) {
    return { ngay: "", thang: "", nam: "", display: "" };
  }
  const str = String(raw).trim();
  if (!str) return { ngay: "", thang: "", nam: "", display: "" };

  const ymd = str.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) {
    return {
      ngay: ymd[3],
      thang: ymd[2],
      nam: ymd[1],
      display: `${ymd[3]}/${ymd[2]}/${ymd[1]}`,
    };
  }
  return { ngay: "", thang: "", nam: str, display: str };
};

const extractWardOrCommune = (diaChi?: string | null) => {
  if (!diaChi)
    return "Công an ..................................................";
  const parts = String(diaChi)
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const ward = parts.find((p) =>
    /^(phường|xã|thị trấn|p\.|x\.|tt\.)/i.test(p)
  );
  if (ward) return `Công an ${ward}`;
  return "Công an ..................................................";
};

const extractCityName = (diaChi?: string | null) => {
  if (!diaChi) return "";
  const parts = String(diaChi)
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return parts[parts.length - 1] || "";
};

const detectDefaultLoaiDeNghi = (item: TamTruItem): LoaiDeNghiCT01 => {
  if (item.CanHuyTamTru || item.TamTru === "CanXoaTamTru") {
    return "XOA_TAM_TRU";
  }
  if (item.CanCapNhatChuHo || item.TamTru === "CanCapNhat") {
    return "CAP_NHAT_CHU_HO";
  }
  if (
    item.CanGiaHanTamTru ||
    item.DaHetHanTamTru ||
    item.TamTru === "HetHan"
  ) {
    return "GIA_HAN";
  }
  return "DANG_KY_THEO_HD";
};

const buildNoiDungDeNghi = (
  loai: LoaiDeNghiCT01,
  item: TamTruItem,
  diaChiTamTru: string
) => {
  const hanHD =
    item.NgayBDHopDong && item.NgayKTHopDong
      ? ` từ ngày ${formatDateVN(item.NgayBDHopDong)} đến ngày ${formatDateVN(
          item.NgayKTHopDong
        )}`
      : "";

  switch (loai) {
    case "DANG_KY_2_NAM":
      return `Đề nghị đăng ký tạm trú tại ${diaChiTamTru} (thời hạn tối đa 02 năm theo quy định của Luật Cư trú).`;
    case "DANG_KY_THEO_HD":
      return `Đề nghị đăng ký tạm trú tại ${diaChiTamTru}${
        hanHD ? ` (theo hợp đồng thuê phòng${hanHD})` : ""
      }.`;
    case "GIA_HAN":
      return `Đề nghị gia hạn tạm trú tại ${diaChiTamTru}${
        item.NgayKTHopDong
          ? ` (theo hợp đồng thuê phòng đến ngày ${formatDateVN(
              item.NgayKTHopDong
            )})`
          : ""
      }.`;
    case "CAP_NHAT_CHU_HO":
      return `Đề nghị điều chỉnh thông tin về cư trú (cập nhật chủ hộ tạm trú) tại ${diaChiTamTru}.`;
    case "XOA_TAM_TRU":
      return `Đề nghị xóa đăng ký tạm trú tại ${diaChiTamTru} do đã chấm dứt hợp đồng thuê phòng / chuyển nơi ở.`;
    default:
      return `Đề nghị đăng ký tạm trú tại ${diaChiTamTru}.`;
  }
};

const render12DigitBoxes = (rawCode: string) => {
  const digits = String(rawCode || "")
    .replace(/\D/g, "")
    .slice(0, 12)
    .split("");

  return (
    <table
      style={{
        display: "inline-table",
        borderCollapse: "collapse",
        verticalAlign: "middle",
        marginLeft: "6px",
      }}
    >
      <tbody>
        <tr>
          {Array.from({ length: 12 }).map((_, idx) => (
            <td
              key={idx}
              style={{
                width: "21px",
                height: "22px",
                border: "1px solid #000000",
                textAlign: "center",
                verticalAlign: "middle",
                fontSize: "12px",
                fontWeight: 700,
                padding: 0,
                lineHeight: "20px",
                color: "#000000",
                backgroundColor: "#ffffff",
              }}
            >
              {digits[idx] || ""}
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
};

// Bản hiển thị chuẩn A4 Mẫu CT01 (TT 56/2021/TT-BCA) — dùng inline CSS thuần để html2pdf.js kết xuất sắc nét
export function ToKhaiCT01A4View({
  data,
  sheetRef,
}: {
  data: CT01FormData;
  sheetRef?: React.RefObject<HTMLDivElement | null>;
}) {
  const paddedRows: CT01MemberRow[] = useMemo(() => {
    const minRows = Math.max(6, data.thanhVienCungThayDoi.length);
    const list = [...data.thanhVienCungThayDoi];
    while (list.length < minRows) {
      list.push({
        hoTen: "",
        ngaySinh: "",
        gioiTinh: "",
        cccd: "",
        ngheNghiep: "",
        quanHeNguoiThayDoi: "",
        quanHeChuHo: "",
      });
    }
    return list;
  }, [data.thanhVienCungThayDoi]);

  const dottedLineStyle: React.CSSProperties = {
    borderBottom: "1px dotted #000000",
    display: "inline-block",
    minHeight: "16px",
    paddingLeft: "4px",
    paddingRight: "4px",
    verticalAlign: "baseline",
  };

  return (
    <div
      ref={sheetRef}
      className="ct01-a4-root"
      style={{
        fontFamily: '"Times New Roman", Times, serif',
        fontSize: "12.5px",
        lineHeight: 1.42,
        color: "#000000",
        backgroundColor: "#ffffff",
        width: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* Phần Quốc hiệu + Mẫu số góc phải */}
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          marginBottom: "8px",
        }}
      >
        <tbody>
          <tr>
            <td style={{ width: "22%", verticalAlign: "top" }} />
            <td
              style={{
                width: "54%",
                textAlign: "center",
                verticalAlign: "top",
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: "12.5px",
                  textTransform: "uppercase",
                  letterSpacing: "0.2px",
                }}
              >
                CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
              </div>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: "13px",
                  marginTop: "1px",
                }}
              >
                Độc lập - Tự do - Hạnh phúc
              </div>
              <div
                style={{
                  width: "145px",
                  borderBottom: "1px solid #000000",
                  margin: "2px auto 0 auto",
                }}
              />
            </td>
            <td
              style={{
                width: "24%",
                textAlign: "center",
                verticalAlign: "top",
                fontSize: "10.5px",
                lineHeight: 1.25,
              }}
            >
              <div>Mẫu CT01 ban hành</div>
              <div>theo TT số 56/2021/TT-BCA</div>
              <div>ngày 15/5/2021</div>
            </td>
          </tr>
        </tbody>
      </table>

      {/* Tiêu đề Tờ khai */}
      <div
        style={{
          textAlign: "center",
          fontWeight: 700,
          fontSize: "14.5px",
          textTransform: "uppercase",
          marginTop: "6px",
          marginBottom: "6px",
        }}
      >
        TỜ KHAI THAY ĐỔI THÔNG TIN CƯ TRÚ
      </div>

      {/* Kính gửi */}
      <div
        style={{
          textAlign: "center",
          marginBottom: "10px",
          paddingLeft: "20px",
          paddingRight: "20px",
        }}
      >
        <span>
          Kính gửi<sup style={{ fontSize: "9px" }}>(1)</sup>:{" "}
        </span>
        <span
          style={{
            ...dottedLineStyle,
            minWidth: "320px",
            textAlign: "left",
            fontWeight: 600,
          }}
        >
          {data.kinhGui}
        </span>
      </div>

      {/* 1. Họ tên */}
      <div
        style={{
          marginBottom: "5px",
          display: "flex",
          alignItems: "baseline",
        }}
      >
        <span style={{ whiteSpace: "nowrap" }}>1. Họ, chữ đệm và tên:</span>
        <span
          style={{
            ...dottedLineStyle,
            flex: 1,
            fontWeight: 700,
            textTransform: "uppercase",
          }}
        >
          {data.hoTen}
        </span>
      </div>

      {/* 2. Ngày tháng năm sinh & 3. Giới tính */}
      <div
        style={{
          marginBottom: "5px",
          display: "flex",
          alignItems: "baseline",
          gap: "12px",
        }}
      >
        <div style={{ flex: 6, display: "flex", alignItems: "baseline" }}>
          <span style={{ whiteSpace: "nowrap" }}>2. Ngày, tháng, năm sinh:</span>
          <span
            style={{
              ...dottedLineStyle,
              width: "40px",
              textAlign: "center",
            }}
          >
            {data.ngaySinh}
          </span>
          <span>/</span>
          <span
            style={{
              ...dottedLineStyle,
              width: "40px",
              textAlign: "center",
            }}
          >
            {data.thangSinh}
          </span>
          <span>/</span>
          <span
            style={{
              ...dottedLineStyle,
              flex: 1,
              textAlign: "center",
            }}
          >
            {data.namSinh}
          </span>
        </div>
        <div style={{ flex: 4, display: "flex", alignItems: "baseline" }}>
          <span style={{ whiteSpace: "nowrap" }}>3. Giới tính:</span>
          <span style={{ ...dottedLineStyle, flex: 1 }}>{data.gioiTinh}</span>
        </div>
      </div>

      {/* 4. Số định danh cá nhân/CMND */}
      <div
        style={{
          marginBottom: "6px",
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <span style={{ whiteSpace: "nowrap" }}>
          4. Số định danh cá nhân/CMND:
        </span>
        {render12DigitBoxes(data.cccd)}
      </div>

      {/* 5. SĐT & 6. Email */}
      <div
        style={{
          marginBottom: "5px",
          display: "flex",
          alignItems: "baseline",
          gap: "12px",
        }}
      >
        <div style={{ flex: 5, display: "flex", alignItems: "baseline" }}>
          <span style={{ whiteSpace: "nowrap" }}>5. Số điện thoại liên hệ:</span>
          <span style={{ ...dottedLineStyle, flex: 1 }}>{data.sdt}</span>
        </div>
        <div style={{ flex: 5, display: "flex", alignItems: "baseline" }}>
          <span style={{ whiteSpace: "nowrap" }}>6. Email:</span>
          <span style={{ ...dottedLineStyle, flex: 1 }}>{data.email}</span>
        </div>
      </div>

      {/* 7. Nơi thường trú */}
      <div
        style={{
          marginBottom: "5px",
          display: "flex",
          alignItems: "baseline",
        }}
      >
        <span style={{ whiteSpace: "nowrap" }}>7. Nơi thường trú:</span>
        <span style={{ ...dottedLineStyle, flex: 1 }}>{data.noiThuongTru}</span>
      </div>

      {/* 8. Nơi tạm trú */}
      <div
        style={{
          marginBottom: "5px",
          display: "flex",
          alignItems: "baseline",
        }}
      >
        <span style={{ whiteSpace: "nowrap" }}>8. Nơi tạm trú:</span>
        <span style={{ ...dottedLineStyle, flex: 1 }}>{data.noiTamTru}</span>
      </div>

      {/* 9. Nơi ở hiện tại */}
      <div
        style={{
          marginBottom: "5px",
          display: "flex",
          alignItems: "baseline",
        }}
      >
        <span style={{ whiteSpace: "nowrap" }}>9. Nơi ở hiện tại:</span>
        <span style={{ ...dottedLineStyle, flex: 1 }}>{data.noiOHienTai}</span>
      </div>

      {/* 10. Nghề nghiệp, nơi làm việc */}
      <div
        style={{
          marginBottom: "5px",
          display: "flex",
          alignItems: "baseline",
        }}
      >
        <span style={{ whiteSpace: "nowrap" }}>
          10. Nghề nghiệp, nơi làm việc:
        </span>
        <span style={{ ...dottedLineStyle, flex: 1 }}>{data.ngheNghiep}</span>
      </div>

      {/* 11. Chủ hộ & 12. Quan hệ với chủ hộ */}
      <div
        style={{
          marginBottom: "5px",
          display: "flex",
          alignItems: "baseline",
          gap: "12px",
        }}
      >
        <div style={{ flex: 6, display: "flex", alignItems: "baseline" }}>
          <span style={{ whiteSpace: "nowrap" }}>
            11. Họ, chữ đệm và tên chủ hộ:
          </span>
          <span
            style={{
              ...dottedLineStyle,
              flex: 1,
              fontWeight: 600,
              textTransform: "uppercase",
            }}
          >
            {data.hoTenChuHo}
          </span>
        </div>
        <div style={{ flex: 4, display: "flex", alignItems: "baseline" }}>
          <span style={{ whiteSpace: "nowrap" }}>12. Quan hệ với chủ hộ:</span>
          <span style={{ ...dottedLineStyle, flex: 1 }}>
            {data.quanHeVoiChuHo}
          </span>
        </div>
      </div>

      {/* 13. Số định danh cá nhân/CMND của chủ hộ */}
      <div
        style={{
          marginBottom: "6px",
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <span style={{ whiteSpace: "nowrap" }}>
          13. Số định danh cá nhân/CMND của chủ hộ:
        </span>
        {render12DigitBoxes(data.cccdChuHo)}
      </div>

      {/* 14. Nội dung đề nghị */}
      <div style={{ marginBottom: "6px", lineHeight: 1.5 }}>
        <span>
          14. Nội dung đề nghị<sup style={{ fontSize: "9px" }}>(2)</sup>:{" "}
        </span>
        <span
          style={{
            borderBottom: "1px dotted #000000",
            paddingBottom: "1px",
          }}
        >
          {data.noiDungDeNghi ||
            "...................................................................................................................."}
        </span>
      </div>

      {/* 15. Bảng những thành viên trong hộ gia đình cùng thay đổi */}
      <div style={{ marginBottom: "4px" }}>
        15. Những thành viên trong hộ gia đình cùng thay đổi:
      </div>

      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: "11px",
          lineHeight: 1.25,
          marginBottom: "10px",
        }}
      >
        <thead>
          <tr>
            {[
              { label: "TT", width: "5%" },
              { label: "Họ, chữ đệm và tên", width: "18%" },
              { label: "Ngày, tháng, năm sinh", width: "11%" },
              { label: "Giới tính", width: "7%" },
              { label: "Số định danh cá nhân/CMND", width: "15%" },
              { label: "Nghề nghiệp, nơi làm việc", width: "18%" },
              { label: "Quan hệ với người có thay đổi", width: "13%" },
              { label: "Quan hệ với chủ hộ", width: "13%" },
            ].map((col, idx) => (
              <th
                key={idx}
                style={{
                  width: col.width,
                  border: "1px solid #000000",
                  padding: "4px 3px",
                  textAlign: "center",
                  fontWeight: 700,
                  verticalAlign: "middle",
                  color: "#000000",
                  backgroundColor: "#ffffff",
                }}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {paddedRows.map((row, idx) => {
            const hasData = Boolean(row.hoTen.trim());
            return (
              <tr key={idx}>
                <td
                  style={{
                    border: "1px solid #000000",
                    padding: "4px 3px",
                    textAlign: "center",
                    height: "20px",
                  }}
                >
                  {hasData ? idx + 1 : ""}
                </td>
                <td
                  style={{
                    border: "1px solid #000000",
                    padding: "4px 4px",
                    fontWeight: hasData ? 600 : 400,
                  }}
                >
                  {row.hoTen}
                </td>
                <td
                  style={{
                    border: "1px solid #000000",
                    padding: "4px 3px",
                    textAlign: "center",
                  }}
                >
                  {row.ngaySinh}
                </td>
                <td
                  style={{
                    border: "1px solid #000000",
                    padding: "4px 3px",
                    textAlign: "center",
                  }}
                >
                  {row.gioiTinh}
                </td>
                <td
                  style={{
                    border: "1px solid #000000",
                    padding: "4px 3px",
                    textAlign: "center",
                  }}
                >
                  {row.cccd}
                </td>
                <td style={{ border: "1px solid #000000", padding: "4px 4px" }}>
                  {row.ngheNghiep}
                </td>
                <td
                  style={{
                    border: "1px solid #000000",
                    padding: "4px 3px",
                    textAlign: "center",
                  }}
                >
                  {row.quanHeNguoiThayDoi}
                </td>
                <td
                  style={{
                    border: "1px solid #000000",
                    padding: "4px 3px",
                    textAlign: "center",
                  }}
                >
                  {row.quanHeChuHo}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Khối chữ ký 4 cột chuẩn Mẫu CT01 */}
      <table
        className="avoid-break"
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: "10.5px",
          lineHeight: 1.3,
          marginTop: "6px",
        }}
      >
        <tbody>
          <tr>
            {[
              {
                dateLine: "....., ngày ..... tháng ..... năm ......",
                title: (
                  <>
                    Ý KIẾN CỦA CHỦ HỘ<sup style={{ fontSize: "8px" }}>(3)</sup>
                  </>
                ),
                note: "(Ghi rõ nội dung và ký, ghi rõ họ tên)",
              },
              {
                dateLine: "....., ngày ..... tháng ..... năm ......",
                title: (
                  <>
                    Ý KIẾN CỦA CHỦ SỞ HỮU HOẶC NGƯỜI ĐẠI DIỆN CHỖ Ở HỢP PHÁP
                    <sup style={{ fontSize: "8px" }}>(3)</sup>
                  </>
                ),
                note: "(Ghi rõ nội dung và ký, ghi rõ họ tên)",
              },
              {
                dateLine: "....., ngày ..... tháng ..... năm ......",
                title: (
                  <>
                    Ý KIẾN CỦA CHA, MẸ HOẶC NGƯỜI GIÁM HỘ
                    <sup style={{ fontSize: "8px" }}>(4)</sup>
                  </>
                ),
                note: "(Ký, ghi rõ họ tên)",
              },
              {
                dateLine: `${data.diaDanhKy || "....."}, ngày ${
                  data.ngayKy || "....."
                } tháng ${data.thangKy || "....."} năm ${
                  data.namKy || "......"
                }`,
                title: <>NGƯỜI KÊ KHAI</>,
                note: "(Ký, ghi rõ họ tên)",
              },
            ].map((sig, idx) => (
              <td
                key={idx}
                style={{
                  width: "25%",
                  verticalAlign: "top",
                  textAlign: "center",
                  padding: "0 4px",
                }}
              >
                <div style={{ fontStyle: "italic", marginBottom: "2px" }}>
                  {sig.dateLine}
                </div>
                <div style={{ fontWeight: 700, textTransform: "uppercase" }}>
                  {sig.title}
                </div>
                <div style={{ fontStyle: "italic", fontSize: "9.5px" }}>
                  {sig.note}
                </div>
                <div style={{ height: "54px" }} />
                {idx === 3 && data.hoTen && (
                  <div style={{ fontWeight: 700, fontSize: "11px" }}>
                    {data.hoTen}
                  </div>
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export default function ToKhaiCT01PageView({
  maCTHDT,
  backHref,
  backLabel = "← Quay lại",
}: ToKhaiCT01PageViewProps) {
  const router = useRouter();
  const { showError, showSuccess } = useAlertModal();
  const exportRef = useRef<HTMLDivElement>(null);

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [includeCoTenants, setIncludeCoTenants] = useState(true);
  const [loaiDeNghi, setLoaiDeNghi] =
    useState<LoaiDeNghiCT01>("DANG_KY_THEO_HD");

  const [resolvedItem, setResolvedItem] = useState<TamTruItem | null>(null);
  const [members, setMembers] = useState<ThanhVienTamTruCT01[]>([]);
  const [form, setForm] = useState<CT01FormData | null>(null);

  const handleBack = useCallback(() => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(backHref);
    }
  }, [router, backHref]);

  // Tải thông tin chi tiết cư trú & thành viên cùng phòng theo maCTHDT
  useEffect(() => {
    if (!Number.isInteger(maCTHDT) || maCTHDT <= 0) {
      showError("Mã hồ sơ cư trú không hợp lệ!");
      router.replace(backHref);
      return;
    }

    let cancelled = false;
    const fetchDetails = async () => {
      setLoading(true);
      try {
        const res = await tamTruService.getLichSuHoSo(maCTHDT);
        if (cancelled) return;
        const item = res.data.thongTinCuTru;
        setResolvedItem(item);
        setMembers(res.data.thanhVienCungPhong || []);
        setLoaiDeNghi(detectDefaultLoaiDeNghi(item));
      } catch (err: unknown) {
        if (!cancelled) {
          showError(
            err instanceof Error
              ? err.message
              : "Không thể tải thông tin để lập Tờ khai CT01."
          );
          router.replace(backHref);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchDetails();
    return () => {
      cancelled = true;
    };
  }, [maCTHDT, backHref, router, showError]);

  // Tự động điền dữ liệu ban đầu vào form Mẫu CT01
  useEffect(() => {
    if (!resolvedItem) return;

    const now = new Date();
    const diaChiTamTru = `Phòng ${resolvedItem.TenPhong}, ${resolvedItem.DiaChiKhu}`;

    const activeMembers = members.filter((m) => !m.NgayDi);
    const currentMember =
      activeMembers.find(
        (m) => Number(m.MaND) === Number(resolvedItem.MaND)
      ) ||
      members.find((m) => Number(m.MaND) === Number(resolvedItem.MaND)) ||
      null;

    const daiDien =
      activeMembers.find((m) => m.VaiTro === "DaiDien") ||
      members.find((m) => m.VaiTro === "DaiDien") ||
      null;

    const laDaiDien = resolvedItem.VaiTro === "DaiDien";
    const hoTenSelf = resolvedItem.HoTen || currentMember?.HoTen || "";
    const cccdSelf = resolvedItem.CCCD || currentMember?.CCCD || "";
    const birthSelf = parseBirthParts(
      resolvedItem.NamSinh || currentMember?.NamSinh
    );

    const hoTenChuHo = laDaiDien ? hoTenSelf : daiDien?.HoTen || "";
    const cccdChuHo = laDaiDien ? cccdSelf : daiDien?.CCCD || "";
    const quanHeVoiChuHo = laDaiDien ? "Chủ hộ" : "Ở nhờ / Ở ghép";

    const coTenants: CT01MemberRow[] =
      laDaiDien && includeCoTenants
        ? activeMembers
            .filter((m) => Number(m.MaND) !== Number(resolvedItem.MaND))
            .map((m) => ({
              hoTen: m.HoTen || "",
              ngaySinh: parseBirthParts(m.NamSinh).display,
              gioiTinh: m.GioiTinh || "",
              cccd: m.CCCD || "",
              ngheNghiep: m.NgheNghiep || "",
              quanHeNguoiThayDoi: "Bạn cùng phòng",
              quanHeChuHo: "Ở ghép",
            }))
        : [];

    const defaultLoai = detectDefaultLoaiDeNghi(resolvedItem);

    setForm({
      kinhGui: extractWardOrCommune(resolvedItem.DiaChiKhu),
      hoTen: hoTenSelf,
      ngaySinh: birthSelf.ngay,
      thangSinh: birthSelf.thang,
      namSinh: birthSelf.nam,
      gioiTinh: resolvedItem.GioiTinh || currentMember?.GioiTinh || "",
      cccd: cccdSelf,
      sdt: resolvedItem.SDT || currentMember?.SDT || "",
      email: resolvedItem.Email || currentMember?.Email || "",
      noiThuongTru:
        resolvedItem.DiaChiThuongTru || currentMember?.DiaChiThuongTru || "",
      noiTamTru: diaChiTamTru,
      noiOHienTai: diaChiTamTru,
      ngheNghiep: resolvedItem.NgheNghiep || currentMember?.NgheNghiep || "",
      hoTenChuHo,
      quanHeVoiChuHo,
      cccdChuHo,
      noiDungDeNghi: buildNoiDungDeNghi(defaultLoai, resolvedItem, diaChiTamTru),
      diaDanhKy: extractCityName(resolvedItem.DiaChiKhu),
      ngayKy: String(now.getDate()).padStart(2, "0"),
      thangKy: String(now.getMonth() + 1).padStart(2, "0"),
      namKy: String(now.getFullYear()),
      thanhVienCungThayDoi: coTenants,
    });
  }, [resolvedItem, members, includeCoTenants]);

  const updateField = <K extends keyof CT01FormData>(
    key: K,
    value: CT01FormData[K]
  ) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleChonLoaiDeNghi = (nextLoai: LoaiDeNghiCT01) => {
    if (!resolvedItem || !form) return;
    setLoaiDeNghi(nextLoai);
    const diaChiTamTru =
      form.noiTamTru ||
      `Phòng ${resolvedItem.TenPhong}, ${resolvedItem.DiaChiKhu}`;
    updateField(
      "noiDungDeNghi",
      buildNoiDungDeNghi(nextLoai, resolvedItem, diaChiTamTru)
    );
  };

  const handleExportPdf = async () => {
    if (!exportRef.current || !resolvedItem || !form) return;
    setExporting(true);
    try {
      const html2pdfModule = (await import("html2pdf.js")).default;
      const safeName = (form.hoTen || "KhachThue")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9]+/g, "_");
      const filename = `ToKhai_CT01_${resolvedItem.TenPhong}_${safeName}.pdf`;

      await html2pdfModule()
        .set({
          margin: [10, 12, 10, 12],
          filename,
          image: { type: "jpeg", quality: 0.98 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            backgroundColor: "#ffffff",
            scrollY: 0,
          },
          jsPDF: {
            unit: "mm",
            format: "a4",
            orientation: "portrait",
            compress: true,
          },
          pagebreak: { mode: ["css", "legacy"], avoid: ["tr", ".avoid-break"] },
        } as never)
        .from(exportRef.current)
        .save();

      showSuccess("Đã xuất file PDF Tờ khai CT01 thành công!", "Thành công", 1.5);
    } catch (err) {
      console.error("Lỗi xuất PDF CT01:", err);
      showError("Không thể xuất file PDF Tờ khai CT01. Vui lòng thử lại.");
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    if (!exportRef.current || !form) return;
    const printWin = window.open("", "_blank", "width=900,height=1000");
    if (!printWin) {
      showError("Trình duyệt đang chặn cửa sổ bật lên (pop-up).");
      return;
    }
    printWin.document.write(`
      <!doctype html>
      <html lang="vi">
        <head>
          <meta charset="utf-8" />
          <title>Tờ khai CT01 - ${form.hoTen}</title>
          <style>
            @page { size: A4 portrait; margin: 10mm 12mm; }
            body { margin: 0; padding: 0; background: #fff; color: #000; }
          </style>
        </head>
        <body>${exportRef.current.outerHTML}</body>
      </html>
    `);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 200);
  };

  return (
    <main className="mx-auto w-full max-w-[1440px] space-y-5 px-4 py-6 sm:px-6 lg:px-8">
      {/* Thanh tiêu đề & thao tác */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
          >
            {backLabel}
          </button>
          <div>
            <h1 className="text-base font-bold text-slate-900 sm:text-lg">
              Xuất Tờ Khai Thay Đổi Thông Tin Cư Trú (Mẫu CT01)
            </h1>
            <p className="text-xs text-slate-500">
              Ban hành kèm Thông tư 56/2021/TT-BCA
              {resolvedItem
                ? ` • Phòng ${resolvedItem.TenPhong} (${resolvedItem.TenKhu}) • ${resolvedItem.HoTen}`
                : ""}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading || !form}
            onClick={handlePrint}
            className="cursor-pointer rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            In trực tiếp
          </button>
          <button
            type="button"
            disabled={loading || exporting || !form}
            onClick={handleExportPdf}
            className="cursor-pointer rounded-full border border-teal-300 bg-[#00FFCC] px-5 py-2 text-xs font-bold text-slate-900 shadow-2xs hover:bg-[#00e6b8] disabled:opacity-60"
          >
            {exporting ? "Đang tạo PDF..." : "Tải PDF Mẫu CT01"}
          </button>
        </div>
      </div>

      {loading || !resolvedItem || !form ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center text-sm font-semibold text-slate-500">
          Đang tải dữ liệu hồ sơ tạm trú & thành viên cùng phòng...
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
          {/* Cột trái: Bổ sung / chỉnh sửa nhanh */}
          <section className="space-y-3.5 rounded-3xl border border-slate-200 bg-white p-5 text-xs shadow-xs xl:sticky xl:top-20 xl:col-span-4">
            <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-3 text-[11px] leading-relaxed text-teal-900">
              Hệ thống đã tự điền thông tin từ hồ sơ cá nhân & hợp đồng. Bạn có
              thể chọn loại đề nghị hoặc điều chỉnh nhanh các mục còn thiếu
              trước khi in hoặc xuất PDF.
            </div>

            <div>
              <label className="mb-1 block font-bold text-slate-700">
                Loại đề nghị (tự điền Mục 14)
              </label>
              <select
                value={loaiDeNghi}
                onChange={(e) =>
                  handleChonLoaiDeNghi(e.target.value as LoaiDeNghiCT01)
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-medium focus:border-teal-500 focus:outline-none"
              >
                <option value="DANG_KY_THEO_HD">
                  Đăng ký tạm trú (Theo thời hạn hợp đồng)
                </option>
                <option value="DANG_KY_2_NAM">
                  Đăng ký tạm trú (Mặc định 02 năm — CT01)
                </option>
                <option value="GIA_HAN">Gia hạn tạm trú</option>
                <option value="CAP_NHAT_CHU_HO">
                  Cập nhật thông tin / Đổi chủ hộ (CT01)
                </option>
                <option value="XOA_TAM_TRU">
                  Xóa đăng ký tạm trú (Chấm dứt trước hạn)
                </option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-bold text-slate-700">
                Kính gửi (Cơ quan Công an)
              </label>
              <input
                type="text"
                value={form.kinhGui}
                onChange={(e) => updateField("kinhGui", e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Ngày sinh
                </label>
                <input
                  type="text"
                  maxLength={2}
                  placeholder="DD"
                  value={form.ngaySinh}
                  onChange={(e) => updateField("ngaySinh", e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 focus:border-teal-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Tháng sinh
                </label>
                <input
                  type="text"
                  maxLength={2}
                  placeholder="MM"
                  value={form.thangSinh}
                  onChange={(e) => updateField("thangSinh", e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 focus:border-teal-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Năm sinh
                </label>
                <input
                  type="text"
                  maxLength={4}
                  placeholder="YYYY"
                  value={form.namSinh}
                  onChange={(e) => updateField("namSinh", e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Email (Mục 6)
                </label>
                <input
                  type="text"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 focus:border-teal-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Nghề nghiệp (Mục 10)
                </label>
                <input
                  type="text"
                  value={form.ngheNghiep}
                  onChange={(e) => updateField("ngheNghiep", e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Họ tên chủ hộ (Mục 11)
                </label>
                <input
                  type="text"
                  value={form.hoTenChuHo}
                  onChange={(e) => updateField("hoTenChuHo", e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 focus:border-teal-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Quan hệ chủ hộ (Mục 12)
                </label>
                <input
                  type="text"
                  value={form.quanHeVoiChuHo}
                  onChange={(e) =>
                    updateField("quanHeVoiChuHo", e.target.value)
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-bold text-slate-700">
                CCCD của chủ hộ (Mục 13)
              </label>
              <input
                type="text"
                maxLength={12}
                value={form.cccdChuHo}
                onChange={(e) => updateField("cccdChuHo", e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 focus:border-teal-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold text-slate-700">
                Nội dung đề nghị (Mục 14)
              </label>
              <textarea
                rows={3}
                value={form.noiDungDeNghi}
                onChange={(e) => updateField("noiDungDeNghi", e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 focus:border-teal-500 focus:outline-none"
              />
            </div>

            {resolvedItem.VaiTro === "DaiDien" && (
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={includeCoTenants}
                  onChange={(e) => setIncludeCoTenants(e.target.checked)}
                  className="h-4 w-4 accent-teal-600"
                />
                Tự điền thành viên ở ghép cùng phòng vào Mục 15
              </label>
            )}
          </section>

          {/* Cột phải: Bản xem trước tờ giấy A4 trọn vẹn */}
          <section className="overflow-x-auto rounded-3xl border border-slate-200 bg-slate-200/80 p-4 sm:p-6 xl:col-span-8">
            <div
              className="mx-auto bg-white shadow-lg"
              style={{
                width: "210mm",
                minHeight: "297mm",
                padding: "12mm 14mm",
                boxSizing: "border-box",
              }}
            >
              <ToKhaiCT01A4View data={form} />
            </div>

            {/* Bản ẩn đúng khổ nội dung để html2pdf.js kết xuất chuẩn 1 trang A4 */}
            <div
              style={{
                position: "fixed",
                top: 0,
                left: "-9999px",
                width: "186mm",
                backgroundColor: "#ffffff",
                color: "#000000",
              }}
            >
              <ToKhaiCT01A4View data={form} sheetRef={exportRef} />
            </div>
          </section>
        </div>
      )}
    </main>
  );
}