// Build-time only: renders the real app to HTML for a route. Loaded by scripts/prerender.mjs through Vite's SSR loader.
import prerender, { locationStub } from 'preact-iso/prerender';
import { App } from './App';

export async function renderRoute(path: string): Promise<string> {
  locationStub(path);
  const { html } = await prerender(<App />);
  return html.replace(/<script type="isodata"><\/script>$/, '');
}
