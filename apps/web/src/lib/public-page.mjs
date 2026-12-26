// A person's page, flexmywork.com/<handle>, is one page of plain files that live in the app (apps/app/public/p, with a style
// sheet for each theme in p/themes that a page asks for only when it wears that theme), where the
// Website tab shows the same ones. This copies them, and the fonts they name, into the built site. preview.html is the app's
// own and stays there. infra/cf-rewrite.js says which addresses get /p/index.html.
import { cp, mkdir, readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const FROM = new URL('../../../app/public/', import.meta.url);

export const publicPage = () => ({
  name: 'public-page',
  hooks: {
    'astro:build:done': async ({ dir, logger }) => {
      const files = [
        ...(await readdir(new URL('p/', FROM))).filter((f) => /\.(html|css|js)$/.test(f) && f !== 'preview.html'),
        ...(await readdir(new URL('p/themes/', FROM))).filter((f) => f.endsWith('.css')).map((f) => `themes/${f}`),
      ];
      await mkdir(new URL('p/themes/', dir), { recursive: true });
      await mkdir(new URL('fonts/licences/', dir), { recursive: true });
      for (const f of files) await cp(new URL(`p/${f}`, FROM), new URL(`p/${f}`, dir));
      const css = (await Promise.all(files.filter((f) => f.endsWith('.css')).map((f) => readFile(new URL(`p/${f}`, FROM), 'utf8')))).join('\n');
      const fonts = [...new Set([...css.matchAll(/\.\.\/fonts\/([\w-]+\.woff2)/g)].map((m) => m[1]))];
      for (const f of fonts) await cp(new URL(`fonts/${f}`, FROM), new URL(`fonts/${f}`, dir));
      await cp(new URL('fonts/licences/', FROM), new URL('fonts/licences/', dir), { recursive: true });
      logger.info(`${files.length} files and ${fonts.length} fonts of the public page, from ${fileURLToPath(FROM).split('/').slice(-4, -1).join('/')}`);
    },
  },
});
