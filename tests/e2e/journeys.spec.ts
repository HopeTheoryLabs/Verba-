import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

interface FakeAudioOptions {
  deferPermission?: boolean;
}

interface VerbaE2EHarness {
  micStops: number;
  micRequests: number;
  emitSpeech: (() => void) | null;
  resolveMic: (() => void) | null;
}

/**
 * Installs deterministic Web Audio + getUserMedia test doubles in the browser page so
 * both Chromium and WebKit exercise the real LiveAudioBridge, SpeechTurnGate, and WebSocket
 * protocol without needing OS microphone hardware.
 */
async function installFakeAudio(page: Page, options: FakeAudioOptions = {}): Promise<void> {
  await page.addInitScript(({ deferPermission }) => {
    const win = window as unknown as { verbaE2E?: VerbaE2EHarness };
    const harness: VerbaE2EHarness = {
      micStops: 0,
      micRequests: 0,
      emitSpeech: null,
      resolveMic: null,
    };
    win.verbaE2E = harness;

    const createFakeStream = () => {
      const track = {
        kind: 'audio',
        readyState: 'live',
        stop() {
          if (this.readyState === 'live') {
            this.readyState = 'ended';
            harness.micStops += 1;
          }
        },
      };
      return {
        getTracks: () => [track],
        getAudioTracks: () => [track],
      };
    };

    const fakeMediaDevices = {
      getUserMedia: () => {
        harness.micRequests += 1;
        if (deferPermission) {
          return new Promise((resolve) => {
            harness.resolveMic = () => resolve(createFakeStream());
          });
        }
        return Promise.resolve(createFakeStream());
      },
    };

    Object.defineProperty(navigator, 'mediaDevices', {
      value: fakeMediaDevices,
      configurable: true,
    });

    class FakeAudioContext {
      sampleRate: number;
      currentTime = 0;
      state: 'running' | 'suspended' = 'running';
      destination = {};
      audioWorklet = undefined;
      private closed = false;

      constructor(opts?: { sampleRate?: number }) {
        this.sampleRate = opts?.sampleRate ?? 16000;
      }

      resume() {
        this.state = 'running';
        return Promise.resolve();
      }

      close() {
        this.closed = true;
        return Promise.resolve();
      }

      createMediaStreamSource() {
        return { connect() {}, disconnect() {} };
      }

      createBuffer(channels: number, length: number, sampleRate: number) {
        const data = new Float32Array(length);
        return {
          numberOfChannels: channels,
          length,
          sampleRate,
          duration: length / sampleRate,
          getChannelData: () => data,
        };
      }

      createBufferSource() {
        const node = {
          buffer: null as { duration?: number } | null,
          onended: null as (() => void) | null,
          connect() {},
          disconnect() {},
          start() {
            setTimeout(() => {
              node.onended?.();
            }, 15);
          },
          stop() {},
        };
        return node;
      }

      createScriptProcessor(bufferSize: number) {
        const processor = {
          onaudioprocess: null as
            | ((event: { inputBuffer: { getChannelData: () => Float32Array } }) => void)
            | null,
          connect() {},
          disconnect() {
            processor.onaudioprocess = null;
          },
        };

        harness.emitSpeech = () => {
          if (this.closed || !processor.onaudioprocess) return;
          const loud = new Float32Array(bufferSize);
          for (let i = 0; i < bufferSize; i += 1) {
            loud[i] = 0.2 * Math.sin((i / bufferSize) * Math.PI * 16);
          }
          const quiet = new Float32Array(bufferSize);
          const frames: Float32Array[] = [loud, loud, quiet, quiet, quiet, quiet, quiet, quiet];
          frames.forEach((frame, idx) => {
            setTimeout(() => {
              if (!this.closed && processor.onaudioprocess) {
                processor.onaudioprocess({
                  inputBuffer: { getChannelData: () => frame },
                });
              }
            }, idx * 25);
          });
        };

        return processor;
      }
    }

    Object.defineProperty(window, 'AudioContext', {
      value: FakeAudioContext,
      configurable: true,
      writable: true,
    });
  }, options);
}

