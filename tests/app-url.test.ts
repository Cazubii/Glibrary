import { describe, expect, it } from 'vitest';
import { isAllowedPermission, isAppUrl, isSafeExternalUrl } from '../src/shared/app-url';

describe('isAppUrl', () => {
  const devUrl = 'http://localhost:5173/';

  it('aceita o próprio app no servidor de desenvolvimento', () => {
    expect(isAppUrl('http://localhost:5173/', devUrl)).toBe(true);
    expect(isAppUrl('http://localhost:5173/index.html#/repos', devUrl)).toBe(true);
  });

  it('bloqueia outra origem, outra porta e esquemas perigosos', () => {
    expect(isAppUrl('http://localhost:5174/', devUrl)).toBe(false);
    expect(isAppUrl('https://localhost:5173/', devUrl)).toBe(false);
    expect(isAppUrl('https://evil.example/', devUrl)).toBe(false);
    expect(isAppUrl('file:///etc/passwd', devUrl)).toBe(false);
    expect(isAppUrl('javascript:alert(1)', devUrl)).toBe(false);
  });

  it('no arquivo empacotado só aceita o index.html do app', () => {
    const fileUrl = 'file:///opt/glibrary/resources/app/out/renderer/index.html';
    expect(isAppUrl(fileUrl, fileUrl)).toBe(true);
    expect(isAppUrl(`${fileUrl}#/agentes`, fileUrl)).toBe(true);
    expect(isAppUrl('file:///opt/glibrary/resources/app/out/renderer/outra.html', fileUrl)).toBe(false);
    expect(isAppUrl('https://evil.example/', fileUrl)).toBe(false);
  });

  it('tolera URLs inválidas', () => {
    expect(isAppUrl('nao-e-url', devUrl)).toBe(false);
    expect(isAppUrl(devUrl, 'nao-e-url')).toBe(false);
  });
});

describe('isSafeExternalUrl', () => {
  it('só libera http e https', () => {
    expect(isSafeExternalUrl('https://github.com/Cazubii/Glibrary')).toBe(true);
    expect(isSafeExternalUrl('http://localhost:3000')).toBe(true);
    expect(isSafeExternalUrl('file:///etc/passwd')).toBe(false);
    expect(isSafeExternalUrl('smb://servidor/compartilhado')).toBe(false);
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeExternalUrl('data:text/html,<h1>x</h1>')).toBe(false);
    expect(isSafeExternalUrl('nao-e-url')).toBe(false);
  });
});

describe('isAllowedPermission', () => {
  const appUrl = 'file:///opt/Glibrary/resources/app.asar/out/renderer/index.html';

  it('permite copiar para a área de transferência só na página do app', () => {
    expect(isAllowedPermission('clipboard-sanitized-write', appUrl, appUrl)).toBe(true);
    expect(isAllowedPermission('clipboard-sanitized-write', 'https://example.com/', appUrl)).toBe(false);
  });

  it('nega qualquer outra permissão, mesmo para o app', () => {
    for (const permission of ['clipboard-read', 'media', 'geolocation', 'notifications', 'openExternal']) {
      expect(isAllowedPermission(permission, appUrl, appUrl)).toBe(false);
    }
  });
});
