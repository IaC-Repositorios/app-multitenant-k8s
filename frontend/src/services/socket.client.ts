import { io, Socket } from 'socket.io-client';

// Determina dinámicamente la URL del WebSocket:
// Si VITE_WS_URL está definida en .env, la usa.
// De lo contrario, usa el origen actual del navegador (window.location.origin),
// permitiendo que el túnel de ngrok y las conexiones locales pasen por el proxy de Vite en '/socket.io'.
const getSocketUrl = (): string => {
  const envUrl = import.meta.env.VITE_WS_URL;
  if (envUrl && envUrl.trim() !== '') {
    return envUrl;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'http://localhost:4000';
};

export const socket: Socket = io(getSocketUrl(), {
  path: '/socket.io',
  transports: ['polling', 'websocket'],
  extraHeaders: {
    'ngrok-skip-browser-warning': 'true',
  },
  autoConnect: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
  timeout: 10000,
});

