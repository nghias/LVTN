// server/src/services/socket.service.js
const { Server } = require('socket.io');

let io = null;

// Lưu map MaND -> Set<socketId> để kiểm tra trạng thái online nếu cần
const connectedUsers = new Map();

const parseAllowedOrigins = () => {
  const raw = String(process.env.CLIENT_URL || '').trim();
  if (!raw) {
    return ['http://localhost:3000', 'http://127.0.0.1:3000'];
  }
  const origins = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return origins.length === 1 ? origins[0] : origins;
};

const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: parseAllowedOrigins(),
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    let activeMaND = 0;

    const leaveCurrentUserRoom = () => {
      if (!activeMaND) return;
      socket.leave(`user_${activeMaND}`);
      if (connectedUsers.has(activeMaND)) {
        connectedUsers.get(activeMaND).delete(socket.id);
        if (connectedUsers.get(activeMaND).size === 0) {
          connectedUsers.delete(activeMaND);
        }
      }
      activeMaND = 0;
    };

    const joinUserRoom = (rawMaND) => {
      const nextMaND = Number(
        typeof rawMaND === 'object' && rawMaND !== null
          ? rawMaND.maND ?? rawMaND.MaND
          : rawMaND
      );
      if (!Number.isInteger(nextMaND) || nextMaND <= 0) return;
      if (activeMaND === nextMaND) return;

      leaveCurrentUserRoom();
      activeMaND = nextMaND;
      socket.join(`user_${activeMaND}`);

      if (!connectedUsers.has(activeMaND)) {
        connectedUsers.set(activeMaND, new Set());
      }
      connectedUsers.get(activeMaND).add(socket.id);

      console.log(
        `[WebSocket] Người dùng MaND=${activeMaND} đã tham gia phòng user_${activeMaND} (${socket.id})`
      );
    };

    // Tham gia ngay từ auth/query khi bắt tay kết nối
    joinUserRoom(socket.handshake.auth?.maND || socket.handshake.query?.maND);

    // Đồng bộ sự kiện join_user_room từ Frontend (khi reconnect hoặc đổi tài khoản)
    socket.on('join_user_room', (payload) => {
      joinUserRoom(payload);
    });

    socket.on('disconnect', () => {
      leaveCurrentUserRoom();
    });
  });

  return io;
};

// Đẩy thông báo trực tiếp tới danh sách người nhận (NDNhan)
const emitThongBaoMoi = (danhSachMaND, payload) => {
  if (!io || !Array.isArray(danhSachMaND) || danhSachMaND.length === 0) return;

  const uniqueIds = Array.from(
    new Set(danhSachMaND.map(Number).filter((id) => Number.isInteger(id) && id > 0))
  );
  uniqueIds.forEach((maND) => {
    const room = `user_${maND}`;
    io.to(room).emit('NEW_NOTIFICATION', payload);
    io.to(room).emit('thong_bao_moi', payload);
  });
};

// Đẩy phản hồi mới trực tiếp (Hỗ trợ truyền danh sách MaND, 1 MaND, hoặc broadcast)
const emitPhanHoiMoi = (targetOrPayload, maybePayload) => {
  if (!io) return;

  if (Array.isArray(targetOrPayload) && maybePayload !== undefined) {
    const uniqueIds = Array.from(
      new Set(
        targetOrPayload
          .map(Number)
          .filter((id) => Number.isInteger(id) && id > 0)
      )
    );
    uniqueIds.forEach((maND) => {
      const room = `user_${maND}`;
      io.to(room).emit('NEW_FEEDBACK', maybePayload);
      io.to(room).emit('NEW_PHAN_HOI', maybePayload);
      io.to(room).emit('NEW_NOTIFICATION', maybePayload);
      io.to(room).emit('phan_hoi_thong_bao', maybePayload);
    });
    return;
  }

  if (
    (typeof targetOrPayload === 'number' ||
      typeof targetOrPayload === 'string') &&
    maybePayload !== undefined
  ) {
    const maND = Number(targetOrPayload);
    if (!Number.isInteger(maND) || maND <= 0) return;
    const room = `user_${maND}`;
    io.to(room).emit('NEW_FEEDBACK', maybePayload);
    io.to(room).emit('NEW_PHAN_HOI', maybePayload);
    io.to(room).emit('NEW_NOTIFICATION', maybePayload);
    io.to(room).emit('phan_hoi_thong_bao', maybePayload);
    return;
  }

  const payload = targetOrPayload;
  io.emit('NEW_FEEDBACK', payload);
  io.emit('NEW_PHAN_HOI', payload);
  io.emit('phan_hoi_thong_bao', payload);
};

// Thông báo cho các client khi một thông báo bị thu hồi/xóa
const emitXoaThongBao = (maTB) => {
  if (!io) return;
  const data = { MaTB: Number(maTB) };
  io.emit('DELETE_NOTIFICATION', data);
  io.emit('xoa_thong_bao', data);
};

const getIO = () => io;

module.exports = {
  initSocket,
  getIO,
  emitThongBaoMoi,
  emitPhanHoiMoi,
  emitXoaThongBao,
};