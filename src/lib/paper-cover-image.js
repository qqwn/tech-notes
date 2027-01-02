import sharp from 'sharp';

const fonts = {
  'Pretendard Bold': 'src/assets/fonts/Pretendard-Bold.otf',
  Pretendard: 'src/assets/fonts/Pretendard-Regular.otf',
};
const sheet = { left: 204, top: 69, width: 792 };
const inset = 54;

const escape = (value) => value.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]);

async function textLayer(value, { font, size, color, height }) {
  if (!value) return { height: 0 };
  const { data, info } = await sharp({
    text: {
      text: `<span foreground="${color}">${escape(value)}</span>`, font: font + ' ' + size, fontfile: fonts[font],
      width: sheet.width - inset * 2, height, dpi: 72, rgba: true, wrap: 'word', spacing: Math.round(size * .12),
    },
  }).png().toBuffer({ resolveWithObject: true });
  return { input: data, height: info.height };
}

function background(linesTop) {
  const columnWidth = (sheet.width - inset * 2 - 46) / 2;
  const lines = [];
  for (let top = linesTop; top < 630; top += 31) {
    for (const left of [sheet.left + inset, sheet.left + inset + columnWidth + 46]) {
      lines.push(`<rect x="${left}" y="${top}" width="${columnWidth}" height="14" rx="7"/>`);
    }
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#faf0dc"/>
    <rect x="${sheet.left}" y="${sheet.top}" width="${sheet.width}" height="600" rx="16" fill="#fff" stroke="#e9dfc8" stroke-width="2"/><g fill="#e3e7ee">${lines.join('')}</g></svg>`);
}

// The same paper cover as on the site, for link previews.
export async function paperCoverImage({ title, venue = '', authors = '' }) {
  const layers = [
    [await textLayer(venue, { font: 'Pretendard Bold', size: 30, color: '#2458ad' }), 30],
    [await textLayer(title, { font: 'Pretendard Bold', size: title.length > 90 ? 44 : 54, color: '#17191d' }), 36],
    [await textLayer(authors, { font: 'Pretendard', size: 29, color: '#565e6b' }), 52],
  ];
  const composite = [];
  let top = sheet.top + 62;
  for (const [{ input, height }, gap] of layers) {
    if (!input) continue;
    composite.push({ input, left: sheet.left + inset, top });
    top += height + gap;
  }
  return sharp(background(top + (authors ? 0 : 16))).composite(composite);
}

// The first page on the same paper, cropped to its top.
export async function paperPageImage(path) {
  const page = await sharp(path).resize({ width: sheet.width - 4 }).extract({ left: 0, top: 0, width: sheet.width - 4, height: 559 }).toBuffer();
  return sharp(background(630)).composite([{ input: page, left: sheet.left + 2, top: sheet.top + 2 }]);
}
