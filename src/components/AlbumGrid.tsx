import type { ComponentChildren } from 'preact';
import type { Album } from '../data/library';
import { AlbumMeta } from './AlbumMeta';

export function AlbumCard({
  href,
  image,
  alt,
  title,
  children,
}: {
  href: string;
  image: string;
  alt: string;
  title: string;
  children?: ComponentChildren;
}) {
  return (
    <a href={href} className="group relative block aspect-4/3 overflow-hidden bg-neutral-900 no-underline">
      <img
        src={image}
        alt={alt}
        loading="lazy"
        decoding="async"
        width={600}
        height={450}
        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
      />
      <div className="absolute inset-0 bg-linear-to-t from-black/80 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4 text-white">
        <h2>{title}</h2>
        {children}
      </div>
    </a>
  );
}

export function AlbumGrid({ albums }: { albums: Album[] }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {albums.map((album) => (
        <AlbumCard key={album.id} href={`/gallery/${album.id}`} image={album.cover} alt={album.title} title={album.title}>
          <AlbumMeta album={album} className="text-sm text-neutral-200" />
        </AlbumCard>
      ))}
    </div>
  );
}
