import { parse, stringify } from 'yaml';
import { session, setSession, signOut } from './session.js';

const repo = 'qqwn/tech-notes';
const api = 'https://api.github.com';
const branchName = 'main';
const branchRef = 'refs/heads/' + branchName;
const changedMessage = '그 사이 저장소가 변경됐습니다. 편집 내용을 보관하고 새로 열어 변경을 확인하세요.';
const noteChangedMessage = '편집하는 동안 같은 글이 변경됐습니다. 입력한 내용을 복사하고 글을 다시 열어 변경을 확인하세요.';
const contentDirectory = 'src/content/';
const notesDirectory = contentDirectory + 'notes/';
export const categoriesFile = 'src/data/categories.json';
export const profileFile = 'src/data/profile.json';

export async function signIn(origin) {
  const url = new URL('/auth', origin);
  url.search = new URLSearchParams({ provider: 'github', site_id: location.hostname });
  const popup = window.open(url, 'tech-notes-github-login', 'popup,width=650,height=700');
  if (!popup) throw new Error('팝업을 허용한 후 다시 로그인하세요.');

  const token = await new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      if (popup.closed) finish(new Error('로그인 창이 닫혔습니다.'));
    }, 350);

    function finish(error, value) {
      clearInterval(timer);
      window.removeEventListener('message', receive);
      popup.close();
      if (error) reject(error);
      else resolve(value);
    }

    function receive(event) {
      if (event.origin !== url.origin || event.source !== popup || typeof event.data !== 'string') return;
      if (event.data === 'authorizing:github') {
        popup.postMessage(event.data, url.origin);
        return;
      }
      const result = /^authorization:github:(success|error):(.+)$/s.exec(event.data);
      if (!result) return;
      try {
        const data = JSON.parse(result[2]);
        if (result[1] !== 'success' || data.provider !== 'github' || !/^ghu_[a-zA-Z0-9_]+$/.test(data.token ?? '')) {
          throw new Error(data.message || 'GitHub 로그인 결과를 확인할 수 없습니다.');
        }
        finish(null, data.token);
      } catch (error) {
        finish(error);
      }
    }
    window.addEventListener('message', receive);
  });

  const user = await request('/user', {}, token);
  if (user.id !== 99554755 || user.login.toLowerCase() !== 'qqwn') throw new Error('qqwn 계정으로 로그인하세요.');
  setSession(token);
}

async function request(path, options = {}, token = session()) {
  if (!token) throw new Error('GitHub로 로그인하세요.');
  const response = await fetch(api + path, {
    ...options,
    headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  });
  if (response.status === 401) {
    signOut();
    throw new Error('로그인이 만료됐습니다. 저장 전에 다시 로그인하세요.');
  }
  if (!response.ok) throw new Error('GitHub 요청이 실패했습니다. (' + response.status + ')');
  return response.json();
}

export function readNote(source) {
  const note = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/.exec(source);
  if (!note) throw new Error('글의 Markdown 형식을 읽을 수 없습니다.');
  return { data: parse(note[1]), body: note[2].replace(/^\r?\n/, '') };
}

export function writeNote({ data, body }) {
  return '---\n' + stringify(data, { schema: 'yaml-1.1' }) + '---\n\n' + body.trimEnd() + '\n';
}

export function noteFile(id, kind = 'notes') {
  return contentDirectory + kind + '/' + id + '.md';
}

function encodeBytes(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

export async function openRepository() {
  const branch = await request('/repos/' + repo + '/branches/' + branchName, { cache: 'no-store' });
  const head = branch.commit.sha;
  const tree = await request('/repos/' + repo + '/git/trees/' + branch.commit.commit.tree.sha + '?recursive=1');
  if (tree.truncated) throw new Error('저장소 파일 목록을 모두 읽을 수 없습니다.');
  const notes = tree.tree.filter(({ path, type }) =>
    type === 'blob' && path.startsWith(notesDirectory) && /\/[^_][^/]*\.md$/i.test(path));
  const paths = new Set(tree.tree.map(({ path }) => path));
  const originalEntries = new Map(tree.tree.map(({ path, sha, type, mode }) => [path, [sha, type, mode].join(':')]));
  const files = new Map();

  function read(file) {
    if (!files.has(file)) {
      const path = file.split('/').map(encodeURIComponent).join('/');
      files.set(file, request('/repos/' + repo + '/contents/' + path + '?ref=' + head).then(({ content }) =>
        new TextDecoder().decode(Uint8Array.from(atob(content), (char) => char.charCodeAt(0)))));
    }
    return files.get(file);
  }

  async function commit(message, changes, removedPaths = [], { allowUnrelatedChanges = false } = {}) {
    const additions = await Promise.all(changes.map(async ({ path, text, file }) => ({
      path,
      contents: encodeBytes(file ? new Uint8Array(await file.arrayBuffer()) : new TextEncoder().encode(text)),
    })));
    const fileChanges = {};
    if (additions.length) fileChanges.additions = additions;
    if (removedPaths.length) fileChanges.deletions = removedPaths.map((path) => ({ path }));
    const touched = [...changes.map(({ path }) => path), ...removedPaths];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const ref = await request('/repos/' + repo + '/git/ref/heads/' + branchName, { cache: 'no-store' });
      if (ref.ref !== branchRef || !ref.node_id || ref.object?.type !== 'commit' || !ref.object.sha) {
        throw new Error('GitHub에서 저장할 브랜치를 확인할 수 없습니다.');
      }
      const latestHead = ref.object.sha;
      if (latestHead !== head) {
        if (!allowUnrelatedChanges) throw new Error(changedMessage);
        const tip = await request('/repos/' + repo + '/git/commits/' + latestHead);
        const latest = await request('/repos/' + repo + '/git/trees/' + tip.tree.sha + '?recursive=1');
        if (latest.truncated) throw new Error('변경된 저장소의 파일 목록을 모두 읽을 수 없습니다.');
        const entries = new Map(latest.tree.map(({ path, sha, type, mode }) => [path, [sha, type, mode].join(':')]));
        if (touched.some((path) => entries.get(path) !== originalEntries.get(path))) throw new Error(noteChangedMessage);
      }

      const result = await request('/graphql', {
        method: 'POST',
        body: JSON.stringify({
          query: 'mutation($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid url } } }',
          variables: { input: { branch: { id: ref.node_id },
            expectedHeadOid: latestHead, message: { headline: message }, fileChanges } },
        }),
      });
      const saved = result.data?.createCommitOnBranch?.commit;
      if (saved) return saved;
      const errors = result.errors ?? [];
      if (errors.some(({ type, message = '' }) => type === 'STALE_DATA' || /expected head|head.*mismatch|conflict/i.test(message))) {
        if (allowUnrelatedChanges) continue;
        throw new Error(changedMessage);
      }
      if (errors.some(({ type, message = '' }) => type === 'FORBIDDEN' ||
        /resource not accessible|permission|forbidden|not authorized/i.test(message))) {
        throw new Error('GitHub가 저장 권한을 거부했습니다. GitHub App의 저장소 쓰기 권한을 확인하세요.');
      }
      if (errors.some(({ extensions }) => extensions?.problems?.length)) {
        throw new Error('GitHub가 저장 요청 형식을 거절했습니다. 개발자 도구의 GraphQL 응답을 확인하세요.');
      }
      throw new Error('GitHub가 저장 요청을 처리하지 못했습니다. 개발자 도구의 GraphQL 응답을 확인하세요.');
    }
    throw new Error('저장소에 새 커밋이 계속 들어오고 있습니다. 잠시 뒤 다시 저장하세요.');
  }

  return { paths, notes, read, commit };
}
