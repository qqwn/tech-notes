const sessionKey = 'tech-notes.admin';

export function session() {
  try { return sessionStorage.getItem(sessionKey) || ''; } catch { return ''; }
}

export function setSession(token) {
  sessionStorage.setItem(sessionKey, token);
}

export function signOut() {
  sessionStorage.removeItem(sessionKey);
}
