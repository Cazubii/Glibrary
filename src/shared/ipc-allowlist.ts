import { IpcChannels } from './ipc-channels';

const invokeChannels = new Set<string>(Object.values(IpcChannels));

/** O preload só repassa ao main canais declarados em IpcChannels. */
export function isAllowedInvokeChannel(channel: string): boolean {
  return invokeChannels.has(channel);
}
