export function instagramUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && ['instagram.com', 'www.instagram.com'].includes(url.hostname)
      && !url.username && !url.password && !url.port && url.pathname !== '/') return url.href;
  } catch {
    return '';
  }
  return '';
}

export function solvedAcProfileUrl(handle) {
  if (typeof handle !== 'string' || !/^[a-z0-9_-]{1,64}$/i.test(handle)) return '';
  return 'https://solved.ac/profile/' + encodeURIComponent(handle);
}
