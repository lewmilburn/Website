import { Icon } from '../components/Icon';
import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { useLocation, useRoute } from 'preact-iso';
import { albums, featured, galleryAlbums, type Album } from '../data/library';
import { TopBar } from '../components/TopBar';
import { PageHeader } from '../components/PageHeader';
import { AlbumMeta } from '../components/AlbumMeta';
import { Button } from '../components/Button';
import { AlbumGrid } from '../components/AlbumGrid';
import { PhotoCarousel } from '../components/PhotoCarousel';
import { PhotoGrid } from '../components/PhotoGrid';
import { Lightbox } from '../components/Lightbox';
import { LicenseFooter } from '../components/LicenseFooter';

type MapComponent = ComponentType<{ albums: Album[] }>;

/** maplibre is large: load it only on the gallery index, client-side, behind a fixed-size placeholder. */
function LazyMap({ albums }: { albums: Album[] }) {
  const [Map, setMap] = useState<MapComponent | null>(null);
  useEffect(() => {
    import('../components/AlbumMap').then((m) => setMap(() => m.AlbumMap));
  }, []);
  return Map ? <Map albums={albums} /> : <div className="h-96 w-full bg-neutral-900" />;
}

export function Gallery({ onMenuClick }: { onMenuClick: () => void }) {
  const { params } = useRoute();
  const { route } = useLocation();
  const albumId = params.album;
  const album = galleryAlbums.find((a) => a.id === albumId);
  const [lightbox, setLightbox] = useState<number | null>(null);

  useEffect(() => setLightbox(null), [albumId]);

  const back = (
    <div className="flex justify-center pb-8">
      <Button onClick={() => route('/gallery')}>
        <Icon name="fa-arrow-left" /> Back to gallery
      </Button>
    </div>
  );

  return (
    <>
      <TopBar onMenuClick={onMenuClick} />
      <main className="p-std">
        {!albumId && (
          <>
            <PageHeader title="Gallery" />
            <div className="pb-4">
              <PhotoCarousel albums={albums} featured={featured} />
            </div>
            <AlbumGrid albums={galleryAlbums} />
            <div className="pt-8">
              <LazyMap albums={albums} />
            </div>
          </>
        )}

        {albumId && !album && (
          <>
            <PageHeader title="Album not found" />
            {back}
          </>
        )}

        {album && (
          <>
            <PageHeader title={album.title}>
              <AlbumMeta album={album} className="txt-2xl text-neutral-400" />
            </PageHeader>
            {back}
            {album.description && (
              <p className={`txt-2xl text-center ${album.disclaimer ? 'pb-2' : 'pb-8'}`}>{album.description}</p>
            )}
            {album.disclaimer && <p className="pb-8 text-center text-sm text-neutral-400">{album.disclaimer}</p>}
            <PhotoGrid photos={album.photos} onSelect={setLightbox} />
            {lightbox !== null && (
              <Lightbox
                photos={album.photos}
                index={lightbox}
                onClose={() => setLightbox(null)}
                onNavigate={setLightbox}
              />
            )}
          </>
        )}

        <LicenseFooter album={album} />
      </main>
    </>
  );
}
