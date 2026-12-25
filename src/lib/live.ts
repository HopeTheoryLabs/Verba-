import { authPostJson } from './apiClient';
import { LiveAudioBridge } from './liveAudioBridge';

export type { LiveAudioBridge };

export function createLiveBridge(): LiveAudioBridge {
  return new LiveAudioBridge({
    getTicket: async () => (await authPostJson<{ ticket: string }>('/api/ws-ticket')).ticket,
  });
}
