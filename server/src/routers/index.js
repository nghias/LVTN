// server/src/routers/index.js
const express = require('express');
const router = express.Router();

const authRouter = require('./auth.router');
const phongTroRouter = require('./phongTro.router');
const khachThueRouter = require('./khachThue.router');
const tienIchRouter = require('./tienIch.router');
const tinDangRouter = require('./tinDang.router');
const dichVuRouter = require('./dichVu.router');
const dienNuocRouter = require('./dienNuoc.router');
const hoaDonRouter = require('./hoaDon.router');
const thanhToanRouter = require('./thanhToan.router');
const aiChatRouter = require('./aiChat.router');
const thongKeRouter = require('./thongKe.router');
const theRaVaoRouter = require('./theRaVao.router');
const khuTroRouter = require('./khuTro.router');
const tamTruRouter = require('./tamTru.router');
// ...




router.use('/ai-chat', aiChatRouter);
router.use('/auth', authRouter);
router.use('/thong-ke', thongKeRouter);
router.use('/phong-tro', phongTroRouter);
router.use('/khach-thue', khachThueRouter);
router.use('/tien-ich', tienIchRouter);
router.use('/tin-dang', tinDangRouter);
router.use('/dich-vu', dichVuRouter);
router.use('/dien-nuoc', dienNuocRouter);
router.use('/hoa-don', hoaDonRouter);
router.use('/thanh-toan', thanhToanRouter);
router.use('/the-ra-vao', theRaVaoRouter);
router.use('/khu-tro', khuTroRouter);
router.use('/tam-tru', tamTruRouter);



router.get('/ping', (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'I see you... Watch your back!',
  });
});


module.exports = router;