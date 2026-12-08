'use client';

import { useEffect, useState, useMemo, FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import FormPageLayout from '@/components/common/FormPageLayout';
import { FormField, FormActions } from '@/components/common/FormPrimitives';
import {
  TienIchSelector,
  RoomImageManager,
} from '@/components/phongTro/PhongTroFormShared';
import CurrencyInput from '@/components/common/CurrencyInput';
import { useAlertModal } from '@/components/common/AlertModalProvider';
import { cleanDecimalString } from '@/utils/format.util';
import { KhuTroService } from '@/services/khuTro.service';
import { PhongTroService } from '@/services/phongTro.service';
import {
  AnhPhongItem,
  KhuTroItem,
  RoomStatus,
  TienIchOptionItem,
} from '@/types/phongTro.type';
import {
  Validators,
  useFormValidation,
  inputErrorClass,
} from '@/utils/formValidation';

export default function SuaPhongTroPage() {
  const params = useParams();
  const router = useRouter();
  const maPhong = Number(params.maPhong);
  const { showSuccess, showError } = useAlertModal();

  const [khuTroList, setKhuTroList] = useState<KhuTroItem[]>([]);
  const [tienIchList, setTienIchList] = useState<TienIchOptionItem[]>([]);

  const [maKhu, setMaKhu] = useState<number>(0);
  const [tenPhong, setTenPhong] = useState('');
  const [dienTich, setDienTich] = useState('');
  const [gia, setGia] = useState('');
  const [soNguoiToiDa, setSoNguoiToiDa] = useState('2');
  const [trangThai, setTrangThai] = useState<RoomStatus>('Trong');
  const [initialTrangThai, setInitialTrangThai] = useState<RoomStatus>('Trong');
  const [selectedTienIch, setSelectedTienIch] = useState<number[]>([]);

  const [existingImages, setExistingImages] = useState<AnhPhongItem[]>([]);
  const [deletedMaAnhs, setDeletedMaAnhs] = useState<number[]>([]);
  const [mainMaAnh, setMainMaAnh] = useState<number | null>(null);

  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [newPreviews, setNewPreviews] = useState<string[]>([]);
  const [newMainIndex, setNewMainIndex] = useState<number | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const isLockedDepositStatus = initialTrangThai === 'DaDatCoc';
  const isLockedRentedStatus = initialTrangThai === 'DangThue';
  const isSystemManagedStatus = isLockedDepositStatus || isLockedRentedStatus;

  const rules = useMemo(
    () => ({
      maKhu: [Validators.positiveNumber('Khu trọ (Cơ sở)', 1)],
      tenPhong: [
        Validators.required('tên phòng / số phòng'),
        Validators.minLength('Tên phòng', 2),
        Validators.maxLength('Tên phòng', 50),
      ],
      dienTich: [
        Validators.required('diện tích phòng'),
        Validators.positiveNumber('Diện tích phòng', 5),
        (val: unknown) =>
          Number(val) > 200
            ? 'Diện tích phòng không được vượt quá 200 m².'
            : null,
      ],
      gia: [
        Validators.required('giá thuê phòng'),
        Validators.positiveNumber('Giá thuê phòng', 500000),
      ],
      soNguoiToiDa: [
        Validators.required('số người tối đa'),
        (val: unknown) => {
          const n = Number(val);
          if (!Number.isInteger(n) || n < 1 || n > 20) {
            return 'Số người tối đa phải là số nguyên từ 1 đến 20.';
          }
          return null;
        },
      ],
    }),
    []
  );

  const { errors, validateField, validateAll } = useFormValidation(rules);

  useEffect(() => {
    const loadRoomData = async () => {
      try {
        const [khuRes, tiRes, roomRes] = await Promise.all([
          KhuTroService.getList({ status: 'active' }),
          PhongTroService.getAllTienIch(),
          PhongTroService.getById(maPhong),
        ]);

        setKhuTroList(khuRes.data || []);
        setTienIchList(tiRes.data || []);

        const room = roomRes.data;
        if (room) {
          if (room.DeletedAt) {
            showError(
              'Phòng này đang nằm trong mục Lưu trữ. Vui lòng khôi phục trước khi chỉnh sửa!',
              'Không thể chỉnh sửa',
              2.5
            );
            router.replace('/chuTro/phongTro');
            return;
          }

          setMaKhu(room.MaKhu);
          setTenPhong(room.TenPhong || '');
          setDienTich(cleanDecimalString(room.DienTich));
          setGia(cleanDecimalString(room.Gia));
          setSoNguoiToiDa(String(room.SoNguoiToiDa || 2));
          setTrangThai(room.TrangThai);
          setInitialTrangThai(room.TrangThai);
          setSelectedTienIch((room.TienIch || []).map((t) => t.MaTI));

          const imgs = room.DanhSachAnh || [];
          setExistingImages(imgs);
          const currentMain = imgs.find((i) => Number(i.AnhChinh) === 1);
          setMainMaAnh(currentMain ? currentMain.MaAnh : imgs[0]?.MaAnh ?? null);
        }
      } catch (err: unknown) {
        if (err instanceof Error) showError(err.message);
        router.replace('/chuTro/phongTro');
      } finally {
        setLoading(false);
      }
    };
    if (maPhong) loadRoomData();
  }, [maPhong, router, showError]);

  const handleRemoveExistingImage = (maAnh: number) => {
    const remaining = existingImages.filter((img) => img.MaAnh !== maAnh);
    setExistingImages(remaining);
    setDeletedMaAnhs((prev) => [...prev, maAnh]);

    if (mainMaAnh === maAnh) {
      if (remaining.length > 0) setMainMaAnh(remaining[0].MaAnh);
      else if (newFiles.length > 0) {
        setMainMaAnh(null);
        setNewMainIndex(0);
      } else setMainMaAnh(null);
    }
  };

  const handleAddNewFiles = (filesArr: File[]) => {
    const updated = [...newFiles, ...filesArr];
    if (updated.length > 8) {
      setImageError('Chỉ được tải thêm tối đa 8 ảnh mới trong một lần cập nhật.');
      return;
    }
    setImageError(null);
    setNewFiles(updated);
    setNewPreviews((prev) => [
      ...prev,
      ...filesArr.map((f) => URL.createObjectURL(f)),
    ]);
    if (existingImages.length === 0 && newMainIndex === null) setNewMainIndex(0);
  };

  const handleRemoveNewFile = (idx: number) => {
    const targetUrl = newPreviews[idx];
    if (targetUrl) URL.revokeObjectURL(targetUrl);

    const updated = newFiles.filter((_, i) => i !== idx);
    setNewFiles(updated);
    setNewPreviews((prev) => prev.filter((_, i) => i !== idx));
    if (updated.length <= 8) setImageError(null);
    if (newMainIndex === idx) {
      setNewMainIndex(null);
      if (existingImages.length > 0) setMainMaAnh(existingImages[0].MaAnh);
    } else if (newMainIndex !== null && newMainIndex > idx) {
      setNewMainIndex(newMainIndex - 1);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (
      !validateAll({ maKhu, tenPhong, dienTich, gia, soNguoiToiDa }) ||
      imageError
    ) {
      return;
    }

    try {
      setSubmitting(true);
      const formData = new FormData();
      formData.append('MaKhu', String(maKhu));
      formData.append('TenPhong', tenPhong.trim());
      formData.append('DienTich', String(dienTich));
      formData.append('Gia', String(gia));
      formData.append('SoNguoiToiDa', String(Math.floor(Number(soNguoiToiDa))));
      formData.append(
        'TrangThai',
        isSystemManagedStatus ? initialTrangThai : trangThai
      );
      formData.append('TienIchIds', JSON.stringify(selectedTienIch));
      formData.append('DeletedMaAnhs', JSON.stringify(deletedMaAnhs));

      if (mainMaAnh) formData.append('MainMaAnh', String(mainMaAnh));
      else if (newMainIndex !== null) {
        formData.append('NewMainIndex', String(newMainIndex));
      }

      newFiles.forEach((file) => formData.append('anhPhong', file));

      await PhongTroService.update(maPhong, formData);
      router.refresh();
      showSuccess(
        'Cập nhật thông tin phòng thành công!',
        'Thành công',
        1.5,
        () => {
          router.push('/chuTro/phongTro');
        }
      );
    } catch (err: unknown) {
      if (err instanceof Error) showError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <FormPageLayout
      backHref="/chuTro/phongTro"
      backLabel="Quay lại danh sách Phòng trọ"
      title={`Chỉnh Sửa Phòng Trọ ${tenPhong}`}
      maxWidth="max-w-3xl"
      loading={loading}
      loadingText="Đang tải dữ liệu phòng trọ..."
    >
      {() => (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-8 shadow-sm space-y-6"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              label="Thuộc Khu trọ (Cơ sở)"
              required
              error={errors.maKhu}
            >
              <select
                value={maKhu}
                disabled={isSystemManagedStatus}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setMaKhu(val);
                  validateField('maKhu', val);
                }}
                className={`w-full px-4 py-3 border rounded-xl text-sm focus:outline-none transition ${
                  isSystemManagedStatus
                    ? 'border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed'
                    : `bg-white ${inputErrorClass(errors.maKhu)}`
                }`}
              >
                {khuTroList.map((khu) => (
                  <option key={khu.MaKhu} value={khu.MaKhu}>
                    {khu.TenKhu}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Tên phòng" required error={errors.tenPhong}>
              <input
                type="text"
                value={tenPhong}
                onChange={(e) => {
                  setTenPhong(e.target.value);
                  if (errors.tenPhong) validateField('tenPhong', e.target.value);
                }}
                onBlur={() => validateField('tenPhong', tenPhong)}
                placeholder="VD: P.101, P.205..."
                className={`w-full px-4 py-3 border rounded-xl text-sm focus:outline-none transition ${inputErrorClass(
                  errors.tenPhong
                )}`}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <FormField label="Diện tích (m²)" required error={errors.dienTich}>
              <CurrencyInput
                value={dienTich}
                onChange={(val) => {
                  setDienTich(val);
                  validateField('dienTich', val);
                }}
                placeholder="VD: 20"
                suffix="m²"
                className={errors.dienTich ? 'border-red-500 bg-red-50/30' : ''}
              />
            </FormField>

            <FormField label="Giá thuê (VNĐ/tháng)" required error={errors.gia}>
              <CurrencyInput
                value={gia}
                onChange={(val) => {
                  setGia(val);
                  validateField('gia', val);
                }}
                placeholder="VD: 2.200.000"
                suffix="VNĐ"
                className={errors.gia ? 'border-red-500 bg-red-50/30' : ''}
              />
            </FormField>

            <FormField
              label="Số người tối đa"
              required
              error={errors.soNguoiToiDa}
            >
              <input
                type="number"
                min={1}
                max={20}
                step={1}
                value={soNguoiToiDa}
                onChange={(e) => {
                  setSoNguoiToiDa(e.target.value);
                  if (errors.soNguoiToiDa) {
                    validateField('soNguoiToiDa', e.target.value);
                  }
                }}
                onBlur={() => validateField('soNguoiToiDa', soNguoiToiDa)}
                placeholder="VD: 2"
                className={`w-full px-4 py-3 border rounded-xl text-sm focus:outline-none transition ${inputErrorClass(
                  errors.soNguoiToiDa
                )}`}
              />
            </FormField>

            <FormField label="Trạng thái phòng">
              <select
                value={trangThai}
                disabled={isSystemManagedStatus}
                onChange={(e) => setTrangThai(e.target.value as RoomStatus)}
                className={`w-full px-4 py-3 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#00FFCC] ${
                  isLockedDepositStatus
                    ? 'border-orange-300 bg-orange-50 text-orange-800 font-bold cursor-not-allowed'
                    : isLockedRentedStatus
                      ? 'border-blue-300 bg-blue-50 text-blue-800 font-bold cursor-not-allowed'
                      : 'border-slate-300 bg-white'
                }`}
              >
                {isLockedDepositStatus && (
                  <option value="DaDatCoc">Đang được cọc</option>
                )}
                {isLockedRentedStatus && (
                  <option value="DangThue">Đang thuê</option>
                )}
                {!isSystemManagedStatus && (
                  <>
                    <option value="Trong">Đang trống</option>
                    <option value="BaoTri">Đang bảo trì</option>
                  </>
                )}
              </select>
            </FormField>
          </div>

          {isLockedDepositStatus && (
            <div className="rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3 text-xs text-orange-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                Phòng đang có đơn đặt cọc giữ chỗ nên tạm khóa đổi cơ sở và trạng thái thủ công. Bạn vẫn có thể chỉnh sửa giá, diện tích, số người tối đa, tiện ích và hình ảnh bình thường.
              </span>
              <Link
                href="/chuTro/datPhong"
                className="font-bold text-orange-700 underline shrink-0"
              >
                Xử lý tại Quản lý đặt cọc →
              </Link>
            </div>
          )}

          {isLockedRentedStatus && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                Phòng đang có hợp đồng hiệu lực nên tạm khóa đổi cơ sở và trạng thái thủ công. Giá thuê mới chỉ áp dụng cho hợp đồng ký mới (các hợp đồng cũ vẫn bảo lưu giá thỏa thuận).
              </span>
              <Link
                href="/chuTro/hopDong"
                className="font-bold text-blue-700 underline shrink-0"
              >
                Quản lý hợp đồng →
              </Link>
            </div>
          )}

          <TienIchSelector
            tienIchList={tienIchList}
            selectedIds={selectedTienIch}
            onToggle={(maTI) =>
              setSelectedTienIch((prev) =>
                prev.includes(maTI)
                  ? prev.filter((id) => id !== maTI)
                  : [...prev, maTI]
              )
            }
          />

          <RoomImageManager
            existingImages={existingImages}
            mainMaAnh={mainMaAnh}
            onSelectMainExisting={(maAnh) => {
              setMainMaAnh(maAnh);
              setNewMainIndex(null);
            }}
            onRemoveExisting={handleRemoveExistingImage}
            newPreviews={newPreviews}
            newMainIndex={newMainIndex}
            onSelectMainNew={(idx) => {
              setMainMaAnh(null);
              setNewMainIndex(idx);
            }}
            onRemoveNew={handleRemoveNewFile}
            onAddFiles={handleAddNewFiles}
            error={imageError}
          />

          <FormActions
            cancelHref="/chuTro/phongTro"
            submitLabel="Lưu Thay Đổi"
            submittingLabel="Đang cập nhật..."
            submitting={submitting}
          />
        </form>
      )}
    </FormPageLayout>
  );
}