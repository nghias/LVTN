// server/src/routes/thongBao.route.js
const express = require("express");
const router = express.Router();
const ThongBaoController = require("../app/controllers/thongBao.controller");
const {
  verifyToken,
  authorizeRoles,
} = require("../middlewares/auth.middleware");

router.use(verifyToken);

// 1. Các route tĩnh phải đặt trước route có :maTB
router.get("/metadata", ThongBaoController.getMetadata);
router.get("/cua-toi", ThongBaoController.getThongBaoCuaToi);
router.post("/phan-anh", ThongBaoController.taoPhanAnhKhachThue);
router.patch("/da-doc-tat-ca", ThongBaoController.danhDauDaDocTatCa);

// 2. Quản lý Loại thông báo (LoaiThongBao)
router.get("/loai", ThongBaoController.getLoaiThongBaoList);
router.post("/loai", authorizeRoles("ChuTro"), ThongBaoController.taoLoaiThongBao);
router.put(
  "/loai/:maLTB",
  authorizeRoles("ChuTro"),
  ThongBaoController.suaLoaiThongBao,
);
router.patch(
  "/loai/:maLTB/trang-thai",
  authorizeRoles("ChuTro"),
  ThongBaoController.capNhatTrangThaiLoaiThongBao,
);
router.delete(
  "/loai/:maLTB",
  authorizeRoles("ChuTro"),
  ThongBaoController.xoaLoaiThongBao,
);

// 3. Danh sách & Tạo thông báo
router.get("/", ThongBaoController.getDanhSach);
router.post("/", ThongBaoController.taoThongBao);

// 4. Chi tiết, Phản hồi, Đánh dấu đọc & Xóa an toàn
router.get("/:maTB/chi-tiet", ThongBaoController.getChiTiet);
router.post("/:maTB/tra-loi", ThongBaoController.traLoiThongBao);
router.patch("/:maTB/da-doc", ThongBaoController.danhDauDaDoc);
router.delete(
  "/:maTB/nguoi-nhan/:ndNhan",
  ThongBaoController.xoaNguoiNhanThongBao,
);
router.delete("/:maTB", ThongBaoController.xoaThongBao);

module.exports = router;