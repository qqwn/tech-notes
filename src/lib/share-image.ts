import { createHash } from 'node:crypto';

// Messengers cache images by address, so a changed thumbnail or paper needs a new one.
export function shareImagePath(kind: string, id: string, ...source: unknown[]) {
  const version = createHash('sha256').update(JSON.stringify(source)).digest('hex').slice(0, 8);
  return 'og/' + kind + '/' + id + '.jpg?v=' + version;
}
