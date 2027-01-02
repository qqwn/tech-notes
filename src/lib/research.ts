import { getCollection } from 'astro:content';
import { sitePath } from './blog';

export const researchPath = (id: string) => sitePath('research/' + id + '/');

export async function getResearch() {
  const entries = await getCollection('research', ({ data }) => !data.draft);
  return entries.sort((left, right) =>
    right.data.published.localeCompare(left.data.published) || left.id.localeCompare(right.id)
  );
}
