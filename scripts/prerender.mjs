// Runs after `vite build`. For every route in src/seo.ts it writes dist/<route>/index.html with the real page
// HTML, per-route head tags and JSON-LD, then generates sitemap.xml, 404.html and the 1200x630 og images.
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { createServer } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');

const manifest = JSON.parse(await readFile(path.join(dist, '.vite', 'manifest.json'), 'utf8'));
const assetUrls = Object.fromEntries(
  Object.entries(manifest)
    .filter(([, v]) => v.file && !v.isEntry)
    .map(([key, v]) => [key, `/${v.file}`]),
);

const unmapped = new Set();
/** Source URLs from the SSR module graph (/src/photos/..) -> hashed build URLs (/assets/..). */
const hash = (text) =>
  text.replace(/\/src\/(?:photos|assets)\/[^"'\s)<>?,\\]+/g, (match) => {
    const mapped = assetUrls[decodeURIComponent(match.slice(1))];
    if (!mapped) unmapped.add(match);
    return mapped ?? match;
  });

const server = await createServer({ root, appType: 'custom', logLevel: 'warn', server: { middlewareMode: true } });
try {
  const seoModule = await server.ssrLoadModule('/src/seo.ts');
  const { renderRoute } = await server.ssrLoadModule('/src/prerender.tsx');
  const { getSeo, headHtml, routes, notFound, firstImage, ogImagePath, SITE } = seoModule;
  const { galleryAlbums: albums } = await server.ssrLoadModule('/src/data/library.ts');

  const template = await readFile(path.join(dist, 'index.html'), 'utf8');
  const stripped = template
    .replace(/<title data-seo[^>]*>[\s\S]*?<\/title>\s*/, '')
    .replace(/<meta data-seo[^>]*>\s*/g, '');
  if (stripped === template) throw new Error('index.html: no data-seo defaults found to replace');

  const page = (seo, body) =>
    hash(
      stripped
        .replace('</head>', `    ${headHtml(seo)}\n  </head>`)
        .replace('<div id="root"></div>', `<div id="root">${body}</div>`),
    );

  const write = async (file, content) => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
  };

  // 1. Pages
  const list = routes();
  for (const route of list) {
    const html = page(getSeo(route), await renderRoute(route));
    await write(route === '/' ? path.join(dist, 'index.html') : path.join(dist, route, 'index.html'), html);
  }

  // 2. 404 (the app boots on it and shows its own not-found view)
  await write(path.join(dist, '404.html'), page(notFound, ''));

  // 3. Social images (1200x630)
  const ogDir = path.join(dist, 'og');
  await mkdir(ogDir, { recursive: true });
  const og = (input, out, position) =>
    sharp(input).rotate().resize(1200, 630, { fit: 'cover', position }).jpeg({ quality: 82, mozjpeg: true }).toFile(out);
  await og(path.join(root, 'src/assets/lewis-grad.webp'), path.join(ogDir, 'default.jpg'), 'top');
  for (const album of albums) {
    const cover = firstImage(album);
    if (cover) await og(path.join(root, cover.src.replace(/^\//, '')), path.join(root, 'dist', ogImagePath(album.id)), 'attention');
  }

  // 4. Sitemap (same route list as above, with lastmod and image entries)
  const sources = {
    '/': 'src/pages/Home.tsx',
    '/cv': 'src/pages/Cv.tsx',
    '/research': 'src/pages/Research.tsx',
    '/development': 'src/pages/Development.tsx',
    '/gallery': 'src/pages/Gallery.tsx',
  };
  const gitDate = (file) => {
    try {
      return execFileSync('git', ['log', '-1', '--format=%cs', '--', file], { cwd: root, encoding: 'utf8' }).trim() || undefined;
    } catch {
      return undefined;
    }
  };
  const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const entries = list.map((route) => {
    const album = albums.find((a) => `/gallery/${a.id}` === route);
    const lastmod = album ? album.date : gitDate(sources[route]);
    const images = album
      ? album.photos
          .filter((p) => !p.video)
          .map((p) => `    <image:image><image:loc>${xml(SITE + hash(p.src))}</image:loc></image:image>`)
      : [];
    return [
      '  <url>',
      `    <loc>${xml(route === '/' ? `${SITE}/` : SITE + route)}</loc>`,
      lastmod ? `    <lastmod>${lastmod}</lastmod>` : '',
      ...images,
      '  </url>',
    ]
      .filter(Boolean)
      .join('\n');
  });
  await write(
    path.join(dist, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries.join('\n')}\n</urlset>\n`,
  );

  console.log(`prerender: ${list.length} routes, 404.html, ${albums.length + 1} og images, sitemap.xml`);
} finally {
  await server.close();
  await rm(path.join(dist, '.vite'), { recursive: true, force: true });
}

if (unmapped.size) {
  console.warn(`prerender: ${unmapped.size} asset URL(s) not found in the build manifest:\n  ${[...unmapped].join('\n  ')}`);
  process.exitCode = 1;
}
