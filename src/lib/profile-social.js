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
