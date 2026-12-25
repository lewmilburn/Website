import { useEffect, useRef } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { Album } from '../data/library';

maplibregl.setWorkerUrl(workerUrl);

type Coords = [number, number];

interface TownResult {
  latitude: number;
  longitude: number;
  admin1?: string;
  admin2?: string;
  country?: string;
}

async function findTown(name: string, location: string): Promise<Coords | null> {
  const res = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=10&language=en`,
  );
  const results: TownResult[] = (await res.json()).results ?? [];
  const text = location.toLowerCase();
  const match =
    results.find((r) => [r.admin1, r.admin2, r.country].some((part) => part && text.includes(part.toLowerCase()))) ??
    results[0];
  return match ? [match.longitude, match.latitude] : null;
}

async function searchNominatim(query: string): Promise<Coords | null> {
  const res = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`);
  const [match] = await res.json();
  return match ? [Number(match.lon), Number(match.lat)] : null;
}

// Search with the full location first ("World Trade Centre, New York, USA"): the name alone can match somewhere else.
async function findFeature(name: string, location: string): Promise<Coords | null> {
  return (await searchNominatim(location)) ?? (name === location ? null : await searchNominatim(name));
}

async function geocode(location: string): Promise<Coords | null> {
  const cacheKey = `geo3:${location}`;
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch {}

  try {
    const name = location.split(',')[0].trim();
    const coords = (await findTown(name, location)) ?? (await findFeature(name, location));
    if (coords) {
      try {
        localStorage.setItem(cacheKey, JSON.stringify(coords));
      } catch {}
    }
    return coords;
  } catch {
    return null;
  }
}

export function AlbumMap({ albums }: { albums: Album[] }) {
  const container = useRef<HTMLDivElement>(null);
  const { route } = useLocation();

  useEffect(() => {
    if (!container.current) return;
    let cancelled = false;

    const map = new maplibregl.Map({
      container: container.current,
      style: 'https://tiles.openfreemap.org/styles/dark',
      center: [-2.5, 54],
      zoom: 5,
      maxZoom: 10,
      cooperativeGestures: true,
    });

    Promise.all(
      albums
        .filter((a) => a.location)
        .map(async (album) => ({ album, coords: await geocode(album.location!) })),
    ).then((found) => {
      if (cancelled) return;
      const placed = found.filter((f): f is { album: Album; coords: Coords } => f.coords !== null);
      if (placed.length === 0) return;

      // Markers that overlap fan out side by side while one of them is hovered, so each can be seen clearly.
      type Item = { inner: HTMLElement; coords: Coords };
      const items: Item[] = [];
      let active: Item[] | null = null;
      let timer: number | undefined;
      const GAP = 112;
      const ROW = 110;

      const collapse = () => {
        window.clearTimeout(timer);
        active?.forEach((i) => (i.inner.style.translate = ''));
        active = null;
      };
      const spread = (hovered: Item) => {
        window.clearTimeout(timer);
        if (active?.includes(hovered)) return;
        collapse();
        const pos = new Map(items.map((i) => [i, map.project(i.coords)]));
        const origin = pos.get(hovered)!;
        const near = items.filter((i) => Math.hypot(pos.get(i)!.x - origin.x, pos.get(i)!.y - origin.y) < 64);
        if (near.length < 2) return;
        near.sort((a, b) => pos.get(a)!.x - pos.get(b)!.x);

        // Lay out in rows that wrap to fit the map, and keep the whole block inside it.
        const { clientWidth: W, clientHeight: H } = map.getContainer();
        const cols = Math.max(1, Math.min(near.length, Math.floor((W - 16) / GAP)));
        const rows = Math.ceil(near.length / cols);
        const mean = (axis: 'x' | 'y') => near.reduce((sum, i) => sum + pos.get(i)![axis], 0) / near.length;
        const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
        const cx = clamp(mean('x'), (cols * GAP) / 2 + 8, W - (cols * GAP) / 2 - 8);
        const cy = clamp(mean('y'), (rows * ROW) / 2 + 8, H - (rows * ROW) / 2 - 24);

        near.forEach((item, n) => {
          const row = Math.floor(n / cols);
          const inRow = Math.min(cols, near.length - row * cols);
          const x = cx + ((n % cols) - (inRow - 1) / 2) * GAP;
          const y = cy + (row - (rows - 1) / 2) * ROW;
          const p = pos.get(item)!;
          item.inner.style.translate = `${x - p.x}px ${y - p.y}px`;
        });
        active = near;
      };
      map.on('movestart', collapse);

      for (const { album, coords } of placed) {
        const marker = document.createElement('button');
        marker.type = 'button';
        marker.title = album.title;
        marker.ariaLabel = album.title;
        marker.className = 'group block size-14 hover:z-10';
        marker.innerHTML = `<div class="relative size-full" style="transition: translate 0.2s"><div class="size-full overflow-hidden border-2 border-white shadow-lg group-hover:scale-125"><img src="${album.cover}" alt="" class="h-full w-full object-cover" /></div><span class="absolute top-full left-1/2 mt-2 hidden group-hover:block -translate-x-1/2 w-max max-w-28 bg-neutral-900 px-2 py-0.5 text-center text-xs text-white">${album.title}</span></div>`;
        marker.onclick = () => route(`/gallery/${album.id}`);

        const item: Item = { inner: marker.firstElementChild as HTMLElement, coords };
        items.push(item);
        marker.onmouseenter = () => spread(item);
        marker.onmouseleave = () => {
          timer = window.setTimeout(collapse, 150);
        };

        new maplibregl.Marker({ element: marker }).setLngLat(coords).addTo(map);
      }

      const bounds = new maplibregl.LngLatBounds(placed[0].coords, placed[0].coords);
      placed.forEach((p) => bounds.extend(p.coords));
      map.fitBounds(bounds, { padding: 64, maxZoom: 10, duration: 0 });
    });

    return () => {
      cancelled = true;
      map.remove();
    };
  }, [albums]);

  return <div ref={container} className="isolate h-96 w-full bg-neutral-900" />;
}
