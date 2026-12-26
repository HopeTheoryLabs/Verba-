// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { OfflinePacksView } from './OfflinePacksView.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';

vi.mock('virtual:pwa-register', () => ({
  registerSW: () => vi.fn(),
}));

describe('Verba UI, UX, RTL, and WCAG accessibility', () => {
  beforeEach(() => {
    window.localStorage.clear();
    // Mock manifest fetch for useOfflinePacks
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        clone: () => ({ json: async () => ({ schemaVersion: 2, updatedAt: '2026-12-25', packs: [] }) }),
        json: async () => ({ schemaVersion: 2, updatedAt: '2026-12-25', packs: [] }),
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('starts with a clean empty transcript (no hardcoded demo turns) and supports sample + Undo Clear', () => {
    render(<App />);

    expect(screen.getByText(/Start speaking or type a phrase below/i)).toBeInTheDocument();
    expect(screen.queryByText(/rollout timeline before lunch/i)).not.toBeInTheDocument();

    // Load language-aware sample turn
    fireEvent.click(screen.getByRole('button', { name: /Try sample/i }));
    expect(screen.getByText(/1 turn/i)).toBeInTheDocument();

    // Clear shows Undo banner and restores on Undo click
    fireEvent.click(screen.getByRole('button', { name: /Clear conversation history/i }));
    expect(screen.getByText(/Conversation history cleared/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Undo/i }));
    expect(screen.getByText(/1 turn/i)).toBeInTheDocument();
  });

  it('updates One-Tap Phrases dynamically for Spanish (zero Japanese leakage) and renders Arabic RTL', () => {
    render(<App />);

    const targetSelect = screen.getByLabelText('Language B') as HTMLSelectElement;
    fireEvent.change(targetSelect, { target: { value: 'es' } });

    expect(screen.getByText(/One-Tap Phrases \(English → Spanish\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Disculpe, ¿podría ayudarme\?/i)).toBeInTheDocument();
    expect(screen.queryByText(/展開スケジュール|何番線/)).not.toBeInTheDocument();

    // Switch Language B to Arabic and load sample -> translated text uses dir="rtl" and lang="ar-SA"
    fireEvent.change(targetSelect, { target: { value: 'ar' } });
    fireEvent.click(screen.getByRole('button', { name: /Try sample English → Arabic turn/i }));
    const arabicText = screen.getAllByText(/عذرًا، هل يمكنك مساعدتي؟/)[0];
    expect(arabicText).toHaveAttribute('dir', 'rtl');
    expect(arabicText).toHaveAttribute('lang', 'ar-SA');
  });

  it('auto-swaps languages when selecting identical Language A and Language B', () => {
    render(<App />);
    const sourceSelect = screen.getByLabelText('Language A') as HTMLSelectElement;
    const targetSelect = screen.getByLabelText('Language B') as HTMLSelectElement;
    expect(sourceSelect.value).toBe('en');
    expect(targetSelect.value).toBe('ja');

    fireEvent.change(sourceSelect, { target: { value: 'ja' } });
    expect(sourceSelect.value).toBe('ja');
    expect(targetSelect.value).toBe('en');
  });

  it('PWAInstallButton modal supports Escape close and proper dialog semantics', () => {
    render(<PWAInstallButton variant="button" showGuideFallback />);
    const trigger = screen.getByTestId('pwa-install-button');
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('OfflinePacksView supports ARIA tablist ArrowRight/End/Home keyboard navigation', () => {
    render(
      <OfflinePacksView
        offlineMode={false}
        deviceOnline={true}
        manifestPacks={[]}
        installedPacks={{}}
        downloadProgress={{}}
        storageSummary={null}
        loadingManifest={false}
        packError={null}
        voicePreset="mirror"
        onToggleOfflineMode={vi.fn()}
        onDownloadPack={vi.fn()}
        onRemovePack={vi.fn()}
        onClearPackError={vi.fn()}
        onUseOfflinePhrase={vi.fn()}
      />,
    );

    const allTab = screen.getByRole('tab', { name: 'All' });
    expect(allTab).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(allTab, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Medical' })).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Medical' }), { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Business' })).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Business' }), { key: 'Home' });
    expect(screen.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true');
  });

  it('ErrorBoundary renders branded recovery UI when a child throws', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    function Boom(): never {
      throw new Error('Synthetic render failure');
    }
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>,
    );
    expect(screen.getByText(/Something interrupted the session/i)).toBeInTheDocument();
    expect(screen.getByText(/Synthetic render failure/i)).toBeInTheDocument();
    spy.mockRestore();
  });
});
