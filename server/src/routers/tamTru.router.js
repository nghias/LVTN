// server/src/routers/tamTru.router.js
const express = require('express');
const router = express.Router();
const TamTruController = require('../app/controllers/tamTru.controller');
const { verifyToken, authorizeRoles } = require('../middlewares/auth.middleware');

router.use(verifyToken);

// Routes dành cho Người thuê
router.get('/cua-toi', authorizeRoles('KhachThue'), TamTruController.getCuaToi);
router.post('/chon-hinh-thuc', authorizeRoles('KhachThue'), TamTruController.chonHinhThuc);

// Routes dành cho Chủ trọ & Quản lý cơ sở
router.use(authorizeRoles('ChuTro', 'QuanLy'));
router.get('/danh-sach', TamTruController.getDanhSachQuanLy);
router.patch('/xac-nhan', TamTruController.xacNhanDaTamTru);
router.patch('/huy', TamTruController.xacNhanDaHuy);

module.exports = router;