import { SITE } from '../seo';
import type { Album } from '../data/library';

export const LICENSE_URL = 'https://creativecommons.org/licenses/by-sa/4.0/';

export function LicenseFooter({ album }: { album?: Pick<Album, 'id' | 'title'> }) {
  const license = (
    <a href={LICENSE_URL} target="_blank" rel="license noopener noreferrer">
      CC BY-SA 4.0 International
    </a>
  );
  return (
    <footer className="pt-8 text-center text-sm text-neutral-400">
      <p>
        {album ? (
          <>
            “{album.title}” by Lewis Milburn (
            <a href={`${SITE}/gallery/${album.id}`}>lewismilburn.com/gallery/{album.id}</a>
            ), licensed under {license}.
          </>
        ) : (
          <>
            Photos by Lewis Milburn (<a href={`${SITE}/gallery`}>lewismilburn.com/gallery</a>), licensed under {license}..
          </>
        )}
      </p>
    </footer>
  );
}
