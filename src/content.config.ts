import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import categories from './data/categories.json';

const categoryIds = new Set(categories.map(({ id }) => id));

const notes = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/notes' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    category: z.string().refine((id) => categoryIds.has(id), '등록된 카테고리를 지정하세요.'),
    published: z.iso.date(),
    updated: z.iso.date().optional(),
    thumbnail: z.string().optional(),
    illustration: z.enum(['table', 'network', 'terminal']).optional(),
    example: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

export const collections = { notes };
