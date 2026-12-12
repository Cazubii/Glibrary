/**
 * Política de URL da janela do Glibrary (sem dependência de Electron para ser testável).
 * A janela só pode navegar para o próprio app; links externos só saem por http/https.
 */

function parse(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

/** Verdadeiro quando `candidate` aponta para o próprio app (dev server ou arquivo empacotado). */
export function isAppUrl(candidate: string, appUrl: string): boolean {
  const target = parse(candidate);
  const app = parse(appUrl);
  if (target == null || app == null) return false;
  if (app.protocol === 'file:') {
    return target.protocol === 'file:' && target.pathname === app.pathname;
  }
  return target.origin === app.origin;
}

/** Só http/https podem ser abertos no navegador externo. */
export function isSafeExternalUrl(raw: string): boolean {
  const url = parse(raw);
  return url != null && (url.protocol === 'http:' || url.protocol === 'https:');
}
