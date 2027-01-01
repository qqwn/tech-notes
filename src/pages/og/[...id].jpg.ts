import type { APIRoute, GetStaticPaths } from 'astro';
import sharp from 'sharp';
import { getNotes } from '../../lib/blog';
import { defaultThumbnail } from '../../lib/post-list';

// Link previews do not all accept WebP, so each thumbnail is rendered as a 1200×630 JPEG.
export const getStaticPaths = (async () => [
  { params: { id: 'site' }, props: { thumbnail: defaultThumbnail } },
  ...(await getNotes()).map(({ id, data }) => ({
    params: { id: 'notes/' + id }, props: { thumbnail: data.thumbnail || defaultThumbnail },
  })),
]) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const path = props.thumbnail.startsWith('https://') ? defaultThumbnail : props.thumbnail.replace(/^\/+/, '');
  const fit = path.startsWith('images/thumbnails/') ? 'contain' : 'cover';
  const image = await sharp('public/' + path)
    .rotate()
    .resize(1200, 630, { fit, background: '#faf0dc' })
    .flatten({ background: '#faf0dc' })
    .jpeg({ quality: 85 })
    .toBuffer();
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/jpeg' } });
};
