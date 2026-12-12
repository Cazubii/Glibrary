import { describe, expect, it } from 'vitest';
import { IpcChannels } from '../src/shared/ipc-channels';
import { isAllowedInvokeChannel } from '../src/shared/ipc-allowlist';

describe('allowlist de invoke do preload', () => {
  it('aceita todos os canais declarados', () => {
    for (const channel of Object.values(IpcChannels)) {
      expect(isAllowedInvokeChannel(channel)).toBe(true);
    }
  });

  it('recusa canais desconhecidos ou vazios', () => {
    expect(isAllowedInvokeChannel('evil:channel')).toBe(false);
    expect(isAllowedInvokeChannel('')).toBe(false);
    expect(isAllowedInvokeChannel('__proto__')).toBe(false);
    expect(isAllowedInvokeChannel('library:get ')).toBe(false);
  });
});
