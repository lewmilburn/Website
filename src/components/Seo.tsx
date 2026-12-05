import { useEffect } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { getSeo, headHtml } from '../seo';

/** Keeps <head> in sync on client-side navigation. The build writes the same tags (via headHtml) into the HTML. */
export function Seo() {
  const { path } = useLocation();

  useEffect(() => {
    document.head.querySelectorAll('[data-seo]').forEach((el) => el.remove());
    const template = document.createElement('template');
    template.innerHTML = headHtml(getSeo(path));
    document.head.append(template.content);
  }, [path]);

  return null;
}