async function signIn(page: Page): Promise<void> {
  const signInBtn = page.getByTestId('auth-signin-btn');
  await expect(signInBtn).toBeVisible();
  await signInBtn.click();
  await expect(page.getByTestId('auth-signout-btn')).toBeVisible();
}

test.describe('Verba core E2E journeys', () => {
  test('1. Sign in unlocks authenticated controls and displays live-voice balance badge', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByTestId('auth-signin-btn')).toBeVisible();
    await expect(page.getByTestId('usage-balance-badge')).toHaveCount(0);
    await signIn(page);
    await expect(page.getByTestId('auth-signout-btn')).toContainText(/Verba|Account/);

    const badge = page.getByTestId('usage-balance-badge');
    await expect(badge).toBeVisible();
    await expect(badge).toContainText(/Daily/i);
    await expect(badge).toContainText(/\d+m/);
    await badge.click();
    const popover = page.getByTestId('usage-balance-popover');
    await expect(popover).toBeVisible();
    await expect(popover).toContainText(/min left/i);
    await page.keyboard.press('Escape');
    await expect(popover).toBeHidden();
  });

  test('2. Live voice turn streams audio over WebSocket and renders translated caption', async ({
    page,
  }) => {
    await installFakeAudio(page);
    await page.goto('/');
    await signIn(page);

    const micBtn = page.getByTestId('quick-mic-btn');
    await micBtn.click();
    await expect(micBtn).toHaveAttribute('aria-label', /Stop/i);

    await page.evaluate(() => {
      (window as unknown as { verbaE2E?: VerbaE2EHarness }).verbaE2E?.emitSpeech?.();
    });

    await expect(page.getByText('Hello, turn 1 translated')).toBeVisible({ timeout: 10_000 });
    await micBtn.click();
    await expect(micBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(micBtn).toHaveAttribute('aria-label', /Start|Speak/i);
  });

  test('3. Reconnect recovers transparently after upstream goAway and completes next turn', async ({
    page,
    request,
  }) => {
    await installFakeAudio(page);
    await page.goto('/');
    await signIn(page);

    const micBtn = page.getByTestId('quick-mic-btn');
    await micBtn.click();
    await expect(micBtn).toHaveAttribute('aria-label', /Stop/i);

    const beforeStats = (await (await request.get('/__e2e/stats')).json()) as {
      sessionCounter: number;
    };
    await request.post('/__e2e/trigger-goaway');

    // Wait for the bridge to open a refreshed upstream session automatically
    await expect
      .poll(
        async () => {
          const stats = (await (await request.get('/__e2e/stats')).json()) as {
            sessionCounter: number;
          };
          return stats.sessionCounter;
        },
        { timeout: 10_000 },
      )
      .toBeGreaterThan(beforeStats.sessionCounter);

    await page.evaluate(() => {
      (window as unknown as { verbaE2E?: VerbaE2EHarness }).verbaE2E?.emitSpeech?.();
    });

    await expect(page.getByText(/Hello, turn 1 translated/)).toBeVisible({ timeout: 10_000 });
    await micBtn.click();
  });

  test('4. Stopping during the microphone permission prompt immediately releases tracks', async ({
    page,
  }) => {
    await installFakeAudio(page, { deferPermission: true });
    await page.goto('/');
    await signIn(page);

    const micBtn = page.getByTestId('quick-mic-btn');
    await micBtn.click();

    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { verbaE2E?: VerbaE2EHarness }).verbaE2E?.micRequests ?? 0,
        ),
      )
      .toBe(1);

    // Stop before permission resolves
    await micBtn.click();
    await expect(micBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(micBtn).toHaveAttribute('aria-label', /Start|Speak/i);

    // Now resolve the deferred getUserMedia promise and verify the track is immediately stopped
    await page.evaluate(() => {
      (window as unknown as { verbaE2E?: VerbaE2EHarness }).verbaE2E?.resolveMic?.();
    });

    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { verbaE2E?: VerbaE2EHarness }).verbaE2E?.micStops ?? 0,
        ),
      )
      .toBe(1);
  });

  test('5 & 6. Typed translation appends a turn and Clear history deletes it after confirmation', async ({
    page,
  }) => {
    await page.goto('/');
    await signIn(page);

    await page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('button', { name: 'Interpret' })
      .click();

    const input = page.getByLabel('Type a phrase to translate');
    await input.fill('Where is the nearest pharmacy?');
    await page.getByRole('button', { name: 'Translate typed phrase' }).click();

    const feed = page.getByTestId('conversation-feed');
    await expect(feed).toContainText('Where is the nearest pharmacy?');
    await expect(feed).toContainText(/\[[a-z]{2}\] Where is the nearest pharmacy\?/);

    // Clear history with confirmation dialog
    await page.getByRole('button', { name: 'Clear conversation history' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /Delete all|Clear conversation/i }).click();

    await expect(dialog).toBeHidden();
    await expect(feed).not.toContainText('Where is the nearest pharmacy?');
  });

  test('7. Offline phrase lookup downloads a pack, searches, and loads phrase into Interpreter', async ({
    page,
  }) => {
    await page.goto('/');

    await page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('button', { name: /Offline Packs/i })
      .click();

    await page.getByRole('button', { name: 'Add Japanese offline pack' }).click();
    await expect(page.getByRole('button', { name: 'Remove Japanese offline pack' })).toBeVisible();

    const search = page.getByLabel('Search downloaded offline phrases');
    await search.fill('pharmacy');
    await expect(page.getByText(/pharmacy/i).first()).toBeVisible();

    await page.getByRole('button', { name: /Show in interpreter/i }).first().click();
    await expect(page.getByTestId('conversation-feed')).toBeVisible();
    await expect(page.getByTestId('conversation-feed')).toContainText(/pharmacy/i);
  });

  test('8. App remains usable when opened offline after caching and switching to Offline Packs', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    await page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('button', { name: /Offline Packs/i })
      .click();
    await page.getByRole('button', { name: 'Add Bengali offline pack' }).click();

    // Wait briefly for the service worker to activate if supported
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((resolve) => setTimeout(resolve, 2000)),
        ]);
      }
    });

    await context.setOffline(true);
    try {
      // Offline mode banner / saved phrases remain accessible with zero network
      const search = page.getByLabel('Search downloaded offline phrases');
      await search.fill('doctor');
      await expect(page.getByText(/I need a doctor/i).first()).toBeVisible();
    } finally {
      await context.setOffline(false);
    }
  });

  test('9. Arabic translation renders dir="rtl" and Flip direction re-translates turn', async ({
    page,
  }) => {
    await page.goto('/');
    await signIn(page);

    // Select Arabic via the Speak shortcut, then switch to Interpret
    await page.getByTestId('quick-shortcut-ar').click();
    await page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('button', { name: 'Interpret' })
      .click();

    const input = page.getByLabel('Type a phrase to translate');
    await input.fill('Good morning');
    await page.getByRole('button', { name: 'Translate typed phrase' }).click();

    const feed = page.getByTestId('conversation-feed');
    const rtlOutput = feed.locator('[dir="rtl"][lang="ar-SA"]').first();
    await expect(rtlOutput).toBeVisible();
    await expect(rtlOutput).toContainText('[ar] Good morning');

    // One-tap Flip direction re-translates into the opposite language (default primary: bn)
    await feed.getByRole('button', { name: /Flip direction/i }).first().click();
    await expect(feed).toContainText(/Arabic\s*→\s*Bengali/);
    await expect(feed).toContainText('[bn] Good morning');

    // Per-turn Delete removes the turn immediately
    await feed.getByRole('button', { name: /Delete this turn/i }).first().click();
    await expect(feed).not.toContainText('Good morning');
  });

  test('10. Privacy/Terms notices, Notify speaker card, save-history toggle, and Delete account work end-to-end', async ({
    page,
  }) => {
    await page.goto('/');
    await signIn(page);

    // Legal modal: Privacy -> Terms with 18+ and non-medical disclaimers
    await page.getByTestId('footer-privacy-btn').click();
    const legalModal = page.getByTestId('legal-modal');
    await expect(legalModal).toBeVisible();
    await expect(legalModal).toContainText(/18 years and older/i);
    await legalModal.getByRole('button', { name: /Read Terms of Service/i }).click();
    await expect(legalModal).toContainText(/No medical, legal, or emergency reliance/i);
    await legalModal.getByRole('button', { name: 'Done' }).click();
    await expect(legalModal).toBeHidden();

    // Notify speaker consent card in Interpret view
    await page
      .getByRole('navigation', { name: 'Primary navigation' })
      .getByRole('button', { name: 'Interpret' })
      .click();
    await page.getByTestId('notify-speaker-btn').click();
    const partnerNotice = page.getByTestId('partner-notice-modal');
    await expect(partnerNotice).toBeVisible();
    await expect(partnerNotice).toContainText(/AI translator app \(Verba\)/i);
    await partnerNotice.getByRole('button', { name: 'Done' }).click();
    await expect(partnerNotice).toBeHidden();

    // Data & Privacy modal: toggle save-history off, then delete account
    await page.getByTestId('footer-data-controls-btn').click();
    const privacyModal = page.getByTestId('account-privacy-modal');
    await expect(privacyModal).toBeVisible();
    const saveSwitch = privacyModal.getByTestId('save-history-switch');
    await expect(saveSwitch).toHaveAttribute('aria-checked', 'true');
    await saveSwitch.click();
    await expect(saveSwitch).toHaveAttribute('aria-checked', 'false');

    await privacyModal.getByTestId('delete-account-start-btn').click();
    await privacyModal.getByTestId('delete-account-confirm-btn').click();
    await expect(privacyModal).toBeHidden();
    await expect(page.getByTestId('auth-signin-btn')).toBeVisible();
  });
});

