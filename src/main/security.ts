import { app, session, shell, type WebContents } from 'electron';
import { isAllowedPermission, isAppUrl, isSafeExternalUrl } from '../shared/app-url';

/** Fecha navegação, janelas novas, webviews e permissões para qualquer WebContents do app. */
export function hardenWebContents(contents: WebContents, appUrl: string): void {
  contents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalUrl(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url, appUrl)) event.preventDefault();
  });
  contents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
}

/** Registra a guarda central antes de qualquer janela existir. */
export function installSecurityGuards(appUrl: string): void {
  app.on('web-contents-created', (_event, contents) => hardenWebContents(contents, appUrl));

  const applySessionPermissions = (): void => {
    const ses = session.defaultSession;
    // Nega tudo por padrão; só o botão copiar (clipboard-sanitized-write) da própria janela passa.
    ses.setPermissionRequestHandler((contents, permission, callback, details) => {
      callback(isAllowedPermission(permission, details.requestingUrl ?? contents.getURL(), appUrl));
    });
    ses.setPermissionCheckHandler((contents, permission, _requestingOrigin, details) =>
      isAllowedPermission(permission, details.requestingUrl ?? contents?.getURL() ?? '', appUrl)
    );
  };
  if (app.isReady()) applySessionPermissions();
  else void app.whenReady().then(applySessionPermissions);
}
