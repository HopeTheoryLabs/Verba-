export interface RuntimeMetricsSnapshot {
  uptimeSeconds: number;
  activeWsSessions: number;
  totalWsSessions: number;
  wsErrors: number;
  wsRateLimited: number;
  httpRequests: number;
  httpRateLimited: number;
  turnstileRejected: number;
  originRejected: number;
  quickTranslations: number;
  ttsRequests: number;
  audioSecondsProcessed: number;
  avgUpstreamConnectMs: number;
}

class VerbaMetrics {
  private readonly startedAt = Date.now();
  private activeWsSessions = 0;
  private totalWsSessions = 0;
  private wsErrors = 0;
  private wsRateLimited = 0;
  private httpRequests = 0;
  private httpRateLimited = 0;
  private turnstileRejected = 0;
  private originRejected = 0;
  private quickTranslations = 0;
  private ttsRequests = 0;
  private audioSecondsProcessed = 0;
  private upstreamConnectTotalMs = 0;
  private upstreamConnectCount = 0;

  incHttpRequest(): void {
    this.httpRequests += 1;
  }
  incHttpRateLimited(): void {
    this.httpRateLimited += 1;
  }
  incTurnstileRejected(): void {
    this.turnstileRejected += 1;
  }
  incOriginRejected(): void {
    this.originRejected += 1;
  }
  incQuickTranslation(): void {
    this.quickTranslations += 1;
  }
  incTtsRequest(): void {
    this.ttsRequests += 1;
  }
  incWsError(): void {
    this.wsErrors += 1;
  }
  incWsRateLimited(): void {
    this.wsRateLimited += 1;
  }
  wsSessionStarted(): void {
    this.activeWsSessions += 1;
    this.totalWsSessions += 1;
  }
  wsSessionEnded(): void {
    this.activeWsSessions = Math.max(0, this.activeWsSessions - 1);
  }
  recordUpstreamConnect(durationMs: number): void {
    this.upstreamConnectTotalMs += Math.max(0, durationMs);
    this.upstreamConnectCount += 1;
  }
  addAudioBytes(decodedByteLength: number): void {
    // 16kHz * 2 bytes/sample = 32,000 bytes/sec
    this.audioSecondsProcessed += decodedByteLength / 32_000;
  }

  getActiveWsSessions(): number {
    return this.activeWsSessions;
  }

  snapshot(): RuntimeMetricsSnapshot {
    return {
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      activeWsSessions: this.activeWsSessions,
      totalWsSessions: this.totalWsSessions,
      wsErrors: this.wsErrors,
      wsRateLimited: this.wsRateLimited,
      httpRequests: this.httpRequests,
      httpRateLimited: this.httpRateLimited,
      turnstileRejected: this.turnstileRejected,
      originRejected: this.originRejected,
      quickTranslations: this.quickTranslations,
      ttsRequests: this.ttsRequests,
      audioSecondsProcessed: Number(this.audioSecondsProcessed.toFixed(1)),
      avgUpstreamConnectMs:
        this.upstreamConnectCount > 0
          ? Math.round(this.upstreamConnectTotalMs / this.upstreamConnectCount)
          : 0,
    };
  }

  toPrometheusText(): string {
    const s = this.snapshot();
    return [
      '# TYPE verba_uptime_seconds gauge',
      `verba_uptime_seconds ${s.uptimeSeconds}`,
      '# TYPE verba_ws_active_sessions gauge',
      `verba_ws_active_sessions ${s.activeWsSessions}`,
      '# TYPE verba_ws_sessions_total counter',
      `verba_ws_sessions_total ${s.totalWsSessions}`,
      '# TYPE verba_ws_errors_total counter',
      `verba_ws_errors_total ${s.wsErrors}`,
      '# TYPE verba_ws_rate_limited_total counter',
      `verba_ws_rate_limited_total ${s.wsRateLimited}`,
      '# TYPE verba_http_requests_total counter',
      `verba_http_requests_total ${s.httpRequests}`,
      '# TYPE verba_http_rate_limited_total counter',
      `verba_http_rate_limited_total ${s.httpRateLimited}`,
      '# TYPE verba_turnstile_rejected_total counter',
      `verba_turnstile_rejected_total ${s.turnstileRejected}`,
      '# TYPE verba_origin_rejected_total counter',
      `verba_origin_rejected_total ${s.originRejected}`,
      '# TYPE verba_quick_translations_total counter',
      `verba_quick_translations_total ${s.quickTranslations}`,
      '# TYPE verba_tts_requests_total counter',
      `verba_tts_requests_total ${s.ttsRequests}`,
      '# TYPE verba_audio_seconds_processed_total counter',
      `verba_audio_seconds_processed_total ${s.audioSecondsProcessed}`,
      '# TYPE verba_upstream_connect_avg_ms gauge',
      `verba_upstream_connect_avg_ms ${s.avgUpstreamConnectMs}`,
      '',
    ].join('\n');
  }
}

export const metrics = new VerbaMetrics();
