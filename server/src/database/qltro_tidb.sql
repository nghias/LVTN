-- phpMyAdmin SQL Dump
-- version 5.2.3
-- https://www.phpmyadmin.net/
--
-- Máy chủ: 127.0.0.1:3306
-- Thời gian đã tạo: Th12 02, 2026 lúc 02:40 AM
-- Phiên bản máy phục vụ: 8.4.7
-- Phiên bản PHP: 8.3.28

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Cơ sở dữ liệu: `qltro`
--

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `anhphong`
--

DROP TABLE IF EXISTS `anhphong`;
CREATE TABLE IF NOT EXISTS `anhphong` (
  `MaAnh` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaPhong` int UNSIGNED NOT NULL,
  `DuongDan` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `AnhChinh` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`MaAnh`),
  KEY `idx_anhphong_maphong` (`MaPhong`)
) ENGINE=InnoDB AUTO_INCREMENT=210002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `anhphong`
--

INSERT INTO `anhphong` (`MaAnh`, `MaPhong`, `DuongDan`, `AnhChinh`) VALUES
(180002, 1, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676390/xomtro/phong/ljmtuia7w02i8fv4eg5w.jpg', 0),
(180003, 1, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676389/xomtro/phong/ihgzpbeic35tztfdzmkm.jpg', 1),
(180004, 1, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676390/xomtro/phong/khqhgqbtxgscdxxvfcw8.jpg', 0),
(180005, 1, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676389/xomtro/phong/uzzym5lxvp4yawnxhdu0.jpg', 0),
(180006, 2, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676411/xomtro/phong/prdhbmickgpgxt2uudpd.jpg', 0),
(180007, 2, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676411/xomtro/phong/gdvvpkptitfwpw06me69.jpg', 1),
(180008, 2, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676411/xomtro/phong/j3adyrvnisci5oysrvoi.jpg', 0),
(180009, 2, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676411/xomtro/phong/ukbarrgujfuyiqwjzufq.jpg', 0),
(180010, 2, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676411/xomtro/phong/cmnviqvlmbptultrowns.jpg', 0),
(180011, 3, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676429/xomtro/phong/hhklhbdqur2xhwtydlez.jpg', 1),
(180012, 3, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676429/xomtro/phong/rglrjq2orbz0p8qxbfke.jpg', 0),
(180013, 3, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676429/xomtro/phong/wvu2a5izvxrq6azjmslw.jpg', 0),
(180014, 3, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676429/xomtro/phong/kk4xnwvv49gw0qivtjbr.jpg', 0),
(180015, 4, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676456/xomtro/phong/doctfbp2ncffo51hcbjj.jpg', 0),
(180016, 4, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676456/xomtro/phong/kbbvolasoh4uh9epeetp.jpg', 0),
(180017, 4, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676456/xomtro/phong/p16n9e5q31npikmfd6vv.jpg', 1),
(180018, 4, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676456/xomtro/phong/rielnhiulw5bladxkms1.jpg', 0),
(180019, 5, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676483/xomtro/phong/kjmfmtndshgp6fhaziug.jpg', 1),
(180020, 5, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676482/xomtro/phong/ahwrz1y0po70on8kcwyd.jpg', 0),
(180021, 5, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676483/xomtro/phong/ckuz0s9passvn0wllrgu.jpg', 0),
(180022, 5, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676482/xomtro/phong/lrt5jqf3b6jlavwasya4.jpg', 0),
(180023, 5, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676482/xomtro/phong/nzbgjyeu6o09liny5ux1.jpg', 0),
(180024, 6, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676531/xomtro/phong/zbbkm4cleeitnidrapeq.jpg', 1),
(180025, 6, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676530/xomtro/phong/aoya4k9acz2elczykspa.jpg', 0),
(180026, 6, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676531/xomtro/phong/wuoqg6fgqs2xxbimqiji.jpg', 0),
(180027, 7, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676550/xomtro/phong/pe7uplv71cgaxqrbquly.jpg', 1),
(180028, 7, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676550/xomtro/phong/jm9onv5h2v2lhnl50w8i.jpg', 0),
(180029, 8, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676564/xomtro/phong/n15ulojcxscjj1r9sknu.webp', 1),
(180030, 8, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676564/xomtro/phong/kbh3feuvi0evamokcqy7.webp', 0),
(180031, 8, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676564/xomtro/phong/kbdvjoeb3lq0xiez84ss.webp', 0),
(180032, 9, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676596/xomtro/phong/uqshzsntkecpgch3bhzq.webp', 1),
(180033, 10, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676640/xomtro/phong/botloyytdzsh314dkhjn.webp', 0),
(180034, 10, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676640/xomtro/phong/ui8obeosibrcmx8gayas.webp', 1),
(180035, 11, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676660/xomtro/phong/cyemzb1faw5fpsb4dkip.webp', 1),
(180036, 11, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676660/xomtro/phong/cgnfwlxitsglf7ar00cv.webp', 0),
(180037, 12, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676683/xomtro/phong/rok87qiknwwabgi7tvwa.jpg', 1),
(180038, 12, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676683/xomtro/phong/jusquzmzzhoqutjzgb0j.jpg', 0),
(180039, 12, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676683/xomtro/phong/mccpberhmiarh9t8z9ex.jpg', 0),
(180040, 12, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676683/xomtro/phong/mb0lkncmerwgamnikd3e.jpg', 0),
(180041, 13, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676705/xomtro/phong/nzly1wtfipjwlctiwqcb.jpg', 1),
(180042, 13, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676705/xomtro/phong/wsjstae3bkjaawou61vh.jpg', 0),
(180043, 13, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676705/xomtro/phong/ladlbprzjkk7vey1irhn.jpg', 0),
(180044, 14, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676728/xomtro/phong/wy3rulwb4hihhecdff0t.jpg', 1),
(180045, 14, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676728/xomtro/phong/efso7x4rgxlhyfwki7rq.jpg', 0),
(180046, 14, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676728/xomtro/phong/w1eivat7uqpcxjk35th6.jpg', 0),
(180047, 15, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676754/xomtro/phong/f4fqm9caatrdzghjvx4t.jpg', 1),
(180048, 15, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676754/xomtro/phong/ccqhxu76iwbo0nnzhwwm.jpg', 0),
(180049, 15, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676754/xomtro/phong/gexkxcj5tii2damqhuxr.jpg', 0),
(180050, 16, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676773/xomtro/phong/ot8qb6de8dj68nnct01q.jpg', 1),
(180051, 16, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676774/xomtro/phong/mlm7cmglxceodwvhmkwp.jpg', 0),
(180052, 16, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676774/xomtro/phong/zxmy8dr3tceyem1cf2e6.jpg', 0),
(180053, 16, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676775/xomtro/phong/sy8hwn0rimo0hsh8uv3w.jpg', 0),
(180054, 17, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676799/xomtro/phong/qhvpaqxeas7fdevxez10.jpg', 1),
(180055, 17, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676798/xomtro/phong/jbjhzuikfg8pum9esry4.jpg', 0),
(180056, 17, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676798/xomtro/phong/yuxqkh3uexidduxjfnrd.jpg', 0),
(180057, 18, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676841/xomtro/phong/vr9im4bf6abfmdpkn1ux.jpg', 1),
(180058, 18, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676841/xomtro/phong/wwmeuene40vf15zrgyii.jpg', 0),
(180059, 18, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676842/xomtro/phong/wcnsnerayokkx5fjesrv.jpg', 0),
(180060, 18, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676842/xomtro/phong/r5mkhgy0cqu3feckklp4.jpg', 0),
(180061, 18, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676843/xomtro/phong/l2djo2vwx87dk2udkzlh.jpg', 0),
(180062, 19, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676882/xomtro/phong/tktdv5s3ysehazrjfdks.jpg', 0),
(180063, 19, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676882/xomtro/phong/yj4vvpkalcf42lno8kdv.jpg', 1),
(180064, 19, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676882/xomtro/phong/vzzg2fqlpethahojo3wf.jpg', 0),
(180065, 19, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676882/xomtro/phong/vguh3afqk1oc5k4yy6ce.jpg', 0),
(180066, 20, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676980/xomtro/phong/hssnmvlnha0nkmyjvwuc.jpg', 0),
(180067, 20, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676980/xomtro/phong/tj7cjxmsip83v1q5t0m8.jpg', 1),
(180068, 20, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676980/xomtro/phong/qomyt5fbnbr88ywwpe4y.jpg', 0),
(180069, 21, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676998/xomtro/phong/s6bvnsr93ixmcyojresg.jpg', 1),
(180070, 21, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676998/xomtro/phong/nmmf5hxf62uxdvetk5uz.jpg', 0),
(180071, 21, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794676998/xomtro/phong/c7trh5aahbnypdcaarwa.jpg', 0),
(180072, 22, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677027/xomtro/phong/rdmyudeuas2wucapkn4s.jpg', 0),
(180073, 22, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677027/xomtro/phong/ynviccc8nldw8fn3pcfu.jpg', 1),
(180074, 22, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677027/xomtro/phong/gfztroevimlhn6obhlom.jpg', 0),
(180075, 22, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677027/xomtro/phong/au7caudok4z4eb2xcbvu.jpg', 0),
(180076, 23, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677045/xomtro/phong/ganhx6dyc9hdn6gxoygr.jpg', 0),
(180077, 23, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677045/xomtro/phong/ucmnkt98lv11vbxtff8l.jpg', 0),
(180078, 23, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677045/xomtro/phong/p7zmzs4fe9glyiixwvxe.jpg', 1),
(180079, 25, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677068/xomtro/phong/vydcpm3xb4jb3jdfpq2q.webp', 0),
(180080, 25, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677068/xomtro/phong/kx9j7vsecc8ucspm1sl5.webp', 0),
(180081, 25, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677068/xomtro/phong/nj0bqknwkculsxldpv2a.webp', 1),
(180082, 25, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677068/xomtro/phong/sugcbats37mgj2b54ime.webp', 0),
(180083, 24, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677093/xomtro/phong/doysc8b0ov0hu25jtgoh.jpg', 0),
(180084, 24, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677093/xomtro/phong/cdxkk90jxn9mbgnw7zy4.jpg', 1),
(180085, 24, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677093/xomtro/phong/s3igffqlhrikabqxgmy1.jpg', 0),
(180086, 24, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677093/xomtro/phong/gtmqgej9pa3xbhkwpmbz.jpg', 0),
(180087, 26, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677115/xomtro/phong/zi37o2ufu5jss0topkdt.jpg', 0),
(180088, 26, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677115/xomtro/phong/ecouj4kfybrenp47bfq7.jpg', 0),
(180089, 26, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677115/xomtro/phong/vwrjdddfgmjgkbmxc7ml.jpg', 0),
(180090, 26, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677115/xomtro/phong/rk1khnmcydroj3xvykbq.jpg', 1),
(180091, 28, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677135/xomtro/phong/drbm5zspsz9vjkkeysic.jpg', 0),
(180092, 28, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677136/xomtro/phong/buuwa5dubusssxwhfz6p.jpg', 0),
(180093, 28, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677137/xomtro/phong/gnpu1a2h6u6ssg0jj23g.jpg', 1),
(180094, 28, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677137/xomtro/phong/iskwidyyac2kghly5hif.jpg', 0),
(180095, 29, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677166/xomtro/phong/ib0xprehcecifwr4lryp.jpg', 1),
(180096, 29, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677166/xomtro/phong/jgyasdjylim6roo3gwlw.jpg', 0),
(180097, 29, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677166/xomtro/phong/r8xldpeocyqzmkonqdq1.jpg', 0),
(180098, 29, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677166/xomtro/phong/j4u5xzwrrg1yc0rjwlxo.jpg', 0),
(180099, 29, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677167/xomtro/phong/smtnmc4hlhube4afg8i7.jpg', 0),
(180100, 27, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677187/xomtro/phong/vpjerm7mbla0tnnfebek.jpg', 0),
(180101, 27, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677187/xomtro/phong/fy0wkrtsjk6htday4frf.jpg', 1),
(180102, 27, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677188/xomtro/phong/npsqyx4rpqarhvdyrdis.jpg', 0),
(180103, 30, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677221/xomtro/phong/eovjmah1idrkt1bcpyso.jpg', 0),
(180104, 30, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677221/xomtro/phong/ijtmc36whwi2550w5ypf.jpg', 0),
(180105, 30, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677221/xomtro/phong/h11kkbdyizco3rticn78.jpg', 1),
(180106, 30, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677221/xomtro/phong/inzy0jcyrvgyznlsl2lo.jpg', 0),
(180107, 30, 'https://res.cloudinary.com/dpkkmjpdt/image/upload/v1794677221/xomtro/phong/gwbznkv3caoiwqouw6ib.jpg', 0);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `chisodiennuoc`
--

DROP TABLE IF EXISTS `chisodiennuoc`;
CREATE TABLE IF NOT EXISTS `chisodiennuoc` (
  `MaCS` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaPhong` int UNSIGNED NOT NULL,
  `SoDienCu` int UNSIGNED NOT NULL DEFAULT '0',
  `SoDienMoi` int UNSIGNED NOT NULL DEFAULT '0',
  `SoNuocCu` int UNSIGNED NOT NULL DEFAULT '0',
  `SoNuocMoi` int UNSIGNED NOT NULL DEFAULT '0',
  `NgayGhi` date NOT NULL,
  PRIMARY KEY (`MaCS`),
  KEY `idx_csdn_maphong` (`MaPhong`)
) ENGINE=InnoDB AUTO_INCREMENT=120002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `chisodiennuoc`
--

INSERT INTO `chisodiennuoc` (`MaCS`, `MaPhong`, `SoDienCu`, `SoDienMoi`, `SoNuocCu`, `SoNuocMoi`, `NgayGhi`) VALUES
(1, 1, 1200, 1260, 80, 84, '2026-09-28'),
(2, 2, 1450, 1530, 95, 101, '2026-09-28'),
(3, 3, 980, 1080, 60, 68, '2026-09-28'),
(4, 4, 620, 670, 40, 43, '2026-09-28'),
(5, 5, 810, 885, 52, 57, '2026-09-28'),
(6, 6, 1100, 1190, 70, 77, '2026-09-28'),
(7, 7, 540, 590, 35, 38, '2026-09-28'),
(8, 8, 760, 840, 48, 54, '2026-09-28'),
(9, 11, 1320, 1370, 88, 91, '2026-09-28'),
(10, 12, 1510, 1585, 102, 107, '2026-09-28'),
(11, 13, 890, 980, 64, 71, '2026-09-28'),
(12, 14, 430, 475, 29, 32, '2026-09-28'),
(13, 15, 670, 740, 44, 49, '2026-09-28'),
(14, 16, 920, 1010, 61, 67, '2026-09-28'),
(15, 17, 380, 425, 25, 28, '2026-09-28'),
(16, 18, 510, 575, 34, 39, '2026-09-28'),
(17, 20, 640, 735, 42, 50, '2026-09-28'),
(18, 21, 1600, 1660, 110, 114, '2026-09-28'),
(19, 22, 870, 945, 58, 63, '2026-09-28'),
(20, 23, 950, 1045, 66, 73, '2026-09-28'),
(21, 24, 410, 460, 27, 30, '2026-09-28'),
(22, 25, 720, 790, 49, 54, '2026-09-28'),
(23, 26, 830, 915, 55, 61, '2026-09-28'),
(24, 27, 350, 395, 22, 25, '2026-09-28'),
(25, 28, 610, 695, 41, 47, '2026-09-28'),
(26, 1, 1260, 1325, 84, 88, '2026-10-18'),
(27, 2, 1530, 1615, 101, 107, '2026-10-18'),
(28, 3, 1080, 1190, 68, 77, '2026-10-18'),
(29, 4, 670, 670, 43, 43, '2026-10-18'),
(30, 5, 885, 960, 57, 62, '2026-10-18'),
(31, 11, 1370, 1425, 91, 95, '2026-10-18'),
(32, 12, 1585, 1660, 107, 112, '2026-10-18'),
(33, 13, 980, 1075, 71, 79, '2026-10-18'),
(34, 14, 475, 520, 32, 35, '2026-10-18'),
(35, 15, 740, 815, 49, 54, '2026-10-18'),
(36, 21, 1660, 1720, 114, 118, '2026-10-18'),
(37, 22, 945, 1020, 63, 68, '2026-10-18'),
(38, 23, 1045, 1145, 73, 81, '2026-10-18'),
(39, 24, 460, 510, 30, 33, '2026-10-18'),
(40, 25, 790, 865, 54, 59, '2026-10-18'),
(30002, 1, 1325, 1326, 88, 89, '2026-11-10'),
(30003, 2, 1615, 1615, 107, 107, '2026-11-10'),
(30004, 3, 1190, 1190, 77, 77, '2026-11-10'),
(30005, 4, 720, 720, 46, 46, '2026-11-10'),
(30006, 5, 960, 960, 62, 62, '2026-11-10'),
(30007, 6, 1190, 1190, 77, 77, '2026-11-10'),
(30008, 7, 590, 590, 38, 38, '2026-11-10'),
(30009, 8, 840, 840, 54, 54, '2026-11-10'),
(60002, 11, 1425, 1426, 95, 96, '2026-11-14'),
(60003, 12, 1660, 1661, 112, 112, '2026-11-14'),
(60004, 13, 1075, 1075, 79, 80, '2026-11-14'),
(60005, 14, 520, 521, 35, 36, '2026-11-14'),
(60006, 15, 815, 817, 54, 55, '2026-11-14'),
(60007, 16, 1010, 1100, 67, 69, '2026-11-14'),
(60008, 17, 425, 500, 28, 29, '2026-11-14'),
(60009, 18, 575, 580, 39, 42, '2026-11-14'),
(60010, 19, 0, 0, 0, 0, '2026-11-14'),
(60011, 20, 735, 736, 50, 52, '2026-11-14'),
(60012, 21, 1720, 1721, 118, 118, '2026-11-14'),
(60013, 22, 1020, 1050, 68, 69, '2026-11-14'),
(60014, 23, 1145, 1150, 81, 86, '2026-11-14'),
(60015, 24, 510, 520, 33, 35, '2026-11-14'),
(60016, 25, 865, 873, 59, 60, '2026-11-14'),
(60017, 26, 915, 916, 61, 62, '2026-11-14'),
(60018, 27, 395, 398, 25, 30, '2026-11-14'),
(60019, 28, 695, 700, 47, 50, '2026-11-14'),
(60020, 29, 0, 22, 0, 2, '2026-11-14'),
(60021, 30, 0, 5, 0, 1, '2026-11-14'),
(60022, 9, 0, 0, 0, 0, '2026-11-14'),
(60024, 10, 0, 0, 0, 0, '2026-11-14'),
(90002, 6, 1190, 1200, 77, 79, '2026-10-01'),
(90003, 7, 590, 700, 38, 39, '2026-10-01'),
(90004, 8, 840, 940, 54, 59, '2026-10-01'),
(90005, 9, 0, 0, 0, 0, '2026-10-01'),
(90006, 10, 0, 0, 0, 0, '2026-10-01'),
(90007, 26, 916, 920, 62, 68, '2026-10-01'),
(90008, 27, 398, 399, 30, 60, '2026-10-01'),
(90009, 28, 700, 705, 50, 54, '2026-10-01'),
(90010, 29, 22, 22, 2, 5, '2026-10-01'),
(90011, 30, 5, 10, 1, 9, '2026-10-01'),
(90012, 16, 1100, 1200, 69, 70, '2026-10-01'),
(90013, 17, 500, 800, 29, 35, '2026-10-01'),
(90014, 18, 580, 600, 42, 60, '2026-10-01'),
(90015, 19, 0, 0, 0, 0, '2026-10-01'),
(90016, 20, 736, 786, 52, 63, '2026-10-01');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `chitiethopdongthue`
--

