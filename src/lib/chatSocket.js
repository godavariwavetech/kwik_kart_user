import { io } from 'socket.io-client';
import { baseURL } from '../config/config';

// Live chat messages: kwikkart_backend docs/chat-api.md. The socket only receives; sending stays on
// the POST calls. A chat screen connects while it is on screen and calls the returned function when
// it leaves, so there is nothing to disconnect on logout.
const HOST = baseURL.replace(/\/public_app\/?$/, '');

// onMessage({ chat_id, message }) for each new message; onReconnect() to re-read what was missed.
export function watchChats(token, onMessage, onReconnect) {
  if (!token) return () => {};
  const socket = io(HOST, { auth: { token }, transports: ['websocket'] });
  socket.on('chat:message', onMessage);
  socket.io.on('reconnect', () => onReconnect?.());
  return () => socket.disconnect();
}
