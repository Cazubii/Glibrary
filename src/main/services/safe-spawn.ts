import { spawn, type ChildProcess, type SpawnOptions } from 'child_process';
import { existsSync } from 'fs';
import { win32 } from 'path';

const { delimiter, extname, isAbsolute, join } = win32;

/**
 * Executa um programa com argv separado e sem shell, também no Windows.
 *
 * No Windows, CLIs instaladas pelo npm (claude, opencode, codex...) são shims `.cmd`.
 * O Node recusa executar `.cmd`/`.bat` com `shell: false` (EINVAL desde a correção da
 * CVE-2024-27980). Nesses casos o programa roda via `cmd.exe /d /s /c` com cada argumento
 * citado e com os metacaracteres do cmd escapados, para que nenhum texto vindo do usuário
 * (ex.: o prompt) seja interpretado pelo shell.
 */

// Metacaracteres do cmd.exe que precisam de ^ fora e dentro de aspas.
const CMD_META = /([()\][%!^"`<>&|;, *?])/g;

/** Cita um argumento segundo as regras do CommandLineToArgvW (barra invertida + aspas). */
export function quoteWindowsArg(arg: string): string {
  if (arg !== '' && !/[\s"]/.test(arg)) return arg;
  return quoteWindowsArgAlways(arg);
}

/** Sempre envolve em aspas, dobrando as barras invertidas antes de aspas e no fim. */
export function quoteWindowsArgAlways(arg: string): string {
  let result = '"';
  let backslashes = 0;
  for (const char of arg) {
    if (char === '\\') {
      backslashes += 1;
      continue;
    }
    if (char === '"') {
      result += '\\'.repeat(backslashes * 2 + 1) + '"';
    } else {
      result += '\\'.repeat(backslashes) + char;
    }
    backslashes = 0;
  }
  result += '\\'.repeat(backslashes * 2) + '"';
  return result;
}

/**
 * Prepara um argumento para passar por `cmd.exe /c` até um shim `.cmd`.
 * Quebras de linha encerram o comando no cmd, então viram espaço.
 * O escape com ^ é duplo porque o shim do npm repassa os argumentos (%*) a um segundo nível de cmd.
 */
export function escapeCmdArg(arg: string): string {
  const singleLine = arg.replace(/\r\n|\r|\n/g, ' ');
  return quoteWindowsArgAlways(singleLine).replace(CMD_META, '^$1').replace(CMD_META, '^$1');
}

/** Escapa o caminho do programa para o cmd (sem escape duplo: não passa por %*). */
export function escapeCmdCommand(file: string): string {
  return file.replace(CMD_META, '^$1');
}

/** Procura o executável no PATH respeitando PATHEXT (Windows). */
export function resolveWindowsExecutable(
  file: string,
  env: NodeJS.ProcessEnv = process.env,
  exists: (path: string) => boolean = existsSync
): string {
  const pathExt = (env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean);
  const candidatesFor = (base: string): string[] =>
    extname(base) !== '' ? [base, ...pathExt.map((ext) => base + ext)] : pathExt.map((ext) => base + ext);
  if (isAbsolute(file) || /[\\/]/.test(file)) {
    return candidatesFor(file).find(exists) ?? file;
  }
  const dirs = (env.Path ?? env.PATH ?? '').split(delimiter).filter(Boolean);
  for (const dir of dirs) {
    const found = candidatesFor(join(dir, file)).find(exists);
    if (found != null) return found;
  }
  return file;
}

export interface SpawnPlan {
  file: string;
  args: string[];
  windowsVerbatimArguments: boolean;
}

/** Decide como executar `file args` sem shell. Pura, para testes. */
export function planSafeSpawn(
  file: string,
  args: string[],
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  exists: (path: string) => boolean = existsSync
): SpawnPlan {
  if (platform !== 'win32') return { file, args, windowsVerbatimArguments: false };
  const resolved = resolveWindowsExecutable(file, env, exists);
  if (!/\.(cmd|bat)$/i.test(resolved)) return { file: resolved, args, windowsVerbatimArguments: false };
  const commandLine = [escapeCmdCommand(resolved), ...args.map(escapeCmdArg)].join(' ');
  return {
    file: env.ComSpec ?? env.COMSPEC ?? 'cmd.exe',
    args: ['/d', '/s', '/c', `"${commandLine}"`],
    windowsVerbatimArguments: true
  };
}

/** spawn com argv separado e shell:false em todas as plataformas. */
export function safeSpawn(file: string, args: string[], options: Omit<SpawnOptions, 'shell'> = {}): ChildProcess {
  const plan = planSafeSpawn(file, args, process.platform, options.env ?? process.env);
  return spawn(plan.file, plan.args, {
    ...options,
    shell: false,
    windowsVerbatimArguments: plan.windowsVerbatimArguments
  });
}
