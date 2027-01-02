import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// Only these licenses allow a cropped first page to be republished with attribution.
const openLicenses = [
  [/creativecommons\.org\/licenses\/by\/(\d\.\d)/, 'CC BY', 'by'],
  [/creativecommons\.org\/licenses\/by-sa\/(\d\.\d)/, 'CC BY-SA', 'by-sa'],
  [/creativecommons\.org\/publicdomain\/zero\/(\d\.\d)/, 'CC0'],
];

export function arxivId(url) {
  const match = /^https?:\/\/(?:www\.|export\.)?arxiv\.org\/(?:abs|pdf|html)\/(\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?(?:\.pdf)?\/?(?:[?#].*)?$/.exec(url.trim());
  return match?.[1] ?? '';
}

function authorText(creators) {
  const names = creators.map(({ name, givenName, familyName }) =>
    givenName && familyName ? givenName + ' ' + familyName : name);
  return names.length > 3 ? names[0] + ' 외 ' + (names.length - 1) + '명' : names.join(', ');
}

function openLicense(rights = []) {
  for (const { rightsUri = '' } of rights) {
    for (const [pattern, name, path] of openLicenses) {
      const version = pattern.exec(rightsUri)?.[1];
      if (!version) continue;
      return {
        license: name + ' ' + version,
        licenseUrl: 'https://creativecommons.org/' + (path ? 'licenses/' + path : 'publicdomain/zero') + '/' + version + '/',
      };
    }
  }
  return {};
}

// arXiv registers every paper with DataCite, whose API can be read from a browser.
export async function lookUpPaper(id) {
  const response = await fetch('https://api.datacite.org/dois/10.48550/arXiv.' + id, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error('논문 정보를 찾지 못했습니다. 제목과 저자를 직접 입력하세요.');
  const { titles, creators, rightsList } = (await response.json()).data.attributes;
  return {
    url: 'https://arxiv.org/abs/' + id,
    title: titles[0].title.replace(/\s+/g, ' ').trim(),
    authors: authorText(creators),
    ...openLicense(rightsList),
  };
}

function contentTop(context, left, width, height) {
  const { data } = context.getImageData(left, 0, width, height);
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 2) {
      if (data[(row * width + column) * 4] < 140) return row;
    }
  }
  return 0;
}

// Draws the top of the first page without its outer margins, so the title stays legible on a card.
export async function firstPageImage(id) {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
  GlobalWorkerOptions.workerSrc = workerUrl;
  const loading = getDocument({ url: 'https://arxiv.org/pdf/' + id });
  try {
    const page = await (await loading.promise).getPage(1);
    const viewport = page.getViewport({ scale: 1400 / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    await page.render({ canvas, canvasContext: context, viewport }).promise;

    const left = Math.round(canvas.width * .095);
    const width = canvas.width - left * 2;
    const top = Math.max(0, contentTop(context, left, width, Math.round(canvas.height / 2)) - Math.round(width * .07));
    const result = document.createElement('canvas');
    result.width = width;
    result.height = Math.min(Math.round(width * .78), canvas.height - top);
    result.getContext('2d').drawImage(canvas, left, top, width, result.height, 0, 0, width, result.height);
    const blob = await new Promise((resolve) => result.toBlob(resolve, 'image/webp', .86));
    if (!blob) throw new Error('논문 첫 장을 이미지로 만들지 못했습니다.');
    const extension = blob.type === 'image/webp' ? 'webp' : 'png';
    const path = 'images/papers/' + id.replace('/', '-') + '-' + crypto.randomUUID().slice(0, 8) + '.' + extension;
    return { path, file: new File([blob], path.split('/').at(-1), { type: blob.type }) };
  } finally {
    await loading.destroy();
  }
}
