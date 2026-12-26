type LogFields = Record<string, string | number | boolean | undefined>;

function write(severity: 'INFO' | 'WARNING' | 'ERROR', message: string, fields?: LogFields): void {
  const line = JSON.stringify({ severity, message, time: new Date().toISOString(), ...fields });
  if (severity === 'ERROR') console.error(line);
  else console.log(line);
}

/**
 * One JSON object per line, using the `severity` field Google Cloud Logging understands.
 * Never pass transcripts, tokens or email addresses as fields.
 */
export const log = {
  info: (message: string, fields?: LogFields) => write('INFO', message, fields),
  warn: (message: string, fields?: LogFields) => write('WARNING', message, fields),
  error: (message: string, fields?: LogFields) => write('ERROR', message, fields),
};

export function describeError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
