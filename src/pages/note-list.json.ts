import { getNotes } from '../lib/blog';

export async function GET() {
  const notes = (await getNotes()).map(({ id, data: { title, summary, category, published, thumbnail } }) =>
    ({ id, title, summary, category, published, thumbnail }));
  return Response.json(notes);
}
