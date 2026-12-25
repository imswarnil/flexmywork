// The blog: one Markdown file per post in src/content/blog/. The file name is the address.
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string().min(60).max(165),
    date: z.coerce.date(),
    tag: z.string().default('Notes'),
    draft: z.boolean().default(false),
  }),
});

export const collections = { blog };
