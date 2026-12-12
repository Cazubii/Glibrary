import { net, safeStorage } from 'electron';

export interface GithubRepoMeta {
  description?: string;
  stars?: number;
  language?: string;
  topics?: string[];
  defaultBranch?: string;
  htmlUrl?: string;
}

export interface GithubApiOptions {
  token?: string;
}

export interface GithubJsonRequestOptions {
  method?: 'GET' | 'POST';
  body?: Record<string, unknown>;
}

/** Seção 10: token sempre via safeStorage. */
export async function encodeToken(token: string): Promise<string> {
  const encrypted = await safeStorage.encryptStringAsync(token);
  return encrypted.toString('base64');
}

export async function decodeToken(stored: string | undefined): Promise<string | undefined> {
  if (stored == null || stored === '') return undefined;
  try {
    const { result } = await safeStorage.decryptStringAsync(Buffer.from(stored, 'base64'));
    return result;
  } catch {
    return stored;
  }
}

export function fetchJson(url: string, token?: string, options: GithubJsonRequestOptions = {}): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const request = net.request({ url, method: options.method ?? 'GET' });
    if (token != null && token !== '') {
      request.setHeader('Authorization', `Bearer ${token}`);
    }
    request.setHeader('Accept', 'application/vnd.github+json');
    request.setHeader('User-Agent', 'Glibrary');
    if (options.body != null) {
      request.setHeader('Content-Type', 'application/json');
      request.write(JSON.stringify(options.body));
    }
    let body = '';
    request.on('response', (response) => {
      response.on('data', (chunk: Buffer) => {
        body += chunk.toString('utf-8');
      });
      response.on('end', () => {
        if (response.statusCode === 403 || response.statusCode === 429) {
          reject(new Error('Limite da API do GitHub atingido. Tente mais tarde ou adicione um token.'));
          return;
        }
        if (response.statusCode == null || response.statusCode >= 400) {
          reject(new Error(`GitHub API: HTTP ${response.statusCode}`));
          return;
        }
        try {
          resolve(JSON.parse(body));
        } catch {
          reject(new Error('Resposta inválida da API do GitHub'));
        }
      });
    });
    request.on('error', (err) => reject(err));
    request.end();
  });
}

export async function fetchRepoMeta(
  owner: string,
  repo: string,
  options: GithubApiOptions = {},
): Promise<GithubRepoMeta> {
  const data = (await fetchJson(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    options.token,
  )) as Record<string, unknown>;

  const meta: GithubRepoMeta = {};
  if (typeof data['description'] === 'string') meta.description = data['description'];
  if (typeof data['stargazers_count'] === 'number') meta.stars = data['stargazers_count'];
  if (typeof data['language'] === 'string') meta.language = data['language'];
  if (Array.isArray(data['topics'])) meta.topics = data['topics'] as string[];
  if (typeof data['default_branch'] === 'string') meta.defaultBranch = data['default_branch'];
  if (typeof data['html_url'] === 'string') meta.htmlUrl = data['html_url'];
  return meta;
}

export function opengraphCoverUrl(owner: string, repo: string): string {
  return `https://opengraph.githubassets.com/1/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

export interface GithubUser {
  login: string;
  name?: string;
  email?: string;
  avatarUrl?: string;
}

/** Extrai a identidade da resposta de /user; lança quando o token não tem conta associada. */
export function parseGithubUser(data: unknown): GithubUser {
  if (data == null || typeof data !== 'object' || typeof (data as Record<string, unknown>)['login'] !== 'string') {
    throw new Error('Resposta inesperada da API do GitHub (/user)');
  }
  const d = data as Record<string, unknown>;
  const user: GithubUser = { login: d['login'] as string };
  if (typeof d['name'] === 'string') user.name = d['name'];
  if (typeof d['email'] === 'string') user.email = d['email'];
  if (typeof d['avatar_url'] === 'string') user.avatarUrl = d['avatar_url'];
  return user;
}

export async function fetchGithubUser(token: string): Promise<GithubUser> {
  const data = await fetchJson('https://api.github.com/user', token);
  return parseGithubUser(data);
}

/** Baixa o conteúdo cru de um arquivo (ex.: raw.githubusercontent.com). */
export function fetchText(url: string, token?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = net.request({ url, method: 'GET' });
    if (token != null && token !== '') {
      request.setHeader('Authorization', `Bearer ${token}`);
    }
    request.setHeader('User-Agent', 'Glibrary');
    let body = '';
    request.on('response', (response) => {
      response.on('data', (chunk: Buffer) => {
        body += chunk.toString('utf-8');
      });
      response.on('end', () => {
        if (response.statusCode === 403 || response.statusCode === 429) {
          reject(new Error('Limite de acesso ao GitHub atingido. Tente mais tarde ou adicione um token.'));
          return;
        }
        if (response.statusCode !== 200) {
          reject({ statusCode: response.statusCode, message: `GitHub: HTTP ${response.statusCode}` });
          return;
        }
        resolve(body);
      });
    });
    request.on('error', (err) => reject(new Error(err.message)));
    request.end();
  });
}