test.describe('Accessibility (WCAG 2.2 AA via axe-core)', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`zero serious/critical axe violations across Speak, Interpret, and Offline Packs in ${theme} mode`, async ({
      page,
    }) => {
      await page.addInitScript((mode) => {
        window.localStorage.setItem('verba_theme', mode);
      }, theme);
      await page.goto('/');

      const nav = page.getByRole('navigation', { name: 'Primary navigation' });
      const tabs = ['Speak', 'Interpret', 'Offline Packs'];

      for (const tabName of tabs) {
        await nav.getByRole('button', { name: new RegExp(`^${tabName}`, 'i') }).click();
        await expect(page.locator('#main-content')).toBeVisible();

        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();

        const seriousOrCritical = results.violations.filter(
          (v) => v.impact === 'critical' || v.impact === 'serious',
        );
        expect(
          seriousOrCritical,
          `Axe violations in ${theme} mode on ${tabName}:\n${JSON.stringify(
            seriousOrCritical.map((v) => ({
              id: v.id,
              impact: v.impact,
              help: v.help,
              nodes: v.nodes.map((n) => n.html),
            })),
            null,
            2,
          )}`,
        ).toEqual([]);
      }

      // Also verify signed-in TopBar + UsageBalanceBadge popover meets WCAG 2.2 AA
      await signIn(page);
      const badge = page.getByTestId('usage-balance-badge');
      await expect(badge).toBeVisible();
      await badge.click();
      await expect(page.getByTestId('usage-balance-popover')).toBeVisible();
      const signedInResults = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const signedInViolations = signedInResults.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );
      expect(signedInViolations).toEqual([]);
    });
  }
});
