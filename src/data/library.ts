export interface Photo {
  id: string;
  thumb: string;
  src: string;
  alt: string;
  /** Optional display title, e.g. "Forest Animals". Set via featured.json. */
  title?: string;
  video?: boolean;
}

export interface Album {
  id: string;
  title: string;
  date?: string;
  location?: string;
  description?: string;
  /** Small, subtle note shown under the description. Set via the album's manifest.json. */
  disclaimer?: string;
  cover: string;
  photos: Photo[];
}

/** `alts` maps a photo's file name (without extension) to its alt text. */
type Manifest = Partial<Pick<Album, 'title' | 'date' | 'location' | 'description' | 'disclaimer'>> & { alts?: Record<string, string> };

const files = import.meta.glob<string>(['/src/photos/*/*', '!/src/photos/*/manifest.json'], {
  eager: true,
  query: '?url',
  import: 'default',
});
const manifests = import.meta.glob<Manifest>('/src/photos/*/manifest.json', { eager: true, import: 'default' });

const VIDEO = /\.(mp4|m4v|mov|webm|ogv|mkv|avi|mpe?g|3gp)$/i;
const titleCase =(s: string) => s.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const grouped: Record<string, { full: Record<string, string>; thumb: Record<string, string> }> = {};
for (const [path, url] of Object.entries(files)) {
  const [, , , albumId, file] = path.split('/');
  const name = file.replace(/\.\w+$/, '');
  const group = (grouped[albumId] ??= { full: {}, thumb: {} });
  if (name.endsWith('-thumb')) group.thumb[name.slice(0, -6)] = url;
  else group.full[name] = url;
}

export const albums: Album[] = Object.entries(grouped)
  .map(([id, { full, thumb }]) => {
    const { alts = {}, ...manifest } = manifests[`/src/photos/${id}/manifest.json`] ?? {};
    const title = manifest.title ?? titleCase(id);
    const where = manifest.location ? `, ${manifest.location}` : '';
    const photos = Object.keys(full)
      .sort()
      .map((name, i): Photo => {
        const video = VIDEO.test(full[name]);
        return {
          id: `${id}-${name}`,
          thumb: thumb[name] ?? (video ? '' : full[name]),
          src: full[name],
          // Add per-photo descriptions to the album's manifest.json under "alts" for better image SEO.
          alt: alts[name] ?? `${title}${where}: photo ${i + 1}`,
          video,
        };
      });
    return {
      id,
      title,
      ...manifest,
      cover: photos.find((p) => p.thumb)?.thumb ?? '',
      photos,
    };
  })
  .sort((a, b) => (b.date ?? b.id).localeCompare(a.date ?? a.id));

/**
 * Photos shown in the gallery's top carousel. src/photos/featured.json entries are either "album-id/file.webp" or
 * { "photo": "album-id/file.webp", "title": "Forest Animals" }.
 */
type FeaturedEntry = string | { photo: string; title?: string };
const featuredList = Object.values(
  import.meta.glob<FeaturedEntry[]>('/src/photos/featured.json', { eager: true, import: 'default' }),
)[0] ?? [];

export const featured: { photo: Photo; album: Album }[] = featuredList.flatMap((item) => {
  const entry = typeof item === 'string' ? item : item.photo;
  const title = typeof item === 'string' ? undefined : item.title;
  const [albumId, file = ''] = entry.split('/');
  const album = albums.find((a) => a.id === albumId);
  const photo = album?.photos.find((p) => p.id === `${albumId}-${file.replace(/\.\w+$/, '')}`);
  if (!album || !photo || photo.video) {
    if (import.meta.env.DEV) console.warn(`featured.json: no photo found for "${entry}"`);
    return [];
  }
  return [{ photo: title ? { ...photo, title } : photo, album }];
});

/** Virtual "Featured" album built from featured.json. Shown first in the gallery grid, never in `albums`. */
export const featuredAlbum: Album | undefined = featured.length
  ? {
      id: 'featured',
      title: 'Featured',
      description: 'A selection of my favourite photos.',
      cover: featured[0].photo.thumb,
      photos: featured.map((f) => f.photo),
    }
  : undefined;

/** Every album that has its own gallery page, Featured first. */
export const galleryAlbums: Album[] = featuredAlbum ? [featuredAlbum, ...albums] : albums;
