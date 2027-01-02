import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import categories from './data/categories.json';

const categoryIds = new Set(categories.map(({ id }) => id));
const noteDate = z.preprocess(
  (value) => value instanceof Date && Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : value,
  z.iso.date(),
);

const notes = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/notes' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    category: z.string().refine((id) => categoryIds.has(id), '등록된 공부 분야를 지정하세요.'),
    published: noteDate,
    updated: noteDate.optional(),
    thumbnail: z.string().optional(),
    illustration: z.enum(['table', 'network', 'terminal']).optional(),
    example: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

const webUrl = z.url({ protocol: /^https$/ });
const research = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/research' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    paper: z.object({
      title: z.string(),
      authors: z.string().optional(),
      venue: z.string().optional(),
      url: webUrl.optional(),
      image: z.string().optional(),
      license: z.string().optional(),
      licenseUrl: webUrl.optional(),
    }).refine(({ image, license, licenseUrl }) => !image || (license && licenseUrl), '첫 장 이미지에는 라이선스가 필요합니다.'),
    published: noteDate,
    updated: noteDate.optional(),
    thumbnail: z.string().optional(),
    example: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

export const collections = { notes, research };
