import { getCollection } from 'astro:content';
import { categories } from '../data/categories.json';

export const PAGE_SIZE = 8;

export function sitePath(path = '') {
  return import.meta.env.BASE_URL.replace(/\/$/, '') + '/' + path;
}

export const categoryPath = (id: string) => sitePath('categories/' + id + '/');
export const notePath = (id: string) => sitePath('notes/' + id + '/');

export function thumbnailPath(path: string) {
  if (path.startsWith('https://') || path.startsWith(sitePath())) return path;
  return sitePath(path.replace(/^\/+/, ''));
}

export function getCategory(id: string) {
  const category = categories.find((entry) => entry.id === id);
  if (!category) throw new Error('Unknown category: ' + id);
  return category;
}

export async function getNotes() {
  const notes = await getCollection('notes', ({ data }) => !data.draft);
  return notes.sort((left, right) =>
    right.data.published.localeCompare(left.data.published) || left.id.localeCompare(right.id)
  );
}

export const formatDate = (date: string) => date.replaceAll('-', '. ');
