import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { categories } from './data/categories.json';

const categoryIds = new Set(categories.map(({ id }) => id));
const noteDate = z.preprocess(
  (date) => date instanceof Date && Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : date,
  z.iso.date(),
);

const notes = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/notes' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    category: z.string().refine((id) => categoryIds.has(id), '등록된 카테고리를 지정하세요.'),
    published: noteDate,
    updated: z.union([noteDate, z.literal('').transform(() => undefined)]).optional(),
    thumbnail: z.string().optional(),
    illustration: z.enum(['table', 'network', 'terminal']).optional(),
    example: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

export const collections = { notes };
