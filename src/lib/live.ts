import { authPostJson } from './apiClient';
import { LiveAudioBridge } from './liveAudioBridge';

export type { LiveAudioBridge };

export function createLiveBridge(): LiveAudioBridge {
  return new LiveAudioBridge({
    getTicket: async () =>
      authPostJson<{ ticket: string; remainingMinutes?: number }>('/api/ws-ticket'),
  });
}
