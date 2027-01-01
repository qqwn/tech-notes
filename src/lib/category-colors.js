export const categoryColors = {
  blue: { name: '연파랑', tint: '#EAF1FF', ink: '#2458AD' },
  mint: { name: '민트', tint: '#E8F4F0', ink: '#256851' },
  lavender: { name: '라벤더', tint: '#EFEBFA', ink: '#634592' },
  apricot: { name: '살구', tint: '#FFF0DC', ink: '#8A4B20' },
  rose: { name: '로즈', tint: '#FBE9EF', ink: '#963750' },
};

export function categoryColorKey(category) {
  if (category && Object.hasOwn(categoryColors, category.color)) return category.color;
  if (category?.id === 'ml') return 'mint';
  if (category?.id === 'dev') return 'lavender';
  return 'blue';
}

export function nextCategoryColor(categories) {
  const keys = Object.keys(categoryColors);
  const counts = Object.fromEntries(keys.map((key) => [key, 0]));
  for (const category of categories) counts[categoryColorKey(category)]++;
  return keys.reduce((leastUsed, key) => counts[key] < counts[leastUsed] ? key : leastUsed);
}

export function setCardCategory(card, category) {
  const color = categoryColors[categoryColorKey(category)];
  card.style.setProperty('--post-tint', color.tint);
  card.style.setProperty('--post-accent', color.ink);
  card.querySelector('.post-category').textContent = category?.name ?? '미분류';
}
