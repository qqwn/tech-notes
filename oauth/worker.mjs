const cmsOrigin = 'https://qqwn.github.io';
const ownerId = 99554755;
const repositoryId = 1462466942;
const cookieName = '__Host-tech-notes-oauth';
const cookieOptions = 'Path=/; Secure; HttpOnly; SameSite=Lax';
const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' };

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function randomKey() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

function popup(status, payload) {
  const nonce = randomKey();
  const ready = 'authorizing:github';
  const message = JSON.stringify('authorization:github:' + status + ':' + JSON.stringify(payload)).replaceAll('<', '\\u003c');
  return new Response(`<!doctype html><html lang="ko"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>GitHub 로그인 · tech-notes</title>
    <p>${status === 'success' ? '관리 화면으로 돌아가세요.' : '관리 화면에서 GitHub 로그인을 다시 시도하세요.'}</p>
    <script nonce="${nonce}">
      const opener = window.opener;
      const origin = ${JSON.stringify(cmsOrigin)};
      if (opener) {
        addEventListener('message', (event) => {
          if (event.origin !== origin || event.source !== opener || event.data !== ${JSON.stringify(ready)}) return;
          opener.postMessage(${message}, origin);
        });
        opener.postMessage(${JSON.stringify(ready)}, origin);
      }
    </script></html>`, {
    headers: {
      ...headers,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'`,
      'Set-Cookie': `${cookieName}=; ${cookieOptions}; Max-Age=0`,
    },
  });
}

async function hasRepositoryAccess(headers) {
  const response = await fetch('https://api.github.com/user/installations', { headers });
  if (!response.ok) return false;

  const { installations } = await response.json();
  const installation = installations.find((entry) =>
    entry.account?.id === ownerId &&
    entry.repository_selection === 'selected' &&
    !entry.suspended_at &&
    entry.permissions?.contents === 'write'
  );
  if (!installation) return false;

  const url = `https://api.github.com/user/installations/${installation.id}/repositories?per_page=1`;
  const installed = await fetch(url, { headers });
  if (!installed.ok) return false;

  const { total_count, repositories } = await installed.json();
  return total_count === 1 && repositories[0]?.id === repositoryId;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!['/auth', '/callback'].includes(url.pathname)) return new Response('Not found', { status: 404, headers });
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405, headers });
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) {
      return new Response('GitHub 로그인 설정이 필요합니다.', { status: 503, headers });
    }

    const redirectUri = url.origin + '/callback';
    if (url.pathname === '/auth') {
      if (url.searchParams.get('provider') !== 'github' || url.searchParams.get('site_id') !== 'qqwn.github.io') {
        return new Response('Invalid authorization request', { status: 400, headers });
      }

      const state = randomKey();
      const verifier = randomKey();
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      const authorize = new URL('https://github.com/login/oauth/authorize');
      authorize.search = new URLSearchParams({
        client_id: env.GITHUB_CLIENT_ID,
        redirect_uri: redirectUri,
        state,
        code_challenge: base64url(new Uint8Array(digest)),
        code_challenge_method: 'S256',
        login: 'qqwn',
        allow_signup: 'false',
        scope: 'offline_access',
      });
      return new Response(null, {
        status: 302,
        headers: {
          ...headers,
          Location: authorize.toString(),
          'Set-Cookie': `${cookieName}=${state}.${verifier}; ${cookieOptions}; Max-Age=600`,
        },
      });
    }

    const cookie = request.headers.get('Cookie')?.split(';').map((item) => item.trim())
      .find((item) => item.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
    const [state, verifier] = cookie?.split('.') ?? [];
    const code = url.searchParams.get('code');
    if (!state || !verifier || url.searchParams.get('state') !== state || !code) {
      return popup('error', { message: '로그인 요청이 만료되었거나 취소되었습니다. 다시 시도하세요.' });
    }

    try {
      const response = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new URLSearchParams({
          client_id: env.GITHUB_CLIENT_ID,
          client_secret: env.GITHUB_CLIENT_SECRET,
          code,
          code_verifier: verifier,
          redirect_uri: redirectUri,
          repository_id: String(repositoryId),
        }),
      });
      const { access_token: token } = await response.json();
      if (!response.ok || !token?.startsWith('ghu_')) throw new Error('GitHub App token required');

      const githubHeaders = {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + token,
        'User-Agent': 'tech-notes-cms',
        'X-GitHub-Api-Version': '2026-03-10',
      };
      const user = await fetch('https://api.github.com/user', { headers: githubHeaders });
      if (!user.ok) throw new Error('GitHub account lookup failed');
      if ((await user.json()).id !== ownerId) {
        return popup('error', { message: 'qqwn 계정으로 로그인하세요.' });
      }
      if (!await hasRepositoryAccess(githubHeaders)) {
        return popup('error', { message: 'GitHub App의 tech-notes 설치와 Contents 쓰기 권한을 확인하세요.' });
      }
      return popup('success', { token, provider: 'github' });
    } catch {
      return popup('error', { message: 'GitHub 로그인에 실패했습니다. 연결 설정을 확인한 뒤 다시 시도하세요.' });
    }
  },
};
