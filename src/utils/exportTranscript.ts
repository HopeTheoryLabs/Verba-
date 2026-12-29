import type { FavoritePhrase } from './favorites';
import type { ConversationTurn } from './interpreterState';
import { getLanguageByCode } from './languages';

export type ExportFormat = 'md' | 'txt' | 'csv' | 'json';

export interface ExportArtifact {
  content: string;
  mimeType: string;
  extension: ExportFormat;
  filename: string;
}

/**
 * RFC-4180 CSV cell escaping with spreadsheet formula-injection neutralization
 * so cells starting with =, +, -, @, \t, or \r cannot execute in Excel/Sheets.
 */
export function escapeCsvCell(raw: string | undefined | null): string {
  const value = (raw ?? '').replace(/\r\n/g, '\n');
  const neutralized = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function formatTranscript(
  turns: readonly ConversationTurn[],
  sourceLang: string,
  targetLang: string,
  format: ExportFormat,
  exportedAt = new Date().toISOString(),
): ExportArtifact {
  const langA = getLanguageByCode(sourceLang);
  const langB = getLanguageByCode(targetLang);
  const baseName = `verba-${sourceLang}-${targetLang}`;

  if (format === 'txt') {
    const lines = turns.map((turn, idx) => {
      const from = getLanguageByCode(turn.sourceLang).name;
      const to = getLanguageByCode(turn.targetLang).name;
      const parts = [
        `#${String(idx + 1).padStart(2, '0')} [${turn.timestamp}] ${from} → ${to}${turn.tone ? ` (${turn.tone})` : ''}`,
        `Source: ${turn.sourceText}`,
        `Translation: ${turn.translatedText}`,
      ];
      if (turn.pronunciation) parts.push(`Pronunciation: ${turn.pronunciation}`);
      if (turn.culturalNote) parts.push(`Note: ${turn.culturalNote}`);
      return `${parts.join('\n')}\n`;
    });
    return {
      content: lines.join('\n'),
      mimeType: 'text/plain;charset=utf-8',
      extension: 'txt',
      filename: `${baseName}.txt`,
    };
  }

  if (format === 'md') {
    const header = [
      `# Verba Transcript — ${langA.name} ↔ ${langB.name}`,
      '',
      `- **Exported:** ${exportedAt}`,
      `- **Language pair:** ${langA.name} (${langA.code}) ↔ ${langB.name} (${langB.code})`,
      `- **Turns:** ${turns.length}`,
      '',
      '---',
      '',
    ];
    const body = turns.flatMap((turn, idx) => {
      const from = getLanguageByCode(turn.sourceLang).name;
      const to = getLanguageByCode(turn.targetLang).name;
      const toneBadge = turn.tone ? ` · _${turn.tone}_` : '';
      const block = [
        `### ${String(idx + 1).padStart(2, '0')}. [${turn.timestamp}] ${from} → ${to}${toneBadge}`,
        '',
        `> **${turn.translatedText}**`,
        '',
        `- **Original (${from}):** ${turn.sourceText}`,
      ];
      if (turn.pronunciation) {
        block.push(`- **Pronunciation:** \`${turn.pronunciation}\``);
      }
      if (turn.culturalNote) {
        block.push(`- **Note:** ${turn.culturalNote}`);
      }
      block.push('');
      return block;
    });
    return {
      content: [...header, ...body].join('\n'),
      mimeType: 'text/markdown;charset=utf-8',
      extension: 'md',
      filename: `${baseName}.md`,
    };
  }

  if (format === 'csv') {
    const columns = [
      'index',
      'timestamp',
      'speaker',
      'source_lang',
      'target_lang',
      'tone',
      'source_text',
      'translated_text',
      'pronunciation',
      'note',
    ];
    const rows = turns.map((turn, idx) =>
      [
        String(idx + 1),
        turn.timestamp,
        turn.speaker,
        turn.sourceLang,
        turn.targetLang,
        turn.tone ?? '',
        turn.sourceText,
        turn.translatedText,
        turn.pronunciation ?? '',
        turn.culturalNote ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    return {
      content: `\uFEFF${[columns.join(','), ...rows].join('\n')}\n`,
      mimeType: 'text/csv;charset=utf-8',
      extension: 'csv',
      filename: `${baseName}.csv`,
    };
  }

  const payload = {
    schemaVersion: '1.0',
    app: 'Verba by Hope Theory Labs',
    exportedAt,
    pair: {
      source: { code: langA.code, name: langA.name },
      target: { code: langB.code, name: langB.name },
    },
    turnCount: turns.length,
    turns: turns.map((turn, idx) => ({
      index: idx + 1,
      id: turn.id,
      timestamp: turn.timestamp,
      speaker: turn.speaker,
      sourceLang: turn.sourceLang,
      targetLang: turn.targetLang,
      tone: turn.tone ?? null,
      sourceText: turn.sourceText,
      translatedText: turn.translatedText,
      pronunciation: turn.pronunciation ?? null,
      culturalNote: turn.culturalNote ?? null,
    })),
  };
  return {
    content: `${JSON.stringify(payload, null, 2)}\n`,
    mimeType: 'application/json;charset=utf-8',
    extension: 'json',
    filename: `${baseName}.json`,
  };
}

export function formatFavoritesExport(
  favorites: readonly FavoritePhrase[],
  format: ExportFormat,
  exportedAt = new Date().toISOString(),
): ExportArtifact {
  const baseName = 'verba-starred-phrases';

  if (format === 'txt') {
    const lines = favorites.map((fav, idx) => {
      const from = getLanguageByCode(fav.sourceLang).name;
      const to = getLanguageByCode(fav.targetLang).name;
      const parts = [
        `#${String(idx + 1).padStart(2, '0')} ${from} → ${to}${fav.tone ? ` (${fav.tone})` : ''}`,
        `Translation: ${fav.translatedText}`,
        `Source: ${fav.sourceText}`,
      ];
      if (fav.pronunciation) parts.push(`Pronunciation: ${fav.pronunciation}`);
      if (fav.culturalNote) parts.push(`Note: ${fav.culturalNote}`);
      return `${parts.join('\n')}\n`;
    });
    return {
      content: lines.join('\n'),
      mimeType: 'text/plain;charset=utf-8',
      extension: 'txt',
      filename: `${baseName}.txt`,
    };
  }

  if (format === 'md') {
    const header = [
      '# Verba Starred Phrasebook',
      '',
      `- **Exported:** ${exportedAt}`,
      `- **Saved phrases:** ${favorites.length}`,
      '',
      '---',
      '',
    ];
    const body = favorites.flatMap((fav, idx) => {
      const from = getLanguageByCode(fav.sourceLang).name;
      const to = getLanguageByCode(fav.targetLang).name;
      const block = [
        `### ${String(idx + 1).padStart(2, '0')}. ${from} → ${to}${fav.tone ? ` · _${fav.tone}_` : ''}`,
        '',
        `> **${fav.translatedText}**`,
        '',
        `- **Original (${from}):** ${fav.sourceText}`,
      ];
      if (fav.pronunciation) block.push(`- **Pronunciation:** \`${fav.pronunciation}\``);
      if (fav.culturalNote) block.push(`- **Note:** ${fav.culturalNote}`);
      block.push('');
      return block;
    });
    return {
      content: [...header, ...body].join('\n'),
      mimeType: 'text/markdown;charset=utf-8',
      extension: 'md',
      filename: `${baseName}.md`,
    };
  }

  if (format === 'csv') {
    const columns = [
      'index',
      'saved_at',
      'source_lang',
      'target_lang',
      'tone',
      'source_text',
      'translated_text',
      'pronunciation',
      'note',
    ];
    const rows = favorites.map((fav, idx) =>
      [
        String(idx + 1),
        fav.savedAt,
        fav.sourceLang,
        fav.targetLang,
        fav.tone ?? '',
        fav.sourceText,
        fav.translatedText,
        fav.pronunciation ?? '',
        fav.culturalNote ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
    return {
      content: `\uFEFF${[columns.join(','), ...rows].join('\n')}\n`,
      mimeType: 'text/csv;charset=utf-8',
      extension: 'csv',
      filename: `${baseName}.csv`,
    };
  }

  const payload = {
    schemaVersion: '1.0',
    app: 'Verba by Hope Theory Labs',
    kind: 'starred-phrasebook',
    exportedAt,
    phraseCount: favorites.length,
    phrases: favorites.map((fav, idx) => ({
      index: idx + 1,
      id: fav.id,
      savedAt: fav.savedAt,
      sourceLang: fav.sourceLang,
      targetLang: fav.targetLang,
      tone: fav.tone ?? null,
      sourceText: fav.sourceText,
      translatedText: fav.translatedText,
      pronunciation: fav.pronunciation ?? null,
      culturalNote: fav.culturalNote ?? null,
    })),
  };
  return {
    content: `${JSON.stringify(payload, null, 2)}\n`,
    mimeType: 'application/json;charset=utf-8',
    extension: 'json',
    filename: `${baseName}.json`,
  };
}

function triggerDownload(artifact: ExportArtifact): void {
  const blob = new Blob([artifact.content], { type: artifact.mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = artifact.filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportTranscriptFile(
  turns: readonly ConversationTurn[],
  sourceLang: string,
  targetLang: string,
  format: ExportFormat = 'txt',
): void {
  triggerDownload(formatTranscript(turns, sourceLang, targetLang, format));
}

export function exportFavoritesFile(
  favorites: readonly FavoritePhrase[],
  format: ExportFormat = 'md',
): void {
  triggerDownload(formatFavoritesExport(favorites, format));
}
