import { solvedAcProfileUrl } from './profile-social.js';

const groups = ['브론즈', '실버', '골드', '플래티넘', '다이아몬드', '루비'];
const divisions = ['V', 'IV', 'III', 'II', 'I'];

export async function getSolvedAcTier(handle) {
  const clientId = process.env.SOLVED_AC_CLIENT_ID;
  const clientSecret = process.env.SOLVED_AC_CLIENT_SECRET;
  if (!solvedAcProfileUrl(handle) || !clientId || !clientSecret) return '';

  try {
    const response = await fetch('https://solved.ac/api/v4/users/' + encodeURIComponent(handle), {
      headers: { 'x-client-id': clientId, 'x-client-secret': clientSecret, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      console.warn(`solved.ac tier lookup failed (HTTP ${response.status})`);
      return '';
    }
    const { tier } = await response.json();
    if (tier === null) return '';
    if (tier === 0) return '언레이티드';
    if (tier === 31) return '마스터';
    if (Number.isInteger(tier) && tier >= 1 && tier <= 30) {
      return groups[Math.floor((tier - 1) / 5)] + ' ' + divisions[(tier - 1) % 5];
    }
  } catch {
    console.warn('solved.ac tier lookup failed');
  }
  return '';
}
