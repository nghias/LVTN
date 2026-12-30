# Bản đồ Chức năng & Truy cập nhanh Code (QL Trọ - LVTN)

> **Thư mục gốc dự án:** `D:\VS Code\DoAnTotNghiep`
>
> **Hướng dẫn sử dụng nhanh:**
> - **Mở thẳng file trong VS Code:** Nhấn vào bất kỳ tên file nào có gắn link bên dưới (dùng giao thức `vscode://file/` hoạt động trên cả VS Code Markdown Preview, Obsidian, Notion, trình duyệt...).
> - **Nhảy nhanh đến hàm cần sửa:** Sau khi file mở lên trong VS Code, nhấn `Ctrl + Shift + O` (Go to Symbol) và gõ tên hàm tương ứng ở cột **Hàm xử lý chính**.

---

## Mục lục nhảy nhanh chức năng

| STT | Chức năng | Nhảy nhanh chi tiết |
| :---: | :--- | :--- |
| 1 | Quản lý Phòng trọ | [Xem file & hàm](#1-quản-lý-phòng-trọ) |
| 2 | Quản lý Khu trọ | [Xem file & hàm](#2-quản-lý-khu-trọ) |
| 3 | Quản lý Tiện ích | [Xem file & hàm](#3-quản-lý-tiện-ích) |
| 4 | Quản lý Phí Dịch vụ | [Xem file & hàm](#4-quản-lý-phí-dịch-vụ) |
| 5 | Quản lý Khách thuê & Nhân sự | [Xem file & hàm](#5-quản-lý-khách-thuê--nhân-sự) |
| 6 | Đặt phòng & Đặt cọc (PayOS) | [Xem file & hàm](#6-đặt-phòng--đặt-cọc-payos) |
| 7 | Quản lý Hợp đồng Thuê (V2) & Xuất PDF | [Xem file & hàm](#7-quản-lý-hợp-đồng-thuê-v2--xuất-pdf) |
| 8 | Quản lý Điện Nước (Chỉ số & Đơn giá) | [Xem file & hàm](#8-quản-lý-điện-nước-chỉ-số--đơn-giá) |
| 9 | Hóa đơn & Thanh toán (PayOS / Ngân hàng) | [Xem file & hàm](#9-hóa-đơn--thanh-toán-payos--ngân-hàng) |
| 10 | Thẻ ra vào RFID/NFC & Mở cửa từ xa | [Xem file & hàm](#10-thẻ-ra-vào-rfidnfc--mở-cửa-từ-xa) |
| 11 | Thông báo Thời gian thực (WebSocket) | [Xem file & hàm](#11-thông-báo-thời-gian-thực-websocket) |
| 12 | Thống kê & Tạm trú (CT01 / VNeID) | [Xem file & hàm](#12-thống-kê--tạm-trú-ct01--vneid) |
| 13 | Trang chủ Công khai & AI Chatbot (Gemini) | [Xem file & hàm](#13-trang-chủ-công-khai--ai-chatbot-gemini) |
| 14 | Điện IoT & Ngắt điện tự động (Thiết kế) | [Xem file & hàm](#14-điện-iot--ngắt-điện-tự-động-thiết-kế) |
| 15 | Tiện ích Dùng chung (Email Brevo) | [Xem file & hàm](#15-tiện-ích-dùng-chung-email-brevo) |

---

### 1. Quản lý Phòng trọ

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Page** | [phongTro/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/chuTro/phongTro/page.tsx) | Danh sách, lọc theo khu/trạng thái/từ khóa (`selectedMaKhu`, `statusFilter`, `keyword`), đổi Bảo trì/Trống, xóa phòng | `QuanLyPhongTroPage`, `fetchKhuTroList`, `fetchRooms`, `handleUpdateTrangThai`, `handleToggleMaintenance`, `handleDeletePhong`, `renderStatusBadge` |
| **FE Service** | [phongTro.service.ts](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/services/phongTro.service.ts) | Gọi API CRUD phòng, xử lý ảnh & lỗi xung đột 409 | `PhongTroService` (`getList`, `update`, `updateTrangThai`, `delete`), `SafeDeleteConflictError`, `resolveRoomImageUrl` |
| **BE Controller** | [phongTro.controller.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/controllers/phongTro.controller.js) | Parse JSON, dọn ảnh Cloudinary, chuẩn hóa trạng thái | `safeParseJsonArray`, `cleanupUploadedFiles`, `safeDecryptPhone`, `extractOwnerContact`, `resolveRoomStatusMeta` |
| **BE Model** | [phongTro.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/phongTro.model.js) | Truy vấn lọc, giá điện nước, xóa an toàn có kiểm tra ràng buộc | `parseSoNguoiToiDa`, `getListByFilters`, `getByMaKhuIds`, `getPublicListByFilters`, `getAllPublicRooms`, `getLatestGiaDienNuoc`, `safeDelete`, `delete`, `getAnhByMaPhongList`, `getAnhByMaPhong` |

---

### 2. Quản lý Khu trọ

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Service** | [khuTro.service.ts](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/services/khuTro.service.ts) | Lấy danh sách cơ sở cho bộ lọc & quản trị | `KhuTroService.getList` |
| **BE Controller** | [khuTro.controller.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/controllers/khuTro.controller.js) | `GET /api/khu-tro`, kiểm tra quyền theo cơ sở, ẩn mật khẩu/NFC | `getKhuTroList`, `checkKhuTroPermission`, `sanitizeKhuTro`, `safeDecryptPhone` |
| **BE Model** | [khuTro.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/khuTro.model.js) | Truy vấn bảng `KhuTro` | `getById`, `getAll` |

---

### 3. Quản lý Tiện ích

| Tầng | File (Mở nhanh VS Code) | Endpoint / Thao tác (Thêm - Sửa - Xóa - Lọc) | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **BE Router** | [tienIch.router.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/routers/tienIch.router.js) | `GET /public`, `GET /phong-ap-dung-options`, `GET /` (`?search=&trangThai=`), `GET /:maTI`, `POST /`, `PUT /:maTI`, `PATCH /:maTI/trang-thai`, `DELETE /:maTI` | Điều hướng tới `TienIchController` |
| **BE Controller** | [tienIch.controller.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/controllers/tienIch.controller.js) | Xem, lọc, thêm, sửa, đổi trạng thái, xóa an toàn tiện ích | `getDanhSachTienIch`, `getPhongOptions`, `getChiTietTienIch`, `themTienIch`, `suaTienIch`, `capNhatTrangThaiTienIch`, `xoaTienIch` |
| **BE Model (Tiện ích)** | [tienIch.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/tienIch.model.js) | Tìm kiếm theo tên/mô tả, lọc trạng thái, kiểm tra trùng tên, CRUD & xóa kiểm tra khóa ngoại | `getAll`, `getById`, `getByName`, `create`, `update`, `updateTrangThai`, `hasAnyLinkedData` |
| **BE Model (Chi tiết)** | [chiTietTienIch.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/chiTietTienIch.model.js) | Gán / đồng bộ / xóa tiện ích gắn với phòng | `getAll`, `getByMaTI`, `getByMaPhong`, `getByMaPhongList`, `countByMaTI`, `create`, `replaceByMaPhong`, `deleteByMaPhong`, `deleteByMaTI`, `deleteByMaTIAndMaPhongList` |
| **FE Component** | [PhongSection.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/components/home/PhongSection.tsx) | Hiển thị icon theo tên tiện ích | `renderTienIchIcon` |

---

### 4. Quản lý Phí Dịch vụ

| Tầng | File (Mở nhanh VS Code) | Endpoint / Thao tác (Thêm - Sửa - Xóa - Lọc) | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Service** | [dichVu.service.ts](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/services/dichVu.service.ts) | Gọi API thêm, sửa, đổi trạng thái, xóa dịch vụ | `create`, `update`, `updateTrangThai`, `delete` |
| **BE Router** | [dichVu.router.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/routers/dichVu.router.js) | `GET /public`, `GET /` (`?search=&maKhu=&nhomDichVu=&cachTinh=&trangThai=`), `GET /:maDV`, `POST /`, `PUT /:maDV`, `PATCH /:maDV/trang-thai`, `DELETE /:maDV` | Điều hướng tới `DichVuController`: `getDanhSachDichVu`, `getChiTietDichVu`, `themDichVu`, `suaDichVu`, `capNhatTrangThaiDichVu`, `xoaDichVu` |
| **BE Model** | [phiDichVu.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/phiDichVu.model.js) | Sửa dịch vụ, đổi nhanh trạng thái, kiểm tra ràng buộc & xóa an toàn 409 | `update`, `updateTrangThai`, `hasAnyLinkedData`, `safeDelete`, `delete` |

---

### 5. Quản lý Khách thuê & Nhân sự

| Tầng | File (Mở nhanh VS Code) | Endpoint / Thao tác (Thêm - Sửa - Xóa - Lọc) | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Page (Khách thuê)** | [chuTro/khachThue/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/chuTro/khachThue/page.tsx) | Lọc trạng thái/cơ sở/chưa gán phòng, tìm kiếm (Họ tên, SĐT, CCCD, Email, Nghề nghiệp, Tài khoản, Phòng), đổi trạng thái, xóa & cấp lại mật khẩu | `filteredList`, `handleChangeStatus`, `handleDelete`, `handleConfirmResetPassword` |
| **BE Router** | [khachThue.router.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/routers/khachThue.router.js) | `GET /danh-sach`, `GET /nhan-su` (chỉ `ChuTro`), `GET /:maND`, `POST /`, `PUT /:maND`, `PATCH /:maND/trang-thai`, `PUT /:maND/cap-lai-mat-khau`, `DELETE /:maND` | Điều hướng tới `KhachThueController` |
| **BE Controller** | [khachThue.controller.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/controllers/khachThue.controller.js) | Phân quyền cơ sở & CRUD tài khoản (khóa JWT, cấp lại mật khẩu, xóa kiểm tra 7 bảng) | `getAllowedKhuIds`, `verifyAccountPermission`, `getList`, `getNhanSuList`, `getDetail`, `create`, `update`, `updateTrangThai`, `resetPassword`, `delete` |

---

### 6. Đặt phòng & Đặt cọc (PayOS)

| Tầng | File (Mở nhanh VS Code) | Endpoint / Thao tác (Thêm - Sửa - Xóa - Lọc) | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Page (Quản trị)** | [datPhong/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/chuTro/datPhong/page.tsx) | Danh sách đơn đặt cọc, lọc, xác nhận hoàn cọc | `QuanLyDatPhongPage`, `formatVND`, `formatDateTime` |
| **FE Modal Xóa** | [datPhong/xoa/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/chuTro/datPhong/xoa/page.tsx) | Kiểm tra điều kiện & xác nhận xóa đơn | `DatPhongXoaModal`, `canDeleteBooking` |
| **FE Hóa đơn cọc** | [hoaDon/[maTraCuu]/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/datPhong/hoaDon/%5BmaTraCuu%5D/page.tsx) | Tra cứu hóa đơn đặt cọc công khai | Xem trạng thái cọc & thông tin liên hệ |
| **FE Service & Type** | [datPhong.service.ts](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/services/datPhong.service.ts) • [datPhong.type.ts](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/types/datPhong.type.ts) | Gọi API đặt cọc & định nghĩa kiểu dữ liệu | `datPhongService` |
| **BE Router** | [datPhong.router.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/routers/datPhong.router.js) | **Public:** `GET /phong/:maPhong`, `POST /tao-yeu-cau`, `POST /huy-het-han/:orderCode`, `GET /kiem-tra-payos/:orderCode`, `GET /hoa-don/:maTraCuu`<br>**Quản trị:** `GET /quan-ly`, `PUT /:maDP/hoan-coc`, `PUT /:maDP/lien-ket-hop-dong`, `DELETE /giao-dich/:maGD`, `DELETE /:maDP` | Điều hướng tới `DatPhongController` |
| **BE Controller** | [datPhong.controller.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/controllers/datPhong.controller.js) | Tạo yêu cầu cọc, hủy QR quá hạn, kiểm tra PayOS, hoàn cọc, liên kết HĐ, xóa đơn/giao dịch & thông báo | `layThongTinPhongDatCoc`, `taoYeuCauDatCoc`, `huyDonQuaHanQR`, `kiemTraThanhToanPayOS`, `layHoaDonDatCoc`, `layDanhSachQuanLy`, `xacNhanHoanCoc`, `lienKetHopDong`, `xoaGiaoDichDatCoc`, `xoaDatPhong`, `getAccessibleRoomsAndKhu`, `fetchPayOSPaymentStatus`, `cancelPayOSPaymentLink`, `createAndEmitBookingNotification` |
| **BE Model** | [datPhong.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/datPhong.model.js) | Lấy thông tin phòng giữ cọc, cấu hình PayOS, quản lý danh sách, xóa an toàn 409 | `getPhongWithKhuById`, `getPayOSConfig`, `getManagementList`, `createBookingNotification`, `createInternalNotification`, `deleteSafe`, `decryptBookingContacts`, `normalizePhuongThuc` |

---

### 7. Quản lý Hợp đồng Thuê (V2) & Xuất PDF

| Tầng | File (Mở nhanh VS Code) | Endpoint / Thao tác (Thêm - Sửa - Xóa - Lọc) | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Page (Danh sách)** | [chuTro/hopDong/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/chuTro/hopDong/page.tsx) | Lọc theo khu, phòng, 6 trạng thái V2, loại liên kết, từ khóa & điều hướng tạo/chi tiết/nghiệp vụ | `taiDanhSachHopDong`, `taiDuLieuDanhMuc`, `danhSachKhu`, `danhSachPhongTheoKhu`, `danhSachHopDong`, `demTrangThai`, `xuLyChonKhu`, `xuLyChonPhong`, `xuLyChonLoaiLienKet`, `datLaiBoLoc`, `coBoLocDangBat`, `moFormTaoMoi`, `chuyenTrangNghiepVu`, `chuyenTrangChiTiet`, `lamMoiDuLieu` |
| **FE Page (Thêm)** | [chuTro/hopDong/them/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/chuTro/hopDong/them/page.tsx) | Đọc tham số URL (`maPhong`, `maDP`, `tienCoc`) & khởi tạo form | `setInitialData`, `congThemThang` |
| **FE Component Form** | [HopDongForm.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/components/hopDong/HopDongForm.tsx) | Form thêm/sửa HĐ, lọc phòng trống, tìm khách theo tên/CCCD, quản lý thành viên & dịch vụ, validate | `danhSachPhongKhaDung`, `danhSachKhachLoc`, `xuLyNhapGiaPhong`, `xuLyNhapTienCoc`, `xuLyNhapTienCocChuyenTiep`, `xuLyDoiNgayKy`, `xuLyDoiNgayBD`, `xuLyDoiNgayKT`, `xuLyDoiTrangThai`, `chonNhanhNgayKT`, `themThanhVienVaoForm`, `capNhatThanhVienForm`, `xoaThanhVienKhoiForm`, `batTatDichVu`, `capNhatDichVuField`, `kiemTraHopLe` |
| **FE Xuất PDF A4** | [HopDongPdf.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/components/features/hopDong/HopDongPdf.tsx) • [XuatBanCung.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/components/features/hopDong/XuatBanCung.tsx) | Kết xuất mẫu Hợp đồng / Hóa đơn A4 sang PDF bằng `html2pdf.js` | `HopDongA4View`, `layCauHinhHtml2Pdf`, `taoPdfPreview`, `xuLyTaiFilePdf`, `XuatBanCungModal` |
| **FE Khách thuê** | [ChiTietThongTinHopDong.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/components/features/hopDongNguoiThue/ChiTietThongTinHopDong.tsx) • [YeuCauHuyHopDongModal.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/components/features/hopDongNguoiThue/YeuCauHuyHopDongModal.tsx) | Xem chi tiết HĐ người thuê, tải PDF & gửi yêu cầu thanh lý/rời phòng | `chuanHoaDuLieuSangPdf` |
| **BE Router** | [hopDong.router.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/routers/hopDong.router.js) | **Khách thuê:** `GET /cua-toi`, `GET /cua-toi/:maHDT`, `POST /cua-toi/:maHDT/yeu-cau-huy`<br>**Quản trị:** `GET /danh-sach`, `GET /tim-kiem`, `GET /du-lieu-tao-moi`, `GET /chi-tiet/:maHDT`, `POST /tao-moi`, `PUT /cap-nhat/:maHDT`, `DELETE /xoa/:maHDT`<br>**Vòng đời V2:** `POST /:maHDT/thanh-vien`, `POST /:maHDT/thanh-vien/:maCTHDT/roi-phong`, `POST /:maHDT/thanh-ly`, `POST /:maHDT/gia-han`, `POST /:maHDT/doi-dai-dien`, `POST /:maHDT/chuyen-phong` | Điều hướng tới `HopDongController`: `layDanhSachHopDongCuaToi`, `xemChiTietHopDong`, `yeuCauHuyHopDong`, `layDanhSachHopDong`, `layDuLieuTaoMoi`, `taoHopDong`, `suaHopDong`, `xoaHopDong`, `themThanhVien`, `roiPhongThanhVien`, `thanhLyHopDong`, `giaHanHopDong`, `doiDaiDienHopDong`, `chuyenPhongHopDong` |
| **BE Service** | [hopDong.service.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/services/hopDong.service.js) | 12 hàm vòng đời HĐ + validate nghiệp vụ & đồng bộ phòng/RFID | **Public:** `dongBoTrangThaiHopDong`, `getChiTietHopDongById`, `getDuLieuTaoMoi`, `createHopDong`, `updateHopDong`, `deleteHopDong`, `themThanhVien`, `roiPhongThanhVien`, `thanhLyHopDong`, `giaHanHopDong`, `doiDaiDienHopDong`, `chuyenPhongHopDong`<br>**Nội bộ:** `kiemTraDanhSachKhachThue`, `kiemTraSucChuaPhong`, `kiemTraHopDongCu`, `kiemTraChongLanPhong`, `ghiChiSoHopDong`, `resolveMaGiaLucKy`, `tinhPhanBoCocNoiChuoi`, `dongBoTrangThaiPhong`, `thuHoiTheRfidNeuKhongConO`, `clampNgayKetThuc`, `createBusinessError`, `getHopDongStatusLabel` |
| **BE Model (HĐ)** | [hopDong.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/hopDong.model.js) | Lấy danh mục tạo mới, chống chồng lấn, đóng HĐ, xóa, tự động hết hạn/kích hoạt | `getPhongChoTaoMoi`, `getKhachThueHoatDong`, `getPhiDichVuApDung`, `getHopDongChuaNoiTiep`, `getPhongsByIds`, `getParentMaHDTCu`, `findActiveByPhong`, `findOverlappingByPhong`, `closeWithSettlement`, `deleteById`, `getExpiredActiveContracts`, `getReadyPendingContracts`, `markExpiredByIds`, `activatePendingIfRoomFree`, `getLatestChiSoByPhong`, `upsertChiSoDienNuoc`, `getPhongTrangThai`, `countActiveByPhong`, `countActiveDatCocByPhong`, `updatePhongTrangThai`, `markAllActiveMembersLeft`, `hasActiveMemberInContract`, `hasOtherActiveContractInKhu` |
| **BE Model (Chi tiết)** | [chiTietHopDong.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/chiTietHopDong.model.js) | Lọc thành viên, đánh dấu rời phòng, xóa chi tiết HĐ & hồ sơ tạm trú nháp | `filterUniqueMembers`, `getByMaHDT`, `markMemberLeft`, `deleteByMaHDT` |

---

### 8. Quản lý Điện Nước (Chỉ số & Đơn giá)

| Tầng | File (Mở nhanh VS Code) | Endpoint / Thao tác (Thêm - Sửa - Xóa - Lọc) | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Page (Quản trị)** | [chuTro/dienNuoc/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/chuTro/dienNuoc/page.tsx) | Tự động lọc kỳ tháng mới nhất, lọc theo khu/phòng/tháng/loại chỉ số/từ khóa, xem toàn bộ lịch sử & xóa chỉ số | `fetchDanhSach`, `initLatestMonthData`, `handleSelectKhu`, `handleFilterSubmit`, `handleResetToLatestMonth`, `handleViewAllHistory`, `handleDelete` |
| **BE Router** | [dienNuoc.router.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/routers/dienNuoc.router.js) | **Public:** `GET /gia/public`<br>**Khách thuê:** `GET /nguoi-thue`<br>**Đơn giá:** `GET /gia`, `POST /gia`, `PUT /gia/:maGia`, `DELETE /gia/:maGia`<br>**Chỉ số:** `GET /options`, `GET /`, `GET /chi-so/:maCS`, `POST /chi-so`, `POST /chi-so/hang-loat`, `PUT /chi-so/:maCS`, `DELETE /chi-so/:maCS` | Điều hướng tới `DienNuocController`: `getDanhSachGia`, `getDanhSachChiSoNguoiThue`, `getOptions`, `capNhatGiaDienNuoc`, `suaGiaDienNuoc`, `xoaGiaDienNuoc`, `getDanhSachChiSo`, `getChiTietChiSo`, `themChiSo`, `themNhieuChiSo`, `suaChiSo`, `xoaChiSo` |
| **BE Controller** | [dienNuoc.controller.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/controllers/dienNuoc.controller.js) | Lọc chỉ số theo `maKhu`/`maPhong`/`thangNam`/`loaiChiSo`/`search`, cô lập theo thời gian cư trú khách thuê & thêm chỉ số | `getAccessibleKhusAndRooms`, `getTenantRentalWindows`, `getDanhSachChiSoNguoiThue`, `getDanhSachChiSo`, `getChiTietChiSo`, `themChiSo` |
| **BE Models** | [giaDienNuoc.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/giaDienNuoc.model.js) • [chiSoDienNuoc.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/chiSoDienNuoc.model.js) | Lấy đơn giá hiện hành/theo khu, CRUD chỉ số, cập nhật nhanh từ hóa đơn & xóa an toàn 409 | `getCurrentPrice`, `getApplicablePriceForKhu`, `getAll`, `getByMaPhongList`, `update`, `updateReadings`, `deleteSafe` |

---

### 9. Hóa đơn & Thanh toán (PayOS / Ngân hàng)

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Page (Quản trị)** | [chuTro/hoaDon/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/chuTro/hoaDon/page.tsx) | Danh sách hóa đơn, lọc trạng thái/tháng/mức tiền & thao tác lập/sửa/xóa | `QuanLyHoaDonPage` |
| **FE Thanh toán (Khách)** | [thanhToan/[maHD]/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/nguoiThue/thanhToan/%5BmaHD%5D/page.tsx) | Chi tiết thanh toán hóa đơn & cơ cấu chi phí người thuê | Hiển thị cơ cấu chi phí & hợp đồng thuê hiện tại |
| **BE Controller (Hóa đơn)** | [hoaDon.controller.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/controllers/hoaDon.controller.js) | Chuẩn hóa ngày/tháng VN & chọn mốc giá điện nước đa cơ sở | `toYmd`, `toYm`, `pickApplicablePrice`, `logServerError`, `logServerWarn` |
| **BE Model (Hóa đơn)** | [hoaDon.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/hoaDon.model.js) | CRUD hóa đơn, kiểm tra trùng kỳ theo phòng/HĐ/chỉ số | `getAll`, `getById`, `getByMaHDT`, `getByPhongAndMonth`, `getByMaHDTAndMonth`, `getByMaCS`, `getByRoomIds`, `create` |
| **BE Model (Chi tiết DV)** | [chiTietHoaDonDichVu.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/chiTietHoaDonDichVu.model.js) | Chụp chi tiết dịch vụ vào hóa đơn, thay thế hàng loạt & xóa an toàn | `getAll`, `getByMaHD`, `getByMaHDList`, `countByMaDV`, `create`, `createBulk`, `replaceByMaHD`, `deleteSafe` |
| **BE Model (Thanh toán)** | [thanhToan.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/thanhToan.model.js) • [thongTinThanhToan.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/thongTinThanhToan.model.js) | Xóa giao dịch thanh toán & cấu hình tài khoản ngân hàng + mã hóa AES-256-CBC cho 3 khóa PayOS | **ThanhToanModel:** `deleteSafe`, `delete`<br>**ThongTinThanhToanModel:** `getAll`, `getPrimary`, `getByMaND`, `getById`, `create`, `update`, `upsertByMaND`, `deleteByMaND` |

---

### 10. Thẻ ra vào RFID/NFC & Mở cửa từ xa

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **BE Service** | [theRaVao.service.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/services/theRaVao.service.js) | Phiên ghi thẻ, hàng đợi mở cửa từ xa, cảnh báo an ninh, định dạng OLED & tra cứu cư dân | `createServiceError`, `taoMaBiMat`, `safeDecrypt`, `toAsciiOLED`, `enqueueRemoteDoorOpen`, `dequeueRemoteDoorOpen`, `cleanupExpiredAlerts`, `cleanupExpiredSessions`, `loadReferenceData`, `resolveUserContext`, `filterAlertsForScope` |
| **BE Models & Socket** | [theRaVao.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/theRaVao.model.js) • [lichSuThe.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/lichSuThe.model.js) • [socket.service.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/services/socket.service.js) | Lưu thẻ, tự dọn lịch sử thẻ, đẩy thông báo realtime | `startAutoCleanupScheduler`, `emitThongBaoMoi` |

---

### 11. Thông báo Thời gian thực (WebSocket)

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Page (Chủ trọ)** | [chuTro/thongBao/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/chuTro/thongBao/page.tsx) | Quản lý & phát thông báo realtime, phân loại thông báo đặt cọc | `ThongBaoHeader`, `isDepositNotification`, `getDepositBadgeStyle` |
| **FE Chi tiết & Gửi tin** | [chiTiet/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/chuTro/thongBao/chiTiet/page.tsx) • [guiTin/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/chuTro/thongBao/guiTin/page.tsx) • [xoa/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/chuTro/thongBao/xoa/page.tsx) | Kết nối Socket dùng chung, trả lời phản hồi realtime & modal xóa | `getSharedSocket`, `resolveCurrentMaND`, `formatTimeAgo`, `getBaseTitle`, `getRoleBadge`, `ThongBaoGuiTin`, `ThongBaoXoaModal` |
| **FE Page (Người thuê)** | [nguoiThue/thongBao/page.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/app/nguoiThue/thongBao/page.tsx) | Lọc theo tab, trạng thái (`ChuaDoc`/`DaDoc`), loại thông báo (`maLTB`), từ khóa (`keyword`), xem chi tiết, phản hồi & gửi phản ánh | `NguoiThueThongBaoContent`, `handleSelectItem`, `formatDateTime`, `getBaseTitle`, `getRoleLabel` |
| **FE Components** | [ThongBaoDetailModal.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/components/features/thongBao/ThongBaoDetailModal.tsx) • [ThongBaoList.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/components/features/thongBao/ThongBaoList.tsx) | Singleton Socket, gộp nhóm phản hồi trùng tiêu đề & modal xóa | `ThongBaoDetailModal`, `ThongBaoList`, `isReplyItem` |
| **FE Service** | [thongBao.service.ts](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/services/thongBao.service.ts) | Gọi API lấy danh sách có bộ lọc, gửi phản ánh, trả lời, đánh dấu đã đọc, tạo thông báo | `getMetadata`, `getDanhSach`, `getThongBaoCuaToi`, `guiPhanAnh`, `getChiTiet`, `traLoiThongBao`, `danhDauDaDoc`, `danhDauDaDocTatCa`, `taoThongBao` |

---

### 12. Thống kê & Tạm trú (CT01 / VNeID)

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **BE Controller** | [thongKe.controller.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/controllers/thongKe.controller.js) | Khớp đơn giá điện nước V2-Clean, tạo chuỗi tháng thống kê, giải mã PII | `toYMD`, `safeDecryptField`, `findMatchedGiaDienNuoc`, `buildMonthRange`, `logServerError` |
| **BE Model & Util** | [tamTru.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/tamTru.model.js) • [tamTru.util.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/utils/tamTru.util.js) | Dữ liệu tạm trú, kế thừa khi nối chuỗi HĐ, xử lý khi rời phòng | `getTodayVN`, `isMemberMovedOut`, `keThuaHoSoKhiNoiChuoi`, `xuLySauKhiRoiPhong`, `createHoSo` |

---

### 13. Trang chủ Công khai & AI Chatbot (Gemini)

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Root Client** | [HomePageClient.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/components/home/HomePageClient.tsx) | Tải dữ liệu trang chủ, lọc theo khu/giá/diện tích, mở Modal liên hệ & Chatbot | `HomePageClient`, `fetchHomeRooms`, `soPhongConTrong`, `filteredTinDangList` |
| **FE Danh sách & Bộ lọc** | [PhongSection.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/components/home/PhongSection.tsx) | Bộ lọc đa tiêu chí (từ khóa không dấu, trạng thái, khu, mốc giá cố định, diện tích, tiện ích, sắp xếp), đếm chéo & hiển thị thẻ phòng | `PRICE_FILTER_OPTIONS`, `AREA_FILTER_OPTIONS`, `normalizeSearchText`, `extractRoomTienIch`, `matchPriceFilter`, `matchAreaFilter`, `matchNumericFilter`, `renderTienIchIcon`, `getRoomStatusDisplay`, `isVisiblePublicRoom`, `extractRoomImageList`, `baseScopedRooms`, `khuMatchCounts`, `priceMatchCounts`, `areaMatchCounts`, `displayRooms`, `toggleTienIch`, `handleResetAll`, `activeFilterChips` |
| **FE Modal Liên hệ** | [ContactRoomModal.tsx](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/components/home/ContactRoomModal.tsx) | Hiển thị giá thuê, thông tin quản lý/chủ trọ, nút Zalo & copy SĐT | `ContactRoomModal` |
| **FE Helper & Service** | [home.data.ts](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/components/home/home.data.ts) • [home.service.ts](vscode://file/D:/VS%20Code/DoAnTotNghiep/client/src/services/home.service.ts) | URL API public, định dạng tiền/ngày, trích xuất liên hệ & gọi API tổng hợp | `PUBLIC_PHONG_URL`, `formatVND`, `formatDateVN`, `extractManagerContact`, `extractOwnerContact`, `HomeService.getHomeData` |
| **BE AI Service** | [aiChat.service.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/services/aiChat.service.js) | RAG tư vấn phòng trống với Google Gemini, tự dò model dự phòng & gợi ý câu hỏi | `getCandidateModels`, `discoverAvailableModelsFromApi`, `buildDynamicFollowUps`, `AiChatService.buildFallbackResponse` |
| **BE AI Model** | [aiChat.model.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/app/models/aiChat.model.js) | Truy vấn dữ liệu thời gian thực (phòng trống, khóa cọc, ảnh, giá, tiện ích) & giải mã SĐT | `safeDecryptText`, `safeDecryptPhone`, `AiChatModel.getRagContextData` |

---

### 14. Điện IoT & Ngắt điện tự động (Thiết kế)

| Tầng | File (Mở nhanh VS Code) | Endpoint / Luồng nghiệp vụ | Hàm / Cơ chế sử dụng |
| :--- | :--- | :--- | :--- |
| **BE Router** | [dienIot.router.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/routers/dienIot.router.js) | `POST /api/dien-iot/iot/dong-bo` (ESP32), `GET /api/dien-iot/trang-thai?maKhu=...`, `POST /api/dien-iot/phong/:maPhong/dieu-khien`, `POST /api/dien-iot/phong/:maPhong/chan-doan` | `verifyDeviceKey`, `verifyToken`, `authorizeRoles("ChuTro", "QuanLy")`, `ThongBaoModel.createThongBao`, `emitThongBaoMoi` |
| **BE Cron Job** | [ngatDienCongNo.cron.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/jobs/ngatDienCongNo.cron.js) | Nhắc nợ (ngày 06–09), ngắt điện quá hạn (sau ngày 10, khung 09:00–16:00), tự đóng điện lại khi thanh toán xong | `node-cron` |

---

### 15. Tiện ích Dùng chung (Email Brevo)

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **BE Util** | [mail.util.js](vscode://file/D:/VS%20Code/DoAnTotNghiep/server/src/utils/mail.util.js) | Gửi email qua Brevo API với template hỗ trợ Light/Dark Mode | `escapeHtml`, `formatVND`, `formatDateTimeVN`, `wrapEmailDocument` |