// server/src/routers/tienIch.router.js
const express = require('express');
const router = express.Router();

const TienIchController = require('../app/controllers/tienIch.controller');
const {
  verifyToken,
  authorizeRoles,
} = require('../middlewares/auth.middleware');

// ==========================================
// 1. ROUTES CÔNG KHAI - KHÔNG CẦN ĐĂNG NHẬP
// ==========================================
router.get('/public', TienIchController.getDanhSachTienIch);

// ==========================================
// 2. ROUTES QUẢN LÝ TIỆN ÍCH - CẦN ĐĂNG NHẬP
// Chỉ ChuTro hoặc QuanLy được truy cập
// ==========================================
router.use(verifyToken);
router.use(authorizeRoles('ChuTro', 'QuanLy'));

// Lấy danh sách Cơ sở & Phòng được phép gán tiện ích
router.get('/phong-ap-dung-options', TienIchController.getPhongOptions);

// Xem danh sách & Tìm kiếm tiện ích (?search=&status=active|archived|all)
router.get('/', TienIchController.getDanhSachTienIch);

// Xem chi tiết 1 tiện ích kèm danh sách phòng đang áp dụng
router.get('/:maTI', TienIchController.getChiTietTienIch);

// Thêm tiện ích mới (kèm gán phòng)
router.post('/', TienIchController.themTienIch);

// Sửa thông tin tiện ích (kèm cập nhật phòng áp dụng)
router.put('/:maTI', TienIchController.suaTienIch);

// Xóa mềm / Xóa cứng & Khôi phục tiện ích
router.delete('/:maTI', TienIchController.xoaTienIch);
router.patch('/:maTI/restore', TienIchController.khoiPhucTienIch);

module.exports = router;