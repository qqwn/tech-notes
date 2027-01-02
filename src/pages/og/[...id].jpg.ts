import type { APIRoute, GetStaticPaths } from 'astro';
import sharp from 'sharp';
import { getNotes } from '../../lib/blog';
import { paperCoverImage, paperPageImage } from '../../lib/paper-cover-image.js';
import { defaultThumbnail } from '../../lib/post-list';
import { getResearch } from '../../lib/research';

// Link previews do not all accept WebP, so each thumbnail is rendered as a 1200×630 JPEG.
export const getStaticPaths = (async () => [
  ...(await getNotes()).map(({ id, data }) => ({
    params: { id: 'notes/' + id }, props: { thumbnail: data.thumbnail || defaultThumbnail, paper: undefined },
  })),
  ...(await getResearch()).map(({ id, data }) => ({
    params: { id: 'research/' + id }, props: { thumbnail: data.thumbnail, paper: data.paper },
  })),
]) satisfies GetStaticPaths;

const publicFile = (path: string) => 'public/' + path.replace(/^\/+/, '');

function thumbnailImage(thumbnail: string) {
  const path = thumbnail.startsWith('https://') ? defaultThumbnail : thumbnail;
  const fit = path.replace(/^\/+/, '').startsWith('images/thumbnails/') ? 'contain' : 'cover';
  return sharp(publicFile(path)).rotate().resize(1200, 630, { fit, background: '#faf0dc' });
}

export const GET: APIRoute = async ({ props: { thumbnail, paper } }) => {
  const source = thumbnail ? thumbnailImage(thumbnail)
    : paper.image ? await paperPageImage(publicFile(paper.image)) : await paperCoverImage(paper);
  const image = await source.flatten({ background: '#faf0dc' }).jpeg({ quality: 85 }).toBuffer();
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/jpeg' } });
};
