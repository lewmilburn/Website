export interface Photo {
  id: string;
  thumb: string;
  src: string;
  alt: string;
  video?: boolean;
}

export interface Album {
  id: string;
  title: string;
  date?: string;
  location?: string;
  description?: string;
  cover: string;
  photos: Photo[];
}

/** `alts` maps a photo's file name (without extension) to its alt text. */
type Manifest = Partial<Pick<Album, 'title' | 'date' | 'location' | 'description'>> & { alts?: Record<string, string> };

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
