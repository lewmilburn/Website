// Single source of truth for per-route SEO. Used by the build (scripts/prerender.mjs: head tags, sitemap,
// og images) and by the client (components/Seo.tsx: keeps tags correct while navigating).
import { albums, galleryAlbums, type Album } from './data/library';
import { socials } from './components/Socials';

export const SITE = 'https://lewismilburn.com';
const NAME = 'Lewis Milburn';
const PERSON_ID = `${SITE}/#person`;
const LICENSE = 'https://creativecommons.org/licenses/by-sa/4.0/';

export interface Seo {
  path: string;
  title: string;
  description: string;
  canonical?: string;
  image?: string;
  imageAlt?: string;
  type: 'website' | 'profile' | 'article';
  noindex?: boolean;
  preload?: string;
  jsonLd: object[];
}

const abs = (url: string) => (/^https?:\/\//.test(url) ? url : `${SITE}${url}`);
const url = (path: string) => (path === '/' ? `${SITE}/` : `${SITE}${path}`);

export function normalizePath(path: string) {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, '');
  return clean === '' ? '/' : clean;
}

export const firstImage = (album: Album) => album.photos.find((p) => !p.video);
export const ogImagePath = (id: string) => `/og/${id}.jpg`;

const person = {
  '@type': 'Person',
  '@id': PERSON_ID,
  name: NAME,
  url: `${SITE}/`,
  jobTitle: 'Penetration Tester',
  worksFor: { '@type': 'Organization', name: 'KPMG' },
  alumniOf: { '@type': 'CollegeOrUniversity', name: 'University of Plymouth' },
  sameAs: socials.map((s) => s.href),
};

const breadcrumbs = (...items: [string, string][]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [['Home', '/'], ...items].map(([name, path], i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name,
    item: url(path),
  })),
});

const page = (type: string, path: string, name: string, description: string) => ({
  '@type': type,
  '@id': `${url(path)}#page`,
  url: url(path),
  name,
  description,
  isPartOf: { '@id': `${SITE}/#website` },
  author: { '@id': PERSON_ID },
});

export function routes(): string[] {
  return ['/', '/cv', '/research', '/development', '/gallery', ...galleryAlbums.map((a) => `/gallery/${a.id}`)];
}

export const notFound: Seo = {
  path: '/404',
  title: `Page not found | ${NAME}`,
  description: 'This page could not be found.',
  type: 'website',
  noindex: true,
  jsonLd: [],
};

function albumDescription(album: Album) {
  if (album.description) return album.description;
  const where = [album.location, album.date].filter(Boolean).join(', ');
  const count = album.photos.length;
  return `${album.title}${where ? `: ${where}` : ''}. ${count} photo${count === 1 ? '' : 's'} by ${NAME}.`;
}

function albumSeo(album: Album): Seo {
  const path = `/gallery/${album.id}`;
  const description = albumDescription(album);
  const images = album.photos.filter((p) => !p.video);
  const cover = firstImage(album);
  return {
    path,
    title: `${album.title} | Gallery | ${NAME}`,
    description,
    image: cover ? abs(ogImagePath(album.id)) : undefined,
    imageAlt: cover?.alt,
    type: 'article',
    jsonLd: [
      {
        ...page('ImageGallery', path, album.title, description),
        license: LICENSE,
        ...(album.date && { dateCreated: album.date }),
        ...(album.location && { contentLocation: { '@type': 'Place', name: album.location } }),
        image: images.map((p) => ({
          '@type': 'ImageObject',
          contentUrl: abs(p.src),
          thumbnailUrl: abs(p.thumb),
          name: p.alt,
          creator: { '@id': PERSON_ID },
          creditText: NAME,
          copyrightNotice: `${NAME}, CC BY-SA 4.0`,
          license: LICENSE,
          acquireLicensePage: url(path),
        })),
      },
      breadcrumbs(['Gallery', '/gallery'], [album.title, path]),
    ],
  };
}

