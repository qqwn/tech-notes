import { getNotes } from '../lib/blog';

export async function GET() {
  const notes = (await getNotes()).map(({ id, data: { title, summary, category, published, thumbnail, illustration, example } }) =>
    ({ id, title, summary, category, published, thumbnail, illustration, example }));
  return Response.json(notes);
}
