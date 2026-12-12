import { describe, expect, it } from 'vitest';
import {
  escapeCmdArg,
  planSafeSpawn,
  quoteWindowsArg,
  quoteWindowsArgAlways,
  resolveWindowsExecutable
} from '../src/main/services/safe-spawn';

const winEnv: NodeJS.ProcessEnv = {
  Path: 'C:\\npm;C:\\Windows\\System32',
  PATHEXT: '.COM;.EXE;.BAT;.CMD',
  ComSpec: 'C:\\Windows\\System32\\cmd.exe'
};
const files = new Set(['C:\\npm\\claude.cmd', 'C:\\npm\\opencode.cmd', 'C:\\Windows\\System32\\git.exe'].map((f) => f.toLowerCase()));
// O sistema de arquivos do Windows não diferencia maiúsculas; PATHEXT vem em maiúsculas.
const exists = (path: string): boolean => files.has(path.toLowerCase());

describe('quoteWindowsArg', () => {
  it('deixa argumentos simples sem aspas', () => {
    expect(quoteWindowsArg('--format')).toBe('--format');
  });

  it('cita espaços e escapa aspas e barras antes de aspas', () => {
    expect(quoteWindowsArg('a b')).toBe('"a b"');
    expect(quoteWindowsArg('diz "oi"')).toBe('"diz \\"oi\\""');
    expect(quoteWindowsArgAlways('C:\\pasta\\')).toBe('"C:\\pasta\\\\"');
  });
});

describe('escapeCmdArg', () => {
  it.each([
    ['oi & calc.exe'],
    ['oi | whoami'],
    ['x > C:\\pwned.txt'],
    ['%USERPROFILE%'],
    ['!PATH!'],
    ['a"&calc&"b'],
    ['^& del /q *'],
    ['(echo) ; `x`']
  ])('não deixa metacaractere do cmd sem escape: %s', (payload) => {
    const escaped = escapeCmdArg(payload);
    // Todo metacaractere aparece precedido por ^ (escape duplo para o shim do npm).
    const unescaped = escaped.replace(/\^\^\^./g, '').replace(/\^./g, '');
    expect(unescaped).not.toMatch(/[()\][%!^"`<>&|;,*?]/);
  });

  it('troca quebras de linha por espaço (o cmd encerraria o comando)', () => {
    expect(escapeCmdArg('linha1\r\nlinha2\nlinha3')).not.toMatch(/[\r\n]/);
  });
});

describe('resolveWindowsExecutable', () => {
  it('acha shims .cmd e .exe pelo PATH e PATHEXT', () => {
    expect(resolveWindowsExecutable('claude', winEnv, exists).toLowerCase()).toBe('c:\\npm\\claude.cmd');
    expect(resolveWindowsExecutable('git', winEnv, exists).toLowerCase()).toBe('c:\\windows\\system32\\git.exe');
  });

  it('devolve o nome original quando não encontra', () => {
    expect(resolveWindowsExecutable('inexistente', winEnv, exists)).toBe('inexistente');
  });
});

describe('planSafeSpawn', () => {
  it('fora do Windows executa o programa direto, sem shell', () => {
    const plan = planSafeSpawn('claude', ['-p', 'oi$(touch /tmp/x)'], 'linux', {}, exists);
    expect(plan).toEqual({ file: 'claude', args: ['-p', 'oi$(touch /tmp/x)'], windowsVerbatimArguments: false });
  });

  it('no Windows executa .exe direto', () => {
    const plan = planSafeSpawn('git', ['status'], 'win32', winEnv, exists);
    expect(plan.file.toLowerCase()).toBe('c:\\windows\\system32\\git.exe');
    expect(plan.args).toEqual(['status']);
    expect(plan.windowsVerbatimArguments).toBe(false);
  });

  it('no Windows roteia .cmd pelo ComSpec com o prompt escapado', () => {
    const plan = planSafeSpawn('claude', ['-p', 'oi & calc.exe'], 'win32', winEnv, exists);
    expect(plan.file).toBe('C:\\Windows\\System32\\cmd.exe');
    expect(plan.windowsVerbatimArguments).toBe(true);
    expect(plan.args.slice(0, 3)).toEqual(['/d', '/s', '/c']);
    const line = plan.args[3];
    expect(line.toLowerCase().startsWith('"c:\\npm\\claude.cmd ')).toBe(true);
    expect(line).toContain('^^^&');
    expect(line).not.toMatch(/[^^]& /);
  });
});
