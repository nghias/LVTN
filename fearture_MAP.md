# Bản đồ Chức năng & Truy cập nhanh Code (QL Trọ - LVTN)

> **Thư mục gốc dự án:** `C:\Users\nhat nguyen\Desktop\LVTN`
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
| 4 | Quản lý Khách thuê & Nhân sự | [Xem file & hàm](#4-quản-lý-khách-thuê--nhân-sự) |
| 5 | Đặt phòng & Đặt cọc (PayOS) | [Xem file & hàm](#5-đặt-phòng--đặt-cọc-payos) |
| 6 | Quản lý Hợp đồng Thuê (V2) & Xuất PDF | [Xem file & hàm](#6-quản-lý-hợp-đồng-thuê-v2--xuất-pdf) |
| 7 | Quản lý Điện Nước (Chỉ số & Đơn giá) | [Xem file & hàm](#7-quản-lý-điện-nước-chỉ-số--đơn-giá) |
| 8 | Hóa đơn & Thanh toán | [Xem file & hàm](#8-hóa-đơn--thanh-toán) |
| 9 | Thẻ ra vào RFID/NFC & Mở cửa từ xa | [Xem file & hàm](#9-thẻ-ra-vào-rfidnfc--mở-cửa-từ-xa) |
| 10 | Thông báo Thời gian thực (WebSocket) | [Xem file & hàm](#10-thông-báo-thời-gian-thực-websocket) |
| 11 | Thống kê & Tạm trú (CT01 / VNeID) | [Xem file & hàm](#11-thống-kê--tạm-trú-ct01--vneid) |
| 12 | Trang chủ Công khai & AI Chatbot (Gemini) | [Xem file & hàm](#12-trang-chủ-công-khai--ai-chatbot-gemini) |
| 13 | Điện IoT & Ngắt điện tự động (Thiết kế) | [Xem file & hàm](#13-điện-iot--ngắt-điện-tự-động-thiết-kế) |
| 14 | Tiện ích Dùng chung (Email Brevo) | [Xem file & hàm](#14-tiện-ích-dùng-chung-email-brevo) |

---

### 1. Quản lý Phòng trọ

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Page** | [phongTro/page.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/app/chuTro/phongTro/page.tsx) | Danh sách, đổi Bảo trì/Trống, xóa phòng | `QuanLyPhongTroPage`, `fetchKhuTroList`, `fetchRooms`, `handleUpdateTrangThai`, `handleToggleMaintenance`, `handleDeletePhong`, `renderStatusBadge` |
| **FE Service** | [phongTro.service.ts](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/services/phongTro.service.ts) | Gọi API CRUD phòng, xử lý ảnh & lỗi xung đột 409 | `PhongTroService` (`getList`, `updateTrangThai`, `delete`), `SafeDeleteConflictError`, `resolveRoomImageUrl` |
| **BE Controller** | [phongTro.controller.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/controllers/phongTro.controller.js) | Parse JSON, dọn ảnh Cloudinary, chuẩn hóa trạng thái | `safeParseJsonArray`, `cleanupUploadedFiles`, `safeDecryptPhone`, `extractOwnerContact`, `resolveRoomStatusMeta` |
| **BE Model** | [phongTro.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/phongTro.model.js) | Truy vấn lọc, giá điện nước, xóa an toàn có kiểm tra ràng buộc | `parseSoNguoiToiDa`, `getListByFilters`, `getByMaKhuIds`, `getPublicListByFilters`, `getAllPublicRooms`, `getLatestGiaDienNuoc`, `safeDelete`, `delete`, `getAnhByMaPhongList`, `getAnhByMaPhong` |

---

### 2. Quản lý Khu trọ

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Service** | [khuTro.service.ts](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/services/khuTro.service.ts) | Lấy danh sách cơ sở cho bộ lọc & quản trị | `KhuTroService.getList` |
| **BE Controller** | [khuTro.controller.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/controllers/khuTro.controller.js) | `GET /api/khu-tro`, kiểm tra quyền theo cơ sở, ẩn mật khẩu/NFC | `getKhuTroList`, `checkKhuTroPermission`, `sanitizeKhuTro`, `safeDecryptPhone` |
| **BE Model** | [khuTro.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/khuTro.model.js) | Truy vấn bảng `KhuTro` | `getById`, `getAll` |

---

### 3. Quản lý Tiện ích

| Tầng | File (Mở nhanh VS Code) | Endpoint / Thao tác (Thêm - Sửa - Xóa) | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **BE Router** | [tienIch.router.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/routers/tienIch.router.js) | `GET /public`, `GET /phong-ap-dung-options`, `GET /`, `GET /:maTI`, `POST /`, `PUT /:maTI`, `PATCH /:maTI/trang-thai`, `DELETE /:maTI` | Điều hướng tới `TienIchController` |
| **BE Controller** | [tienIch.controller.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/controllers/tienIch.controller.js) | Xem, thêm, sửa, đổi trạng thái, xóa an toàn tiện ích | `getDanhSachTienIch`, `getPhongOptions`, `getChiTietTienIch`, `themTienIch`, `suaTienIch`, `capNhatTrangThaiTienIch`, `xoaTienIch` |
| **BE Model** | [chiTietTienIch.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/chiTietTienIch.model.js) | Gán / đồng bộ / xóa tiện ích gắn với phòng | `getAll`, `getByMaTI`, `getByMaPhong`, `getByMaPhongList`, `countByMaTI`, `create`, `replaceByMaPhong`, `deleteByMaPhong`, `deleteByMaTI`, `deleteByMaTIAndMaPhongList` |
| **FE Component** | [PhongSection.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/components/home/PhongSection.tsx) | Hiển thị icon theo tên tiện ích | `renderTienIchIcon` |

---

### 4. Quản lý Khách thuê & Nhân sự

| Tầng | File (Mở nhanh VS Code) | Endpoint / Thao tác (Thêm - Sửa - Xóa) | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **BE Router** | [khachThue.router.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/routers/khachThue.router.js) | `GET /danh-sach`, `GET /nhan-su` (chỉ `ChuTro`), `GET /:maND`, `POST /`, `PUT /:maND`, `PATCH /:maND/trang-thai`, `PUT /:maND/cap-lai-mat-khau`, `DELETE /:maND` | Điều hướng tới `KhachThueController` |
| **BE Controller** | [khachThue.controller.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/controllers/khachThue.controller.js) | Phân quyền cơ sở & CRUD tài khoản (khóa JWT, cấp lại mật khẩu, xóa kiểm tra 7 bảng) | `getAllowedKhuIds`, `verifyAccountPermission`, `getList`, `getNhanSuList`, `getDetail`, `create`, `update`, `updateTrangThai`, `resetPassword`, `delete` |

---

### 5. Đặt phòng & Đặt cọc (PayOS)

| Tầng | File (Mở nhanh VS Code) | Endpoint / Thao tác (Thêm - Sửa - Xóa) | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Page (Quản trị)** | [datPhong/page.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/app/chuTro/datPhong/page.tsx) | Danh sách đơn đặt cọc, lọc, xác nhận hoàn cọc | `QuanLyDatPhongPage`, `formatVND`, `formatDateTime` |
| **FE Modal Xóa** | [datPhong/xoa/page.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/app/chuTro/datPhong/xoa/page.tsx) | Kiểm tra điều kiện & xác nhận xóa đơn | `DatPhongXoaModal`, `canDeleteBooking` |
| **FE Hóa đơn cọc** | [hoaDon/[maTraCuu]/page.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/app/datPhong/hoaDon/%5BmaTraCuu%5D/page.tsx) | Tra cứu hóa đơn đặt cọc công khai | Xem trạng thái cọc & thông tin liên hệ |
| **FE Service & Type** | [datPhong.service.ts](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/services/datPhong.service.ts) • [datPhong.type.ts](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/types/datPhong.type.ts) | Gọi API đặt cọc & định nghĩa kiểu dữ liệu | `datPhongService` |
| **BE Controller** | [datPhong.controller.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/controllers/datPhong.controller.js) | `GET /api/dat-phong/phong/:maPhong`, `DELETE /api/dat-phong/:maDP`, liên kết HĐ, PayOS & thông báo | `layThongTinPhongDatCoc`, `lienKetHopDong`, `xoaDatPhong`, `getAccessibleRoomsAndKhu`, `fetchPayOSPaymentStatus`, `cancelPayOSPaymentLink`, `createAndEmitBookingNotification` |
| **BE Model** | [datPhong.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/datPhong.model.js) | Lấy thông tin phòng giữ cọc, cấu hình PayOS, quản lý danh sách, xóa an toàn 409 | `getPhongWithKhuById`, `getPayOSConfig`, `getManagementList`, `createBookingNotification`, `createInternalNotification`, `deleteSafe`, `decryptBookingContacts`, `normalizePhuongThuc` |

---

### 6. Quản lý Hợp đồng Thuê (V2) & Xuất PDF

| Tầng | File (Mở nhanh VS Code) | Endpoint / Thao tác (Thêm - Sửa - Xóa) | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **BE Router** | [hopDong.router.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/routers/hopDong.router.js) | **Khách thuê:** `GET /cua-toi`, `GET /cua-toi/:maHDT`, `POST /cua-toi/:maHDT/yeu-cau-huy`<br>**Quản trị:** `GET /danh-sach`, `GET /tim-kiem`, `GET /du-lieu-tao-moi`, `GET /chi-tiet/:maHDT`, `POST /tao-moi`, `PUT /cap-nhat/:maHDT`, `DELETE /xoa/:maHDT`<br>**Vòng đời V2:** `POST /:maHDT/thanh-vien`, `POST /:maHDT/thanh-vien/:maCTHDT/roi-phong`, `POST /:maHDT/thanh-ly`, `POST /:maHDT/gia-han`, `POST /:maHDT/doi-dai-dien`, `POST /:maHDT/chuyen-phong` | Điều hướng tới `HopDongController`: `layDanhSachHopDongCuaToi`, `xemChiTietHopDong`, `yeuCauHuyHopDong`, `layDanhSachHopDong`, `layDuLieuTaoMoi`, `taoHopDong`, `suaHopDong`, `xoaHopDong`, `themThanhVien`, `roiPhongThanhVien`, `thanhLyHopDong`, `giaHanHopDong`, `doiDaiDienHopDong`, `chuyenPhongHopDong` |
| **BE Service** | [hopDong.service.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/services/hopDong.service.js) | Phân bổ cọc nối chuỗi, gia hạn, đổi đại diện, chuyển phòng, đồng bộ phòng & thu hồi thẻ RFID | `createBusinessError`, `getHopDongStatusLabel`, `clampNgayKetThuc`, `tinhPhanBoCocNoiChuoi`, `dongBoTrangThaiPhong`, `thuHoiTheRfidNeuKhongConO`, `chuyenPhongHopDong` |
| **BE Model (HĐ)** | [hopDong.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/hopDong.model.js) | Xóa HĐ, tự động hết hạn/kích hoạt, đồng bộ phòng & thành viên | `deleteById`, `getExpiredActiveContracts`, `getReadyPendingContracts`, `markExpiredByIds`, `activatePendingIfRoomFree`, `getPhongTrangThai`, `countActiveByPhong`, `countActiveDatCocByPhong`, `updatePhongTrangThai`, `markAllActiveMembersLeft`, `hasActiveMemberInContract`, `hasOtherActiveContractInKhu` |
| **BE Model (Chi tiết)** | [chiTietHopDong.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/chiTietHopDong.model.js) | Đánh dấu rời phòng, xóa chi tiết HĐ & hồ sơ tạm trú nháp | `markMemberLeft`, `deleteByMaHDT` |
| **FE Xuất PDF A4** | [HopDongPdf.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/components/features/hopDong/HopDongPdf.tsx) • [XuatBanCung.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/components/features/hopDong/XuatBanCung.tsx) | Kết xuất mẫu Hợp đồng / Hóa đơn A4 sang PDF bằng `html2pdf.js` | `HopDongA4View`, `layCauHinhHtml2Pdf`, `taoPdfPreview`, `xuLyTaiFilePdf`, `XuatBanCungModal` |
| **FE Khách thuê** | [ChiTietThongTinHopDong.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/components/features/hopDongNguoiThue/ChiTietThongTinHopDong.tsx) • [YeuCauHuyHopDongModal.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/components/features/hopDongNguoiThue/YeuCauHuyHopDongModal.tsx) | Xem chi tiết HĐ người thuê, tải PDF & gửi yêu cầu thanh lý/rời phòng | `chuanHoaDuLieuSangPdf` |

---

### 7. Quản lý Điện Nước (Chỉ số & Đơn giá)

| Tầng | File (Mở nhanh VS Code) | Endpoint / Thao tác (Thêm - Sửa - Xóa) | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **BE Router** | [dienNuoc.router.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/routers/dienNuoc.router.js) | **Public:** `GET /gia/public`<br>**Khách thuê:** `GET /nguoi-thue`<br>**Đơn giá:** `GET /gia`, `POST /gia`, `PUT /gia/:maGia`, `DELETE /gia/:maGia`<br>**Chỉ số:** `GET /options`, `GET /`, `GET /chi-so/:maCS`, `POST /chi-so`, `POST /chi-so/hang-loat`, `PUT /chi-so/:maCS`, `DELETE /chi-so/:maCS` | Điều hướng tới `DienNuocController`: `getDanhSachGia`, `getDanhSachChiSoNguoiThue`, `getOptions`, `capNhatGiaDienNuoc`, `suaGiaDienNuoc`, `xoaGiaDienNuoc`, `getDanhSachChiSo`, `getChiTietChiSo`, `themChiSo`, `themNhieuChiSo`, `suaChiSo`, `xoaChiSo` |
| **BE Controller** | [dienNuoc.controller.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/controllers/dienNuoc.controller.js) | Cô lập chỉ số theo thời gian cư trú của khách thuê & tính tạm tính | `getTenantRentalWindows`, `getDanhSachChiSoNguoiThue` |
| **BE Models** | [giaDienNuoc.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/giaDienNuoc.model.js) • [chiSoDienNuoc.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/chiSoDienNuoc.model.js) | Lấy đơn giá hiện hành và chỉ số theo danh sách phòng | `getCurrentPrice`, `getAll`, `getByMaPhongList` |

---

### 8. Hóa đơn & Thanh toán

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **BE Controller (Hóa đơn)** | [hoaDon.controller.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/controllers/hoaDon.controller.js) | Chuẩn hóa ngày/tháng VN & chọn mốc giá điện nước đa cơ sở | `toYmd`, `toYm`, `pickApplicablePrice`, `logServerError`, `logServerWarn` |
| **BE Model (Hóa đơn)** | [hoaDon.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/hoaDon.model.js) | CRUD hóa đơn, kiểm tra trùng kỳ theo phòng/HĐ/chỉ số | `getAll`, `getById`, `getByMaHDT`, `getByPhongAndMonth`, `getByMaHDTAndMonth`, `getByMaCS`, `getByRoomIds`, `create` |
| **BE Model (Chi tiết DV)** | [chiTietHoaDonDichVu.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/chiTietHoaDonDichVu.model.js) | Chụp chi tiết dịch vụ vào hóa đơn, thay thế hàng loạt & xóa an toàn | `getAll`, `getByMaHD`, `getByMaHDList`, `countByMaDV`, `create`, `createBulk`, `replaceByMaHD`, `deleteSafe` |
| **FE Thanh toán (Khách)** | [thanhToan/[maHD]/page.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/app/nguoiThue/thanhToan/%5BmaHD%5D/page.tsx) | Chi tiết thanh toán hóa đơn & cơ cấu chi phí người thuê | Hiển thị cơ cấu chi phí & hợp đồng thuê hiện tại |

---

### 9. Thẻ ra vào RFID/NFC & Mở cửa từ xa

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **BE Service** | [theRaVao.service.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/services/theRaVao.service.js) | Phiên ghi thẻ, hàng đợi mở cửa từ xa, cảnh báo an ninh, định dạng OLED & tra cứu cư dân | `createServiceError`, `taoMaBiMat`, `safeDecrypt`, `toAsciiOLED`, `enqueueRemoteDoorOpen`, `dequeueRemoteDoorOpen`, `cleanupExpiredAlerts`, `cleanupExpiredSessions`, `loadReferenceData`, `resolveUserContext`, `filterAlertsForScope` |
| **BE Models & Socket** | [theRaVao.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/theRaVao.model.js) • [lichSuThe.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/lichSuThe.model.js) • [socket.service.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/services/socket.service.js) | Lưu thẻ, tự dọn lịch sử thẻ, đẩy thông báo realtime | `startAutoCleanupScheduler`, `emitThongBaoMoi` |

---

### 10. Thông báo Thời gian thực (WebSocket)

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Page (Chủ trọ)** | [chuTro/thongBao/page.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/app/chuTro/thongBao/page.tsx) | Quản lý & phát thông báo realtime, phân loại thông báo đặt cọc | `ThongBaoHeader`, `isDepositNotification`, `getDepositBadgeStyle` |
| **FE Chi tiết & Gửi tin** | [chiTiet/page.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/app/chuTro/thongBao/chiTiet/page.tsx) • [guiTin/page.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/app/chuTro/thongBao/guiTin/page.tsx) • [xoa/page.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/app/chuTro/thongBao/xoa/page.tsx) | Kết nối Socket dùng chung, trả lời phản hồi realtime & modal xóa | `getSharedSocket`, `resolveCurrentMaND`, `formatTimeAgo`, `getBaseTitle`, `getRoleBadge`, `ThongBaoGuiTin`, `ThongBaoXoaModal` |
| **FE Page (Người thuê)** | [nguoiThue/thongBao/page.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/app/nguoiThue/thongBao/page.tsx) | Nhận thông báo, phản hồi & gửi báo cáo sự cố/phản ánh mới | `NguoiThueThongBaoContent`, `formatDateTime`, `getBaseTitle`, `getRoleLabel` |
| **FE Components** | [ThongBaoDetailModal.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/components/features/thongBao/ThongBaoDetailModal.tsx) • [ThongBaoList.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/components/features/thongBao/ThongBaoList.tsx) | Singleton Socket, gộp nhóm phản hồi trùng tiêu đề & modal xóa | `ThongBaoDetailModal`, `ThongBaoList`, `isReplyItem` |
| **FE Service** | [thongBao.service.ts](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/services/thongBao.service.ts) | Gọi API thông báo | `thongBaoService` |

---

### 11. Thống kê & Tạm trú (CT01 / VNeID)

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **BE Controller** | [thongKe.controller.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/controllers/thongKe.controller.js) | Khớp đơn giá điện nước V2-Clean, tạo chuỗi tháng thống kê, giải mã PII | `toYMD`, `safeDecryptField`, `findMatchedGiaDienNuoc`, `buildMonthRange`, `logServerError` |
| **BE Model & Util** | [tamTru.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/tamTru.model.js) • [tamTru.util.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/utils/tamTru.util.js) | Dữ liệu tạm trú, kế thừa khi nối chuỗi HĐ, xử lý khi rời phòng | `getTodayVN`, `isMemberMovedOut`, `keThuaHoSoKhiNoiChuoi`, `xuLySauKhiRoiPhong`, `createHoSo` |

---

### 12. Trang chủ Công khai & AI Chatbot (Gemini)

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **FE Root Client** | [HomePageClient.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/components/home/HomePageClient.tsx) | Tải dữ liệu trang chủ, lọc theo khu/giá/diện tích, mở Modal liên hệ & Chatbot | `HomePageClient`, `fetchHomeRooms`, `soPhongConTrong`, `filteredTinDangList` |
| **FE Danh sách phòng** | [PhongSection.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/components/home/PhongSection.tsx) | Trạng thái phòng (`Trong`, `DaDatCoc`, `DangThue`, `BaoTri`) & icon tiện ích | `getRoomStatusDisplay`, `renderTienIchIcon` |
| **FE Modal Liên hệ** | [ContactRoomModal.tsx](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/components/home/ContactRoomModal.tsx) | Hiển thị giá thuê, thông tin quản lý/chủ trọ, nút Zalo & copy SĐT | `ContactRoomModal` |
| **FE Helper & Service** | [home.data.ts](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/components/home/home.data.ts) • [home.service.ts](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/client/src/services/home.service.ts) | URL API public, định dạng tiền/ngày, trích xuất liên hệ & gọi API tổng hợp | `PUBLIC_PHONG_URL`, `formatVND`, `formatDateVN`, `extractManagerContact`, `extractOwnerContact`, `HomeService.getHomeData` |
| **BE AI Service** | [aiChat.service.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/services/aiChat.service.js) | RAG tư vấn phòng trống với Google Gemini, tự dò model dự phòng & gợi ý câu hỏi | `getCandidateModels`, `discoverAvailableModelsFromApi`, `buildDynamicFollowUps`, `AiChatService.buildFallbackResponse` |
| **BE AI Model** | [aiChat.model.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/app/models/aiChat.model.js) | Truy vấn dữ liệu thời gian thực (phòng trống, khóa cọc, ảnh, giá, tiện ích) & giải mã SĐT | `safeDecryptText`, `safeDecryptPhone`, `AiChatModel.getRagContextData` |

---

### 13. Điện IoT & Ngắt điện tự động (Thiết kế)

| Tầng | File (Mở nhanh VS Code) | Endpoint / Luồng nghiệp vụ | Hàm / Cơ chế sử dụng |
| :--- | :--- | :--- | :--- |
| **BE Router** | [dienIot.router.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/routers/dienIot.router.js) | `POST /api/dien-iot/iot/dong-bo` (ESP32), `GET /api/dien-iot/trang-thai?maKhu=...`, `POST /api/dien-iot/phong/:maPhong/dieu-khien`, `POST /api/dien-iot/phong/:maPhong/chan-doan` | `verifyDeviceKey`, `verifyToken`, `authorizeRoles("ChuTro", "QuanLy")`, `ThongBaoModel.createThongBao`, `emitThongBaoMoi` |
| **BE Cron Job** | [ngatDienCongNo.cron.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/jobs/ngatDienCongNo.cron.js) | Nhắc nợ (ngày 06–09), ngắt điện quá hạn (sau ngày 10, khung 09:00–16:00), tự đóng điện lại khi thanh toán xong | `node-cron` |

---

### 14. Tiện ích Dùng chung (Email Brevo)

| Tầng | File (Mở nhanh VS Code) | Thao tác / Phạm vi | Hàm xử lý chính |
| :--- | :--- | :--- | :--- |
| **BE Util** | [mail.util.js](vscode://file/C:/Users/nhat%20nguyen/Desktop/LVTN/server/src/utils/mail.util.js) | Gửi email qua Brevo API với template hỗ trợ Light/Dark Mode | `escapeHtml`, `formatVND`, `formatDateTimeVN`, `wrapEmailDocument` |