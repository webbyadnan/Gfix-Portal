// Socket.IO client stubbed out in favor of Supabase Realtime
export function connectSocket(token: string): any {
  console.log('🔌 Socket.IO client connection bypassed (using Supabase Realtime instead)');
  return null;
}

export function disconnectSocket() {
  console.log('🔌 Socket.IO client disconnected');
}

export function getSocket(): any {
  return null;
}