DROP TABLE IF EXISTS `chitiethopdongthue`;
CREATE TABLE IF NOT EXISTS `chitiethopdongthue` (
  `MaND` int UNSIGNED NOT NULL,
  `MaHDT` int UNSIGNED NOT NULL,
  `NgayDi` date DEFAULT NULL,
  `NgayVao` date NOT NULL,
  `VaiTro` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ThanhVien' COMMENT 'DaiDien, ThanhVien',
  `TamTru` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ChuaDangKy' COMMENT 'DaDangKy, ChuaDangKy, DangCho',
  `HinhThucTamTru` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'TuLam, ChuTroLamGiup',
  `NgayBDTamTru` date DEFAULT NULL,
  `NgayKTTamTru` date DEFAULT NULL,
  PRIMARY KEY (`MaND`,`MaHDT`),
  KEY `idx_cthdt_mahdt` (`MaHDT`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `chitiethopdongthue`
--

INSERT INTO `chitiethopdongthue` (`MaND`, `MaHDT`, `NgayDi`, `NgayVao`, `VaiTro`, `TamTru`, `HinhThucTamTru`, `NgayBDTamTru`, `NgayKTTamTru`) VALUES
(5, 1, NULL, '2025-01-05', 'DaiDien', 'DaChuyenTiep', 'ChuTroLamGiup', '2025-01-06', '2026-01-05'),
(5, 6, NULL, '2025-01-05', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-01-05', '2027-01-06'),
(6, 2, NULL, '2025-02-01', 'DaiDien', 'DaChuyenTiep', 'TuLam', '2025-02-03', '2026-02-01'),
(6, 7, NULL, '2025-02-01', 'DaiDien', 'DaGiaHan', 'TuLam', '2026-02-02', '2027-02-02'),
(7, 2, NULL, '2025-02-01', 'ThanhVien', 'DaChuyenTiep', 'ChuTroLamGiup', '2025-02-05', '2026-02-01'),
(7, 7, NULL, '2025-02-01', 'ThanhVien', 'HetHan', 'ChuTroLamGiup', '2025-02-05', '2026-02-01'),
(8, 8, NULL, '2026-01-10', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-01-09', '2027-01-10'),
(9, 8, NULL, '2026-01-10', 'ThanhVien', 'DaDangKy', 'TuLam', '2026-01-16', '2027-01-10'),
(10, 8, NULL, '2026-10-05', 'ThanhVien', 'ChuaDangKy', NULL, NULL, NULL),
(11, 9, NULL, '2026-11-10', 'DaiDien', 'HetHan', 'TuLam', '2025-11-15', '2026-11-15'),
(12, 10, NULL, '2026-02-15', 'DaiDien', 'DaGiaHan', 'ChuTroLamGiup', '2026-08-15', '2027-02-15'),
(13, 10, NULL, '2026-02-15', 'ThanhVien', 'DaGiaHan', 'ChuTroLamGiup', '2026-08-17', '2027-02-15'),
(14, 11, NULL, '2026-03-01', 'DaiDien', 'DaDangKy', 'TuLam', '2026-02-28', '2027-03-01'),
(15, 11, NULL, '2026-03-01', 'ThanhVien', 'DaDangKy', 'ChuTroLamGiup', '2026-03-08', '2027-03-01'),
(16, 11, NULL, '2026-10-08', 'ThanhVien', 'DangCho', 'ChuTroLamGiup', NULL, NULL),
(17, 12, NULL, '2026-03-10', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-03-12', '2027-03-10'),
(18, 13, NULL, '2026-04-01', 'DaiDien', 'DaDangKy', 'TuLam', '2026-04-05', '2027-04-01'),
(19, 13, NULL, '2026-04-01', 'ThanhVien', 'HetHan', 'TuLam', '2026-04-03', '2026-10-03'),
(20, 13, '2026-09-15', '2026-04-01', 'ThanhVien', 'DaHuyTamTru', 'ChuTroLamGiup', '2026-04-06', '2027-04-01'),
(21, 31, '2026-09-01', '2025-09-01', 'DaiDien', 'DaHuyTamTru', 'TuLam', '2025-09-04', '2026-09-01'),
(22, 32, '2026-10-01', '2025-10-01', 'DaiDien', 'DaHuyTamTru', 'ChuTroLamGiup', '2025-10-03', '2026-10-01'),
(23, 32, '2026-10-01', '2025-10-01', 'ThanhVien', 'DaHuyTamTru', 'ChuTroLamGiup', '2025-10-07', '2026-10-01'),
(24, 3, NULL, '2025-01-10', 'DaiDien', 'DaChuyenTiep', 'ChuTroLamGiup', '2025-01-12', '2026-01-10'),
(24, 14, NULL, '2025-01-10', 'DaiDien', 'DaGiaHan', 'ChuTroLamGiup', '2026-01-10', '2027-01-11'),
(25, 4, NULL, '2025-03-01', 'DaiDien', 'DaChuyenTiep', 'TuLam', '2025-03-03', '2026-03-01'),
(25, 15, NULL, '2025-03-01', 'DaiDien', 'DaGiaHan', 'TuLam', '2026-03-01', '2027-03-02'),
(26, 4, NULL, '2025-03-01', 'ThanhVien', 'DaChuyenTiep', 'ChuTroLamGiup', '2025-03-05', '2026-03-01'),
(26, 15, NULL, '2025-03-01', 'ThanhVien', 'HetHan', 'ChuTroLamGiup', '2025-03-05', '2026-03-01'),
(27, 16, NULL, '2026-01-15', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-01-14', '2027-01-15'),
(28, 16, NULL, '2026-01-15', 'ThanhVien', 'DaDangKy', 'ChuTroLamGiup', '2026-01-21', '2027-01-15'),
(29, 16, NULL, '2026-10-02', 'ThanhVien', 'ChuaDangKy', NULL, NULL, NULL),
(29, 35, NULL, '2026-11-29', 'ThanhVien', 'ChuaDangKy', NULL, NULL, NULL),
(30, 17, NULL, '2026-02-01', 'DaiDien', 'DaDangKy', 'TuLam', '2026-02-09', '2027-02-01'),
(31, 18, NULL, '2026-02-20', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-02-22', '2027-02-20'),
(32, 18, NULL, '2026-02-20', 'ThanhVien', 'DaGiaHan', 'TuLam', '2026-08-20', '2027-02-20'),
(33, 19, NULL, '2026-03-05', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-03-04', '2027-03-05'),
(34, 19, NULL, '2026-03-05', 'ThanhVien', 'DaDangKy', 'TuLam', '2026-03-14', '2027-03-05'),
(35, 19, '2026-08-31', '2026-03-05', 'ThanhVien', 'DaHuyTamTru', 'TuLam', '2026-03-10', '2027-03-05'),
(36, 20, NULL, '2026-04-01', 'DaiDien', 'HetHan', 'ChuTroLamGiup', '2026-04-02', '2026-10-02'),
(37, 21, NULL, '2026-04-10', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-04-12', '2027-04-10'),
(38, 21, NULL, '2026-10-10', 'ThanhVien', 'DangCho', 'TuLam', NULL, NULL),
(39, 33, '2026-08-01', '2025-08-01', 'DaiDien', 'DaHuyTamTru', 'ChuTroLamGiup', '2025-08-03', '2026-08-01'),
(40, 33, '2026-08-01', '2025-08-01', 'ThanhVien', 'DaHuyTamTru', 'TuLam', '2025-08-06', '2026-08-01'),
(41, 22, NULL, '2026-05-01', 'DaiDien', 'DaDangKy', 'TuLam', '2026-05-04', '2027-05-01'),
(42, 22, NULL, '2026-05-01', 'ThanhVien', 'DaDangKy', 'ChuTroLamGiup', '2026-05-11', '2027-05-01'),
(43, 22, NULL, '2026-05-01', 'ThanhVien', 'DaGiaHan', 'ChuTroLamGiup', '2026-11-01', '2027-05-01'),
(44, 5, NULL, '2025-02-01', 'DaiDien', 'DaChuyenTiep', 'ChuTroLamGiup', '2025-02-03', '2026-02-01'),
(44, 23, NULL, '2025-02-01', 'DaiDien', 'DaGiaHan', 'ChuTroLamGiup', '2026-02-01', '2027-02-02'),
(45, 24, NULL, '2026-01-01', 'DaiDien', 'DaGiaHan', 'ChuTroLamGiup', '2026-07-01', '2027-01-01'),
(46, 24, NULL, '2026-01-01', 'ThanhVien', 'DaGiaHan', 'TuLam', '2026-07-03', '2027-01-01'),
(47, 25, NULL, '2026-02-01', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-02-05', '2027-02-01'),
(48, 25, NULL, '2026-02-01', 'ThanhVien', 'HetHan', 'TuLam', '2026-02-06', '2026-08-06'),
(49, 25, NULL, '2026-10-12', 'ThanhVien', 'ChuaDangKy', NULL, NULL, NULL),
(50, 26, NULL, '2026-03-01', 'DaiDien', 'DaDangKy', 'TuLam', '2026-02-27', '2027-03-01'),
(51, 27, NULL, '2026-03-15', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-03-20', '2027-03-15'),
(52, 27, NULL, '2026-03-15', 'ThanhVien', 'HetHan', 'ChuTroLamGiup', '2026-03-18', '2026-09-18'),
(53, 28, NULL, '2026-04-01', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-04-03', '2027-04-01'),
(54, 28, NULL, '2026-04-01', 'ThanhVien', 'DaDangKy', 'TuLam', '2026-04-12', '2027-04-01'),
(55, 28, '2026-09-20', '2026-04-01', 'ThanhVien', 'DaHuyTamTru', 'ChuTroLamGiup', '2026-04-08', '2027-04-01'),
(56, 29, NULL, '2026-05-01', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-05-04', '2027-05-01'),
(57, 30, NULL, '2026-05-10', 'DaiDien', 'DaDangKy', 'ChuTroLamGiup', '2026-05-13', '2027-05-10'),
(58, 30, NULL, '2026-05-10', 'ThanhVien', 'DaDangKy', 'TuLam', '2026-05-19', '2027-05-10'),
(59, 30, NULL, '2026-10-14', 'ThanhVien', 'ChuaDangKy', NULL, NULL, NULL),
(60, 34, '2026-08-30', '2025-08-30', 'DaiDien', 'DaHuyTamTru', 'TuLam', '2025-09-02', '2026-08-30'),
(61, 35, '2026-10-04', '2026-11-29', 'DaiDien', 'DaHuyTamTru', 'ChuTroLamGiup', '2025-11-03', '2026-11-20'),
(62, 35, '2026-10-04', '2026-11-29', 'ThanhVien', 'DaHuyTamTru', 'ChuTroLamGiup', '2025-11-05', '2026-11-20');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `chitietphidichvu`
--

DROP TABLE IF EXISTS `chitietphidichvu`;
CREATE TABLE IF NOT EXISTS `chitietphidichvu` (
  `MaHDT` int UNSIGNED NOT NULL COMMENT 'Khóa ngoại trỏ về HopDongThue',
  `MaDV` int NOT NULL COMMENT 'Khóa ngoại trỏ về PhiDichVu',
  `SoLuong` int NOT NULL DEFAULT '1' COMMENT 'Số lượng sử dụng (VD: số xe máy, số gói)',
  PRIMARY KEY (`MaHDT`,`MaDV`),
  KEY `fk_2` (`MaDV`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `chitietphidichvu`
--

INSERT INTO `chitietphidichvu` (`MaHDT`, `MaDV`, `SoLuong`) VALUES
(1, 1, 1),
(1, 3, 1),
(1, 4, 1),
(2, 1, 1),
(2, 2, 1),
(2, 3, 1),
(2, 4, 2),
(3, 1, 1),
(3, 3, 1),
(3, 4, 1),
(4, 1, 1),
(4, 2, 1),
(4, 3, 1),
(4, 4, 2),
(5, 1, 1),
(5, 2, 1),
(5, 3, 1),
(5, 4, 1),
(6, 1, 1),
(6, 3, 1),
(6, 4, 1),
(7, 1, 1),
(7, 2, 1),
(7, 3, 1),
(7, 4, 2),
(8, 1, 1),
(8, 2, 1),
(8, 3, 1),
(8, 4, 3),
(10, 1, 1),
(10, 2, 1),
(10, 3, 1),
(10, 4, 2),
(11, 1, 1),
(11, 2, 1),
(11, 3, 1),
(11, 4, 2),
(12, 1, 1),
(12, 2, 1),
(12, 3, 1),
(12, 4, 1),
(13, 1, 1),
(13, 3, 1),
(13, 4, 2),
(14, 1, 1),
(14, 3, 1),
(14, 4, 1),
(15, 1, 1),
(15, 2, 1),
(15, 3, 1),
(15, 4, 2),
(16, 1, 1),
(16, 2, 1),
(16, 3, 1),
(16, 4, 2),
(17, 1, 1),
(17, 3, 1),
(17, 4, 1),
(18, 1, 1),
(18, 2, 1),
(18, 3, 1),
(18, 4, 2),
(19, 1, 1),
(19, 3, 1),
(19, 4, 2),
(20, 1, 1),
(20, 2, 1),
(20, 3, 1),
(21, 1, 1),
(21, 2, 1),
(21, 3, 1),
(21, 4, 2),
(22, 1, 1),
(22, 2, 1),
(22, 3, 1),
(22, 4, 3),
(23, 1, 1),
(23, 2, 1),
(23, 3, 1),
(23, 4, 1),
(24, 1, 1),
(24, 3, 1),
(24, 4, 2),
(25, 1, 1),
(25, 2, 1),
(25, 3, 1),
(25, 4, 3),
(26, 1, 1),
(26, 3, 1),
(26, 4, 1),
(27, 1, 1),
(27, 2, 1),
(27, 3, 1),
(27, 4, 2),
(28, 1, 1),
(28, 2, 1),
(28, 3, 1),
(28, 4, 2),
(29, 1, 1),
(29, 3, 1),
(29, 4, 1),
(30, 1, 1),
(30, 2, 1),
(30, 3, 1),
(30, 4, 2),
(31, 1, 1),
(31, 3, 1),
(31, 4, 1),
(32, 1, 1),
(32, 2, 1),
(32, 3, 1),
(32, 4, 2),
(33, 1, 1),
(33, 2, 1),
(33, 3, 1),
(33, 4, 1),
(34, 1, 1),
(34, 3, 1),
(34, 4, 1),
(35, 1, 1),
(35, 2, 1),
(35, 3, 1),
(35, 4, 2);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `chitiettienich`
--

DROP TABLE IF EXISTS `chitiettienich`;
CREATE TABLE IF NOT EXISTS `chitiettienich` (
  `MaPhong` int UNSIGNED NOT NULL,
  `MaTI` int UNSIGNED NOT NULL,
  PRIMARY KEY (`MaPhong`,`MaTI`),
  KEY `idx_ctti_mati` (`MaTI`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `chitiettienich`
--

INSERT INTO `chitiettienich` (`MaPhong`, `MaTI`) VALUES
(1, 1),
(2, 1),
(3, 1),
(4, 1),
(5, 1),
(6, 1),
(7, 1),
(8, 1),
(9, 1),
(10, 1),
(11, 1),
(12, 1),
(13, 1),
(14, 1),
(15, 1),
(16, 1),
(17, 1),
(18, 1),
(19, 1),
(20, 1),
(21, 1),
(22, 1),
(23, 1),
(24, 1),
(25, 1),
(26, 1),
(27, 1),
(28, 1),
(29, 1),
(30, 1),
(1, 2),
(2, 2),
(3, 2),
(5, 2),
(6, 2),
(7, 2),
(8, 2),
(9, 2),
(10, 2),
(12, 2),
(13, 2),
(15, 2),
(16, 2),
(18, 2),
(20, 2),
(21, 2),
(22, 2),
(23, 2),
(24, 2),
(25, 2),
(26, 2),
(27, 2),
(28, 2),
(29, 2),
(30, 2),
(3, 3),
(4, 3),
(6, 3),
(13, 3),
(16, 3),
(22, 3),
(23, 3),
(26, 3),
(28, 3),
(29, 3),
(1, 4),
(2, 4),
(3, 4),
(4, 4),
(5, 4),
(6, 4),
(7, 4),
(8, 4),
(9, 4),
(10, 4),
(11, 4),
(12, 4),
(13, 4),
(14, 4),
(15, 4),
(16, 4),
(17, 4),
(18, 4),
(19, 4),
(20, 4),
(21, 4),
(22, 4),
(23, 4),
(24, 4),
(25, 4),
(26, 4),
(27, 4),
(28, 4),
(29, 4),
(30, 4),
(2, 5),
(3, 5),
(5, 5),
(6, 5),
(8, 5),
(12, 5),
(13, 5),
(15, 5),
(16, 5),
(18, 5),
(19, 5),
(20, 5),
(23, 5),
(25, 5),
(26, 5),
(28, 5),
(1, 6),
(2, 6),
(3, 6),
(4, 6),
(5, 6),
(6, 6),
(7, 6),
(8, 6),
(9, 6),
(10, 6),
(11, 6),
(12, 6),
(13, 6),
(14, 6),
(15, 6),
(16, 6),
(17, 6),
(18, 6),
(19, 6),
(20, 6),
(21, 6),
(22, 6),
(23, 6),
(24, 6),
(25, 6),
(26, 6),
(27, 6),
(28, 6),
(29, 6),
(30, 6),
(1, 7),
(2, 7),
(3, 7),
(4, 7),
(5, 7),
(6, 7),
(7, 7),
(8, 7),
(9, 7),
(10, 7),
(11, 7),
(12, 7),
(13, 7),
(14, 7),
(15, 7),
(16, 7),
(17, 7),
(18, 7),
(19, 7),
(20, 7),
(21, 7),
(22, 7),
(23, 7),
(24, 7),
(25, 7),
(26, 7),
(27, 7),
(28, 7),
(29, 7),
(30, 7);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `datphong`
--

DROP TABLE IF EXISTS `datphong`;
CREATE TABLE IF NOT EXISTS `datphong` (
  `MaDP` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaTraCuu` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Mã biên lai đặt cọc công khai gửi qua Email (VD: DC20261124001)',
  `TokenTraCuu` varchar(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Token bảo mật gắn vào link xem/in hóa đơn cho khách không đăng nhập',
  `MaPhong` int UNSIGNED NOT NULL COMMENT 'Khóa ngoại nối thẳng tới phòng trọ (1 lượt đặt chỉ thuộc 1 phòng)',
  `HoTenKhach` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `SDT` varchar(15) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Email` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Email nhận hóa đơn xác nhận đặt cọc và hoàn tiền',
  `NgayHenXem` datetime NOT NULL COMMENT 'Ngày giờ khách hẹn đến xem phòng',
  `GhiChu` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `SoTienCoc` decimal(15,2) NOT NULL COMMENT 'Số tiền đặt cọc giữ phòng',
  `OrderCode` bigint UNSIGNED NOT NULL COMMENT 'Mã đơn hàng duy nhất đối soát với PayOS',
  `ThoiGianTao` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ThoiGianHetHanQR` datetime NOT NULL COMMENT 'Hạn quét mã QR (+15 phút)',
  `ThoiGianThanhToan` datetime DEFAULT NULL COMMENT 'Thời điểm PayOS báo nhận tiền thành công',
  `ThoiGianHetHanGiu` datetime DEFAULT NULL COMMENT 'Hạn giữ chỗ (+24h hoặc +48h sau khi thanh toán)',
  `TrangThai` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ChoThanhToan' COMMENT 'ChoThanhToan, DaDatCoc, DaHoanCoc_ChotThue, DaHoanCoc_KhongThue, QuaHanMatCoc, TrungLapCanHoan, DaHuy',
  `PhuongThucHoan` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'TienMat, ChuyenKhoan',
  `SoTienHoan` decimal(15,2) NOT NULL DEFAULT '0.00' COMMENT 'Số tiền thực tế đã hoàn cho khách',
  `ThoiGianHoanCoc` datetime DEFAULT NULL,
  `GhiChuHoanCoc` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `NguoiXuLy` int UNSIGNED DEFAULT NULL COMMENT 'MaND của Chủ trọ hoặc Quản lý cơ sở xác nhận hoàn cọc',
  PRIMARY KEY (`MaDP`),
  UNIQUE KEY `uk_datphong_matracuu` (`MaTraCuu`),
  UNIQUE KEY `uk_datphong_ordercode` (`OrderCode`),
  KEY `idx_datphong_maphong` (`MaPhong`),
  KEY `idx_datphong_sdt` (`SDT`),
  KEY `idx_datphong_trangthai` (`TrangThai`),
  KEY `idx_datphong_nguoixuly` (`NguoiXuLy`)
) ENGINE=InnoDB AUTO_INCREMENT=150001 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `datphong`
--

INSERT INTO `datphong` (`MaDP`, `MaTraCuu`, `TokenTraCuu`, `MaPhong`, `HoTenKhach`, `SDT`, `Email`, `NgayHenXem`, `GhiChu`, `SoTienCoc`, `OrderCode`, `ThoiGianTao`, `ThoiGianHetHanQR`, `ThoiGianThanhToan`, `ThoiGianHetHanGiu`, `TrangThai`, `PhuongThucHoan`, `SoTienHoan`, `ThoiGianHoanCoc`, `GhiChuHoanCoc`, `NguoiXuLy`) VALUES
(1, 'DC20260327001', '1f8a9c4b2d7e6051a3c9e8b4d2f0a111', 8, 'Lâm Thị Kim Ngân', '0912000019', 'kimngan.lam01@gmail.com', '2026-03-28 16:00:00', 'Ghé xem phòng cùng bạn', 300000.00, 260327090001, '2026-03-27 09:00:00', '2026-03-27 09:15:00', '2026-03-27 09:04:18', '2026-03-29 09:04:18', 'DaHoanCoc_ChotThue', 'TienMat', 300000.00, '2026-03-28 16:40:00', 'Hoàn tiền mặt 300k và lập hợp đồng', 2),
(2, 'DC20261014002', '2e7b8d5c3a6f7142b4d0f9c5e3a1b222', 9, 'Nguyễn Thảo Nhi', '0938445566', 'thaonhi.nguyen@gmail.com', '2026-10-15 17:30:00', 'Xem phòng sau giờ làm', 250000.00, 261014141002, '2026-10-14 14:10:00', '2026-10-14 14:25:00', '2026-10-14 14:13:05', '2026-10-16 14:13:05', 'DaHoanCoc_KhongThue', 'ChuyenKhoan', 250000.00, '2026-10-15 18:05:00', 'Khách không thuê, đã hoàn 100% qua MB Bank', 2),
(3, 'DC20261110003', '3d6c7e6d4b5a8233c5e1a0d6f4b2c333', 9, 'Võ Hoàng Long', '0977112299', 'hoanglong.vo@gmail.com', '2026-11-11 10:00:00', 'Xem phòng buổi sáng', 200000.00, 261110200003, '2026-11-10 20:00:00', '2026-11-10 20:15:00', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa thanh toán', NULL),
(4, 'DC20261115004', '4c5d6f7e5c4b9324d6f2b1e7a5c3d444', 19, 'Trương Quốc Việt', '0908776655', 'quocviet.truong@gmail.com', '2026-11-16 14:00:00', 'Xem phòng & bãi gửi xe', 200000.00, 261115110004, '2026-11-15 11:00:00', '2026-11-15 11:15:00', '2026-11-15 11:02:45', '2026-11-17 11:02:45', 'QuaHanMatCoc', NULL, 0.00, NULL, 'Quá 48 giờ khách không đến xem phòng', NULL),
(5, 'DC20261124005', '5b4e5a8f6d3c0415e7a3c2f8b6d4e555', 19, 'Phạm Minh Anh', '0356889900', 'minhanh.pham@gmail.com', '2026-11-25 15:00:00', 'Xem phòng cho 2 bạn nữ', 150000.00, 261124082005, '2026-11-24 08:20:00', '2026-11-24 08:35:00', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa thanh toán', NULL),
(6, 'DC20261124006', '6a3f4b907e2d1506f8b4d3a9c7e5f666', 29, 'Đặng Hữu Phúc', '0909334455', 'huuphuc.dang@gmail.com', '2026-11-25 18:00:00', 'Chiều mai tan học ghé xem phòng', 300000.00, 261124074506, '2026-11-24 07:40:00', '2026-11-24 07:55:00', '2026-11-24 07:45:00', '2026-11-26 07:45:00', 'QuaHanMatCoc', NULL, 0.00, NULL, 'Quá thời hạn giữ chỗ mà khách không đến xem phòng', NULL),
(7, 'DC20261124007', '792a3c018f1e2697a9c5e4b0d8f6a777', 29, 'Bùi Khánh Linh', '0944556677', 'khanhlinh.bui@gmail.com', '2026-11-25 17:00:00', 'Chuyển cọc giữ phòng P.309', 250000.00, 261124074507, '2026-11-24 07:41:00', '2026-11-24 07:56:00', '2026-11-24 07:45:04', NULL, 'DaHoanCoc_KhongThue', 'TienMat', 250000.00, '2026-11-30 10:14:14', 'Đã hoàn 100% tiền cọc do giao dịch trùng lặp', 1),
(8, 'DC20261123008', '881b2d12900f3788b0d6f5c1e9a7b888', 10, 'Huỳnh Tấn Lộc', '0918223344', 'tanloc.huynh@gmail.com', '2026-11-25 09:30:00', 'Đặt cọc giữ chỗ P.110', 500000.00, 261123101508, '2026-11-23 10:10:00', '2026-11-23 10:25:00', '2026-11-23 10:15:22', '2026-11-25 18:00:00', 'QuaHanMatCoc', NULL, 0.00, NULL, 'Quá thời hạn giữ chỗ mà khách không đến xem phòng', NULL),
(30001, 'DC202611247386', '32214cbee47e6ceb54d8f0a3a46b7f01b668d34008fa49449db17829ec4abbff', 19, 'Phạm Văn Nhật Nguyên', '0383193967', 'phamvannhatnguyen@gmail.com', '2026-11-30 22:00:00', NULL, 500000.00, 955255862605, '2026-11-24 13:06:26', '2026-11-24 13:21:26', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa thanh toán', NULL),
(30002, 'DC202611242798', 'd41d30b5685e34bee817213e5d5a31ae209ca665f1e04db328cfb1d93878ba6f', 19, 'Phạm Văn Nhật Nguyên', '0383193967', 'phamvannhatnguyen@gmail.com', '2026-11-30 22:00:00', NULL, 500000.00, 955256007008, '2026-11-24 13:06:40', '2026-11-24 13:21:40', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa thanh toán', NULL),
(30003, 'DC202611243939', 'a27591d7d69238909f06838a39de3c2941484c4743603799eba40fbfc146e040', 19, 'Phạm Văn Nhật Nguyên', '0383193967', 'phamvannhatnguyen@gmail.com', '2026-11-30 22:00:00', NULL, 500000.00, 955257480570, '2026-11-24 13:09:08', '2026-11-24 13:24:08', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa thanh toán', NULL),
(30004, 'DC202611246959', 'f6e9d3295247db7dd50282558436cc720ff0574a822069e1c692ba09e33d01ec', 19, 'Phạm Văn Nhật Nguyên', '0383193967', 'phamvannhatnguyen@gmail.com', '2026-11-30 22:00:00', NULL, 500000.00, 955262352281, '2026-11-24 13:17:15', '2026-11-24 13:32:15', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa thanh toán', NULL),
(60001, 'DC202611244899', '18b226ee016299384d5ba7cb3b9680a15d5c002493d3a31119bb927e6d6f7eb6', 19, 'Nhật Nguyên Phạm Văn', '0973902041', 'phamvannhatnguyen@gmail.com', '2026-11-30 20:00:00', NULL, 500000.00, 955284132238, '2026-11-24 13:53:33', '2026-11-24 14:08:33', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(90001, 'DC202611254280', 'c793b7e505c33c2763d66e1a1f9c0d3042da59497f5cdb4194888363e9ea513c', 9, 'Phạm Văn Nhật Nguyên', '0383193961', 'phamvannhatnguyen@gmail.com', '2026-11-26 09:00:00', NULL, 220000.00, 955749488125, '2026-11-25 02:49:08', '2026-11-25 03:04:08', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(90002, 'DC202611259513', '07f5732dce3b4ca64782ab308d24110ae08016c04095848a929c72fff5011bcd', 19, 'Phạm Văn Nhật Nguyên', '0383193961', 'phamvannhanguyen@gmail.com', '2026-11-26 09:00:00', NULL, 250000.00, 955753214376, '2026-11-25 02:55:21', '2026-11-25 03:10:21', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(120002, 'DC202611276217', '764242c8605cc3f34a481c0231f839db1cb8a690005819315eca428adc61df7d', 9, 'Phạm Văn Nhật Nguyên', '0383193962', 'phamvannhatnguyen@gmail.com', '2026-12-01 09:30:00', NULL, 2000.00, 957513087167, '2026-11-27 10:48:29', '2026-11-27 11:03:29', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(120003, 'DC202611275346', '252c67ad84d3c463079965a34ba7b89e61ef58ce47df6a7a454b2aa15a7ee125', 9, 'Phạm Văn Nhật Nguyên', '0383193061', 'phamvannhatnguyen@gmail.com', '2026-12-01 09:30:00', NULL, 2000.00, 957513618270, '2026-11-27 10:49:22', '2026-11-27 11:04:22', '2026-11-27 10:49:44', '2026-11-29 10:49:44', 'DaHoanCoc_ChotThue', 'TienMat', 2000.00, '2026-11-27 11:19:41', 'Hoàn 100% cọc giữ chỗ (2.000đ) và lập hợp đồng thuê phòng P.109', 2),
(120004, 'DC202611275248', '3cd1157a393c05a27e4d7042f99174664590916e76c93cbb3d5a41177fc0dbf7', 19, 'Phạm Nhật Vượng', '0338319361', 'phamvannhatnguyen@gmail.com', '2026-12-02 10:00:00', NULL, 2000.00, 957536178368, '2026-11-27 11:26:58', '2026-11-27 11:41:58', '2026-11-27 11:27:25', '2026-11-29 11:27:25', 'DaHoanCoc_KhongThue', 'TienMat', 2000.00, '2026-11-27 11:53:01', 'Khách xem phòng không thuê, đã hoàn 100% cọc giữ chỗ (2.000đ)', 3),
(120005, 'DC202611275737', '6bb96335b96bcf042e3dc17392b12c2d1a7e4fa1775b0d4753047b842617f8f0', 19, 'Phạm Văn Nhật Nguyên', '0383163971', 'phamvannhantguyen@gmail.com', '2026-11-29 14:00:00', NULL, 2000.00, 957552341565, '2026-11-27 11:53:55', '2026-11-27 12:08:55', '2026-11-27 11:54:18', '2026-11-29 11:54:18', 'DaHoanCoc_KhongThue', 'TienMat', 2000.00, '2026-11-27 12:25:05', 'Khách xem phòng không thuê, đã hoàn 100% cọc giữ chỗ (2.000đ)', 3),
(120006, 'DC202611279170', '122c26ea28f7c8f9c05c21fb6bcd53929cac2950901934d33cf31eb380ad0dfa', 19, 'Phạm Văn Nhật Nguyên', '0383198961', 'phamvannhatnguyen@gmail.com', '2026-11-30 11:00:00', NULL, 2000.00, 957571498974, '2026-11-27 12:25:50', '2026-11-27 12:40:50', '2026-11-27 12:26:13', '2026-11-29 12:26:13', 'DaHoanCoc_KhongThue', 'TienMat', 2000.00, '2026-11-27 12:44:54', 'Khách xem phòng không thuê, đã hoàn 100% cọc giữ chỗ (2.000đ)', 3),
(120007, 'DC202611276490', '3ec163cdd868fb9431eaae3364c075a628049459406f52c0a1ee090f51b68a98', 29, 'Phạm Văn Nhật Nguyên', '0938319361', 'phamvannhanguyen@gmail.com', '2026-11-28 09:00:00', NULL, 1000.00, 957576351393, '2026-11-27 12:33:56', '2026-11-27 12:48:56', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(120008, 'DC202611272619', 'd7e01668aceabbe8ccedf29b7af18db5bc93b81425b0d83ac4d2a546458d4738', 19, 'Phạm Văn Nhật Nguyên', '0383198861', 'phamvannhatnguyen@gmail.com', '2026-11-27 14:00:00', NULL, 2000.00, 957584094502, '2026-11-27 12:46:50', '2026-11-27 13:01:50', '2026-11-27 12:47:13', '2026-11-29 12:47:13', 'DaHoanCoc_KhongThue', 'TienMat', 2000.00, '2026-11-27 12:52:50', 'Khách xem phòng không thuê, đã hoàn 100% cọc giữ chỗ (2.000đ)', 3),
(120009, 'DC202611279904', 'f7fe6afecd3aeb2dd36251650805380bd6fa83de5cea9c9528e0df02004555b2', 19, 'Phạm Văn Nhật Nguyên', '0383196761', 'phamvannhatnguyen@gmail.com', '2026-11-28 09:00:00', NULL, 2000.00, 957588377503, '2026-11-27 12:53:57', '2026-11-27 13:08:57', '2026-11-27 12:54:21', '2026-11-29 12:54:21', 'DaHoanCoc_ChotThue', 'TienMat', 2000.00, '2026-11-28 10:34:05', 'Hoàn 100% cọc giữ chỗ (2.000đ) và lập hợp đồng thuê phòng P.209', 3),
(120010, 'DC202611286452', '6be9d86c681129ea35ebde5416b9c1fc3b9dab7ccfe0ccbaab2b6ac88df4c5ca', 29, 'Ngọc Phan', '0932154685', 'ptbngoc04122002@gmail.com', '2026-11-29 09:00:00', NULL, 1000.00, 958340643749, '2026-11-28 09:47:44', '2026-11-28 10:02:44', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(120011, 'DC202611282893', '63b60516926a2646cd231aa67bff1eaa75cca6e0d80f1cfea480a5c6daa7ca65', 29, 'Phạm Văn Nhật Nguyên', '0383196661', 'phamvannhatnguyen@gmail.com', '2026-12-02 09:30:00', NULL, 330000.00, 958367973347, '2026-11-28 10:33:17', '2026-11-28 10:48:17', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(120012, 'DC202611308242', 'dee78e2ebddf0a530a2ca72469eadf8557b20e6b5e5a9935ce8a420669833708', 9, 'Phạm Văn Nhật Nguyên', '0383196361', 'phamvannhanguyen@gmail.com', '2026-12-01 09:00:00', NULL, 330000.00, 960078654959, '2026-11-30 10:04:25', '2026-11-30 10:19:25', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL),
(120013, 'DC202611307516', '37897fee8b4b394258587543e6db246a7d2cc06f171af26ffb35705d405473fe', 10, 'Nhật Nguyên Phạm Văn', '0383199361', 'phamvannhatnguyen@gmail.com', '2026-12-01 10:00:00', NULL, 345000.00, 960079306901, '2026-11-30 10:05:30', '2026-11-30 10:20:30', '2026-11-30 10:06:03', '2026-12-02 10:06:03', 'DaDatCoc', NULL, 0.00, NULL, NULL, NULL),
(120014, 'DC202611308062', 'f5247e152d6c7a27a134185a0ecd10bdb0753e91f4871bf98cb3f0b209cd3480', 9, 'A b', '0381232222', 'ntquynhdu@gmail.com', '2026-12-01 09:00:00', NULL, 330000.00, 960098546617, '2026-11-30 10:37:34', '2026-11-30 10:52:34', NULL, NULL, 'DaHuy', NULL, 0.00, NULL, 'Tự động hủy do quá 15 phút chưa hoàn tất thanh toán', NULL);

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `giadiennuoc`
--

DROP TABLE IF EXISTS `giadiennuoc`;
CREATE TABLE IF NOT EXISTS `giadiennuoc` (
  `MaGia` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `GiaDien` decimal(12,2) NOT NULL DEFAULT '0.00',
  `GiaNuoc` decimal(12,2) NOT NULL DEFAULT '0.00',
  `NgayApDung` date NOT NULL,
  PRIMARY KEY (`MaGia`)
) ENGINE=InnoDB AUTO_INCREMENT=30002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `giadiennuoc`
--

INSERT INTO `giadiennuoc` (`MaGia`, `GiaDien`, `GiaNuoc`, `NgayApDung`) VALUES
(1, 3500.00, 15000.00, '2025-01-01'),
(2, 3800.00, 18000.00, '2026-08-01');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `hoadon`
--

DROP TABLE IF EXISTS `hoadon`;
CREATE TABLE IF NOT EXISTS `hoadon` (
  `MaHD` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaCS` int UNSIGNED NOT NULL,
  `MaPhong` int UNSIGNED NOT NULL,
  `MaGia` int UNSIGNED NOT NULL,
  `TienPhong` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TienDien` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TienNuoc` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TienPhuPhi` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TienPhatSinh` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TongTien` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TienDaTra` decimal(12,2) NOT NULL DEFAULT '0.00',
  `NgayTinh` date NOT NULL,
  PRIMARY KEY (`MaHD`),
  KEY `idx_hoadon_macs` (`MaCS`),
  KEY `idx_hoadon_maphong` (`MaPhong`),
  KEY `idx_hoadon_magia` (`MaGia`)
) ENGINE=InnoDB AUTO_INCREMENT=120002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `hoadon`
--

INSERT INTO `hoadon` (`MaHD`, `MaCS`, `MaPhong`, `MaGia`, `TienPhong`, `TienDien`, `TienNuoc`, `TienPhuPhi`, `TienPhatSinh`, `TongTien`, `TienDaTra`, `NgayTinh`) VALUES
(1, 1, 1, 2, 2200000.00, 228000.00, 72000.00, 180000.00, 0.00, 2680000.00, 2680000.00, '2026-09-29'),
(2, 2, 2, 2, 2300000.00, 304000.00, 108000.00, 220000.00, 0.00, 2932000.00, 2932000.00, '2026-09-29'),
(3, 3, 3, 2, 2500000.00, 380000.00, 144000.00, 220000.00, 50000.00, 3294000.00, 3294000.00, '2026-09-29'),
(4, 4, 4, 2, 2000000.00, 190000.00, 54000.00, 180000.00, 0.00, 2424000.00, 2424000.00, '2026-09-29'),
(5, 5, 5, 2, 2300000.00, 285000.00, 90000.00, 220000.00, 120000.00, 3015000.00, 2000000.00, '2026-09-29'),
(6, 6, 6, 2, 2500000.00, 342000.00, 126000.00, 220000.00, 0.00, 3188000.00, 3188000.00, '2026-09-29'),
(7, 7, 7, 2, 2200000.00, 190000.00, 54000.00, 180000.00, 0.00, 2624000.00, 2624000.00, '2026-09-29'),
(8, 8, 8, 2, 2300000.00, 304000.00, 108000.00, 220000.00, 0.00, 2932000.00, 1500000.00, '2026-09-29'),
(9, 9, 11, 2, 1900000.00, 190000.00, 54000.00, 180000.00, 0.00, 2324000.00, 2324000.00, '2026-09-29'),
(10, 10, 12, 2, 2100000.00, 285000.00, 90000.00, 220000.00, 0.00, 2695000.00, 2695000.00, '2026-09-29'),
(11, 11, 13, 2, 2300000.00, 342000.00, 126000.00, 220000.00, 80000.00, 3068000.00, 3068000.00, '2026-09-29'),
(12, 12, 14, 2, 1900000.00, 171000.00, 54000.00, 180000.00, 0.00, 2305000.00, 2305000.00, '2026-09-29'),
(13, 13, 15, 2, 2200000.00, 266000.00, 90000.00, 220000.00, 0.00, 2776000.00, 1776000.00, '2026-09-29'),
(14, 14, 16, 2, 2400000.00, 342000.00, 108000.00, 220000.00, 0.00, 3070000.00, 3070000.00, '2026-09-29'),
(15, 15, 17, 2, 2000000.00, 171000.00, 54000.00, 180000.00, 0.00, 2405000.00, 0.00, '2026-09-29'),
(16, 16, 18, 2, 2200000.00, 247000.00, 90000.00, 220000.00, 150000.00, 2907000.00, 2907000.00, '2026-09-29'),
(17, 17, 20, 2, 2300000.00, 361000.00, 144000.00, 220000.00, 0.00, 3025000.00, 3025000.00, '2026-09-29'),
(18, 18, 21, 2, 2300000.00, 228000.00, 72000.00, 180000.00, 0.00, 2780000.00, 2780000.00, '2026-09-29'),
(19, 19, 22, 2, 2400000.00, 285000.00, 90000.00, 220000.00, 0.00, 2995000.00, 2995000.00, '2026-09-29'),
(20, 20, 23, 2, 2500000.00, 361000.00, 126000.00, 220000.00, 100000.00, 3307000.00, 2307000.00, '2026-09-29'),
(21, 21, 24, 2, 2100000.00, 190000.00, 54000.00, 180000.00, 0.00, 2524000.00, 2524000.00, '2026-09-29'),
(22, 22, 25, 2, 2300000.00, 266000.00, 90000.00, 220000.00, 0.00, 2876000.00, 2876000.00, '2026-09-29'),
(23, 23, 26, 2, 2500000.00, 323000.00, 108000.00, 220000.00, 0.00, 3151000.00, 3151000.00, '2026-09-29'),
(24, 24, 27, 2, 2200000.00, 171000.00, 54000.00, 180000.00, 0.00, 2605000.00, 0.00, '2026-09-29'),
(25, 25, 28, 2, 2400000.00, 323000.00, 108000.00, 220000.00, 0.00, 3051000.00, 3051000.00, '2026-09-29'),
(26, 26, 1, 2, 2200000.00, 247000.00, 72000.00, 180000.00, 0.00, 2699000.00, 2699000.00, '2026-10-18'),
(27, 27, 2, 2, 2300000.00, 323000.00, 108000.00, 220000.00, 0.00, 2951000.00, 0.00, '2026-10-18'),
(28, 28, 3, 2, 2500000.00, 418000.00, 162000.00, 220000.00, 0.00, 3300000.00, 0.00, '2026-10-18'),
(29, 31, 11, 2, 1900000.00, 209000.00, 72000.00, 180000.00, 0.00, 2361000.00, 2361000.00, '2026-10-18'),
(30, 32, 12, 2, 2100000.00, 285000.00, 90000.00, 220000.00, 0.00, 2695000.00, 1500000.00, '2026-10-18'),
(31, 33, 13, 2, 2300000.00, 361000.00, 144000.00, 220000.00, 0.00, 3025000.00, 0.00, '2026-10-18'),
(32, 36, 21, 2, 2300000.00, 228000.00, 72000.00, 180000.00, 0.00, 2780000.00, 2780000.00, '2026-10-18'),
(33, 37, 22, 2, 2400000.00, 285000.00, 90000.00, 220000.00, 0.00, 2995000.00, 0.00, '2026-10-18'),
(34, 38, 23, 2, 2500000.00, 380000.00, 144000.00, 220000.00, 0.00, 3244000.00, 0.00, '2026-10-18'),
(30003, 30, 5, 2, 2300000.00, 285000.00, 90000.00, 480000.00, 0.00, 3155000.00, 0.00, '2026-11-10'),
(30004, 30002, 1, 2, 2250000.00, 3800.00, 18000.00, 330000.00, 0.00, 2601800.00, 0.00, '2026-11-10'),
(30005, 30003, 2, 2, 2300000.00, 0.00, 0.00, 480000.00, 0.00, 2780000.00, 0.00, '2026-11-10'),
(30006, 30004, 3, 2, 2500000.00, 0.00, 0.00, 580000.00, 0.00, 3080000.00, 0.00, '2026-11-10'),
(30008, 30007, 6, 2, 2500000.00, 0.00, 0.00, 480000.00, 0.00, 2980000.00, 0.00, '2026-11-10'),
(30009, 30008, 7, 2, 2200000.00, 0.00, 0.00, 380000.00, 0.00, 2580000.00, 0.00, '2026-11-10'),
(30010, 30009, 8, 2, 2300000.00, 0.00, 0.00, 430000.00, 0.00, 2730000.00, 0.00, '2026-11-10'),
(30012, 30005, 4, 2, 10000.00, 0.00, 0.00, 0.00, 0.00, 10000.00, 10000.00, '2026-11-10'),
(90002, 39, 24, 2, 2100000.00, 190000.00, 54000.00, 330000.00, 0.00, 2674000.00, 2674000.00, '2026-10-29'),
(90003, 40, 25, 2, 2300000.00, 285000.00, 90000.00, 480000.00, 0.00, 3155000.00, 0.00, '2026-10-29'),
(90004, 60012, 21, 2, 2300000.00, 3800.00, 0.00, 380000.00, 0.00, 2683800.00, 0.00, '2026-11-29'),
(90005, 60013, 22, 2, 2400000.00, 114000.00, 18000.00, 430000.00, 0.00, 2962000.00, 0.00, '2026-11-29'),
(90006, 60014, 23, 2, 2500000.00, 19000.00, 90000.00, 580000.00, 0.00, 3189000.00, 0.00, '2026-11-29'),
(90007, 60015, 24, 2, 2100000.00, 38000.00, 36000.00, 330000.00, 0.00, 2504000.00, 0.00, '2026-11-29'),
(90008, 60016, 25, 2, 2300000.00, 30400.00, 18000.00, 480000.00, 0.00, 2828400.00, 0.00, '2026-11-29'),
(90009, 60017, 26, 2, 2500000.00, 3800.00, 18000.00, 480000.00, 0.00, 3001800.00, 0.00, '2026-11-29'),
(90010, 60018, 27, 2, 2200000.00, 11400.00, 90000.00, 330000.00, 0.00, 2631400.00, 0.00, '2026-11-29'),
(90011, 60019, 28, 2, 2400000.00, 19000.00, 54000.00, 480000.00, 0.00, 2953000.00, 0.00, '2026-11-29'),
(90012, 60021, 30, 2, 2300000.00, 19000.00, 18000.00, 480000.00, 0.00, 2817000.00, 0.00, '2026-11-29'),
(90013, 60002, 11, 2, 1900000.00, 3800.00, 18000.00, 330000.00, 0.00, 2251800.00, 0.00, '2026-11-29'),
(90014, 60003, 12, 2, 2100000.00, 3800.00, 0.00, 480000.00, 0.00, 2583800.00, 0.00, '2026-11-29'),
(90015, 60004, 13, 2, 2300000.00, 0.00, 18000.00, 480000.00, 0.00, 2798000.00, 0.00, '2026-11-29'),
(90016, 60005, 14, 2, 2300000.00, 3800.00, 18000.00, 330000.00, 0.00, 2651800.00, 0.00, '2026-11-29'),
(90017, 60006, 15, 2, 2200000.00, 7600.00, 18000.00, 480000.00, 0.00, 2705600.00, 0.00, '2026-11-29'),
(90018, 60007, 16, 2, 2400000.00, 342000.00, 36000.00, 430000.00, 0.00, 3208000.00, 0.00, '2026-11-29'),
(90019, 60008, 17, 2, 2000000.00, 285000.00, 18000.00, 280000.00, 0.00, 2583000.00, 0.00, '2026-11-29'),
(90020, 60009, 18, 2, 2200000.00, 19000.00, 54000.00, 480000.00, 0.00, 2753000.00, 0.00, '2026-11-29'),
(90021, 60011, 20, 2, 2300000.00, 3800.00, 36000.00, 580000.00, 0.00, 2919800.00, 2000000.00, '2026-11-29'),
(90022, 90002, 6, 2, 2500000.00, 38000.00, 36000.00, 480000.00, 0.00, 3054000.00, 0.00, '2026-10-01'),
(90023, 90003, 7, 2, 2200000.00, 418000.00, 18000.00, 380000.00, 0.00, 3016000.00, 0.00, '2026-10-01'),
(90024, 90004, 8, 2, 2300000.00, 380000.00, 90000.00, 430000.00, 0.00, 3200000.00, 0.00, '2026-10-01'),
(90025, 34, 14, 2, 2300000.00, 171000.00, 54000.00, 330000.00, 0.00, 2855000.00, 0.00, '2026-10-01'),
(90026, 35, 15, 2, 2200000.00, 285000.00, 90000.00, 480000.00, 0.00, 3055000.00, 0.00, '2026-10-01'),
(90027, 90012, 16, 2, 2400000.00, 380000.00, 18000.00, 430000.00, 0.00, 3228000.00, 0.00, '2026-10-01'),
(90028, 90013, 17, 2, 2000000.00, 1140000.00, 108000.00, 280000.00, 0.00, 3528000.00, 0.00, '2026-10-01'),
(90029, 90014, 18, 2, 2200000.00, 76000.00, 324000.00, 480000.00, 0.00, 3080000.00, 0.00, '2026-10-01'),
(90030, 90016, 20, 2, 2300000.00, 190000.00, 198000.00, 580000.00, 0.00, 3268000.00, 0.00, '2026-10-01'),
(90031, 90007, 26, 2, 2500000.00, 15200.00, 108000.00, 480000.00, 0.00, 3103200.00, 0.00, '2026-10-01'),
(90032, 90008, 27, 2, 2200000.00, 3800.00, 540000.00, 330000.00, 0.00, 3073800.00, 0.00, '2026-10-01'),
(90033, 90009, 28, 2, 2400000.00, 19000.00, 72000.00, 480000.00, 0.00, 2971000.00, 0.00, '2026-10-01');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `hopdongthue`
--

DROP TABLE IF EXISTS `hopdongthue`;
CREATE TABLE IF NOT EXISTS `hopdongthue` (
  `MaHDT` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaPhong` int UNSIGNED NOT NULL,
  `MaHDTCu` int UNSIGNED DEFAULT NULL,
  `NgayBD` date NOT NULL,
  `NgayKT` date NOT NULL,
  `NgayKy` date NOT NULL,
  `TienCoc` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TrangThai` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ConHieuLuc' COMMENT 'ConHieuLuc, HetHan, DaHuy',
  PRIMARY KEY (`MaHDT`),
  KEY `idx_hdt_maphong` (`MaPhong`),
  KEY `idx_hdt_mahdtcu` (`MaHDTCu`)
) ENGINE=InnoDB AUTO_INCREMENT=30002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `hopdongthue`
--

INSERT INTO `hopdongthue` (`MaHDT`, `MaPhong`, `MaHDTCu`, `NgayBD`, `NgayKT`, `NgayKy`, `TienCoc`, `TrangThai`) VALUES
(1, 1, NULL, '2025-01-05', '2026-01-05', '2025-01-03', 2000000.00, 'HetHan'),
(2, 2, NULL, '2025-02-01', '2026-02-01', '2025-01-28', 2200000.00, 'HetHan'),
(3, 11, NULL, '2025-01-10', '2026-01-10', '2025-01-08', 1800000.00, 'HetHan'),
(4, 12, NULL, '2025-03-01', '2026-03-01', '2025-02-25', 2000000.00, 'HetHan'),
(5, 21, NULL, '2025-02-01', '2026-02-01', '2025-01-29', 2200000.00, 'HetHan'),
(6, 1, 1, '2026-01-06', '2027-01-06', '2026-01-05', 2200000.00, 'ConHieuLuc'),
(7, 2, 2, '2026-02-02', '2027-02-02', '2026-02-01', 2300000.00, 'ConHieuLuc'),
(8, 3, NULL, '2026-01-10', '2027-01-10', '2026-01-08', 2500000.00, 'ConHieuLuc'),
(9, 4, NULL, '2026-11-10', '2027-01-31', '2026-11-10', 2000000.00, 'ConHieuLuc'),
(10, 5, NULL, '2026-02-15', '2027-02-15', '2026-02-12', 2300000.00, 'ConHieuLuc'),
(11, 6, NULL, '2026-03-01', '2027-03-01', '2026-02-27', 2500000.00, 'ConHieuLuc'),
(12, 7, NULL, '2026-03-10', '2027-03-10', '2026-03-08', 2200000.00, 'ConHieuLuc'),
(13, 8, NULL, '2026-04-01', '2027-04-01', '2026-03-29', 2300000.00, 'ConHieuLuc'),
(14, 11, 3, '2026-01-11', '2027-01-11', '2026-01-10', 1900000.00, 'ConHieuLuc'),
(15, 12, 4, '2026-03-02', '2027-03-02', '2026-03-01', 2100000.00, 'ConHieuLuc'),
(16, 13, NULL, '2026-01-15', '2027-01-15', '2026-01-12', 2300000.00, 'ConHieuLuc'),
(17, 14, NULL, '2026-02-01', '2027-02-01', '2026-01-28', 1900000.00, 'ConHieuLuc'),
(18, 15, NULL, '2026-02-20', '2027-02-20', '2026-02-18', 2200000.00, 'ConHieuLuc'),
(19, 16, NULL, '2026-03-05', '2027-03-05', '2026-03-03', 2400000.00, 'ConHieuLuc'),
(20, 17, NULL, '2026-04-01', '2027-04-01', '2026-03-28', 2000000.00, 'ConHieuLuc'),
(21, 18, NULL, '2026-04-10', '2027-04-10', '2026-04-08', 2200000.00, 'ConHieuLuc'),
(22, 20, NULL, '2026-05-01', '2027-05-01', '2026-04-28', 2300000.00, 'ConHieuLuc'),
(23, 21, 5, '2026-02-02', '2027-02-02', '2026-02-01', 2300000.00, 'ConHieuLuc'),
(24, 22, NULL, '2026-01-01', '2027-01-01', '2025-12-28', 2400000.00, 'ConHieuLuc'),
(25, 23, NULL, '2026-02-01', '2027-02-01', '2026-01-29', 2500000.00, 'ConHieuLuc'),
(26, 24, NULL, '2026-03-01', '2027-03-01', '2026-02-26', 2100000.00, 'ConHieuLuc'),
(27, 25, NULL, '2026-03-15', '2027-03-15', '2026-03-12', 2300000.00, 'ConHieuLuc'),
(28, 26, NULL, '2026-04-01', '2027-04-01', '2026-03-29', 2500000.00, 'ConHieuLuc'),
(29, 27, NULL, '2026-05-01', '2027-05-01', '2026-04-29', 2200000.00, 'ConHieuLuc'),
(30, 28, NULL, '2026-05-10', '2027-05-10', '2026-05-08', 2400000.00, 'ConHieuLuc'),
(31, 9, NULL, '2025-09-01', '2026-09-01', '2025-08-28', 2200000.00, 'HetHan'),
(32, 10, NULL, '2025-10-01', '2026-10-01', '2025-09-29', 2300000.00, 'HetHan'),
(33, 19, NULL, '2025-08-01', '2026-08-01', '2025-07-29', 2000000.00, 'HetHan'),
(34, 29, NULL, '2025-08-30', '2026-08-30', '2025-08-27', 2200000.00, 'ConHieuLuc'),
(35, 30, NULL, '2026-11-29', '2028-10-29', '2025-10-27', 2300000.00, 'ConHieuLuc');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `khutro`
--

DROP TABLE IF EXISTS `khutro`;
CREATE TABLE IF NOT EXISTS `khutro` (
  `MaKhu` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaND` int UNSIGNED NOT NULL,
  `TenKhu` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MoTa` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `DiaChi` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MatKhau` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MaMoCua` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`MaKhu`),
  UNIQUE KEY `uq_khutro_mamocua` (`MaMoCua`),
  KEY `idx_khutro_mand` (`MaND`)
) ENGINE=InnoDB AUTO_INCREMENT=60002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `khutro`
--

INSERT INTO `khutro` (`MaKhu`, `MaND`, `TenKhu`, `MoTa`, `DiaChi`, `MatKhau`, `MaMoCua`) VALUES
(1, 2, 'Cơ sở 1 - Tạ Quang Bửu', 'Khu trọ sinh viên gần cầu Chánh Hưng, thoáng mát, gần chợ và trạm xe buýt', 'Số 854 Tạ Quang Bửu, Phường 5, Quận 8, TP.HCM', '$2b$10$1brpbYTw2.d5RPI22rXiqOputHZrTI7XJHaunDwtl.j7ckSAOCqkK', 'f99215affc9e212df11a0262d113db578df50d0fd4150e584101245a90404b43'),
(2, 3, 'Cơ sở 2 - Hưng Long', 'Khu trọ yên tĩnh, phòng có gác lửng rộng, giá bình dân cho sinh viên và người đi làm', 'Đường Đoàn Nguyễn Tuấn, Xã Hưng Long, Huyện Bình Chánh, TP.HCM', '$2b$10$Vl6rePP1LoRgkQPb/xKhBu68TW7YCJ4T/CSnYQtjH6YEJpJjjgCRC', '099348040958721115cd59d3c929980bb3cf35dbc0b385ce0342d69a23ecd9f0'),
(3, 4, 'Cơ sở 3 - Nguyễn Thị Thập', 'Khu trọ gần ĐH Tôn Đức Thắng và ĐH Tài chính - Marketing, đầy đủ tiện nghi', 'Hẻm 420 Nguyễn Thị Thập, Phường Tân Quy, Quận 7, TP.HCM', '$2b$10$v9t7jFSdEOmY8pYp3QW1ruC0uzAu4Jy5mKWrsGRvoRLNX0rDh3F.i', 'a036f69cd37704a8bb3486bc17957f49d75b6843b3c6aef04471e9f480c68ed9');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `lichsuthe`
--

DROP TABLE IF EXISTS `lichsuthe`;
CREATE TABLE IF NOT EXISTS `lichsuthe` (
  `MaLS` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaThe` int UNSIGNED NOT NULL,
  `NgayQuetThe` date NOT NULL,
  `GioQuetThe` time NOT NULL,
  PRIMARY KEY (`MaLS`),
  KEY `idx_lichsuthe_mathe` (`MaThe`)
) ENGINE=InnoDB AUTO_INCREMENT=596622 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `lichsuthe`
--

INSERT INTO `lichsuthe` (`MaLS`, `MaThe`, `NgayQuetThe`, `GioQuetThe`) VALUES
(30003, 30006, '2026-11-25', '07:36:41'),
(30004, 30006, '2026-11-25', '07:37:02'),
(30005, 30006, '2026-11-25', '07:40:21'),
(30006, 30006, '2026-11-25', '07:44:33'),
(30007, 30006, '2026-11-25', '07:44:48'),
(30008, 30006, '2026-11-25', '07:46:34'),
(60002, 30006, '2026-11-25', '12:56:19'),
(60003, 30006, '2026-11-25', '12:56:43'),
(60004, 30006, '2026-11-25', '13:00:05'),
(60005, 30006, '2026-11-25', '13:13:46'),
(60006, 30006, '2026-11-25', '13:16:34'),
(90002, 30006, '2026-11-25', '13:26:09'),
(90003, 30006, '2026-11-25', '13:27:38'),
(120002, 30006, '2026-11-25', '13:37:56'),
(120003, 18, '2026-11-25', '13:39:00'),
(566622, 30006, '2026-11-27', '13:39:59'),
(566623, 30006, '2026-11-27', '13:40:49'),
(566624, 30006, '2026-11-27', '13:44:56'),
(566625, 30006, '2026-11-27', '13:45:21'),
(566626, 30006, '2026-11-27', '13:45:26'),
(566627, 30006, '2026-11-27', '13:45:31'),
(566628, 30006, '2026-11-27', '13:45:36'),
(566629, 30006, '2026-11-27', '13:51:28'),
(566630, 30006, '2026-11-29', '17:20:21'),
(566631, 30006, '2026-11-29', '17:26:11'),
(566632, 43, '2026-11-29', '17:41:38'),
(566633, 18, '2026-11-29', '17:46:04'),
(566634, 30006, '2026-11-29', '17:46:17'),
(566635, 18, '2026-11-29', '17:46:49'),
(566636, 30006, '2026-11-29', '19:52:25'),
(566637, 30006, '2026-11-29', '19:53:37'),
(566638, 30006, '2026-11-29', '19:55:08'),
(566639, 43, '2026-11-29', '19:56:21'),
(566640, 30006, '2026-11-29', '20:03:04'),
(566641, 30006, '2026-11-29', '20:03:34'),
(566642, 30006, '2026-11-29', '20:04:10'),
(566643, 30006, '2026-11-29', '20:05:19'),
(566644, 30006, '2026-11-29', '20:05:38'),
(566645, 30006, '2026-11-29', '20:08:14'),
(566646, 43, '2026-11-29', '20:15:49'),
(566647, 43, '2026-11-29', '20:18:21'),
(566648, 30006, '2026-11-30', '08:29:40'),
(566649, 30006, '2026-11-30', '08:31:27'),
(566650, 30006, '2026-11-30', '17:54:01'),
(566651, 30006, '2026-11-30', '17:54:48'),
(566652, 4, '2026-11-30', '17:57:38'),
(566653, 43, '2026-11-30', '18:57:14'),
(566654, 43, '2026-11-30', '19:01:48'),
(566655, 43, '2026-11-30', '19:06:28');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `loaithongbao`
--

DROP TABLE IF EXISTS `loaithongbao`;
CREATE TABLE IF NOT EXISTS `loaithongbao` (
  `MaLTB` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `TenLTB` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MoTa` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`MaLTB`)
) ENGINE=InnoDB AUTO_INCREMENT=90002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `loaithongbao`
--

INSERT INTO `loaithongbao` (`MaLTB`, `TenLTB`, `MoTa`) VALUES
(1, 'Thông báo chung', 'Nội quy, lịch cúp điện nước, kiểm tra PCCC định kỳ'),
(2, 'Hóa đơn & Thanh toán', 'Nhắc nhở đóng tiền phòng, xác nhận thanh toán'),
(3, 'Tạm trú & Hợp đồng', 'Thông báo hết hạn tạm trú, gia hạn tạm trú và hợp đồng'),
(4, 'Phản ánh & Sửa chữa', 'Khách báo hỏng thiết bị hoặc phản ánh sinh hoạt'),
(5, 'Tư vấn thuê trọ', 'Tin nhắn hỏi thông tin phòng trống từ khách mới'),
(6, 'Đặt cọc giữ phòng', 'Thông báo khi có khách thanh toán cọc giữ chỗ hoặc đơn hết hạn giữ phòng');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `nguoidung`
--

DROP TABLE IF EXISTS `nguoidung`;
CREATE TABLE IF NOT EXISTS `nguoidung` (
  `MaND` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `TenTK` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MatKhau` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Quyen` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'KhachThue' COMMENT 'ChuTro, KhachThue, Admin',
  PRIMARY KEY (`MaND`),
  UNIQUE KEY `TenTK` (`TenTK`)
) ENGINE=InnoDB AUTO_INCREMENT=30002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `nguoidung`
--

INSERT INTO `nguoidung` (`MaND`, `TenTK`, `MatKhau`, `Quyen`) VALUES
(1, 'xt260000@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'ChuTro'),
(2, 'xt260001@thexomtro.com.vn', '$2b$10$HgxVq7JQ6Bh/ZA14CSsbn.cTutFXuSRE4scoiE0EpRqHkM/C6kBFi', 'QuanLy'),
(3, 'xt260002@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'QuanLy'),
(4, 'xt260003@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'QuanLy'),
(5, 'xt261451@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(6, 'xt264822@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(7, 'xt263322@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(8, 'xt263653@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(9, 'xt269991@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(10, 'xt266036@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(11, 'xt267128@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(12, 'xt260753@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(13, 'xt263834@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(14, 'xt268474@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(15, 'xt263509@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(16, 'xt266268@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(17, 'xt266872@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(18, 'xt269832@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(19, 'xt261440@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(20, 'xt262394@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(21, 'xt262307@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(22, 'xt261725@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(23, 'xt269830@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(24, 'xt262025@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(25, 'xt261060@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(26, 'xt269885@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(27, 'xt267460@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(28, 'xt268770@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(29, 'xt268554@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(30, 'xt269728@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(31, 'xt262154@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(32, 'xt269740@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(33, 'xt260011@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(34, 'xt269999@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(35, 'xt264519@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(36, 'xt265212@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(37, 'xt267011@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(38, 'xt263441@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(39, 'xt266342@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(40, 'xt265680@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(41, 'xt260092@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(42, 'xt262429@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(43, 'xt265192@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(44, 'xt267377@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(45, 'xt268268@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(46, 'xt261977@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(47, 'xt262133@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(48, 'xt264443@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(49, 'xt261814@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(50, 'xt268981@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(51, 'xt263921@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(52, 'xt261674@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(53, 'xt264014@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(54, 'xt263502@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(55, 'xt263652@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(56, 'xt265262@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(57, 'xt265896@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(58, 'xt260175@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(59, 'xt264074@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(60, 'xt262914@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(61, 'xt263639@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(62, 'xt263385@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(63, 'xt263619@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue'),
(64, 'xt264655@thexomtro.com.vn', '$2b$10$niHghBnxNwjdNS3R9YL5oOEgnyIK0YKGX1s1rQ.jb2aLsr9eNKMwm', 'KhachThue');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `nhanthongbao`
--

DROP TABLE IF EXISTS `nhanthongbao`;
CREATE TABLE IF NOT EXISTS `nhanthongbao` (
  `MaTB` int UNSIGNED NOT NULL,
  `NDNhan` int UNSIGNED NOT NULL,
  `TrangThai` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ChuaDoc' COMMENT 'ChuaDoc, DaDoc',
  PRIMARY KEY (`MaTB`,`NDNhan`),
  KEY `idx_ntb_ndnhan` (`NDNhan`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `nhanthongbao`
--

INSERT INTO `nhanthongbao` (`MaTB`, `NDNhan`, `TrangThai`) VALUES
(1, 2, 'DaDoc'),
(1, 3, 'DaDoc'),
(1, 4, 'DaDoc'),
(1, 5, 'DaDoc'),
(1, 6, 'ChuaDoc'),
(1, 8, 'DaDoc'),
(1, 24, 'ChuaDoc'),
(1, 44, 'DaDoc'),
(2, 7, 'DaDoc'),
(2, 11, 'DaDoc'),
(2, 19, 'ChuaDoc'),
(3, 2, 'DaDoc'),
(4, 10, 'DaDoc'),
(4, 16, 'ChuaDoc'),
(5, 24, 'DaDoc'),
(5, 25, 'DaDoc'),
(5, 32, 'ChuaDoc'),
(5, 43, 'DaDoc'),
(6, 2, 'DaDoc'),
(7, 12, 'DaDoc'),
(8, 31, 'DaDoc'),
(8, 36, 'ChuaDoc'),
(9, 44, 'DaDoc'),
(9, 45, 'DaDoc'),
(9, 47, 'ChuaDoc'),
(9, 50, 'ChuaDoc'),
(9, 51, 'DaDoc'),
(9, 53, 'ChuaDoc'),
(9, 56, 'ChuaDoc'),
(9, 57, 'ChuaDoc'),
(10, 2, 'DaDoc'),
(11, 63, 'ChuaDoc'),
(12, 3, 'DaDoc'),
(30002, 64, 'DaDoc'),
(30003, 64, 'DaDoc'),
(30004, 1, 'ChuaDoc'),
(30005, 64, 'DaDoc'),
(30006, 64, 'DaDoc'),
(60002, 64, 'DaDoc'),
(60003, 64, 'DaDoc'),
(60004, 1, 'ChuaDoc'),
(60005, 64, 'DaDoc'),
(90002, 1, 'DaDoc'),
(90002, 2, 'DaDoc'),
(90003, 3, 'DaDoc'),
(120002, 1, 'DaDoc'),
(120002, 2, 'DaDoc'),
(150002, 31, 'ChuaDoc'),
(150002, 36, 'ChuaDoc'),
(180002, 1, 'ChuaDoc'),
(180002, 2, 'DaDoc'),
(180003, 1, 'ChuaDoc'),
(180003, 4, 'ChuaDoc'),
(180004, 1, 'ChuaDoc'),
(180004, 2, 'DaDoc'),
(180005, 1, 'ChuaDoc'),
(180005, 2, 'DaDoc'),
(180006, 1, 'ChuaDoc'),
(180006, 3, 'DaDoc'),
(180007, 1, 'ChuaDoc'),
(180007, 3, 'DaDoc'),
(180008, 1, 'ChuaDoc'),
(180008, 3, 'DaDoc'),
(180009, 1, 'ChuaDoc'),
(180009, 3, 'DaDoc'),
(180010, 1, 'ChuaDoc'),
(180010, 3, 'DaDoc'),
(180011, 1, 'ChuaDoc'),
(180011, 3, 'DaDoc'),
(180012, 1, 'ChuaDoc'),
(180012, 3, 'DaDoc'),
(180013, 1, 'ChuaDoc'),
(180013, 3, 'DaDoc'),
(180014, 1, 'ChuaDoc'),
(180014, 2, 'ChuaDoc'),
(180015, 57, 'ChuaDoc'),
(180016, 5, 'ChuaDoc');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `phatsinh`
--

DROP TABLE IF EXISTS `phatsinh`;
CREATE TABLE IF NOT EXISTS `phatsinh` (
  `MaPS` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaHD` int UNSIGNED NOT NULL,
  `TenPS` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `Gia` decimal(12,2) NOT NULL DEFAULT '0.00',
  `GhiChu` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`MaPS`),
  KEY `idx_phatsinh_mahd` (`MaHD`)
) ENGINE=InnoDB AUTO_INCREMENT=60002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `phatsinh`
--

INSERT INTO `phatsinh` (`MaPS`, `MaHD`, `TenPS`, `Gia`, `GhiChu`) VALUES
(1, 3, 'Phí làm lại thẻ từ ra vào', 50000.00, 'Cấp lại thẻ từ mới cho Phạm Thị Minh Thư (P.103) do làm rơi mất thẻ cũ'),
(2, 5, 'Thay vòi sen và dây cấp nước nhà vệ sinh', 120000.00, 'Vòi sen bị gãy khớp nối theo yêu cầu sửa chữa của P.105'),
(3, 11, 'Thay bóng đèn LED tuýp 1m2', 80000.00, 'Thay bóng đèn chính trong phòng P.203'),
(4, 16, 'Sửa ổ khóa tay nắm cửa chính', 150000.00, 'Thay ruột ổ khóa mới cho phòng P.208'),
(5, 20, 'Mua mới remote máy lạnh', 100000.00, 'Khách làm hỏng màn hình remote máy lạnh phòng P.303');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `phidichvu`
--

DROP TABLE IF EXISTS `phidichvu`;
CREATE TABLE IF NOT EXISTS `phidichvu` (
  `MaDV` int NOT NULL AUTO_INCREMENT,
  `TenDV` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `DonGia` decimal(10,2) NOT NULL,
  `DonViTinh` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MoTa` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`MaDV`)
) ENGINE=InnoDB AUTO_INCREMENT=60002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `phidichvu`
--

INSERT INTO `phidichvu` (`MaDV`, `TenDV`, `DonGia`, `DonViTinh`, `MoTa`) VALUES
(1, 'WiFi tốc độ cao', 200000.00, 'Tháng', 'Hệ thống WiFi Mesh phủ sóng từng tầng'),
(2, 'Máy giặt chung', 50000.00, 'Tháng', 'Khu vực máy giặt và sân phơi đồ chung'),
(3, 'Vệ sinh & Rác', 30000.00, 'Tháng', 'Phi thu gom rác sinh hoạt và vệ sinh hành lang'),
(4, 'Giữ xe máy', 100000.00, 'Xe/Tháng', 'Bãi để xe tầng trệt có camera an ninh'),
(30002, 'Thẻ ra vào', 50000.00, 'Tháng', 'Phí duy trì thẻ từ ra vào cổng hàng tháng');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `phong`
--

DROP TABLE IF EXISTS `phong`;
CREATE TABLE IF NOT EXISTS `phong` (
  `MaPhong` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaKhu` int UNSIGNED NOT NULL,
  `TenPhong` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `DienTich` decimal(8,2) NOT NULL DEFAULT '0.00',
  `Gia` decimal(12,2) NOT NULL DEFAULT '0.00',
  `TrangThai` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Trong' COMMENT 'Trong, DaDatCoc, DangThue, BaoTri',
  PRIMARY KEY (`MaPhong`),
  KEY `idx_phong_makhu` (`MaKhu`)
) ENGINE=InnoDB AUTO_INCREMENT=60002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `phong`
--

INSERT INTO `phong` (`MaPhong`, `MaKhu`, `TenPhong`, `DienTich`, `Gia`, `TrangThai`) VALUES
(1, 1, 'P.101', 21.00, 2250000.00, 'DangThue'),
(2, 1, 'P.102', 22.00, 2300000.00, 'DangThue'),
(3, 1, 'P.103', 24.00, 2500000.00, 'DangThue'),
(4, 1, 'P.104', 18.00, 1500000.00, 'DangThue'),
(5, 1, 'P.105', 22.00, 2300000.00, 'DangThue'),
(6, 1, 'P.106', 25.00, 2500000.00, 'DangThue'),
(7, 1, 'P.107', 20.00, 2200000.00, 'DangThue'),
(8, 1, 'P.108', 22.00, 2300000.00, 'DangThue'),
(9, 1, 'P.109', 20.00, 2200000.00, 'Trong'),
(10, 1, 'P.110', 22.00, 2300000.00, 'DaDatCoc'),
(11, 2, 'P.201', 20.00, 1900000.00, 'DangThue'),
(12, 2, 'P.202', 22.00, 2100000.00, 'DangThue'),
(13, 2, 'P.203', 25.00, 2300000.00, 'DangThue'),
(14, 2, 'P.204', 18.00, 2300000.00, 'DangThue'),
(15, 2, 'P.205', 22.00, 2200000.00, 'DangThue'),
(16, 2, 'P.206', 25.00, 2400000.00, 'DangThue'),
(17, 2, 'P.207', 20.00, 2000000.00, 'DangThue'),
(18, 2, 'P.208', 22.00, 2200000.00, 'DangThue'),
(19, 2, 'P.209', 20.00, 2500000.00, 'Trong'),
(20, 2, 'P.210', 24.00, 2300000.00, 'DangThue'),
(21, 3, 'P.301', 20.00, 2300000.00, 'DangThue'),
(22, 3, 'P.302', 22.00, 2400000.00, 'DangThue'),
(23, 3, 'P.303', 25.00, 2500000.00, 'DangThue'),
(24, 3, 'P.304', 18.00, 2100000.00, 'DangThue'),
(25, 3, 'P.305', 22.00, 2300000.00, 'DangThue'),
(26, 3, 'P.306', 25.00, 2500000.00, 'DangThue'),
(27, 3, 'P.307', 20.00, 2200000.00, 'DangThue'),
(28, 3, 'P.308', 22.00, 2400000.00, 'DangThue'),
(29, 3, 'P.309', 20.00, 2200000.00, 'Trong'),
(30, 3, 'P.310', 22.00, 2300000.00, 'DangThue');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `thanhtoan`
--

DROP TABLE IF EXISTS `thanhtoan`;
CREATE TABLE IF NOT EXISTS `thanhtoan` (
  `MaTT` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaHD` int UNSIGNED NOT NULL,
  `NgayTT` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `SoTien` decimal(12,2) NOT NULL DEFAULT '0.00',
  `PhuongThuc` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ChuyenKhoan' COMMENT 'TienMat, ChuyenKhoan, ViDienTu',
  `OrderCode` bigint DEFAULT NULL,
  `MinhChung` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Đường dẫn ảnh biên lai giao dịch',
  `GhiChu` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `TrangThai` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ChoXacNhan' COMMENT 'ChoXacNhan, DaXacNhan, TuChoi',
  PRIMARY KEY (`MaTT`),
  KEY `idx_thanhtoan_mahd` (`MaHD`),
  KEY `idx_thanhtoan_ordercode` (`OrderCode`)
) ENGINE=InnoDB AUTO_INCREMENT=335348 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `thanhtoan`
--

INSERT INTO `thanhtoan` (`MaTT`, `MaHD`, `NgayTT`, `SoTien`, `PhuongThuc`, `OrderCode`, `MinhChung`, `GhiChu`, `TrangThai`) VALUES
(1, 1, '2026-10-01 09:15:00', 2680000.00, 'ChuyenKhoan', 126100101, '/uploads/bill/hd1_p101.jpg', 'P.101 chuyển khoản đủ tháng 9', 'ThanhCong'),
(2, 2, '2026-10-01 14:20:00', 2932000.00, 'ChuyenKhoan', 226100102, '/uploads/bill/hd2_p102.jpg', 'P.102 thanh toán đủ tháng 9', 'ThanhCong'),
(3, 3, '2026-10-02 10:05:00', 3294000.00, 'ChuyenKhoan', 326100203, '/uploads/bill/hd3_p103.jpg', 'P.103 thanh toán đủ tháng 9', 'ThanhCong'),
(4, 4, '2026-10-02 18:30:00', 2424000.00, 'TienMat', NULL, NULL, 'Đóng tiền mặt trực tiếp cho quản lý Trần Tuấn Nghĩa', 'ThanhCong'),
(5, 5, '2026-10-03 11:00:00', 2000000.00, 'ChuyenKhoan', 526100305, '/uploads/bill/hd5_dot1.jpg', 'P.105 đóng trước 2 triệu, xin khất phần còn lại', 'ThanhCong'),
(6, 5, '2026-10-18 20:10:00', 1015000.00, 'ChuyenKhoan', 526101806, '/uploads/bill/hd5_dot2.jpg', 'P.105 chuyển khoản nốt phần nợ tháng 9 (chờ duyệt)', 'ChoXacNhan'),
(7, 6, '2026-10-03 16:45:00', 3188000.00, 'ChuyenKhoan', 626100307, '/uploads/bill/hd6_p106.jpg', 'P.106 thanh toán đủ', 'ThanhCong'),
(8, 7, '2026-10-04 08:50:00', 2624000.00, 'ChuyenKhoan', 726100408, '/uploads/bill/hd7_p107.jpg', 'P.107 thanh toán đủ', 'ThanhCong'),
(9, 8, '2026-10-04 19:00:00', 1500000.00, 'ChuyenKhoan', 826100409, '/uploads/bill/hd8_dot1.jpg', 'P.108 đóng đợt 1', 'ThanhCong'),
(10, 9, '2026-10-01 10:00:00', 2324000.00, 'ChuyenKhoan', 926100110, '/uploads/bill/hd9_p201.jpg', 'P.201 thanh toán đủ', 'ThanhCong'),
(11, 10, '2026-10-02 09:30:00', 2695000.00, 'ChuyenKhoan', 1026100211, '/uploads/bill/hd10_p202.jpg', 'P.202 thanh toán đủ', 'ThanhCong'),
(12, 11, '2026-10-02 15:10:00', 3068000.00, 'ChuyenKhoan', 1126100212, '/uploads/bill/hd11_p203.jpg', 'P.203 thanh toán đủ', 'ThanhCong'),
(13, 12, '2026-10-03 12:00:00', 2305000.00, 'TienMat', NULL, NULL, 'P.204 đóng tiền mặt cho quản lý Phạm Văn Nhật Nguyên', 'ThanhCong'),
(14, 13, '2026-10-05 17:20:00', 1776000.00, 'ChuyenKhoan', 1326100514, '/uploads/bill/hd13_dot1.jpg', 'P.205 đóng trước 1.776.000đ', 'ThanhCong'),
(15, 14, '2026-10-03 20:00:00', 3070000.00, 'ChuyenKhoan', 1426100315, '/uploads/bill/hd14_p206.jpg', 'P.206 thanh toán đủ', 'ThanhCong'),
(16, 15, '2026-10-10 21:00:00', 2405000.00, 'ChuyenKhoan', 1526101016, '/uploads/bill/hd15_anh_loi.jpg', 'Ảnh biên lai bị mờ và chưa nhận được tiền vào TK', 'TuChoi'),
(17, 16, '2026-10-04 11:30:00', 2907000.00, 'ChuyenKhoan', 1626100417, '/uploads/bill/hd16_p208.jpg', 'P.208 thanh toán đủ', 'ThanhCong'),
(18, 17, '2026-10-04 16:00:00', 3025000.00, 'ChuyenKhoan', 1726100418, '/uploads/bill/hd17_p210.jpg', 'P.210 thanh toán đủ', 'ThanhCong'),
(19, 18, '2026-10-01 08:30:00', 2780000.00, 'ChuyenKhoan', 1826100119, '/uploads/bill/hd18_p301.jpg', 'P.301 thanh toán đủ', 'ThanhCong'),
(20, 19, '2026-10-02 13:45:00', 2995000.00, 'ChuyenKhoan', 1926100220, '/uploads/bill/hd19_p302.jpg', 'P.302 thanh toán đủ', 'ThanhCong'),
(21, 20, '2026-10-05 10:20:00', 2307000.00, 'ChuyenKhoan', 2026100521, '/uploads/bill/hd20_dot1.jpg', 'P.303 thanh toán đợt 1', 'ThanhCong'),
(22, 21, '2026-10-03 09:00:00', 2524000.00, 'ChuyenKhoan', 2126100322, '/uploads/bill/hd21_p304.jpg', 'P.304 thanh toán đủ', 'ThanhCong'),
(23, 22, '2026-10-03 19:30:00', 2876000.00, 'ChuyenKhoan', 2226100323, '/uploads/bill/hd22_p305.jpg', 'P.305 thanh toán đủ', 'ThanhCong'),
(24, 23, '2026-10-04 14:15:00', 3151000.00, 'ChuyenKhoan', 2326100424, '/uploads/bill/hd23_p306.jpg', 'P.306 thanh toán đủ', 'ThanhCong'),
(25, 25, '2026-10-04 18:00:00', 3051000.00, 'ChuyenKhoan', 2526100425, '/uploads/bill/hd25_p308.jpg', 'P.308 thanh toán đủ', 'ThanhCong'),
(26, 26, '2026-10-19 08:30:00', 2699000.00, 'ChuyenKhoan', 2626101926, '/uploads/bill/hd26_p101_t10.jpg', 'P.101 thanh toán sớm hóa đơn tháng 10', 'ThanhCong'),
(27, 27, '2026-10-19 10:15:00', 2951000.00, 'ChuyenKhoan', 2726101927, '/uploads/bill/hd27_p102_t10.jpg', 'P.102 vừa chuyển khoản tháng 10, chờ duyệt | Quản lý đã từ chối giao dịch', 'TuChoi'),
(28, 29, '2026-10-19 09:00:00', 2361000.00, 'ChuyenKhoan', 2926101928, '/uploads/bill/hd29_p201_t10.jpg', 'P.201 thanh toán đủ tháng 10', 'ThanhCong'),
(29, 30, '2026-10-19 11:00:00', 1500000.00, 'ChuyenKhoan', 3026101929, '/uploads/bill/hd30_p202_dot1.jpg', 'P.202 thanh toán đợt 1 tháng 10', 'ThanhCong'),
(30, 32, '2026-10-19 09:45:00', 2780000.00, 'ChuyenKhoan', 3226101930, '/uploads/bill/hd32_p301_t10.jpg', 'P.301 thanh toán đủ tháng 10', 'ThanhCong'),
(30002, 27, '2026-11-01 11:06:43', 2951000.00, 'ChuyenKhoan', 271202644, '271202644', '[PAYOS:271202644] Tự động xác thực HDT7 HD27 P102 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(30003, 27, '2026-11-01 11:06:44', 2951000.00, 'ChuyenKhoan', 271203547, '271203547', '[PAYOS:271203547] Tự động xác thực HDT7 HD27 P102 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(60002, 28, '2026-11-02 21:42:03', 3300000.00, 'ChuyenKhoan', 285721817, '285721817', '[PAYOS:285721817] Tự động xác thực HDT8 HD28 P103 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(60003, 28, '2026-11-02 21:42:04', 3300000.00, 'ChuyenKhoan', 285722191, '285722191', '[PAYOS:285722191] Tự động xác thực HDT8 HD28 P103 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(90002, 28, '2026-11-07 11:26:02', 3300000.00, 'ChuyenKhoan', 280761920, '280761920', '[PAYOS:280761920] Tự động xác thực HDT8 HD28 P103 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(120002, 27, '2026-11-10 10:50:24', 2951000.00, 'ChuyenKhoan', 277824532, '277824532', '[PAYOS:277824532] Tự động xác thực HDT7 HD27 P102 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(120003, 27, '2026-11-10 10:55:22', 2951000.00, 'ChuyenKhoan', 278122250, '278122250', '[PAYOS:278122250] Tự động xác thực HDT7 HD27 P102 | Quản lý đã từ chối giao dịch | Quản lý đã từ chối giao dịch', 'TuChoi'),
(120004, 28, '2026-11-10 10:56:08', 3300000.00, 'ChuyenKhoan', 288168500, '288168500', '[PAYOS:288168500] Tự động xác thực HDT8 HD28 P103 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(120005, 27, '2026-11-10 10:58:10', 2951000.00, 'ChuyenKhoan', 278290760, '278290760', '[PAYOS:278290760] Tự động xác thực HDT7 HD27 P102 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(150002, 27, '2026-11-10 14:41:50', 2951000.00, 'ChuyenKhoan', 271710291, '271710291', '[PAYOS:271710291] Tự động xác thực HDT7 HD27 P102 | Quản lý đã từ chối giao dịch', 'TuChoi'),
(150003, 30012, '2026-11-10 14:54:09', 10000.00, 'ChuyenKhoan', 300122215294, 'FT26314050972576', '[PAYOS:300122215294] Tự động xác thực HDT9 HD30012 P104 | Đã xác thực tự động qua PayOS (Mã GD: FT26314050972576)', 'ThanhCong'),
(180002, 30010, '2026-11-13 06:51:34', 2730000.00, 'ChuyenKhoan', 300102694682, '300102694682', '[PAYOS:300102694682] Tự động xác thực HDT13 HD30010 P108', 'ChoXacNhan'),
(210002, 30004, '2026-11-14 17:42:39', 2601800.00, 'ChuyenKhoan', 300048152381, '300048152381', '[PAYOS:300048152381] Tự động xác thực HDT6 HD30004 P101', 'ChoXacNhan'),
(270002, 15, '2026-11-22 01:58:57', 2405000.00, 'ChuyenKhoan', 152737391, '152737391', '[PAYOS:152737391] Tự động xác thực HDT20 HD15 P207', 'ChoXacNhan'),
(305349, 90002, '2026-11-29 19:26:00', 2674000.00, 'TienMat', NULL, NULL, 'Thu tiền mặt trực tiếp tại phòng', 'ThanhCong'),
(305350, 90021, '2026-12-02 09:17:59', 2919800.00, 'ChuyenKhoan', 900217879032, '900217879032', '[PAYOS:900217879032] Tự động xác thực HDT22 HD90021 P210 | Chủ trọ đã từ chối giao dịch', 'TuChoi'),
(305351, 90021, '2026-12-01 22:17:14', 2000000.00, 'TienMat', NULL, NULL, 'Thu tiền mặt trực tiếp tại phòng', 'ThanhCong'),
(305352, 90021, '2026-12-02 09:18:17', 919800.00, 'ChuyenKhoan', 900217897722, '900217897722', '[PAYOS:900217897722] Tự động xác thực HDT22 HD90021 P210', 'ChoXacNhan');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `theravao`
--

DROP TABLE IF EXISTS `theravao`;
CREATE TABLE IF NOT EXISTS `theravao` (
  `MaThe` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaND` int UNSIGNED NOT NULL,
  `GiaTri` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `NgayTao` date NOT NULL,
  `TrangThai` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HoatDong' COMMENT 'HoatDong, BiKhoa, ThuHoi',
  `GhiChu` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`MaThe`),
  UNIQUE KEY `GiaTri` (`GiaTri`),
  KEY `idx_theravao_mand` (`MaND`)
) ENGINE=InnoDB AUTO_INCREMENT=60002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `theravao`
--

INSERT INTO `theravao` (`MaThe`, `MaND`, `GiaTri`, `NgayTao`, `TrangThai`, `GhiChu`) VALUES
(1, 2, '8a94ff7e17086afb647d771491038e3bed575e1065ccad34bc5e5422a446510a', '2025-01-01', 'HoatDong', 'Thẻ quản lý Khu 1 - Trần Tuấn Nghĩa'),
(2, 3, '4095da29d3b06cee7504dbc37c3d96558ce928fa2c4310c56238ce25426e3681', '2025-01-01', 'HoatDong', 'Thẻ quản lý Khu 2 - Phạm Văn Nhật Nguyên'),
(3, 4, '34f555788bd78802c397c3fdb6f04b62d5134b1d274c4fb82f78320bf9a39384', '2025-01-01', 'HoatDong', 'Thẻ quản lý Khu 3 - Lê Hoàng Nam'),
(4, 5, '2ad6d765531e78801b8a11b607b76673b794db30a155deb42c8e38afed85d365|898490c13596f0c91517f1c52e5b913a9258d7fa2af11cc724bcce1c9035c81e', '2026-11-30', 'HoatDong', 'Cấp lại theo yêu cầu: mất thẻ'),
(5, 6, '853eb91c688db2d3a190c19a05ff747f6fff56d4439774d102beca57effe09b7', '2025-02-01', 'HoatDong', 'Khách ở lâu năm P.102'),
(6, 7, '76ca42d6cf1eff86f19ad4685209525bb70d5ea134f3f79e872f74286a85e9b3', '2025-02-01', 'HoatDong', 'Khách ở lâu năm P.102'),
(8, 8, 'ddb626c5edacc41924df6618549bb5351969a8ebac162c8d8ebd062b9ea1885d', '2026-09-16', 'HoatDong', 'Thẻ cấp lại lần 2 cho Phạm Thị Minh Thư (P.103)'),
(9, 9, '0d243f4cc345d2708ffc9d45f0d8cf17bbf79e372d59a7f98a385764cf0b36c8', '2026-01-10', 'HoatDong', 'Thẻ thành viên P.103'),
(10, 10, '2bc6daa9ec8a4a9856ba9fa293912f50ecea5f21c17120169099eb4f672101de', '2026-10-05', 'HoatDong', 'Thẻ cấp cho Hoàng Minh Hiếu mới ghép vào P.103'),
(11, 11, '07443d59a393087458bf80813f23136e65c997154812082dcf6882d17270ce49', '2026-02-01', 'HoatDong', 'Thẻ P.104'),
(12, 12, 'a6b68599e7f333d09419a7cbffaed48249329c87e7407aac0171f6419ba36322', '2026-02-15', 'HoatDong', 'Thẻ P.105'),
(13, 13, '325638beee0c8d4e1971e1db1b264b67e8c7e382fcccf2b117ceb69eb9edf15d', '2026-02-15', 'HoatDong', 'Thẻ P.105'),
(14, 14, 'adefa7787e8eea9d9e6a7cd4ee1fc3f4ac70d6ae0115fa3352cf8d0f384e9c8a', '2026-03-01', 'HoatDong', 'Thẻ P.106'),
(15, 15, 'c1e1e051f3bca7b0fe7dcb8f7f40678d8818fc332fc71ea24b6970541d3201cc', '2026-03-01', 'HoatDong', 'Thẻ P.106'),
(16, 16, '85a1db058c1d0ababac09153164817b29fa889b8d2f09d08a93f62670d117682', '2026-10-08', 'HoatDong', 'Thẻ cấp cho Phan Văn Kiệt mới ghép vào P.106'),
(17, 17, '431d6b09fbe17be5a4f105bf42dc26d4bfe39f6f27382b0b8c584bc2ca6bd56b', '2026-03-10', 'HoatDong', 'Thẻ P.107'),
(18, 18, 'cfa6ee70bfcadaffcbc4d94022bde8aa8f53d831e2bf46874454a1808236cce4|ecbb791b0f24df087542e90e4758e7cd6a44813100fa207e60d4bc179ce812c3', '2026-11-25', 'BiKhoa', 'Khóa thẻ bởi quản lý'),
(20, 20, '4d9b50602a41af64ee98cd4587a5db6beaaf8d2e0b51781c7e7a2072bb1087ff', '2026-04-01', 'ThuHoi', 'Đã thu hồi do Mai Quốc Huy chuyển đi trước (P.108)'),
(21, 21, '3b4af5f0ae568480db7136249bb2c77b6cfc48df9a656e507bec830493ee8ffb', '2025-09-01', 'ThuHoi', 'Đã thu hồi khi trả phòng P.109'),
(22, 22, 'c8dcc298f7b420ea1bc8d6361f71aff43a3dc701fe00e00e27273bfffd06b3d5', '2025-10-01', 'ThuHoi', 'Đã thu hồi khi trả phòng P.110'),
(23, 23, '0243ee7db2b1d6a7133a07259afc88e3944f5ef6e966dd2783105f6455282cf6', '2025-10-01', 'ThuHoi', 'Đã thu hồi khi trả phòng P.110'),
(24, 24, '9aa59da3ff0e9ee5d3cdc2cbaad1f584a7f2dc700dc9a6c4a663cde766fa1968', '2025-01-10', 'HoatDong', 'Khách ở lâu năm P.201'),
(25, 25, '0a7ef91840776f932f6f1d9157720aebc51f7a64394eba9f4d13424a31d3b38b', '2025-03-01', 'HoatDong', 'Khách ở lâu năm P.202'),
(26, 26, '52e7dd0e0c7088639d78faac4b498117bf4f8f520ee7e4b6faa456cf63096ff2', '2025-03-01', 'HoatDong', 'Khách ở lâu năm P.202'),
(27, 27, 'fa2f76584e27097998ad25f0c7556c443d4dc264908baf2190ab7918e56c112e', '2026-01-15', 'HoatDong', 'Thẻ P.203'),
(28, 28, 'f82e454c02b838cd4bf3fbdcce24b109c4b6855f651086a5e6a1de9f5fda7f6e', '2026-01-15', 'HoatDong', 'Thẻ P.203'),
(29, 29, '57578e36ba20f68b0ac0903a4f5242917de4153a3526d0d15336f3d00fb04f2e', '2026-10-02', 'HoatDong', 'Thẻ thành viên mới ghép P.203'),
(30, 30, 'f96ae46da18fd933a2565a20da9f33d299fefe5c0aa02a3ab9143c44af16af75', '2026-02-01', 'HoatDong', 'Thẻ P.204'),
(31, 31, 'c566582e667783d6ce3695783af7a83a395c3b38fc029b720aaab4d8485ec94c', '2026-02-20', 'HoatDong', 'Thẻ P.205'),
(32, 32, '72defac89555dd486b0fb10a7e5871429d79ac22e1ba05651f967469ac86034f', '2026-02-20', 'HoatDong', 'Thẻ P.205'),
(33, 33, 'e4f4a7b02c0d0b364ab315c66ea037472ae7d887e7ec301d51d5e3b51006e9fe', '2026-03-05', 'HoatDong', 'Thẻ P.206'),
(34, 34, '69809ec53191ac288e3236d887a78dcf3e185659203e2794608807bbd5ed98f8', '2026-03-05', 'HoatDong', 'Thẻ P.206'),
(35, 35, '26ed351b47c5f1f5dc3800cd7ccde72aefa10f3031079dc7cc56e1c31904ef5c', '2026-03-05', 'ThuHoi', 'Thu hồi do Vũ Quốc Cường (P.206) chuyển đi ngày 31/08/2026'),
(36, 36, 'b8a5a1cd6383fa191f7390a574b1a255dbf19a6d372b2ece9d7a9c40cc547b88', '2026-04-01', 'HoatDong', 'Thẻ P.207'),
(37, 37, '251a319a6704f7533e6b598742545148fb5174576072c24a13ef2e6b0acbddc9', '2026-04-10', 'HoatDong', 'Thẻ P.208'),
(38, 38, '263af09e9f83ea219f73e50b92e08a6e549c26501f82f4883018bbce026417f4', '2026-10-10', 'HoatDong', 'Thẻ thành viên mới ghép P.208'),
(39, 39, 'fbe53a098fe9ec542a0aef8749a7bbeaf86b7cda75b61aa7f9acf92d38d96157', '2025-08-01', 'ThuHoi', 'Đã thu hồi khi trả phòng P.209'),
(40, 40, 'daaf240c26e2c60eed186bcfd1af9da2913b191c5b454b057b8a6289b47e6cdb', '2025-08-01', 'ThuHoi', 'Đã thu hồi khi trả phòng P.209'),
(41, 41, '95d9bce2a42013f493003cc321a4c16b5ab01420a8ee833954669b969bcb6da7', '2026-05-01', 'HoatDong', 'Thẻ P.210'),
(42, 42, '16587bce8604a3f23d223adf8054fb6b2ee6487ef394b2b85352aabec83ce305', '2026-05-01', 'HoatDong', 'Thẻ P.210'),
(43, 43, '741c769077cb6f298e99b7921807bff910d2ee1a03fd3fb36aeb3b2919afe20a|1fbdf58a26bd16727a548fe7e38be5accd39aa8a6921d33f6df3d214bee2b041', '2026-11-29', 'HoatDong', 'Cấp lại thẻ do mất/quên thẻ'),
(44, 44, 'ad4e13e6253dd1b5b74f1eb66cd3550732abedffb31a72a75f537ccb01d939b5', '2025-02-01', 'HoatDong', 'Khách ở lâu năm P.301'),
(45, 45, '32fe5a951f72b618d1449e29761849d67add89df3f546d2e50c1f16a20c509a1', '2026-01-01', 'HoatDong', 'Thẻ P.302'),
(46, 46, '99999ed238736e2dd35444a208492575e07c371523457c574bbd37588a46392b', '2026-01-01', 'HoatDong', 'Thẻ P.302'),
(47, 47, 'ace2457321800965479cc25cb3709a7c9c41339042043af06a715150303ba0ca', '2026-02-01', 'HoatDong', 'Thẻ P.303'),
(48, 48, '61f40abd7d7d5de1d867d657ba76f6d3231fe115a7642193963375246d3de63c', '2026-02-01', 'HoatDong', 'Thẻ P.303'),
(49, 49, '50500aade9a44111ca27dc2cb97b85d93dc05fb13ef567e73aed79f2e404f3df', '2026-10-12', 'HoatDong', 'Thẻ thành viên mới ghép P.303'),
(50, 50, 'c1fa3d78a25b188387f021aee624835573258d1bf9ed6a291b59a5d9a4605c12', '2026-03-01', 'HoatDong', 'Thẻ P.304'),
(51, 51, 'c1ed0565f4c0c2a2403d9a42fa0de84d3ff66f34adcf0987c25e040ff4f1d04e', '2026-03-15', 'HoatDong', 'Thẻ P.305'),
(52, 52, '581a3e73d15e2e5a2fb6edcfe62341e26f0dddf76235d639ddbad3b39473197b', '2026-03-15', 'HoatDong', 'Thẻ P.305'),
(53, 53, '1e861eab3475bac31d50f02efe59e210e541cf77dc3c5006f2a0bcd5084051a3', '2026-04-01', 'HoatDong', 'Thẻ P.306'),
(54, 54, 'cee3be39c9472f83b01e97ed19672ec8351ac9cea7c060c8978bf1768f9d8c08', '2026-04-01', 'HoatDong', 'Thẻ P.306'),
(55, 55, '64caff2bfde75fd8c3b7dbf5f2717e54c797422e4ea2357e2f80cd64054d9b11', '2026-04-01', 'ThuHoi', 'Thu hồi do Trương Minh Khang (P.306) dọn đi riêng'),
(56, 56, '6eec5b37bdbd4efd9115206277f64c83b5e99ac4353d210e73ca6d70a4bd23d2', '2026-05-01', 'HoatDong', 'Thẻ P.307'),
(57, 57, '3cab2507a8c324e2bef14f0fef97b35832283bf7974e61983189ebbb47fefd55', '2026-05-10', 'HoatDong', 'Thẻ P.308'),
(58, 58, '34c78a98251e5024ea80db4e3dd4e8d5e444f832021966d6bfa07b3a6c58096f', '2026-05-10', 'HoatDong', 'Thẻ P.308'),
(59, 59, 'eeb5d8c30237ee0cc93c9159c9675a39e1b919b6c60a64827aca7a68c97d122c', '2026-10-14', 'HoatDong', 'Thẻ thành viên mới ghép P.308'),
(60, 60, '59d6d9be3d9bd2c2273aeeebab60b7bd87a7012cd32b943b56f1df9e35c2b21e', '2025-09-01', 'ThuHoi', 'Thu hồi do trả phòng P.309'),
(61, 61, 'e16c10d572b700314cabe9102a56fb9879f51208afdb4766f869ec55e0cb823d', '2025-11-01', 'ThuHoi', 'Thu hồi do trả phòng P.310'),
(62, 62, 'be61600188dc53945f0df22b7200ee3a5bcb122298575abb1889966dd40c1e5a', '2025-11-01', 'ThuHoi', 'Thu hồi do trả phòng P.310'),
(30006, 19, 'af96433a4809034385d491d13b99757239b2c61bf4cd3b25ed73336222e78a90|ba3c0e2cfb579cc81cbb76f7c60a07fcd0177299d46224b1da2846aa5ec456d6', '2026-11-27', 'HoatDong', 'Cấp lại thẻ do mất/quên thẻ');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `thongbao`
--

DROP TABLE IF EXISTS `thongbao`;
CREATE TABLE IF NOT EXISTS `thongbao` (
  `MaTB` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaTBGoc` int UNSIGNED DEFAULT NULL,
  `NDGui` int UNSIGNED NOT NULL,
  `MaLTB` int UNSIGNED NOT NULL,
  `TieuDe` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `NoiDung` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `NgayGui` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`MaTB`),
  KEY `idx_thongbao_matbgoc` (`MaTBGoc`),
  KEY `idx_thongbao_ndgui` (`NDGui`),
  KEY `idx_thongbao_maltb` (`MaLTB`)
) ENGINE=InnoDB AUTO_INCREMENT=210002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `thongbao`
--

INSERT INTO `thongbao` (`MaTB`, `MaTBGoc`, `NDGui`, `MaLTB`, `TieuDe`, `NoiDung`, `NgayGui`) VALUES
(1, NULL, 1, 1, 'Thông báo kiểm tra thiết bị PCCC định kỳ tháng 10/2026', 'Chủ trọ Nguyễn Thị Quỳnh Dư phối hợp cùng quản lý 3 cơ sở kiểm tra bình chữa cháy và lối thoát hiểm vào 09:00 sáng Chủ Nhật tuần này.', '2026-10-10 08:00:00'),
(2, NULL, 2, 3, 'Nhắc nhở bổ sung hồ sơ gia hạn tạm trú Khu 1', 'Các bạn ở P.102 (Lê Văn Hải), P.104 (Bùi Gia Bảo), P.108 (Lâm Thị Kim Ngân) đã hết hạn tạm trú, vui lòng gửi ảnh CCCD/VNeID để quản lý Trần Tuấn Nghĩa làm thủ tục gia hạn.', '2026-10-12 09:30:00'),
(3, 2, 11, 3, 'Re: Nhắc nhở bổ sung hồ sơ gia hạn tạm trú Khu 1', 'Mình ở P.104 đã cập nhật thông tin trên VNeID rồi, nhờ Nghĩa kiểm tra giúp mình nhé.', '2026-10-12 10:15:00'),
(4, NULL, 2, 3, 'Xác nhận hoàn tất đăng ký tạm trú cho thành viên mới ghép phòng', 'Quản lý Trần Tuấn Nghĩa đã tiếp nhận hồ sơ của bạn Hoàng Minh Hiếu (mới ghép vào P.103) và Phan Văn Kiệt (mới ghép vào P.106).', '2026-10-13 14:00:00'),
(5, NULL, 3, 3, 'Thông báo đã gia hạn tạm trú thành công Khu 2', 'Quản lý Phạm Văn Nhật Nguyên thông báo: Các phòng P.201, P.202, P.205, P.210 đã được Công an xã Hưng Long duyệt gia hạn tạm trú thêm 1 năm.', '2026-10-14 15:20:00'),
(6, NULL, 12, 4, 'Báo hỏng vòi sen phòng P.105', 'Nghĩa ơi, vòi sen phòng 105 bị rỉ nước mạnh ở khớp nối, nhờ bạn báo thợ lên thay giúp phòng mình nhé.', '2026-09-25 18:00:00'),
(7, 6, 2, 4, 'Re: Báo hỏng vòi sen phòng P.105', 'Ok bạn, sáng mai 8h30 mình mang vòi mới lên thay cho phòng 105 nhé.', '2026-09-25 18:15:00'),
(8, NULL, 3, 2, 'Nhắc thanh toán công nợ hóa đơn tháng 09/2026', 'Phòng P.205 (còn thiếu 1.000.000đ) và P.207 (chưa thanh toán) vui lòng hoàn tất thanh toán sớm nhé.', '2026-10-15 09:00:00'),
(9, NULL, 4, 2, 'Thông báo đã có hóa đơn điện nước tháng 10/2026 Khu 3', 'Quản lý Lê Hoàng Nam đã chốt chỉ số điện nước và lập hóa đơn tháng 10, các phòng kiểm tra trên hệ thống nhé.', '2026-10-18 17:00:00'),
(10, NULL, 63, 5, 'Hỏi thuê phòng P.109 Khu 1 Tạ Quang Bửu', 'Chào bạn, mình thấy tin đăng phòng P.109 giá 2,2 triệu đang trống, chiều mai 17h mình ghé xem phòng được không?', '2026-10-18 19:30:00'),
(11, 10, 2, 5, 'Re: Hỏi thuê phòng P.109 Khu 1 Tạ Quang Bửu', 'Chào Khang, phòng P.109 vẫn còn trống nhé. Chiều mai 17h bạn ghé số 854 Tạ Quang Bửu gọi số 0931493785 mình (Nghĩa) dẫn lên xem phòng.', '2026-10-18 19:45:00'),
(12, NULL, 64, 5, 'Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'Chào Nguyên, bên Khu 2 Hưng Long còn phòng nào giá khoảng 2 triệu ở được 2 người không ạ?', '2026-10-19 08:15:00'),
(30002, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'được em', '2026-10-27 04:00:04'),
(30003, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'được em', '2026-10-27 04:01:09'),
(30004, 1, 3, 1, 'Phản hồi: Thông báo kiểm tra thiết bị PCCC định kỳ tháng 10/2026', 'Dạ', '2026-10-27 04:05:12'),
(30005, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'ở 2 người được em', '2026-10-27 04:09:19'),
(30006, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'ở 2 người được em', '2026-10-27 04:09:25'),
(60002, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'ở 2 người thoải mái em', '2026-10-27 04:21:02'),
(60003, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'ok em', '2026-10-27 04:25:12'),
(60004, 1, 3, 1, 'Phản hồi: Thông báo kiểm tra thiết bị PCCC định kỳ tháng 10/2026', 'dạ', '2026-10-27 04:26:11'),
(60005, 12, 3, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'ok', '2026-10-27 04:29:39'),
(90002, NULL, 5, 4, '[P.101 - Xóm Trọ Cơ sở 1 - Tạ Quang Bửu] Hư máy lạnh', 'máy lạnh không chạy', '2026-10-31 04:02:06'),
(90003, 12, 64, 5, 'Phản hồi: Hỏi phòng trống Khu 2 Bình Chánh dưới 2,1 triệu', 'dạ', '2026-10-31 04:09:03'),
(120002, 90002, 5, 4, 'Re: [P.101 - Xóm Trọ Cơ sở 1 - Tạ Quang Bửu] Hư máy lạnh', 'sưa máy lạnh', '2026-11-07 02:15:38'),
(150002, 8, 3, 2, 'Re: Nhắc thanh toán công nợ hóa đơn tháng 09/2026', 'Phòng P.205 (còn thiếu 1.000.000đ) và P.207 (chưa thanh toán) vui lòng hoàn tất thanh toán sớm nhé.', '2026-11-15 03:59:05'),
(180002, NULL, 1, 6, '[Hết hạn giữ phòng] Phòng P.110 - Cơ sở 1 - Tạ Quang Bửu (DC20261123008)', 'Đơn đặt cọc DC20261123008 của khách Huỳnh Tấn Lộc (0918223344, cọc 500.000đ) cho phòng P.110 (Cơ sở 1 - Tạ Quang Bửu) đã quá hạn giữ chỗ lúc 2026-11-25 18:00:00. Hệ thống đã chuyển sang QuaHanMatCoc và mở lại phòng về trạng thái Trống.', '2026-11-25 18:00:00'),
(180003, NULL, 1, 6, '[Hết hạn giữ phòng] Phòng P.309 - Cơ sở 3 - Nguyễn Thị Thập (DC20261124006)', 'Đơn đặt cọc DC20261124006 của khách Đặng Hữu Phúc (0909334455, cọc 300.000đ) cho phòng P.309 (Cơ sở 3 - Nguyễn Thị Thập) đã quá hạn giữ chỗ lúc 2026-11-26 07:45:00. Hệ thống đã chuyển sang QuaHanMatCoc và mở lại phòng về trạng thái Trống.', '2026-11-26 07:45:00'),
(180004, NULL, 1, 6, '[Đặt cọc giữ phòng] P.109 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (SĐT: 0383193061, Email: phamvannhatnguyen@gmail.com) đã thanh toán cọc 2.000đ giữ phòng P.109 (Cơ sở 1 - Tạ Quang Bửu). Hẹn xem: 2026-12-01 09:30:00. Mã tra cứu: DC202611275346.', '2026-11-27 10:49:44'),
(180005, NULL, 1, 6, '[Đặt cọc giữ phòng] P.109 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (0383193061) đã thanh toán cọc 2.000đ giữ phòng P.109 (Cơ sở 1 - Tạ Quang Bửu). Hẹn xem: 2026-12-01 09:30:00. Mã tra cứu: DC202611275346.', '2026-11-27 10:49:44'),
(180006, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Nhật Vượng', 'Khách Phạm Nhật Vượng (SĐT: 0338319361, Email: phamvannhatnguyen@gmail.com) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-12-02 10:00:00. Mã tra cứu: DC202611275248.', '2026-11-27 11:27:25'),
(180007, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Nhật Vượng', 'Khách Phạm Nhật Vượng (0338319361) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-12-02 10:00:00. Mã tra cứu: DC202611275248.', '2026-11-27 11:27:25'),
(180008, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (SĐT: 0383163971, Email: phamvannhantguyen@gmail.com) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-11-29 14:00:00. Mã tra cứu: DC202611275737.', '2026-11-27 11:54:18'),
(180009, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (0383163971) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-11-29 14:00:00. Mã tra cứu: DC202611275737.', '2026-11-27 11:54:18'),
(180010, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (SĐT: 0383198961, Email: phamvannhatnguyen@gmail.com) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-11-30 11:00:00. Mã tra cứu: DC202611279170.', '2026-11-27 12:26:13'),
(180011, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (0383198961) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-11-30 11:00:00. Mã tra cứu: DC202611279170.', '2026-11-27 12:26:13'),
(180012, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (SĐT: 0383198861, Email: phamvannhatnguyen@gmail.com) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-11-27 14:00:00. Mã tra cứu: DC202611272619.', '2026-11-27 12:47:13'),
(180013, NULL, 1, 6, '[Đặt cọc giữ phòng] P.209 - Phạm Văn Nhật Nguyên', 'Khách Phạm Văn Nhật Nguyên (0383198861) đã thanh toán cọc 2.000đ giữ phòng P.209 (Cơ sở 2 - Hưng Long). Hẹn xem: 2026-11-27 14:00:00. Mã tra cứu: DC202611272619.', '2026-11-27 12:47:13'),
(180014, NULL, 1, 6, '[Đặt cọc giữ phòng] P.110 - Nhật Nguyên Phạm Văn', 'Khách Nhật Nguyên Phạm Văn (SĐT: 0383199361, Email: phamvannhatnguyen@gmail.com) đã thanh toán cọc 345.000đ giữ phòng P.110 (Cơ sở 1 - Tạ Quang Bửu). Hẹn xem: 2026-12-01 10:00:00. Mã tra cứu: DC202611307516.', '2026-11-30 10:06:03'),
(180015, NULL, 1, 3, '[Tạm trú] Đã hoàn tất đăng ký tạm trú phòng P.308', 'Tạm trú của bạn tại phòng P.308 (Cơ sở 3 - Nguyễn Thị Thập) đã được xác nhận thành công, có hiệu lực từ 2026-12-01 đến 2027-05-10.', '2026-12-01 20:11:01'),
(180016, NULL, 1, 3, '[Tạm trú] Đã hoàn tất đăng ký tạm trú phòng P.101', 'Tạm trú của bạn tại phòng P.101 (Cơ sở 1 - Tạ Quang Bửu) đã được xác nhận thành công, có hiệu lực từ 2026-01-05 đến 2027-01-06.', '2026-12-01 22:42:39');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `thongtincanhan`
--

DROP TABLE IF EXISTS `thongtincanhan`;
CREATE TABLE IF NOT EXISTS `thongtincanhan` (
  `MaTT` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaND` int UNSIGNED NOT NULL,
  `HoTen` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `GioiTinh` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT 'Nam' COMMENT 'Nam, Nữ, Khác',
  `NamSinh` int DEFAULT NULL,
  `CCCD` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'CCCD đã mã hóa AES-256-CBC',
  `CCCDHash` char(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `NgayCap` date DEFAULT NULL,
  `NoiCap` varchar(512) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Nơi cấp CCCD đã mã hóa AES-256-CBC',
  `SDT` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'SĐT đã mã hóa AES-256-CBC',
  `SDTHash` char(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `Email` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Email cá nhân nhận thông báo/OTP đã mã hóa AES-256-CBC',
  `EmailHash` char(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `DiaChi` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci COMMENT 'Địa chỉ thường trú đã mã hóa AES-256-CBC',
  `NgheNghiep` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`MaTT`),
  UNIQUE KEY `uk_ttcn_mand` (`MaND`),
  UNIQUE KEY `uk_ttcn_cccd_hash` (`CCCDHash`),
  UNIQUE KEY `uk_ttcn_sdt_hash` (`SDTHash`),
  UNIQUE KEY `uk_ttcn_email_hash` (`EmailHash`)
) ENGINE=InnoDB AUTO_INCREMENT=469496 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `thongtincanhan`
--

INSERT INTO `thongtincanhan` (`MaTT`, `MaND`, `HoTen`, `GioiTinh`, `NamSinh`, `CCCD`, `CCCDHash`, `NgayCap`, `NoiCap`, `SDT`, `SDTHash`, `Email`, `EmailHash`, `DiaChi`, `NgheNghiep`) VALUES
(1, 1, 'Nguyễn Thị Quỳnh Dư', 'Nữ', 1985, '6b3cc64aa0baf61dd4f05870b36449bf:01b7f361a81d7621643c007df5634d50', 'fd742d469f9949a0e1ab1698508443abdb0b3b72c7933bcaaa17d89d721db748', '2021-05-17', '83d688f1ac65ac240bcfc7ec5f7f9dd8:997fffd2b62ad786616ae99781f32a62', '68f097d92173bce789b6d769e44eb1dc:105fba88580da4369510449a17d31322', 'e58adef7f7d2fc663683ad721776779e2ca2afd21e1407c0bc1904206d309077', '154eab8eb268436fee8b2d489708f39b:9f49fefcc0fb52a60aa92a49a4a5a564ba10e9aea74a136d7a936dbc9c550907', '7f8b8122cc45340e4169ab7b5477d3a383973515ece7d8be7ef2dadde0a23e19', '1ce3e60a4fa2332cd28b68d28711b220:a3275570e81c3c9484beb7427c8539149ef2d53d66dead141e5f63ad24a158e278e653d4d0332f25858a4f9dd1cb9f43bcb5179c6a7802629a2ff91f36eb0e81970154c5419a734d2125c83280610ce2', 'Kinh doanh nhà trọ'),
(2, 2, 'Trần Tuấn Nghĩa', 'Nam', 2004, 'a290cfd42d2df7e0c31386e954d69c86:807a938cec8cc3873abd1ad67969e115', '870427439443e06b18d4146c79598a4486c584262cfcba55d9cca5c163ad266a', '2021-05-24', '30fc9d8cc5fd7545cc77f850e08f80e5:1b9988d138204b5ec9221ede3f3b7215', 'a89d443848b0ddc8a6f76592701b44e2:94b03334c3c15f2bf631d24723957b7c', '12704a72a0a854278857bf35e2e0d94a94a107e7920db33a953a1ca39c71617b', 'af530fabb3ccff8149cc2a7676282b48:20e432bb32c7f185f213f0059f15584daee789ebb87a84a909effdacde674110', '65bee640fd59b34488885cbc8721b69eb92c782ed7c1007a0882bb09b05f9581', '1a63af1db4bb49ed652bfa1601c154a5:8f480e7243ce2c2172908f343f9454899efe7fa1088cacc64417810e85b92c2f08b2317f6ee572deb7380520aefa7cfe', 'Quản lý nhà trọ'),
(3, 3, 'Phạm Văn Nhật Nguyên', 'Nam', 2004, '4d5c6f862e9be32a22b6a1ebbecb6994:9ca0416b503ba9b4311ec9df23a2c71a', 'efbe67bbdaf67adb46916f73c3ecf38989536cfe7e776164fc4d5f0492953f0b', '2021-05-31', '045a1a11d868322218ccd8800c9b9e1c:918c75f62b7d93497f843c2b545eb384', 'fbe8ee3482359e0075eca2eb5fda838f:dffb6a9a0aef75d44f234698464c08d4', '9c93dd7e7b396bb46fd82fc2231d59ac247e556272de4f044ce6c5b9e86306dc', 'ca04a1e41b0274caf254c891006aeee2:2473e5321c49e7efb8ccc4f20baa0ad1b5cd052cef5e8c44e31b6c6589280675', '3bb78e1e953b3afe12a972859283bb95eb83b2efdcbe92418e292c826398320f', 'aabbcc1f0369b45227762f6cb499ad1d:59c3db5562f34120ed5ccdf70425df68cb8ea3a4f7e11329e3f213c38d655113a762b706693aa7c7a6a69274478127450c9269cea5c9bc049c639d65635467f2', 'Quản lý nhà trọ'),
(4, 4, 'Lê Hoàng Nam', 'Nam', 1999, 'eb688a6eadcabf85157b6ee1292de780:7c8ed2f0518856e3ca470b1d7d11193c', 'ca2e9e6ca9a12ee088f2def190710e2022b33fadc223459dfda754e407a9794a', '2021-06-07', '199e552deea1269ed12c03d9242a3e9b:1f0d9955040d4cfed2894f494fef5c5f', 'af5f1f1787f65466fdbc66d7faf38512:ebce3d4ebbf0bb30b75c461caa3cd38e', '8575d6efdfb9c06ffb2f868622135c083a0e1eb968e03ab21302658549446945', '7e13037b56133e16b32f1785b5cc047f:b08fc60a6eff3945a8c75ca8dfc41b75007a6e2b4d242a23f64eaead583b584c', 'f6f0e5d7cbf27cb1ec646887ec55749d17234c715b0394952bfafcacab30bb22', '733ef2f5190ccbdc8dbb9fba42662aaf:410a2986567f52eb7a979d8fd320f7322e74488bc09d76f130a2207dfeafecd8ff755d20a4af3dfdc6c8049fe076cb292a178372d866b825e0fc362a511eb148e0b680cb95ae9dd0af7cfc68637c49d4', 'Quản lý nhà trọ'),
(5, 5, 'Nguyễn Minh Khôi', 'Nam', 2002, 'e5acecff3f573d85f4d5a4bd04a9f3fe:f8acacbf7053e0dc67172628d511d4ec', 'a076ef952c8d9e5a51cabe887a946495e44a9fe6f39e79962faa3b16e55e991f', '2021-06-14', 'f3b827bf19c089d2b045fd81b952edcb:8d97167dc6c03cfda34028084c88b28c', '4824bd3fcb424dad118949540a310b1e:51b11a30f2d5227bbd69caaebd86e955', 'bf311eb045428d787f52be2764ddc4d5c9434d38fc190c9965bd3e774bc289ed', 'f7ac3237b364477d872c2ede7457b958:203ea70fe7e8aab036eae68262b1a9e1a6db4157573e0961ea9b4279240c2b07', '292d36b2bbeff7e96dfcfd2cbb0732773afbcf23c86cfa2871d2674915feb349', 'c79acf361012173e65724855d2eb5095:9439d1fd83347036ea045b3a964068bc58637804f8738742f11639700cbd8ab99eaf4e33371184493062bc1c0c2abaea36e1abdcd82a8154bd2655e93b55f5dd', 'Nhân viên văn phòng'),
(6, 6, 'Trần Quốc Đạt', 'Nam', 2003, '850d250a6262cddcc5edc3ee19135fdf:249636db7b15b97b3bcc50e5419bb178', '3541b9869138cc67dd6f09280925738b8e7424eb74a7344c08218fafbf1066fd', '2021-06-21', 'd8264bd75bcbb27fca04492f492b6912:0704595a16d1a4a4c513e0f75feda8aa', '1a2df9db5b50035ca926488d03adbab3:03bdec590ce2d938f1d0591a5b1bf38f', '3fdef27ed71808e60b074865919ab2211bec45b5f2789b1069822c87f248f9e4', '55fb18f908815d504279a56b59e15d88:bc37849cf38f847637d9440866612f271b65a9a56cee7d1421740f4ba0cef475', '0fbcf8fb1da440753fcb27f7dc025cf18d7e1656da0c4cf0e74247eb61dad51d', '2cc8ec761a871954386a01be2faf3637:f036e9c2f4ef2aaf3bf5a781410021d55c813406fe86a6fa425d86bac636abdf512c3c2ff931b970929fe6095d54629b06784ad64e2bee2d340b09003ec4b2e1', 'Sinh viên'),
(7, 7, 'Lê Văn Hải', 'Nam', 2001, '116fcc136eb47909dbe196d9d4730490:3dcd97389fd1bc50848e7abb896e90df', 'd1130d2ca7f7f2cc85dc8e5d53a9bce37bf1e101fb805cde29434c17540bf807', '2021-06-28', 'e2c600a9f8e148d0de841dcb6f62db89:a19c640c874751502b10957c7d07c47c', '7efbd80376ac7e796f64a49a097b7b33:fcf8482aa3936b5210109bf5c36fd3df', '2a18044106e7908bd38a7166b46c97bbf8eb7655b8d744e9b6618a7e4eb6c2a4', 'ac0f2e08ea8fb24fc510957dbc7b0bfd:f5620a493eeced7a5c81724f8ea94eeb799d80258d7c070bda4f096bba12ce47', '9e0f72b5b7b719adaf2a178c0c0e0d2f86ea5b7d27e65d07786069816bcd812b', 'aeba8f6433ecfbc02bf9b105bc9a5473:055edb20a8e1c20fbc4108e7a87e7aa03e3bb37856b05c4dbf4b049a87ca3ad27d2a1ec56125091a08728aed5b30e79f783b0c28fa6fcd30d4ba580d9fb99869', 'Kế toán'),
(8, 8, 'Phạm Thị Minh Thư', 'Nữ', 2003, '8f47ca9067ec818ee86874eece19fb2c:432a4fa999cbac683d91628e314f3112', '5bc8c83cbd8ea27e108ba1cb0d1f14b40bf8a88b1c4e2e62e760d57d10d57aa2', '2021-07-05', '0ce1fa605a65b054b583121567001262:6f622a1540946f4ad622cdafc07dcd16', 'e612b71897f69e957f5f956ccc682966:2e54d199c6708aebbc8868130b8e4c70', 'd8a489fb072a137a2c821ffe425343487c86f6ba40adaa992d332893749b1858', 'e42c727062666ae2387b153451a17be7:40f1721350af290de6eea61dfa5d885f495217da47d9900f4534b7356f75f799', '2a2eb5687a494e456c6aa3ed3d892a08c2fecc45122372b3c34b2653dcaefffe', '4edcac9dcc38c76d8f7eaae101f6634b:dc9c748b11877ab406882a47534b37b90999dae74f02e38a81061bb39d34db52d72646bfc348bc12c1303f3464d8757ee92e13a665dea925b943bfced96e11b0', 'Sinh viên'),
(9, 9, 'Võ Thị Ngọc Trâm', 'Nữ', 2000, 'de39e308aee624b2a9f5eb1aecf3bfd2:626f82ddcaf6af570a4714d4a0f2e660', '67522f360af4a92eb26f698da15f076b4859d861c22f6f58398928d4f76d17b7', '2021-07-12', 'e5534dfb77e6c87eaa8806034938a3c9:06e2ab8964f2e4039935ff14ab5893f6', '43f02e60ca212feb6eb5fe8d62304255:356f4b129d50e0b951afe91df20dd877', '6e9e34bd5ad16cbeb2c9602e5146c106d1555467832b06c1fba64776f1b5ac24', '6f66af7814e57ed70554ced693457606:1f5971e7498f636246e20cdf40f1b442ee1f6a532724b914f305273aacad79a3', 'b62fca17b0d6f0ea5d94ae5a6a47437c37f39dbdc5cbd3d3263ca95fd0eaa47f', 'f3597b0c1692a9eb23e712fa68fb8bdd:d8a12dcaabcc293b7e853b350d6bc923504e5418b330ae7ca973305166afc1e6253ace90ca2eb127bd8ce866b7fb0e0c0ef41bf43dee3f661240dcff15580ea9', 'Nhân viên kinh doanh'),
(10, 10, 'Hoàng Minh Hiếu', 'Nam', 2004, 'a5aee260293ecbfdc9e9aef6f48370df:f8e8e8addccd31387f63dcca4a122511', 'e762810ee719d3dbe8607414980b8c34f41027e7f57cb6d27601ab17120b1334', '2021-07-19', '8c9ce9917aca00b236d3bd901126772f:cc04e9ec6901fb1936e6e40a0c72228f', 'bca1ca51e251702e8321017e88470a35:906781b57423c2108e25466902f03ef4', 'b6e6833e92de5ccd93a6cceaa66d48c0773241aeae55daeccf4281f798344506', '22d62003d3499e4b33581a1efe0464ad:fe42e41323fa3e806d8d072beee4a0e0989278ef362e6ac5ee692dab37958430', 'ce27343253d5bbf194f860936ab57ecd67f833c5f2c261870d5cb2634a57c899', 'f2ff70045c19b418d082d24b5dcbf219:d3d274f5b4d39cba89be87e975ac022f262e8e52b6b7f4f2cacee07953862e50fe08219d188a687bff4eb92ee714ba85d8f1f15fa63f91547b8b2e1e22053dcb', 'Sinh viên'),
(11, 11, 'Bùi Gia Bảo', 'Nam', 2004, '4738a9464566e52a5bd51f1ba9238509:7185c6cb3ae9e86fb8e744e9c696a222', '72a1159325d544a35b6e602f10b0aa005848ceecfae10254b60266f51bc7def8', '2021-07-26', '50e36ddb5da79b11489a361f52effcac:61cf2bbef61ece9ed6efc3858a0eb1be', '39f55a6d04e5a833f0e17c2204f2152e:6e2be162790cb8f76c03c9cc8941fe37', 'af2cf6519d0e9e59322234d44e8921e083f56c52a841b68960bcc2f018f0b9ce', '4a13785574f418ae15efc4dfa5a7467e:4cf18842783f65b0554b709c1e04a3e04a95db49ef4ec95358b43308368ca919', '729835dc2d9e286353823af5859e85b0fd94a4e1de8582d66e1583276c0da58f', '8d13c5d10ddc839f649e480dc1343456:1f3a3ef629522b07b0c8f78b3bf3ad7910380e79ec06927820765a164285815110b33ceff199385a14cd112193b702b05db6d49cce0f966d72402fafdf434f6a', 'Sinh viên'),
(12, 12, 'Đỗ Thanh Tâm', 'Nữ', 1999, 'e43584a3d9636ac71d20a2677c364d66:bfe3e13f77b020fe155bf56e2be13486', 'e1fa846c3d723d6a62fe3a6c57c9a4e6e482d9a27e247ed16d2431b8794920ba', '2021-08-02', '162d24042eb916c1460122b025e2ee1b:739a881a256e09a8a7b6c69a5c24c519', '9633b70db999127048def8cd888804bc:fc49709dc6faba894a2fb666267fbf33', 'a81c59ed3949e08e75ac961518d0b0a6548b2beb1f830766be7ba6ef12aba829', '1ffa7f65a4f598595d12c83d8e229a2f:f66806d421618c489c4304c5b0899e0c03ff9c339d6c43622920ad7233c893c1', 'f59629e2bca5189296b34752cedddd35c62fbdbf563283e473e5687bef98b7fd', '9937f8dbe55bb21d013548f95b958e44:98d4928a5790f7f2ced849e9e2b0a9b8ead8a23a170b062040abcc63c3e8c0367415c58dbd982f4e759ebfa93ad2194ea41cd655b192d18df1d5fb2e808d69f3', 'Nhân viên ngân hàng'),
(13, 13, 'Ngô Thị Ngọc Ánh', 'Nữ', 2001, 'e1cc3f1c1f3fa30b2573671194599dec:8f63b519bc409df0edea9cc940f0121c', '1767f800ef0285976bd71ff88b5873a1d81334c747dad971777b1b7ddf674034', '2021-08-09', 'b62edb6c3960e8db4078af46098539b1:250818291e83f268c91efda6b39aa7d4', '364b578dfe2d7bcae2463a2d99c0b595:2f63e35167aa08fba53879a37ee86f6d', 'd05062bb94b0cdaffd1cb1ead961a68bed6525a17fccc8d9a7ef23f1df0c68bc', '02dae23760158b9032f2fa1b4eefa7fa:be81832d0a8d05ff1eba3d28f09762a52baef4cf5a636cf2f76333bd2b5293e0', '0360c8ae57a2b4343b047e98ca1c7d6cc7bbb7fc0edeace5b4b0c80b018646f7', '904d66d54f984d204e50374745b057c8:cb02b1127f306563ff92dbd508b823ad277a388a471b82eaa5e32fd624a49e9b7cf2ff2723bc1d46e4b9b0352706946a0cf564164692f4cff674f248ebdd1bdd', 'Nhân viên văn phòng'),
(14, 14, 'Lý Đức Thịnh', 'Nữ', 2002, 'e19dc86d0c095cf0ea04f7b0b7321679:d76b18a58570a538b36edc3a1836ed39', '5ec786484be6c11b447db9e260f820eb8a5581eaaa8a4c97d692b20ed3a47484', '2021-08-16', '01a96fb5ed2f29146f64f0c29e66eb88:20fc16445dc438246e0b47d4e7011afe', '2568fa8e1989f9bae499098cf1222f04:050e46b03609037da62b332702f48f7c', '3fba2dd6f72f77692ab319a95f4e42b30104c99409866677b83c7ff8d074293c', 'c9239da971f2203dfe8c9cdd4f0fd6ea:03f27178d201c58f0b7200a84ea5623a090a207dadab90361a03333f85fb7b4e', '7d8428f81735769dd6dcfc2c0c2382c35a7ebc453964e06f728264ded884de7c', 'fb18240eff6550c88b069d6297ff3551:7bb2cd08e3c4b21c87666da2594af02923ec98eb4a601544f697b6464d1346454d9617eed77776e2eafda5e13f8c79ec2c514f12fe645d4cbd610657b8db45dc1bcbf54a0eec6010e6e26260022d0755', 'Công nhân'),
(15, 15, 'Trương Thanh Thảo', 'Nữ', 2003, 'c4e668baec491819d0fb8a76624002e6:82527f640c7ca567b5b8c7195a7459b1', '49e8a9c61a7bf086721952703b1a053813b848849dd4d139be0fee0e56904b9a', '2021-08-23', 'ea51bc5ae8ce2ddde4398c43ad9e0eda:37dba00f5e0b356593838ff89124e2fad24d7aff4569085dacb75bafd1b71ca8', 'd4fd893d536f7a50b0f4c8f71eb42d64:061852687172771e035afda5e52cd31f', 'bb15e47b7a4c57de33d8158a99a17d12ebe4d0fa99abb3268c9c5cd2331bcf86', '668f7885c0fd5ac5629e2af9dff4f603:7e00f51473799463e02175b479735412b5ad1f9f06e7d1674b24d9ccca79de33', 'dff2c282bb478e3f63c4ff851f262443a7ad0f5ba583f13a63af92e7d8b4a476', '0575a1e83712d645ed9e74a38bc37023:584979e8dd3068a13ba1e4e90d55f5941ff047ce28b3bab22953582e9ce5215d73bf25b9689fcb8740d8da1b7a1ca6654960fc16db2fb8fcc74eb2da7e0c6d72a40c147cfde54a058dcd366b642977d0', 'Sinh viên'),
(16, 16, 'Phan Văn Kiệt', 'Nam', 2005, '4bf493d7e0198c3cf17b8f2ef3219557:f9b5c02256720c65c59044802541b951', 'e9125ec9cb668c4734ca0ced4403e6c76b04910a19ac37ba66a3d65b29676eea', '2021-08-30', '9f0c18ba700e39046dd13ec872060502:6248dfac2956cb7c18a14c777584dfe4', '07b2a256598fc4435ba6fdf5d4fd9eb9:f32add247285010ed4a0e21cc3ec1f74', '12e8188ad356ddacd5d246f0a182521327b26c4bbd56d785a32a6b88b6978945', '47d50a40af2f0ced9dd8f9a21e6a58c0:88ae61eecbdfa26d786e1bac3f050f187696541eafb76e332a58b733933ac563', 'bb033a2645b5096ff6cc9924bf56f5ad6444d7d82bbb8c1bb6ef143a41e354b1', 'c8b17761e5df39baf71ab94096f506e4:5f8046447bcf3ab7714304a7fd2f8df1cab5368a40b365cf2b3491a5516cf47742a48e59b77545e0c4baad31aaec63ec26218ee34a6248371a09eeaee3f9a353', 'Sinh viên'),
(17, 17, 'Vũ Thị Mỹ Linh', 'Nữ', 2002, 'b954b262ea47b74546e687b1333285c9:9fadfb18af5bf5ee1177717ff0bdc96a', 'e7930ed15d831143f346dcba03b234bbccf5ec321c6db9fa9d8fbb5301b85540', '2021-09-06', '91b47a0b6639c89118a614b17ef93dcd:fd0b95f1d269936760af7f485c9746a5', '0351ead2a504d1473ac430c36abc9fae:75fabcf4b169613fdd8a381f0d330742', '4e9ed9ed2403f473e6eb9f3cea4ef613b11aed92daad9941a7c395f390868d9e', '29ef2d66976e239b88a1242ca85ff23e:152e8c3e4d43fe91a0ce0b11566e469e696e76e91857236d7301a144323f7190', '1dd683c79dceafac2b593898de78cca1216d4b7cd39b8a1bed8df3bae4272a52', '06f99facd3a9fcb49b026a9ab309b76b:af9e595f857cb44c59714fac40ac7757f5e942bc9b93a741e94496bd266579cfa6f28b5c2e1ad414a54f962f359897e9018d677c42df1b49bd322e2785e874d6', 'Điều dưỡng'),
(18, 18, 'Đinh Đình Khoa', 'Nam', 2000, 'd07516e773157cc708cd62703cceec44:ce961356bd737b28e78a5ea7af019034', 'eff7ac24b9427da50d8fb9624e29470bd1fd46c5b2b8a77388493c53ab03f8a2', '2021-09-13', '02873ff3abebbf99ab738720b2b94512:b364bde08bf54e09f1efe76d6898dbe7', 'ac4db6552fabd926adc9eb7227c8e191:4987c240ad7190f868fc008910aab4fa', '255f0321f6932e55d233006d16aff11a5454a1f9db40cc29b953f7674271a07e', '0c3944be88e1db7e23c619e9c0cff9ca:7d7f074f301a2fbfbd3f538129aa4b8c8db5929b585ce091e30b300ecccf2a5d', 'fa15a0fb96e2b76de781ac8fa15520d7cecb3cc51fed8bc5645c94e48385f5fb', '0179e3ab0b3d6404207c587723580fe3:9f890293c8c618e20cfebca47e570e90bd2a21392b370d9595b7ee532132016a05afb455bf7fd9d4d302d880bf1682b3d9e832e4d3244330942fcfe5aea54719786b5237ec7b145fa5f0ad6888b3afb3', 'Lao động tự do'),
(19, 19, 'Lâm Thị Kim Ngân', 'Nữ', 2001, 'a392ee2216506ee6d0e09832a46af714:23eaac1a0cc9075e68d80a429986d4a7', 'c68314be4aa055ab14ecd7d419a8e5bec09791b4355277c0a73eab0d9c4c2c2d', '2021-09-20', 'c6a6dbf2660c664dbc2bea7f302cc987:6fb1772d6c0f1e707f0eb34769e781a7', 'e3423fdad56a1c0f11e8d320a028c3a5:689162986ae56111a51ec46393dde54d', '76e777b0d019b89485150bb84ab020916f4070019c43a49461e3323ea8f7120d', '1bf148bb0e0f89b1aea7c4c6b59333be:cf7b4f025eb205ba60c997872c5c25b94d03774a51f56fdd7c7eb5f685634c16', 'b6302685b687802be61a4a3fd2ec15ef2f5dcf2583b91e572fc9b163d3553ab3', 'db85df058fdceaf3320cd92b9e47248e:5f8e1b2dd7cc3d05a226ebc857675ce1d9d69a2a7705ed1bded0be07c210b7a0cdce82b20e6faccf3aef2f040ce25cecd227f6c09f75d2dba514ba1e14d166ad', 'Nhân viên bán hàng'),
(20, 20, 'Mai Quốc Huy', 'Nữ', 2004, 'c38ca293068e379983c4b85e109f221a:96718cd950b174419a5a069741265458', 'f22ba0c525b27eecf873a39575ef2ad0303abb76d94ba9659d52e78da1518117', '2021-09-27', '21959cda5a0dad840d11ca4d6cea3a56:ed26ba842f0453a40b8c94f7ec566088', '648cebb962047736be5b4ffbbf7a7feb:2ed20a20a54b0cf12a3df0e9e37a7103', 'ce5e3f1893a7de46c977f30102951fd47afe65814a1ab3c6a6d062bfe2317fb9', '40708ebba457a3fd4bb038b1102f1998:488f225701bf2809f5ef7d56046c2cc70fcfcc3553787d0462ab2871341d23bd', 'c5b5924a62ef66ded2b206173a2b2b92d923ba1d63cf9a475ac27dc611fb4c37', 'bf07c7572ecb258328dca67d54edbc59:8320bfa3888f275daff5b228ea449ae376d3522c0bb4693b714c348866baa17ec6b5fa2b69f492969277ea6ea2ccf2fba22e66a96da42adc0a18871117916575', 'Sinh viên'),
(21, 21, 'Trịnh Thị Yến Nhi', 'Nữ', 1998, '1d4a18dd05e618ec028fc3368fca5a3e:b209dc6d4e710406ac8fa13832fcb0c3', '3fefada7cfa9f26461bf44ff78d1005d0eb69295ed5299c740e3925f914d4b97', '2021-10-04', 'b36c97925fe56111d62573aa1ea2353c:9386ed707e4b391e37737f4ce388d9bf', 'abe2d33ef57d579396fc8407070ee6a6:52d523bbc451f9308e4b7cfa192b05b6', '8bdcfda9e6746e6049cd24e54d045e1c468eb95f6335d0cb3c6fe2c299c1ac17', '4fe4bdfa3f1a4cef58e1319b31580ba7:5eb8a2df7aa914847cfe07ca4f03a48c7f6badced82f9ec245fec9593525b66e', '4188d9b042bbe19288ca26a910fc59834204355f5738c1081a8b123ddfd688c8', 'eccb20bbdd6f5a4d28c9307e5c748e96:668df5d590009f191b3773a2fe1bb6a530c978770bc00760e408476d4e8b394983f340bfd0b24e60f2731a964aa0f39727669f6da6e7555b6cfc9637c9bf1123b0256644ac8b0d309d977b6897762d0b', 'Kế toán'),
(22, 22, 'Hồ Minh Quân', 'Nam', 1999, 'aa6c01edb2e498b88dc1ee0070e5b04a:c933ca7efa51fc60fb6c86c6cad3fd77', '021b2a092491d9267bffa9bf06c1a9ba0cf1fe6e798135b46ef1e7e1f14e6747', '2021-10-11', '67e30e8af4418e0a3819cb90f591487c:511ec32852647eb78924656814fab2ca', '124c44c00a2b31ae6122afafa7c64c76:77afdd529fce306a5e9c72a75c4d1c85', 'd4c7a140b6b8ca07a10932afd9975b7fbb2081a9d4e34222aa5a649d1e6576a7', '1baa28f3b799baeda4fd2c4034487bef:dd48875c667cb795cb701c7d784ed58ab3cc6a79516f68c839da8891978308b0', 'c6b4e3b3db1b2130759fcb716acf3853564b4604f0d4ad8e9d9333e9512173e2', '5d9a4c61088ab998e682c0f516a2838e:7b29a6477f24599ae0c436974e560ba51a2c8fd52d87f17528eaf5831c7178e8199a1afbbd341b2a3dd4981d82eca1d1acdc4afa8967e2be93a801a31e6bffc2', 'Nhân viên văn phòng'),
(23, 23, 'Lương Thanh Tùng', 'Nam', 2000, '22b69a0b95d7bd7c94fa938ec6bc2284:7fc666f9625b7a28763793bc609aa9b2', '420131b2755f6a7adea7859a889f16cf8d2c7a5930c8f98e59fcd701a0e33546', '2021-10-18', 'bc3b2aad260127d6de3bcf5cde4a3049:da0256bd7aab457086fb27dddb7e489d', '2eb8561dd98789a7021f4f2a155f1cb3:0e6f295f3a3190c35470dce38f923e27', 'b51661ef2decb9a48258fe4de4b9816cc80bed113205207828c7c4d929bb25f0', 'eae0e6c2aca1da6dcd9ab6abd2abd9e4:f81fb4b24a8d72959a0eb5d97be1a411998a5329af16872f22d7cd729e737b1c', '4874498e481d7981baa7a54599a5e9439a375d51163b3b2cf63edc37c742b01f', '6479218bea22799cb0ff2cc19268d91f:987d1055a65518cfb6a29828394381391da9993e83b1804767c7ffedb3681b677ab193f4e3c5c29ec81f130b5e09e1435e1c0e9909dc5754de732ae27ef2e84a', 'Kỹ sư'),
(24, 24, 'Châu Thế Hiển', 'Nam', 1999, '4698ca129678a02ce27e085646fef10e:230a689849f584dfbe8581d67c068550', '8107e9fb995c4121dd8f446411896d6ee5e262a7a688db2aaa675c092457d435', '2021-10-25', '8834586b5fd7b1a7d3f3ae0c88dfdf97:bc8827ca4dd59639f216cc5f3ae4a87a', '9c75df1c7d117d416365d24da3d414b0:ccf5be8258ade208c718befe6ab73343', 'e44383d30732927ee9b1e3d6d7e7093b287ad4b27143ec9e51333a9136d1a4a9', '268f1fcffd3bf0b2e1ceaab419e753a5:d9d3dee342cf3c2b22778d3d95dd730f9d5cb53029afd61f9009df383cb65b4a', 'be236b20e7dd113fec3119737f390bdad5b41cce071fef9cf72fc0ba8d3113f1', '5a0c6b32c607aa53c11f3ea20555a8d9:d78b3113a566ab0b9abe7e5256b2f9f2b366cfb769f6f1ac76c6a2b066f03df77b19a441d1a30b94b2380e31f637f6feaaf646475d117ac49efccc4c9c6e0693', 'Công nhân'),
(25, 25, 'Kiều Thị Tuyết Mai', 'Nữ', 2001, '413526eba15e3e1d6e0bb77cc18da63b:10f165d3a8e1fc8b047bcb0572903fff', 'd32d395ecc5cab46e73bf342f411d22770d8e2b47f4294e6878d513ef97a4d71', '2021-11-01', '2e5012d6e4f5ac20670a6c4a3a654182:5b0f3282ea40ac1c78743a9d34ed19b6', 'f842703f8fd95467a681c72068b91b69:89616df376a92cdb5823d076362d036f', 'dd303634523beaecc61a16cf231ba6d83967277b5c53612313e401c4199f2579', '797851f6470d779ac4a5a21050d4bd5a:7813da53921fcfd0d2ad8f48de5cb00f7b1e1870cd5bd19ada2e879799c3c232', 'e31ad136914deb7e17974e8e33b8fa8b0e63e338f269bbe3a7f1d80c4a670893', 'b6e94927149f38608d2b84dae759d313:245d8348d99ae81f651068129a63511f3b04ba80eb54a5308510f3578760215ad07137068a85d06cf940751dabf4d5c91071c08de9992c662f5a1bb5d0758a17', 'Giáo viên'),
(26, 26, 'Đoàn Minh Tuấn', 'Nam', 2002, 'f2535fc48f750bd55bddabdf2f0e9113:fb509d86acc3ee583a837d117a6359f8', 'c046aa17fe971d392889da63abeae782250b37fd4a5eb1a59d757d7287da166d', '2021-11-08', '5f427e48eb2a790de1db54319f34c5aa:ad93f6efd606c666d7414c17ed8988f4', '8d48105658561efd1355f72fc99b2fe8:5bfd190fe61f5e26240f422e4e7ecf14', '09d7de7ed19f84f108f9e50d44dbafe72cafdacea54dd88816b599cd9cc55d6f', 'cc96d3f2de5bd8aa90083de3b830922d:3808b937371befccec76404972cc0b60acdf401bf8313f36eaf903f76573b2f9', '31a640ab8de6e1dc49c91d689fb46cc58f685c2a12a58f3ba51e064aac53bfc2', '07f190831d01c9885776332c77b083d9:99cf2efb139e1d5af2ae8767e2c6599bd3da345d54a3cd2c3408c4a4c14e647b16b6d68d1fcf8c6efcde670e29a77f274a0bea44ab0b500cf7fa4454da842db9', 'Nhân viên kinh doanh'),
(27, 27, 'Nguyễn Trọng Nhân', 'Nam', 2003, '675d575e6f24b28301c4b402b8a3650e:c43bff0adfc21b23cca9c548d9ef868a', 'ae03660355a198162282a89902cae285328d7a9151093a03cc9da5fdd3158dc9', '2021-11-15', 'c501dce204a2f12805787a27c0196896:72ba287772cca153e0169bd134f9628c', '46f735216de633d22a19475061efb1d2:9124abf554bac72d762c9f1fbd4727af', 'd9536c3b18f4605c95669cb4b57336be51cda299048392800ce9b084c841e87f', '9383504ad987f4e1414c8f8afdb21a85:944a86929f7e0b984196b7d24edae07d591bba8d1a1bfc0ff649240889df747c', 'a0a82f1f5b3588415f072afd321662406b408699638ec146a0a16f8d3503fa1d', '68d7fbe9404ab9374c437f52f6c96154:bd2fa791e3a59205274d89f5d93cbe01329852bdd29bec72f178fc9bc85d24d64738bd212031b2c228a67201f3dd0f96cd31b371986d162b1b72b840bdde6903', 'Sinh viên'),
(28, 28, 'Hà Quốc Khánh', 'Nam', 2000, 'e90fce3ea92c9c39b5544c8de4c34c05:25ed04aed45583b4a15d5aebd9ac18f9', '0e2a10a012877ea782cac7621ff540db0d730e29feddfc15c9ab0fcdf134ca6c', '2021-11-22', 'a5be1292b066e3a74d77dbad86ab6d9f:7700afb6228cd25e4c2a95b4952bf3a2', '6107f2921cf0ba33f9989bc742eac4d3:c092cf128c12b057cd164da72c32a8fe', '5dea0b74348394b4954433f416418e86869a2abd47b8da9540ae22bd9857c820', '25c850e3702bcdfc5d34eb21a0c8d236:9cff945ceb7fb060cf6351838de2ad34041c23a50309e35c2ce02e4cfa9be084', '75ae392ecc58535d29380ee3cca8cfb522535c679cf5272d92f5dcacfa61a1c3', 'f386e01e93ac477551d1b6a9ff3d7e2b:7396b2aa814e4cd1400c04a1907ec2b67b2005cc20d640111c67903a603746aa1019caea08628896b49795bff271fd2ec700231c4104c7c434ed97f5791d6959', 'Tài xế'),
(29, 29, 'Bùi Đức Duy', 'Nam', 2004, 'cd5b29d32c314f8ba1c2b9c13fee7116:587c0b9832cbb6dfc6a6869e317bf8ce', '12454fcfa9cb037ad97d05671e7659e48efd33121072b64f184d30d8cd86c05e', '2021-11-29', '97918fa72394df9fac97bd796998bfaf:fc28a6a1921b52364edf9d95a8234799', '79337c013c78ec6a65911aeca344e4a7:fee03475e207bf73ce62e8707211bbbd', 'd93e5e0e44ed998241327350495ebcf4b2a6b639ed80a18f780ce6a6f6157780', 'f39434e6902da120c5e7bc0c123b3706:703661a0a5a63e27750596fdcf57e14afdd37cb5c7802bd2cd9c58da4c05f334', '6c6948e67153d85b180faa59115a408183518a608c4b1fa815fb807e8a45ef1f', 'f5ff7210ed4a0495e7a688ca33f39eed:993ad8a6ea874980816854146edbb1c1d5eef2a06cfa6e50cfaa35c3452b4903acccfb0c3faf249e737ac3605758b2e86392e0ace4bc4cf8b1436ece0ecc4f54', 'Sinh viên'),
(30, 30, 'Trần Đình Trung', 'Nam', 2001, 'e90b05ba81afb990a570b54c4ff11238:33dd2b5fdbe7cb919747942d3072206c', '04eb2d6cbba983a2f0047cc9dff705f0b2efbc4f7015c3e41b6186eb9d42f702', '2021-12-06', 'babbcb6ba4e997c84a866fcddb970a08:bcbdd8a2101473fa3393869ac039cdd9', '71702fedd6444de960286220b249f775:da6f436279748074e803ee0b1a514a82', '801178786cc3b45268353fb660196728d617d018e7d646224bf00ad7c9b77788', 'b4853eb5bf7fc3f9663d9db187e63e4d:24120c5546dc823e598d48a28cfc54b859da240806ad80e43ca30cf18fdee5bb', '37bb939bffd459d09857d0eee9409dea65a123fc7f0dc4fb8951fd29d7a818c2', 'b6487f8159763837d9f1f8948d55d7b5:c52cea13224ad8018c67f03752e5d900a273b2ee654c993b05180ab733133d25156fe3df693e8273abf7a88a070378934b375cd9403c45917c93f8b1e09d017c66df6757a106f480971f2480474adb3a', 'Lập trình viên'),
(31, 31, 'Đỗ Hoàng Long', 'Nam', 2002, 'a4065a0930e9ac4b4730786194de6eb5:ba811e4c1735e800e94e7bd40fa489b7', 'e5e1a5780f2b3bcb9c9bef5bc2fa07e7172e18e1aa605b7f170dea098ae77b79', '2021-12-13', 'c83d3e3659523fd071912d501b36b611:0cabb1e8c70c83c3b388165ed9f139f7', '2e6f43498eab7e72137e5ed79d696964:8f38b6afbc12bd072b5b7ce0173ad6f5', 'b2b3ab5b53a56d3d0a5bcd2e412c338752ccc5fab10b63967f79cfb825f2fbef', 'e07e8546413ad9d35ad4ac05148d26f4:59073082de144483729d5cd66b4226239a5e9c5adba3732d4f0abd1db4cceef1', '3381d13e777f515c84b34322356945ea2aa45582fe815d9a6d2a8b7883d2c373', 'cfeca16ac94a3afb02107387137d63f3:cf4f1a67ee572cf956880cff7bf4f84d96883ee82914c3de0421cbc69ecb4d3cc4ad33c88d7f061565616fea1aaeedabf1c993b633b01eda64c940eb525f8039', 'Nhân viên văn phòng'),
(32, 32, 'Phan Minh Tâm', 'Nữ', 2000, '8502396ed33dd50b333e6e09bf7ff1ba:f223ec15d2297d897e9b5346c19468b7', '4b22e4ea9ba90b4f019f3e37ee0983f78c319e78f637a426b2a5a147dc3aa5e8', '2021-12-20', '16565d71a3da6b05979a2b9201a864a5:be21e7e3abd4a99b9f6ffd12288aa63e', '6b142df02644a0bc0a199fb833ac814d:7daded08703f4002a27bb7bba10d1277', 'bb4cdb42e1de47520fee168c6dc5abef8d0624629ea4e3469ab9a486f167bef4', 'c93c475ced5800f216f0544905a0b4b5:c26dd5dc42f5a9a008a0de2efa76b065b748e2ede4df9ca82a8c8d13c789b1b8', '697e9e83db8a9580921a00084d4fb5cda16a402ee6d1bdc7028be42df5a66e87', '263fe7485431bcba4a257bbb7cbc378d:6ac6498b0f26cf7c8d9c7cb25a98687cf4e91b8972cc9ca487dc5af12e4b1013bdcc16978ab41882b39729f8e925d440d6bb2da7f3cb88e081a4823d307b5dbe5126c9784d32a6f23c887fe8f537850c', 'Dược sĩ'),
(33, 33, 'Nguyễn Công Thành', 'Nam', 2005, '476eb91c2620b4fdf12285eec2d400ae:9d7fcc1cf483158a10cea2b2afda1c57', '199191138d0177def00bafdea1fba07c6252bcbd09b278ef209a2768dd0e79c6', '2021-12-27', 'ecd91dc1a8f4cf6ef4c43070262f2f21:9cce33b7164ec8e7ed562b306530f556', 'dda944223de1ba7e4b968099238cabc2:8a53289a36a0652429a622691780ea89', 'd822fa6437f6f5bab64cfb511a0c67de8f8a5f1cecdff6507631d42c92de2e83', 'b803a265d1a75b627aad87d5a46a7e22:e29a14d6e7c81848d898ba0e512af54799d0d14a54b4727589f71654025aaf8a', 'b80203553c31d9a8aadced772c1dd603e25adfc962ee86d6a459dc66e5b203f2', '684a6ac782d13b7a6f0578fabfcb67df:8d7eec1ad9e31185179cd7a5bdced0c4fb85f8891aa6f1de945ca6ea4439c5fb12724c7d310cd6b2475cffbb19aa820fe2533c807ba8cc77941d7c7930999cf3', 'Sinh viên'),
(34, 34, 'Lương Xuân Bách', 'Nam', 1999, 'ef1c9622a57691f9159e3b540f910407:b7a36b4a7ff117d9981e09fb45f6d582', '4f9e1e1e190ed7bbb9329feb65d3ced3d702d18387bbe3ed882fbd3d4f59658b', '2022-01-03', '7c200eaece085a191822b46a2cade522:2db83dcbea627f7bb9b3bf371cbce583', '8432eca1b032ad9923e2f331f0bce8e2:f75c50f1e58cf1fa790e23a5c3bdb6c9', '1cddd6a53480238606f531262c578f88fbdf1786fbb537bdc0fe44ef664cfde1', '436973ae20ced9151ccd1f16f0a48a28:2761df64a57f91b1ac9a6b1899c6a3212704404f1be398ae30773d7810a3744a', '6177fd5216df380f08e5f60710da0ac0eb552a456e426bfeb2f5794fbd3f42d3', '82cccbea5e0161b6a7d98bdac9417737:a516864f4cd1e0d9250fb7be4056b49afe3597e4dc28bfcf56e1057d39885d06af81b690ed04fe19cbf3c2de08b6fbc5021f3faa0515de382f744756f6b75336', 'Kỹ sư'),
(35, 35, 'Vũ Quốc Cường', 'Nam', 2001, 'f4a4e075121e558f4b26f012ba3dbcd9:c7a8062103383fe9d7b3b4b70ec21b0d', '214d13487a9344b5e641afbfbaa75fbf577a50efca2ba9cc325c43255485593b', '2022-01-10', 'd880e8cb80d0a33cb2d4eb093a7bc598:6555bb0209c21cecc4f7885f40a62d31', '8a4f936f8e33c2df74f7cceed920e888:a38a2a7246a5e239e7747cfcdb4fad8a', '5c92cdcaffcc41bff89111f81b410aabb341ea621bf1e206c56bb46045645205', 'b0afce2785b12f8b4d9fbade171cb75a:1ce00e687e770414cb79463586c1c071c03b54a68db195aee3e503a191c40467', '5ce3099739ec1c62a5abd62145f302dd8d0afebceb90511da64a8aa34f6f8b18', 'f8f3a07a75026e0f77876b2beedd8973:8dd5742efa7bba10c0622523e7d458c3b55619ad2047e9a4d0ad892746b525f02f5345ea0d6f60620b569b7c5140977921d1760ed01c8ccd0f3ff7e810db6e60', 'Kinh doanh tự do'),
(36, 36, 'Nguyễn Hồng Phúc', 'Nam', 2002, 'ef52f2ed03b44482ebac41d2900d6dc6:b22b68b3fd6deb35d9ebdfb7789446ec', '84916ad381600d67954c54e84873593c8daa97964a442e5591341ed0d1406fe3', '2022-01-17', '0e9c2cfe8f2594225b5b5242fee6f464:06f58c4387c59dd48d1ab51bde4751e2', 'b152fe6adb56eff6557aa08d8ec649e2:631c044439e268944f0e0bae2dcd7468', '803c4060df6f2bbcaf0f673a1e81e75290be0f8087947dd0283dac5b068dc83f', '1246a6ecefbf37e335e2975dfad32ec0:4519ec29b5aa870b5d8473e333ee40e1131ae0cb99160edd5bb6ed0e2d14edc9', '961cddbeda16abcf8154ce7c9106ecb0bc4bc8a79f54e0ba5de0e3b2713975e0', '7701b6eeb4bd7f93a7df22df649cc298:38cb1c339a57586e44f114edea2d3d306028fd92277db487224001b2d50b95daf4b9d84e16aa7e7f7bfcd6049c57c93b06934ae17a49e0ffca5d67b85179c0de', 'Nhân viên văn phòng'),
(37, 37, 'Trần Nhật Minh', 'Nam', 2003, 'c098a2cbdee315bdf8fefc8ce38a3ba3:a84b0b9de5de38b1b9ca326951deb134', '66712f3defedcf367e9968bcd8795e7894d293cbcb0ff567130b22bf09099fa7', '2022-01-24', '2e0e001cf0efe16e07207a0b5dd36882:8310797b8eb321ce20fffee0c8d9aaf3', 'e6b088997bcd6cd90761ec0a3ade9659:a7ceb34873ddf618b2d302f2a7306d1f', 'cdbdf7124597fc29f6d41611f4107cf903fdabf7b30651fe33e216f8f6595a26', '4297360f17c01415e8c4c96b97fb2995:cf170d28ee10f46b7c38f706362329ba838be51c5ed1a440fd6664ea96d14be4', 'fc8f5da29347e21537cd61ac5a4e9a146f427a6d0f1bf76ea3a4e64e511447fe', 'f92fca3a4f1ad2c5ca38315d805f9d16:2758c2b4e1d05a455f8d64c41573bd6b22ac93c411b05e525b2dde80e31166d4723fc36bfe750e933a23fd61575a66a5a0c2ccf27680c7a778676e97fab4e00bfbe3be01d2609c8de807d03b0036fe5a', 'Sinh viên'),
(38, 38, 'Lê Tuấn Anh', 'Nam', 2004, 'fe277872d94fa62f8f60022d1e9b1d04:b848ecc0211f7a611a2180ffaa671df3', 'c07ca81578c45ec903b62b6ed43068d54ed81f3b56a09fb30d8d37ed0543c839', '2022-01-31', 'ccecbd2162fa89dcc446447e11de97ce:d61aa5d629907b7595af1fc9b121c162', '0a8ca11b88ecd8762dc60c0e5dc35d05:a30d1c0e02fb375e57185536c2ed341c', '1eb408b5c0d458f4599308b12dd239f783d2782e7e838aa555550dff02791c3d', '47606d9c9929536e2a80d12846f4e986:590d967471eab188141c1b2ee8a254a04082cf90f31ca14507f2d1892edbad94', 'bd76e3e5f6234d86fb7ca2437de4930c824c33b43a233630561b98ae9c8815ee', 'b9ab62fb4ed430ce3817f8ba2a75fdb0:76b8c767645b8a913e68b04258e43c4977c863272013d0288c588e431a2c252a66ab2a18384b3aac65cfeee98f445030f930d326c462a498906ef7986d6f4541cb9a66a47634fefab0e269e0033abf22', 'Sinh viên'),
(39, 39, 'Phạm Hữu Nghĩa', 'Nam', 1998, 'e5b873399bbdd4dcc60cb34b94061457:0fabddf8e94b22555abbf263a2372153', '5cc69ca1aceb96de5e2e2c777b9104a8c2a52148c62aabd9e56570323eca6f15', '2022-02-07', '19e203da2359657a16fc0167d45bf022:63032068dbd10185caedc3b956ee9740', 'd467ea51f4c412856854208f5884ca41:dbd728fac9f8ec8c31dd889c0c2ca1e5', 'c6afab9cf1b4ea65086042fc25ef2f3dfaa70c7451f8c3bc7f9a68134c8e14c6', '1cee010d06663bbf693cce635e79300e:3fb9598d102064ca45f82629b61ca6b4a5942b36b256e38ef543f0a7bfb81b6d', 'b6e808025d606f5e8402554e6d132a6ff60f4bf258ff8e234404460bde8eebdf', 'f1e4510e3913f126a7e400882db50077:f894b3c7b570efe8f8787845aa6d77769b7af4ced3985d41c273ac01cb06763d0c7327b0adfa395194c4708ca5f6fbb42094cc10aeefb87522510a5c93c8a9ce', 'Nhân viên ngân hàng'),
(40, 40, 'Võ Thành Đạt', 'Nam', 1997, 'fdb3781938532ac59b5f4e3dd7c00bc9:b769d4df0d9180a557a8124af0ce5cc7', 'ed562edb309916badbb6e710ea8cbe7a0b0a78da418ca51d84683d60e11ab930', '2022-02-14', '020187cb1e699fe3e8841ae6e7d2ed42:0d78e59ce73de490b8d9cf3a1dd692ec', '1f1b704b9b139597fb946e7c85595bf1:8e1a01ea20954e5c1b439fd3493919fb', '493a246aa4829c6d11a30cfb3764d7dd79c3a3866ca1f8cb101b97e06c3eecb9', 'fa97d0a96c710380fe3e8aa3df1d1ff4:7e26c2f3a70c023821a9baf4853474e3ae2dc91edb297647e7381a0c64329516', '0b0b023c13a7a73fe31d730b3ec0dae64dd61cdf9fe8600c0dcf2f83e9740a12', 'e137e97853afaa010e86b70eb48bde14:262ec4ffd741de677ee7fe2e35f237d6a52e2a30ea4d582d38835d1b051d829893501f592217a92a243816cd74ddde9d28805071f71df3d68d737c9abe41462f4de5bae8aeb90af7e29b4721d3e2f637', 'Kỹ sư'),
(41, 41, 'Hoàng Minh Đức', 'Nam', 2002, 'c6635b96bb4106007a3287e36e7b693d:0049ed6a3dcb0906ca30132afddd6b23', '4267f5db06df71d0e99a48d21f9cc6c90f49ba54abe6fceb688a53e967b182b0', '2022-02-21', '8fc78382d8e8b4b993825bc7e269e13e:823e12467b7191a54d24e5eaf70fe289', '5e0d19b1b9d7de26e3e1a632a495aeb5:711b4991654f76d3634b6f9bc2073928', '42d8bf863af1a6661a655b34ff9d2a829f5355632a3e499f0ef202f658a6dc7a', '7c749ff53b2e863f3798ee206c001b1d:1de27f7e45f26a65341a7d09fc1b43994e9b9c49a5f88d5e0f7033fbae697ba0', '5fa15f823da81a799b56fe73abb9c51fa4c72162809e6924a9101f588888f8cf', 'ab6c6ebc27d45e5dfef66b9f07583786:05a000c71c4b65c930e2df00c3b98536ac874b08e23b06e45a5f9d3c9061bbd8b1863f3b85b2a627712e82043fff2232d5938401df9d4650874ceb8e2c499bf9d25b77178265faaead182752c8fcac5b', 'Công nhân'),
(42, 42, 'Đặng Gia Hưng', 'Nam', 2003, '813e8127b623d59c8a0c38c126ef1629:970855567f8deb7d6ed64d635dff06cd', '4eaf47b474e672078f7aaa59f466ecf76ad98535bff88750ba30b365bd712847', '2022-02-28', 'b0e9b91564560a61a6ad1a06e6685668:4dd49055e2061c223171287677ea4736', '545fee5345f72e1936f6b6f4c9b0f76d:e132a270ea55c4f98477d65384c6864b', '43c21aa31a8d74bd4eb21d14f7a7ab9f80dd4977643f47bc559cbacf0d80782f', '114254cde87e6109163a9f0415a387ca:571562dc693ac299ebbb77d8835834ad65a1c68b547678a64fa6543d664d1adc', '7405cf2f46eab7522e2efdd60e6af2d4b5519b7a1ac4356353c28f6ee0cc3897', 'f3edddfdb654ef933e7ac6dffbe1a7d4:dfed049d3ab23537e06df608ad348f737db320960af055cf4e7e15f28733021581ee554ba25cb4da6e94641e8a9c67357bb005fb7d2576001324557bc52b704dcb66e02ecd622c9c9af6d12d8d26c28c', 'Sinh viên'),
(43, 43, 'Ngô Tấn Phát', 'Nam', 1998, '7d59c4a71f8fb35ff58c13b954ad53c8:6f6e7b61b7351533a0052878e2147a26', '96e39ee5d3a20431187d3a6a0ac020be79994c6afc1f9b750b6486ab9850a349', '2022-03-07', 'c7d184c150898150d636dcfe1b912a7c:1bd549bca62866676dd28be027e5408a', '0862964322ece8aa5466918a9e2b9c9d:d406da937c51d964bdd5e671c54f280a', '3b338fdac7941422d17c26708c3b3a4fb44cfa22a78524729e727496219245bd', 'a46868659b99e77cd084c125465d40a9:dd1ba59abc598543d820878059c6171486d1e95becd09318ded49057225ecfd3', '441f6bc914be03966b9d82a545aefb110df3b1e153ed20a8507fc60d7dc4b535', '3531b7b3adaaa84219315a1a808a895b:20d1594f30d385d32d56132980bfb87732c77e1e165b16efd5e8525b5e8597a2b6f633e0f5b4c1a9d1e6ed3c7aa38139c75eeed10ae52f242cc2cd5f2e2347c2', 'Kinh doanh tự do'),
(44, 44, 'Trần Thị Thảo Vy', 'Nữ', 2002, 'c2100a029c258edaa680a5140618becf:907817d6bf517f47b5ab95ab8fd16f23', 'f227428ebaae77f39730cbcb387c690dc4b6954ea694ee4614bc8f4f3486c17c', '2022-03-14', '9ce62eaa308d16086dfdb7af32e439fb:c7f2481b8d114899e77e0b484c205be2', '8796d7f5ad83bc7b93f7d3d391015151:12553dcaa23a1c1dec1633ab6db299bc', '9fc322df37b295ba63ee8840f9abcd90a421292c2468cf3405f7b6f776fbc24f', 'fb3904d393b3657909b73a65107beac0:3c20d88ed879c8905df3a5beecdc720300f67a542671fd151a5412562ab7dacc', '7c1e00fe2611fbb0cf0afdb3966b3b5e8103e55e82e3cb6c3f79dc174fe18d7f', 'c4f2f1297e4daac446a9af185f693337:97a094187c4d62b7b032a2965b80e47573ba77d129871928e3dbf4e1a04f646f74a0c860eb716261c3acd6c98693dfbac71a158f9f445ec87c9367b5a6544d72', 'Nhân viên văn phòng'),
(45, 45, 'Đỗ Thị Thùy Linh', 'Nữ', 2000, '6cd40e93c6ec3c692867da92baeffbfa:2d7d72f747d715bc5713c6618a83e002', 'fcee61ad329c9c25bf75f1c3bdef3af6a99b0b442389920a5db43ae1519daac8', '2022-03-21', '1cdac10c93d805b3873442b2a62b8fa1:0e0597b5c43af7134ef17d818f813c21', 'bfa8fe8377223ee34bbd0cf2eee8ba70:ef5d06efcde3c27cb379371b67806e05', 'e17d04ab4f13ec040903243a8f82e5d59a1e6f299afda55bbe8cf020daf37cd6', '3b691905fe08a596bf74db7bc4e7996d:3db695e1c61ed010e25365fd0e20722d38595b7e94f6ae4e78fbb5dc2fdf6621', 'b1e4c4d4a139dddbdb87c829dc0c66f86e49be928462c0ef1d012d25f933e136', '6c3c04ec3ca456077e437a7507cd5e31:7e9a86e30d5585441f7bbce7a366543073aa53a32107e81a2552de66928e6f2e54ee7b1d79e9d194220af2ec0c0e5661f7a85f247ca4e058fd83922832ce738e', 'Nhân viên văn phòng'),
(46, 46, 'Lương Thị Cẩm Tú', 'Nữ', 2003, '09ec844238988a0eeefbe1d5e2da7c0a:96135816ba0a1a4261716378ff7ae307', '70adc3b11ea8c20f199f36cfcc16445936951ae4a79957b8c86ebe81aead2b88', '2022-03-28', '9f7bac11a7d5275a682562016b85dd77:84f4042b6258b9beef2c945088e033a6', '3df858b0fb79b9649802517efa722256:832912b02c708e9732b6f4f5a55fffb7', '5c014485d91734b573dfe57d0672dc9ac3b5d26dcaf23ec26b16f0e74011f56a', '8e555041c3a11d8a504c4aa44297e1f2:acd467103672c9b841e2c6481cf6feb068ec03bcc2208ec28666a09bd2d85a70', 'cfae711a70d1601ebb4e6a2ee5f7440ad700d3ce3bb68358298b1c188f033c84', '1ed9872213b25218263010b6c7596851:f13555d86c099eeb43e7777fad2b87fd8ed0e9d2f1bbb89faa1d6b328067525f64219e653bdfe1e126452bd05a1b8904894acf59e3e168aaf7fb68d834062f329902926fb873fd8ef15f94bfa635d792', 'Sinh viên'),
(47, 47, 'Nguyễn Thị Thùy Trang', 'Nữ', 2001, 'f7fb33549b3e69a859f9af66b4aaf833:434ea336a1e8dfa9cf97ebe2d5143568', '85e50cc2ffd30e1ee53f8365cf70abaa849f9de1d2701ba448464c62fa6d9e1e', '2022-04-04', 'a641825aa1e46e0aa56302eea05aa5d5:9d143936e907b965deabe46461df71c8', '5a88d4aaf1a87b09b0efb397a125de52:dc610c63f0fd2ded663ed443706209de', '8ea4ccbdd56731de307292e87f11cc8b6873c4ab11b26a03bb35da837d6e35be', '85671c0dff11c06c7f3b379916dd9c24:8f8847a8624bc8002dd333b089fcd19c12576eb8f76b3c2c1bc135749af90fd2', '121c8e127e876ebff3d42b4f88fb7c6759d267ebe2926ded1ba32f8aa38609f5', 'dbb5f47098e16479147f522192dee5ef:48c342351c1477a3af850968b6061d7aa7c8bf2d22239592ab6092a689835ea5654afa866896ae0a553dbbea24985ddc000b49827b90371996d593b5c1ae71c8', 'Nhân viên bán hàng'),
(48, 48, 'Huỳnh Ngọc Huyền', 'Nữ', 2004, '91a5c513d50cd1ba5b86cd8e2c5f36ef:8ff23a205e5724e57c3698062162033a', '210cfa25166e2d9a2a75227416d770e478efcf8f99fb4a1cd5320fdd4faac895', '2022-04-11', '79f2e316e55c84ad46a5c561b1315868:3eaee9734cb8bf08ad3534479cff0ea5', 'a05547f376b5aa7aefd130df800b0da1:f81c5f8f778d21c306f955272da97705', 'ee1f1244479f0a17c819ed35352c7e57dc422380d72f8dafdb36315f71afe761', '6fed929c04a226a762f3e80a4c291394:b896f95042a0928f8bb70c0a8aee927472c767ae67c47b9348e5b50a7af8b741', 'd2dc29ad4bd37d34f319aff56ad908fb95504bf552e0193e56fa2fc9ac23423d', '13e48ce456e37805db2ae9b206616012:19615452c6b0e8cf5672c28c53cef283ea43ae8d04d3ecb31ba227e2ce6ed5bd6362e66b0c5f1588ddcd5e72190ec2b08092004b7c83d5c37bf621d4767ac78f4130665af204e96c97a2a2db15e5ce7b', 'Sinh viên'),
(49, 49, 'Lê Thị Bảo Ngọc', 'Nữ', 2003, 'ac2e565f8ac69e582229ba169df38a76:947d90571fdfd1ed63c69ca4d8986120', 'f67b34b860e4f988724d92b0a00ea3791e771ece551b999b85420f1b128b54f8', '2022-04-18', 'aa829f9c70df1f8616e0d656d9089a28:c552b4f98d15c4ce99dae7d41fc7cdf6', '57e1eab9b80b5000db76bfdea195fe80:0a39bfe086c937774a87eea56f4bfaa6', 'fa786467f62b53962a88a159818c230dbfdec5cbeeb19b1865975ed53e2ef453', 'c076d08799788ccb8d9828d6766cc493:b0c72a69238e1f7f3ee60ab039d11b57d393171ed8e45de5d401ac963a5f7b32', 'fa740300476ec763f38135aa90da09329927ed62f1fd69fa18ae740ea5733cda', '6d565478b2190041a18ee555b1497ee6:a37206ab14c4c4674546df9a928bb8590e390998241039851dc25fa7042855dd34fd58bee1cdc69362c7493eaa99e992a6e16db60dc665d14c29716230e104a017fa5427509ce7153804aa5ab464ba20', 'Sinh viên'),
(50, 50, 'Đoàn Minh Triết', 'Nam', 2002, '97cb0888dc5b2157a5936e90b4b9802c:dda97bc733ade1ce31e4492811aecd71', '7f27a63bcce497c051c5f8e4498dfe0c55135e13f9463ec120e08e93331a348f', '2022-04-25', '8aef45695d1e5a78b7355e3f0bc9254d:ebbc8108774ff0812b24b3932929cb8f', '69644b7d382ff9f1efe61ee2a91d9514:82b45f5a4d435003d04a45a3481f6db1', '524b5bdcd60f742eac54549dc4a2dad94e1c10018454c65e471e83bb09837c21', '1535f07eb2831627b19b858460b1a191:c7729a8b253ebf53d8ff97342d6761cdf3b87ad9a8f7601eef2b120ff002c4dd', 'e20d334c218b8ae43d6314fe75bf7f747ab0b14cbc6a4b7e6a822168d8442b1a', 'ded78acd4b31d67fafed3b174335aad5:26ebf1ab14f3c1f0d07d07359e8a6c5ae9f94be9931d36d5d6f31aca3979383d6ee3ada6f098137221d37834afb7acd9ca4f694534dd17c17e01a4e0a5a3526f', 'Công nhân'),
(51, 51, 'Phạm Thị Thu Hương', 'Nữ', 1999, '3e9cf377498a495422d940fd1b803b45:c169e5b99c703eb32b8edb58048baa68', '573369780fb891b9e715ae43ad6e13a2128854c6395a72d1746ae153848f997e', '2022-05-02', 'bdc886bc5458128be8ef6959369c12e2:84af1ca869f145617eb8a2ff68e8e72e', 'dd9658e2211816189823454592a16264:80d6d44e9256f2372d0dfc38c92eff54', '2208025f73c6db3c6bb0ba7dc8372f5f49167e0875764b9ef014ec4468c9ca4d', 'b61e0a7ff693d5c5c084c9ecc43ff2fe:3817ff5186b58727a49cdc897cba8d219076ab838dc81f0cdc2ca794ae182440', 'd7fc66d25708fccf06d7f864756ac6156c53fc3efcc84b61859c3c45e9506169', '8104488a2747d682babfcaefeefd6977:12fd17e72920308bbe3b94bf3896a8bee6a52193bd512a439a9d13bcce8fbdbb6f78c6ea856f9f87aa22236b2d3b6b400a428c951400e5c79b7f56ece3c4d732', 'Nhân viên văn phòng'),
(52, 52, 'Võ Thị Hồng Nhung', 'Nữ', 2000, 'c13fa954e95600d989591d18bd099999:27e98f140cc7da820c7b2516cbded0d6', '2e15e62ff7f9c48fc1d47c690ef2e4c67a5a84d9d493d298c8bebdac566b9a59', '2022-05-09', '0920bd600a5974d63630f65483ade710:588d911446625599a6a99d77d7bb4dcf', 'af7478d9dbd19d4ea1c82d43943a5644:afeca6adee7c99db38aeca6ac4371a54', '818d8e27dbfd81f2ae969983d9070647370f65989aa923b62d3beda8defaf03c', 'ea6e4292b601180d88b1d4129fc19590:daeb4e50002246a3e7cce2d697f3252f41e23595772aa4f90e9820f26cf811aa', '1901d0a54cbcd60e622d5f02e5795866c3a93de6aa1d5142fa9766a36c74f7b2', 'f6569d33d2edff9612f5fd55812072b1:23c69724a1496af3b17e75d9dc6e97fb7f15e41fd77c07cca7f20b915fdd02390f88ea34479a1aeb0ff75cf26c6aa3f69840206f9de56875084282ff7a6895aa22eced3c479a8c9626e25918f1302b6a', 'Lao động tự do'),
(53, 53, 'Nguyễn Thị Bích Phương', 'Nữ', 2001, '2a1751836c21cae1c98f6281c2dec401:2de5ba3054fb07ffa284468e2c6b68d5', '4ba33a5c2cdf97d0ce7ef86c389c9cc39b4c293244f251afd861e3bd55533741', '2022-05-16', '31b8d4758b44018aff28361a06659af8:677c7076e9e45dfbb878a1fab7cccc42', '353e58cbc13016e743904923253c8abf:e40962dc5b155924d791c8304a5c58d6', '33c51c506c29c38c4ca1152fe43b7b29077a3b68f583feb42ecf37aa2f83d90b', '28231b1f7e6e11a311afa5175f36a404:cdc5949352d6b40273405204e16e8f78f71cab279b69e0a55b9c276ffda47d70', '6cec1d8df8cab25b770976df244673f14f8c928871167c1cc5c0a2d9b53bf22f', '5bc411d66517c2c02be50006f04f782d:0ded855dbf108be5d5f9c8419543bb3bfeb36dd9c3887e0e93eb64fe797871ef6bdc5df403bfb6f24ad998196c2f3926', 'Nhân viên văn phòng'),
(54, 54, 'Ngô Thị Kim Oanh', 'Nữ', 2005, '7aaa25a6fd3f2cfb81f745093eec6714:3f9ea2bfa9004182f38612fe611a4525', '4a7c1aa7f5fb1d38acc381b8862b45efb225b39cc32643c3f41d7ae92896a2ae', '2022-05-23', 'e0fbc62053471bf3175d7e95347c775e:8b780815a4323996afd921efc2c1a0f1', '8d03a16e9e1f7ba3ffa3955d5d2b6c14:c7aa77539c7d5ed8f91254b79d2fcd2c', '610e9da7482fcc2a1c6055bd71b999031b3cddc35385f359d6c3f4f368882827', '8acbd3ad9991eae17f50342741c6b441:9e62f4cfcc9863d4f463e3c3670a9ece8fd885db1dfe3c4a0a3b51efa2f8f919', 'bd3a5d470ae27637fc36b9ccad097e4d133bece6e3cbfc7807d43e9b388d7790', '2cfdf9d393a0c7e7649587a1acfbe09b:c7156bb92bf1780e0a2b8fef412a1362bd3835cf29b89e3a21c89fe61cc65bbf9dd51cd45e305c788391884c154a91c7bab8c2a56a09630cfa5570e4edd38aca582acd27b78a6c83a609dd46550fde39', 'Sinh viên'),
(55, 55, 'Trương Minh Khang', 'Nam', 1998, '8548698039e53c80c043cc85a7d1bd9c:9b9cc39c454ee5c3a3369e4974f438ce', 'e0c88444a752d36d52a766adb012112abcec5f7385ff20f38bab4e5a2c723afc', '2022-05-30', '17f0f85c68ffda6d4a0a9ff75c48c573:1f2dc6ae9ea953ed8edfc85032bd45b9', 'e06ff59ca47012533d19afb78f23d856:97d7501b34993ffa8dcb56934e3be6e3', '1bf392495eabf0ff27c9e9b13d2e7784a98e69a35a7b6b43eda1e3b68a00d408', '56eb435f9ecec4d8df2213e493d034b1:b63f18d39b169d7c92b5f2c6013cdad61003f4a4a517badc405e0ea652cc51e8', 'e0fa2094efe3ff485bc3bf79acde2e007bb4dcd4e29491a83f1df3ddc9e8203f', '94eb58594fcb77b19be6efd5c3d0e914:517f9fd456bcea0ae21a61251ae709cd3012fc35ba80d4afbf9ed09401188332e0032a137a41b584bfc2585e3d854a0b6e673d6ef7a72c2de48f0efcfd6d14906e6f445530590bc033e328d9ebf908be', 'Kinh doanh tự do'),
(56, 56, 'Ngô Quốc Việt', 'Nam', 1999, '6b5e14e969575b63a57713ec38a15bbb:bb3dd7831bc74ec0118eea2dc0e7330b', '2b1d58022737df0f8deaad35e0ca61dc56084a54007e983866728a922d6c5815', '2022-06-06', 'e93b32b08839a080810e70ee6f1c7817:2d337a847f5851ab78e91c68b80c4595', 'dc6be52a7862af177c9b5d89c449776b:d52143c3be7eae088793acaf3cd760c0', '198f0e83cf96a3a484b960cefc27e9ff2993220cc6d1563a853bbea3e9c770ea', 'acdb64e6c7653bb005d3824f1defb41a:7d88c232d9a201db646a252bcc517b170ceb90bbad0eba988c54245cd64f29a2', 'e9d73613284662c44b8d192e52655690207ea327c18e4cdab2b237776be18691', 'd41442218befc6bc0e79588ae3579233:62b93a48cc70fcc0d6169b74a0f46752d3143d1e492ef646a35362b2097f7f8811aa1120a55e5d7df804d32636521ab9e1173ea84c77010ede12402427d9259c1cf4e45a114405a5c5c5826b771bccb6', 'Công nhân'),
(57, 57, 'Phạm Anh Tuấn', 'Nam', 2000, '762fca757983adf0816a5b7e458c4bb2:4fe10e96f99d28d88273b5f576c6642c', '7c84bb11312f6b9b90df8254a868af29a3cdcb80e232746e1b333d7c4ea98b11', '2022-06-13', '45ef7fcbf5ed7286082acace9c8664f5:93ce8661ffc0e4b04546ab89f54a31f6', 'f83d12688ee150ac100be832961d182e:81b8d587c247a4394f4344c31a0c45cd', '0fb14be78cc15a21d9fccda2d4cf709129a583c3109a6e6d63bf22243c0064fd', '23527263cda8d52beea634b9b31c9bf0:0f5906eb0215b46be43b210e29fc4b1c3a7110a8a31cb0e8944af652b241f9ed', '92fc71bbc6058acbafd10506bf0676f4ba0d0bfadf27a66cb4a86e1c5ff9594b', '76704b15d7e927441cc369d2aea8a683:66d432140f48003c7140d873e1545446317705cd41c6e1356daba77b3e14ae553da471f82b9f35cd372960e0fdd589b771b4eebaf9dad3cbdc8f79212d0a3cab', 'Lao động tự do'),
(58, 58, 'Lê Quang Vinh', 'Nam', 2001, '7bb4f4d121fcdb5d1ec5349da8cedf81:de2b482317d9e4ab4bf3d319c3bc3cc9', 'e55096bbd0a0da6e48da0788797f7f829a294031dbf56a94856c0c07934650eb', '2022-06-20', '17bb5af53cb9a609b4dd13ee19ddb9f4:b28b0ff89ff3d25949fa11440bc084aa', '26d54b5af1615744dca6266e7f78c12b:1c499ef77dc943b3155475b1bda2938d', '3d3c2e06bc0d2ca230e2c9936cfd911e48dfc9e6ae35bbf3bc9ed7beddc69088', '2b4c1b44231d622d665a077144bebdc2:e8cacf3a68c6f514f475852e7a55f5b129ff46520bbe61fbf7183e57b8507721', '6873c157d0668f4956f3594193b8c4d5a30293ad7078bbeec3bf1ac882f11046', 'f33ea468eea5918fbf2666dc5f0ff504:8f914e3643f871727063d4626d4927cbfb0bd4923546418cd4aa39ed57fb01daa6bb9981f78c87ab844a2900f5260edf423d83dffebe8a8ecba065b0ba8def7f', 'Lao động tự do'),
(59, 59, 'Phạm Gia Khiêm', 'Nam', 1999, '59bd82ad51ac4bb7e9e8836164858dbe:c0b4d04c0f95a47734fd8f96b6af6708', '1b679a43721156e68af3a007c9ebf4b41d1f8b5051fbe37ddb5309dcf08b788d', '2022-06-27', 'fed7dd16c06aec3b1e02307154658b97:e807dffc7e4ac9bd59e5a03de8c6b0fb', 'acfb22b2272ddc7d9055af1d7278d2d9:eab1f0dfed490518d470aa69d27b21e9', '7140918f381ea3b0b1cdfe6e8e5dee2040b352c2b48e142fdc0d0209f42b92e0', 'd224d069854fc3e9d3364e7c8918f368:821b0e4d0fd9981dcd53c4b1a6d786a470775678d4b674a2b297f8fe18884ad3', '6365754cd9c1b16a8bed55e1349c6fe143f18aac7da058952045cf1432a408d1', '0f3eeb59d97bb809ccc15fcc593bd71a:e1304f34495e3bc490972b93707492bf2c021f48b6b86fd0f6432da8df3c62fcdb15a54ef6b52b76660923e38604bdc7c0857ae29e11d094b1846919e97096e01138fd6ff7c3cab419be829ca4d65b8a', 'Giáo viên'),
(60, 60, 'Bùi Tấn Tài', 'Nam', 2000, '492db9f3031b9fa8111b51c1fe2a0153:ffb3ee972c79514d9d9e2bc6d20e0c4f', '6c0b681d68c292b14b1f94384283f4eb9e20af53c1a5b161ba2741387c58725a', '2022-07-04', '00f4f692e489382381299f5015cb86f6:25ec8f909caead64c7627ec95432323b', '0f0b0938496c9a1c6299d05f06c83f3b:70568688c348b7e58c6842e6b690110e', '86b38384ef639d856c0fc06ca8d01d37d2bfc6b5dbc74fffe22f889b5fc0d07e', '81c5b48b56b2dd2a1d7098cdc578f055:24500a2011caf08adb349dc61ea89f68788a6dc4227bc0f786bc93455b66c0d5', 'ceaad0b790d1fee24667bba8787f2b8c67cc52627116582cc8c61101c56192ed', '147a635a18b08a91a8728526b31a9797:bd14cb024926635340c603da6e0c387506fb8e0bb90894d12be02e12379ec61f6dea4793b913a1b7daf87b98dc3dd8be792517a936abdc07bfce5684a174989a39e8d7d4b1381071a8f3ed4a7a2d65f5', 'Công nhân'),
(61, 61, 'Phạm Hoàng Khoa', 'Nam', 1998, '15f4e2f193a4f7ea79d6de8b3b4e1fa3:91795e743ee4d718a563bbb45b58d0a0', '1eca510c97d0f3c5bb73d67e06447ec30863ee5b5fe3a8f5dd66d23042030097', '2022-07-11', 'b26348da6bd30558353ca90a1d860536:a3f28dab4603ec417a461b2453105def', 'c548aed3f6874b3160a72812d912ab17:eabf0321ff6bebb1afde88e6608e9ee1', 'f76d80c979c21bb9b296f470f67a30e1ac3575ad3bed678e84d98d55103795da', '1357414167731e1754bc14a54f7cffac:ef9f05d344b769412c30d1b9917cc43a7a2ffd7da5ece9223d7422ce7e8e8a16', 'd51685ae5767e3447b44ca79d23c7cb4f615fabde17a7d2645a76c12d31eeede', '98ba35f0962d558cfddae8d710c64d4a:ec26b02527b58f04634e8217d10e46406ced18a6ae503966c6508a76e6390ecde966b8649204980d3faeab7bd305be95ace5251521e4c3309577102e67b8b1aa58cda85bc7978dff1a91e59070aed2aa', 'Nhân viên văn phòng'),
(62, 62, 'Ninh Thị Lan Anh', 'Nữ', 2000, '5f5eff343f4cbaf80e6aae46af4a91cd:288245de7e2e46ee2adf179714819868', '73b9260dfa5523f8ecf931927b2bb87cad83f32a5955ef9770fe6a5d4ac12b65', '2022-07-18', 'dc01e381838f209668d1a954c048d6ab:dce17f08fe8e2950ce95c8c3260ef1c6', '83cabc3baa226e8c98cdaaef4f64da95:a1754b95d82a4a78f09355cf49402a18', 'f9b50f225c179a94cf0f86777a13d2a43888cab26eea4f08183cb4f22e7725b4', '1dd85dce489359c9cd7c832472695058:324205c0db0cf15bed049f30a3a4829c0dccb35f4453e996c41d2d631867f178', '44896cb6b505ac382c921ec01b678c9305d2297225f99f3cf6c66f6859e776a0', 'ff9ae59626398f10caf67c8b5ae69eb9:f99594c909d16c07a5408d903842f6ec081341c9374bf485695e8796f3718aeb95589996af927521a8bf143dd62a3b0c8050065ff3c67ccea57eca2a393dbf91', 'Nhân viên bán hàng'),
(63, 63, 'Lê Hoàng Khang', 'Nam', 2005, 'c4d8b2662747cc27b77ac593becec69d:05b17d15d32e384b919180fd5abe3090', '0ec5bcd9c6bb8996299b7985e10d9fb18afe98aed7010abb8a88d7fbadd53e59', '2022-07-25', 'fad07e833d35238117d5d9bb6a0b896d:9ac550840a4f5f1abde5888db19cd352', 'fb6b599e64870c3fcd0330238d648cf9:8a87e473cd28ede56e8b5219f9766baf', '94576ee1ec77042c02f77fde4bb267909905458d8431b4814f17e39bb4591799', 'b6b093b7897d95c0e45c3832af892ffd:2a9d5ac6710e5e1ecb89fd288de155a005107b210e30d7097edc9b86aee185d4', '72690e82f3318fdbfc47e53a0dd133718da329c860f92339b27a4de8ac57cd11', '1d72667e06b31b8a9951979975dde99b:332b1d69e66f5c4ec695eb2d63a7aad48e2e3c2c8b7f903918daa6493a7fbb412e0b2fb012d3c8dbc06f649368da084e3f86258aaec3ffa68cc0fc444efa9eeb', 'Sinh viên'),
(64, 64, 'Trần Quốc Bảo', 'Nam', 2004, '50cc0a9aefeb507a7cb59d76ce06b346:da07d25383bba368c2c8888d5a4e532f', '146f066537cdeb718e950a8a5c4d0f4e6d2d6ef33d0bac8962853594dac335b3', '2022-08-01', 'bd9a7e8733d2718e41cedd7ad254e60a:65375906d74f777ee74dfe11319ca31b', '72eb6619c14f76599504ca31fe820844:2ec19ff7befe28d988dbc7dae37d524f', 'f59454eaa9612f3644f64a3c6cc0a6c45ee244a627b6c94997726d78c0f39422', 'd343fdd4bea191c59cc368e1f5200cbd:defca008645249efac8dcb316779a47393e00767759b16b8c48377a93a908365', '1cba4f3ccb84efb6d0f4c7f372b4e18e07c0144ac7af9eac4f4ae0d85696544d', 'd5b21931e85110938716ce275025d2b6:6c50c35e7c34dcf557a714cd30e915d94bf59e1ca14c36af3a6ea93017838085c763b811d71602616f8c3ca33f1834a9', 'Sinh viên');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `thongtinthanhtoan`
--

DROP TABLE IF EXISTS `thongtinthanhtoan`;
CREATE TABLE IF NOT EXISTS `thongtinthanhtoan` (
  `MaTT` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `MaND` int UNSIGNED NOT NULL,
  `TenNganHang` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `STK` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `ChuTaiKhoan` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `PayosClientId` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `PayosApiKey` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `PayosChecksumKey` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`MaTT`),
  KEY `idx_tttt_mand` (`MaND`)
) ENGINE=InnoDB AUTO_INCREMENT=60002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `thongtinthanhtoan`
--

INSERT INTO `thongtinthanhtoan` (`MaTT`, `MaND`, `TenNganHang`, `STK`, `ChuTaiKhoan`, `PayosClientId`, `PayosApiKey`, `PayosChecksumKey`) VALUES
(1, 1, 'MB Bank', '0931493785', 'TRAN TUAN NGHIA', '8355a8cb-4e14-4b30-b467-0083dc9e73cd', '3d8a9833-d1eb-4fc1-805c-7ad441e82e7f', 'b434d4727cf7878f62d483190670ab1efe77a6d2ef644ba3f5521be5f83b6a7d');

-- --------------------------------------------------------

--
-- Cấu trúc bảng cho bảng `tienich`
--

DROP TABLE IF EXISTS `tienich`;
CREATE TABLE IF NOT EXISTS `tienich` (
  `MaTI` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `TenTI` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `MoTa` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  PRIMARY KEY (`MaTI`)
) ENGINE=InnoDB AUTO_INCREMENT=30002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Đang đổ dữ liệu cho bảng `tienich`
--

INSERT INTO `tienich` (`MaTI`, `TenTI`, `MoTa`) VALUES
(1, 'Gác lửng', 'Gác lửng đúc kiên cố giúp tăng diện tích sinh hoạt'),
(2, 'Máy lạnh', 'Máy lạnh Inverter tiết kiệm điện lắp sẵn trong phòng'),
(3, 'Tủ lạnh mini', 'Tủ lạnh 90L tiện bảo quản thực phẩm'),
(4, 'Wifi tốc độ cao', 'Hệ thống Wifi Mesh phủ sóng từng tầng'),
(5, 'Máy giặt chung', 'Khu vực máy giặt và sân phơi đồ chung trên sân thượng'),
(6, 'Chỗ để xe rộng rãi', 'Bãi để xe tầng trệt có vạch phân luồng'),
(7, 'Giờ giấc tự do', 'Không giới hạn giờ đi về của cư dân');

--
-- Ràng buộc đối với các bảng kết xuất
--

--
-- Ràng buộc cho bảng `anhphong`
--
ALTER TABLE `anhphong`
  ADD CONSTRAINT `fk_anhphong_phong` FOREIGN KEY (`MaPhong`) REFERENCES `phong` (`MaPhong`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `chisodiennuoc`
--
ALTER TABLE `chisodiennuoc`
  ADD CONSTRAINT `fk_csdn_phong` FOREIGN KEY (`MaPhong`) REFERENCES `phong` (`MaPhong`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `chitiethopdongthue`
--
ALTER TABLE `chitiethopdongthue`
  ADD CONSTRAINT `fk_cthdt_hopdongthue` FOREIGN KEY (`MaHDT`) REFERENCES `hopdongthue` (`MaHDT`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_cthdt_nguoidung` FOREIGN KEY (`MaND`) REFERENCES `nguoidung` (`MaND`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `chitietphidichvu`
--
ALTER TABLE `chitietphidichvu`
  ADD CONSTRAINT `fk_1` FOREIGN KEY (`MaHDT`) REFERENCES `hopdongthue` (`MaHDT`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_2` FOREIGN KEY (`MaDV`) REFERENCES `phidichvu` (`MaDV`) ON DELETE CASCADE;

--
-- Ràng buộc cho bảng `chitiettienich`
--
ALTER TABLE `chitiettienich`
  ADD CONSTRAINT `fk_ctti_phong` FOREIGN KEY (`MaPhong`) REFERENCES `phong` (`MaPhong`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_ctti_tienich` FOREIGN KEY (`MaTI`) REFERENCES `tienich` (`MaTI`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `datphong`
--
ALTER TABLE `datphong`
  ADD CONSTRAINT `fk_datphong_nguoixuly` FOREIGN KEY (`NguoiXuLy`) REFERENCES `nguoidung` (`MaND`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_datphong_phong` FOREIGN KEY (`MaPhong`) REFERENCES `phong` (`MaPhong`) ON DELETE RESTRICT ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `hoadon`
--
ALTER TABLE `hoadon`
  ADD CONSTRAINT `fk_hoadon_csdn` FOREIGN KEY (`MaCS`) REFERENCES `chisodiennuoc` (`MaCS`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_hoadon_gia` FOREIGN KEY (`MaGia`) REFERENCES `giadiennuoc` (`MaGia`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_hoadon_phong` FOREIGN KEY (`MaPhong`) REFERENCES `phong` (`MaPhong`) ON DELETE RESTRICT ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `hopdongthue`
--
ALTER TABLE `hopdongthue`
  ADD CONSTRAINT `fk_hdt_hdtcu` FOREIGN KEY (`MaHDTCu`) REFERENCES `hopdongthue` (`MaHDT`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_hdt_phong` FOREIGN KEY (`MaPhong`) REFERENCES `phong` (`MaPhong`) ON DELETE RESTRICT ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `khutro`
--
ALTER TABLE `khutro`
  ADD CONSTRAINT `fk_khutro_nguoidung` FOREIGN KEY (`MaND`) REFERENCES `nguoidung` (`MaND`) ON DELETE RESTRICT ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `lichsuthe`
--
ALTER TABLE `lichsuthe`
  ADD CONSTRAINT `fk_lichsuthe_theravao` FOREIGN KEY (`MaThe`) REFERENCES `theravao` (`MaThe`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `nhanthongbao`
--
ALTER TABLE `nhanthongbao`
  ADD CONSTRAINT `fk_ntb_nguoinhan` FOREIGN KEY (`NDNhan`) REFERENCES `nguoidung` (`MaND`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_ntb_thongbao` FOREIGN KEY (`MaTB`) REFERENCES `thongbao` (`MaTB`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `phatsinh`
--
ALTER TABLE `phatsinh`
  ADD CONSTRAINT `fk_phatsinh_hoadon` FOREIGN KEY (`MaHD`) REFERENCES `hoadon` (`MaHD`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `phong`
--
ALTER TABLE `phong`
  ADD CONSTRAINT `fk_phong_khutro` FOREIGN KEY (`MaKhu`) REFERENCES `khutro` (`MaKhu`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `thanhtoan`
--
ALTER TABLE `thanhtoan`
  ADD CONSTRAINT `fk_thanhtoan_hoadon` FOREIGN KEY (`MaHD`) REFERENCES `hoadon` (`MaHD`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `theravao`
--
ALTER TABLE `theravao`
  ADD CONSTRAINT `fk_theravao_nguoidung` FOREIGN KEY (`MaND`) REFERENCES `nguoidung` (`MaND`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `thongbao`
--
ALTER TABLE `thongbao`
  ADD CONSTRAINT `fk_thongbao_loaithongbao` FOREIGN KEY (`MaLTB`) REFERENCES `loaithongbao` (`MaLTB`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_thongbao_nguoigui` FOREIGN KEY (`NDGui`) REFERENCES `nguoidung` (`MaND`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_thongbao_tbgoc` FOREIGN KEY (`MaTBGoc`) REFERENCES `thongbao` (`MaTB`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `thongtincanhan`
--
ALTER TABLE `thongtincanhan`
  ADD CONSTRAINT `fk_ttcn_nguoidung` FOREIGN KEY (`MaND`) REFERENCES `nguoidung` (`MaND`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Ràng buộc cho bảng `thongtinthanhtoan`
--
ALTER TABLE `thongtinthanhtoan`
  ADD CONSTRAINT `fk_tttt_nguoidung` FOREIGN KEY (`MaND`) REFERENCES `nguoidung` (`MaND`) ON DELETE CASCADE ON UPDATE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
