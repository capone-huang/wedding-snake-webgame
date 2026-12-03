import { io, type Socket } from 'socket.io-client';

export function createGameSocket(): Socket {
  return io(window.location.origin, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 3000,
  });
}
