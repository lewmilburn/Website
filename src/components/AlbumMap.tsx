import { useEffect, useRef, useState } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { Album } from '../data/library';
import { Icon } from './Icon';

maplibregl.setWorkerUrl(workerUrl);

type Coords = [number, number];
type Scope = 'uk' | 'world';

function UkFlag() {
  return (
    <svg viewBox="0 0 60 30" aria-hidden="true" className="block h-5 w-10">
      <clipPath id="uk-flag-box"><path d="M0,0 v30 h60 v-30 z" /></clipPath>
      <clipPath id="uk-flag-diag"><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" /></clipPath>
      <g clip-path="url(#uk-flag-box)">
        <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" stroke-width="6" />
        <path d="M0,0 L60,30 M60,0 L0,30" clip-path="url(#uk-flag-diag)" stroke="#C8102E" stroke-width="4" />
        <path d="M30,0 v30 M0,15 h60" stroke="#fff" stroke-width="10" />
        <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" stroke-width="6" />
      </g>
    </svg>
  );
}

// Rough bounds of the UK and Ireland, used to decide which markers count as "UK".
const inUk = ([lng, lat]: Coords) => lat >= 49.5 && lat <= 61 && lng >= -11 && lng <= 2;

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
  const [scope, setScope] = useState<Scope | null>(null);
  const showScope = useRef<((scope: Scope) => void) | null>(null);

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

      // Markers that overlap pop out side by side while one of them is hovered. The row wraps onto a new line
      // when it would run off the map.
      type Item = { marker: HTMLElement; inner: HTMLElement; coords: Coords };
      const items: Item[] = [];
      let active: Item[] | null = null;
      let timer: number | undefined;
      const GAP = 68; // a 56px marker (70px when hovered) plus a few px
      const ROW = 76; // leaves room for the hovered marker's title under it

      const collapse = () => {
        window.clearTimeout(timer);
        active?.forEach((i) => {
          i.inner.style.translate = '';
          i.marker.style.zIndex = '';
        });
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

        const { clientWidth: W, clientHeight: H } = map.getContainer();
        // A compact grid (about as wide as it is tall), never wider than the map.
        const cols = Math.max(1, Math.min(Math.ceil(Math.sqrt(near.length)), Math.floor((W - 16) / GAP)));
        const rows = Math.ceil(near.length / cols);
        const mean = (axis: 'x' | 'y') => near.reduce((sum, i) => sum + pos.get(i)![axis], 0) / near.length;
        const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
        const cx = clamp(mean('x'), (cols * GAP) / 2 + 8, W - (cols * GAP) / 2 - 8);
        const cy = clamp(mean('y'), (rows * ROW) / 2 + 8, H - (rows * ROW) / 2 - 8);

        near.forEach((item, n) => {
          const row = Math.floor(n / cols);
          const inRow = Math.min(cols, near.length - row * cols);
          const x = cx + ((n % cols) - (inRow - 1) / 2) * GAP;
          const y = cy + (row - (rows - 1) / 2) * ROW;
          const p = pos.get(item)!;
          item.inner.style.translate = `${x - p.x}px ${y - p.y}px`;
          item.marker.style.zIndex = '10'; // the whole grid sits above markers that aren't part of it
        });
        active = near;
      };
      map.on('movestart', collapse);

      for (const { album, coords } of placed) {
        const marker = document.createElement('button');
        marker.type = 'button';
        marker.title = album.title;
        marker.ariaLabel = album.title;
        marker.className = 'group block size-14 hover:z-20';
        marker.innerHTML = `<div class="relative size-full" style="transition: translate 0.2s"><div class="size-full overflow-hidden border-2 border-white shadow-lg group-hover:scale-125"><img src="${album.cover}" alt="" class="h-full w-full object-cover" /></div><span class="absolute top-full left-1/2 mt-2 hidden group-hover:block -translate-x-1/2 w-max max-w-36 bg-neutral-900 px-2 py-0.5 text-center text-xs text-white">${album.title}</span></div>`;
        marker.onclick = () => route(`/gallery/${album.id}`);

        const item: Item = { marker, inner: marker.firstElementChild as HTMLElement, coords };
        items.push(item);
        marker.onmouseenter = () => spread(item);
        marker.onmouseleave = () => {
          timer = window.setTimeout(collapse, 150);
        };

        new maplibregl.Marker({ element: marker }).setLngLat(coords).addTo(map);
      }

      const fit = (list: { coords: Coords }[], duration: number) => {
        const bounds = new maplibregl.LngLatBounds(list[0].coords, list[0].coords);
        list.forEach((p) => bounds.extend(p.coords));
        map.fitBounds(bounds, { padding: 64, maxZoom: 10, duration });
      };

      showScope.current = (next) => {
        collapse();
        const uk = placed.filter((p) => inUk(p.coords));
        if (next === 'uk' && uk.length) fit(uk, 800);
        else if (next === 'world') fit(placed, 800);
        else return;
        setScope(next);
      };

      // Start on the UK (or on everything, if nothing is in the UK).
      const uk = placed.filter((p) => inUk(p.coords));
      fit(uk.length ? uk : placed, 0);
      // Only offer the toggle when there are markers outside the UK to zoom out to.
      if (uk.length && uk.length < placed.length) setScope('uk');
      else if (!uk.length) setScope(null);
    });

    return () => {
      cancelled = true;
      showScope.current = null;
      map.remove();
    };
  }, [albums]);

  const next: Scope = scope === 'uk' ? 'world' : 'uk';

  return (
    <div className="relative isolate h-96 w-full bg-neutral-900">
      <div ref={container} className="h-full w-full" />
      {scope && (
        <button
          type="button"
          className="nav-btn absolute top-2 left-2 z-10 bg-neutral-900 text-white hover:bg-neutral-800"
          aria-label={next === 'uk' ? 'Zoom to the UK' : 'Zoom out to the world'}
          title={next === 'uk' ? 'Zoom to the UK' : 'Zoom out to the world'}
          onClick={() => showScope.current?.(next)}
        >
          {scope === 'uk' ? <UkFlag /> : <Icon name="fa-earth-europe" />}
        </button>
      )}
    </div>
  );
}
