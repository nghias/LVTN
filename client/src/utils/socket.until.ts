// client/src/utils/socket.ts
import { io, Socket } from 'socket.io-client';

// Tự động cắt bỏ đuôi /api hoặc /api/v1 nếu biến môi trường có chứa nó
const RAW_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:5000';
const SOCKET_URL = RAW_URL.replace(/\/api(\/v\d+)?\/?$/, '').replace(/\/+$/, '');

let socket: Socket | null = null;
let currentMaND = 0;

export const connectSocket = (maND: number): Socket => {
  const validMaND = Number(maND) || 0;
  currentMaND = validMaND;

  if (!socket) {
    socket = io(SOCKET_URL, {
      auth: { maND: validMaND },
      query: { maND: validMaND },
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      withCredentials: true,
    });

    socket.on('connect', () => {
      if (currentMaND > 0) {
        socket?.emit('join_user_room', currentMaND);
      }
    });
  } else {
    socket.auth = { maND: validMaND };
    if (socket.connected) {
      if (validMaND > 0) {
        socket.emit('join_user_room', validMaND);
      }
    } else {
      socket.connect();
    }
  }

  return socket;
};

export const getSocket = (): Socket | null => socket;

export const disconnectSocket = () => {
  currentMaND = 0;
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};