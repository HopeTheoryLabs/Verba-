import type { ConversationTurn } from './interpreterState';
import { getLanguageByCode } from './languages';

export function exportTranscriptFile(
  turns: ConversationTurn[],
  sourceLang: string,
  targetLang: string,
): void {
  const lines = turns.map((t) => {
    const from = getLanguageByCode(t.sourceLang).name;
    const to = getLanguageByCode(t.targetLang).name;
    return `[${t.timestamp}] ${from} → ${to}\n${t.sourceText}\n${t.translatedText}\n`;
  });
  const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `verba-${sourceLang}-${targetLang}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}
