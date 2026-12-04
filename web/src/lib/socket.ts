import { io, type Socket } from 'socket.io-client';

export type { Socket };

/** Connect to one of the server's Socket.IO namespaces with a bearer token. */
export const connectSocket = (namespace: '/admin' | '/candidate', token: string): Socket =>
  io(namespace, { auth: { token }, reconnectionDelayMax: 4000 });

interface AckResponse { ok: boolean; error?: string }

/**
 * Emit an event and wait for the server's `{ ok, ...data }` acknowledgement.
 * Rejects with a readable message when offline, on timeout, or when the server says no.
 */
export function emitAck<T = Record<string, unknown>>(
  socket: Socket | null, event: string, payload?: unknown, timeoutMs = 20000,
): Promise<T & AckResponse> {
  return new Promise((resolve, reject) => {
    if (!socket?.connected) { reject(new Error('Not connected to the server.')); return; }
    socket.timeout(timeoutMs).emit(event, payload ?? {}, (err: Error | null, res: T & AckResponse) => {
      if (err) reject(new Error('The server did not respond in time.'));
      else if (!res.ok) reject(new Error(res.error || 'Request failed.'));
      else resolve(res);
    });
  });
}
