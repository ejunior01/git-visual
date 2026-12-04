/** Armazenamento local do curso. Tudo fica no localStorage deste navegador, em chaves "git-visual:*". */

export const KEYS = {
  progress: 'git-visual:progress:v1',
  last: 'git-visual:last',
  practice: 'git-visual:practice:v1',
  history: 'git-visual:history',
  theme: 'git-visual:theme',
  sound: 'git-visual:sound',
} as const;

const PREFIX = 'git-visual:';

export function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* cota cheia ou armazenamento bloqueado: segue sem salvar */
  }
}

export function remove(key: string) {
  try { localStorage.removeItem(key); } catch { /* ignora */ }
}

/** Texto cru (tema e última rota são gravados sem JSON). */
export function readRaw(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

export interface Backup {
  app: 'git-visual';
  version: 1;
  savedAt: string;
  data: Record<string, string>;
}

/** Chaves de versões antigas que não são mais usadas. */
export function dropLegacy() {
  remove('git-visual:skin');
}

export function exportBackup(): Backup {
  const data: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) data[k] = localStorage.getItem(k) ?? '';
    }
  } catch { /* ignora */ }
  return { app: 'git-visual', version: 1, savedAt: new Date().toISOString(), data };
}

/** Restaura um backup. Devolve uma mensagem de erro, ou null se deu certo. */
export function importBackup(text: string): string | null {
  let b: Backup;
  try {
    b = JSON.parse(text);
  } catch {
    return 'O arquivo não é um JSON válido.';
  }
  if (!b || b.app !== 'git-visual' || typeof b.data !== 'object') return 'Este arquivo não é um backup do Git Visual.';
  try {
    for (const [k, v] of Object.entries(b.data)) if (k.startsWith(PREFIX) && typeof v === 'string') localStorage.setItem(k, v);
  } catch {
    return 'Não foi possível gravar no armazenamento do navegador.';
  }
  return null;
}
