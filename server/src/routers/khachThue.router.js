// server/src/routers/khachThue.route.js
const express = require('express');
const router = express.Router();

const KhachThueController = require('../app/controllers/KhachThue.controller');
const {
  verifyToken,
  authorizeRoles,
} = require('../middlewares/auth.middleware');

// ==========================================
// ROUTES QUẢN LÝ KHÁCH THUÊ & NHÂN SỰ - CẦN ĐĂNG NHẬP
// Chỉ ChuTro hoặc QuanLy được truy cập
// (Bên trong Controller sẽ lọc Quản lý chỉ thao tác khách thuộc cơ sở của mình)
// ==========================================

router.use(verifyToken);
router.use(authorizeRoles('ChuTro', 'QuanLy'));

// Danh sách Khách thuê, Nhân sự Quản lý (riêng Chủ trọ) & Chi tiết hồ sơ
router.get('/danh-sach', KhachThueController.getList);
router.get('/nhan-su', authorizeRoles('ChuTro'), KhachThueController.getNhanSuList);
router.get('/:maND', KhachThueController.getDetail);

// Tạo tài khoản mới (Khách thuê hoặc Quản lý nếu người tạo là Chủ trọ)
router.post('/', KhachThueController.create);

// Sửa thông tin tài khoản & hồ sơ cá nhân
router.put('/:maND', KhachThueController.update);

// Đổi trạng thái tài khoản (HoatDong / BiKhoa / NgungHoatDong - tự thu hồi JWT khi khóa)
router.patch('/:maND/trang-thai', KhachThueController.updateTrangThai);

// Cấp lại mật khẩu (tự tăng TokenVersion +1 để đăng xuất phiên cũ)
router.put('/:maND/cap-lai-mat-khau', KhachThueController.resetPassword);

// Xóa an toàn có kiểm tra ràng buộc (trả 409 Conflict nếu dính 7 bảng liên quan)
router.delete('/:maND', KhachThueController.delete);

module.exports = router;