export function getSeo(rawPath: string): Seo {
  const path = normalizePath(rawPath);
  const withCanonical = (s: Omit<Seo, 'path' | 'canonical'>): Seo => ({ ...s, path, canonical: url(path) });

  switch (path) {
    case '/': {
      const description =
        'Lewis Milburn: penetration tester at KPMG, MSc Cyber Security graduate. CV, research and photography.';
      return withCanonical({
        title: `${NAME} | Penetration Tester at KPMG`,
        description,
        type: 'profile',
        image: abs('/og/default.jpg'),
        imageAlt: `${NAME}, penetration tester`,
        preload: '/src/assets/lewis-grad.webp',
        jsonLd: [
          { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: NAME, publisher: { '@id': PERSON_ID } },
          person,
        ],
      });
    }
    case '/cv': {
      const description =
        'CV of Lewis Milburn: Penetration Tester at KPMG with CSTM certification, an MSc in Cyber Security and a BSc (Hons) in Computer Science from the University of Plymouth.';
      return withCanonical({
        title: `CV | ${NAME}`,
        description,
        type: 'profile',
        image: abs('/og/default.jpg'),
        jsonLd: [{ ...page('ProfilePage', path, `${NAME} - CV`, description), mainEntity: person }, breadcrumbs(['CV', path])],
      });
    }
    case '/research': {
      const description =
        'Research by Lewis Milburn on using large language models to support cyber security education, including a HAISA 2026 paper and MSc work at the University of Plymouth.';
      return withCanonical({
        title: `Research | ${NAME}`,
        description,
        type: 'website',
        image: abs('/og/default.jpg'),
        jsonLd: [
          {
            ...page('CollectionPage', path, 'Research', description),
            hasPart: [
              {
                '@type': 'ScholarlyArticle',
                headline:
                  'Can Large Language Models Support Cyber Security Education in UK Secondary Schools? An Experimental Study',
                author: { '@id': PERSON_ID },
                url: 'https://www.semanticscholar.org/paper/Can-Large-Language-Models-Support-Cyber-Security-in/ff655110d429c83857346c5e0844de13b0d00abf',
                isPartOf: {
                  '@type': 'Event',
                  name: '20th IFIP International Symposium on Human Aspects of Information Security & Assurance (HAISA 2026)',
                },
              },
            ],
          },
          breadcrumbs(['Research', path]),
        ],
      });
    }
    case '/development': {
      const description =
        'Open-source security and development tools by Lewis Milburn, including ZoneKit, AppScanner and the Saturn code editor.';
      const repo = (name: string, codeRepository: string, about: string) => ({
        '@type': 'SoftwareSourceCode',
        name,
        description: about,
        codeRepository,
        author: { '@id': PERSON_ID },
      });
      return withCanonical({
        title: `Development | ${NAME}`,
        description,
        type: 'website',
        image: abs('/og/default.jpg'),
        jsonLd: [
          {
            ...page('CollectionPage', path, 'Development', description),
            hasPart: [
              repo('ZoneKit', 'https://github.com/lewmilburn/zonekit', 'Manage your zones like a pro.'),
              repo('AppScanner', 'https://github.com/lewmilburn/appscanner', 'Android application offensive security research tool.'),
              repo('Saturn', 'https://github.com/Saturn-Editor/Saturn', 'A lightweight, customisable, and extensible code editor.'),
            ],
          },
          breadcrumbs(['Development', path]),
        ],
      });
    }
    case '/gallery': {
      const description = `Photography by ${NAME}: ${albums.length} albums including ${albums
        .slice(0, 3)
        .map((a) => a.title)
        .join(', ')}.`;
      return withCanonical({
        title: `Gallery | ${NAME}`,
        description,
        type: 'website',
        image: abs('/og/default.jpg'),
        jsonLd: [
          {
            ...page('CollectionPage', path, 'Gallery', description),
            hasPart: albums.map((a) => ({ '@type': 'ImageGallery', name: a.title, url: url(`/gallery/${a.id}`) })),
          },
          breadcrumbs(['Gallery', path]),
        ],
      });
    }
  }

  const album = path.startsWith('/gallery/') ? galleryAlbums.find((a) => `/gallery/${a.id}` === path) : undefined;
  if (album) {
    const seo = albumSeo(album);
    return { ...seo, canonical: url(path) };
  }
  return notFound;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const meta = (attr: 'name' | 'property', key: string, value: string) =>
  `<meta data-seo ${attr}="${key}" content="${esc(value)}" />`;

/** Head markup for a route. Every element carries data-seo so the client can swap it wholesale. */
export function headHtml(seo: Seo): string {
  const tags = [`<title data-seo>${escText(seo.title)}</title>`, meta('name', 'description', seo.description)];

  tags.push(
    meta(
      'name',
      'robots',
      seo.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    ),
  );
  if (seo.canonical) tags.push(`<link data-seo rel="canonical" href="${esc(seo.canonical)}" />`);

  if (!seo.noindex) {
    tags.push(
      meta('property', 'og:site_name', NAME),
      meta('property', 'og:locale', 'en_GB'),
      meta('property', 'og:type', seo.type),
      meta('property', 'og:title', seo.title),
      meta('property', 'og:description', seo.description),
      meta('property', 'og:url', seo.canonical ?? url(seo.path)),
      meta('name', 'twitter:card', seo.image ? 'summary_large_image' : 'summary'),
      meta('name', 'twitter:title', seo.title),
      meta('name', 'twitter:description', seo.description),
    );
    if (seo.image) {
      tags.push(
        meta('property', 'og:image', seo.image),
        meta('property', 'og:image:width', '1200'),
        meta('property', 'og:image:height', '630'),
        meta('name', 'twitter:image', seo.image),
      );
      if (seo.imageAlt) tags.push(meta('property', 'og:image:alt', seo.imageAlt), meta('name', 'twitter:image:alt', seo.imageAlt));
    }
  }

  if (seo.preload) tags.push(`<link data-seo rel="preload" as="image" href="${esc(seo.preload)}" fetchpriority="high" />`);

  if (seo.jsonLd.length) {
    const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': seo.jsonLd }).replace(/</g, '\\u003c');
    tags.push(`<script data-seo type="application/ld+json">${json}</script>`);
  }
  return tags.join('\n    ');
}
