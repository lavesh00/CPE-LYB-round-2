import L from 'leaflet';
import { useEffect, useState } from 'react';
import { Circle, CircleMarker, MapContainer, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { RESIN } from '../lib/format';
import type { PlasticType } from '../lib/types';

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  type?: PlasticType;
  label: string;
  sub?: string;
  kind?: 'listing' | 'base' | 'partner';
  muted?: boolean;
  onClick?: () => void;
}

/** Standard OpenStreetMap tiles: no API key needed. Light use only, with attribution. */
const TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

function useTheme() {
  const read = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  const [theme, setTheme] = useState<'light' | 'dark'>(read);
  useEffect(() => {
    const o = new MutationObserver(() => setTheme(read()));
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => o.disconnect();
  }, []);
  return theme;
}

/** Keeps the map correct when its container is lazy-loaded, resized, or shown after layout. */
function Fit({ points, radius }: { points: MapPoint[]; radius?: { lat: number; lng: number; km: number } }) {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const refit = () => {
      map.invalidateSize();
      const pts: [number, number][] = points.map((p) => [p.lat, p.lng]);
      if (radius) {
        const b = L.latLng(radius.lat, radius.lng).toBounds(radius.km * 2000);
        pts.push([b.getSouth(), b.getWest()], [b.getNorth(), b.getEast()]);
      }
      if (pts.length === 0) return;
      if (pts.length === 1) map.setView(pts[0], 13);
      else map.fitBounds(L.latLngBounds(pts).pad(0.15), { maxZoom: 14 });
    };
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    const t = setTimeout(refit, 60);
    refit();
    return () => {
      ro.disconnect();
      clearTimeout(t);
    };
  }, [map, points, radius]);
  return null;
}

/**
 * Markers, radius and popups are drawn locally, so locations stay readable even
 * if map tiles cannot be downloaded (offline venue). A note appears in that case.
 */
export function MapView({
  points,
  radius,
  height = 380,
}: {
  points: MapPoint[];
  radius?: { lat: number; lng: number; km: number };
  height?: number;
}) {
  const theme = useTheme();
  const [tileErrors, setTileErrors] = useState(0);
  const [tileOk, setTileOk] = useState(0);
  const center: [number, number] = points[0] ? [points[0].lat, points[0].lng] : [19.08, 72.9];
  const noTiles = tileErrors >= 3 && tileOk === 0;
  return (
    <div style={{ height }} className="relative rounded-lg overflow-hidden">
      <MapContainer center={center} zoom={12} scrollWheelZoom style={{ height: '100%', width: '100%' }} attributionControl>
        <TileLayer
          key={theme}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url={TILE_URL}
          subdomains="abc"
          maxZoom={19}
          className={theme === 'dark' ? 'tiles-dark' : undefined}
          eventHandlers={{ tileerror: () => setTileErrors((n) => n + 1), tileload: () => setTileOk((n) => n + 1) }}
        />
        {radius && (
          <Circle
            center={[radius.lat, radius.lng]}
            radius={radius.km * 1000}
            pathOptions={{ color: '#1E764A', weight: 2, dashArray: '5 7', fillColor: '#1E764A', fillOpacity: 0.06 }}
          />
        )}
        {points.map((p) =>
          p.kind === 'base' ? (
            <CircleMarker key={p.id} center={[p.lat, p.lng]} radius={10} pathOptions={{ color: '#fff', fillColor: '#10231C', fillOpacity: 1, weight: 3 }}>
              <Tooltip direction="top" permanent offset={[0, -10]}>
                {p.label}
              </Tooltip>
            </CircleMarker>
          ) : (
            <CircleMarker
              key={p.id}
              center={[p.lat, p.lng]}
              radius={p.kind === 'partner' ? 8 : 10}
              eventHandlers={p.onClick ? { click: p.onClick } : undefined}
              pathOptions={{
                color: '#fff',
                weight: 2.5,
                fillColor: p.type ? RESIN[p.type].color : '#5A6876',
                fillOpacity: p.muted ? 0.4 : 1,
              }}
            >
              <Popup>
                <strong>{p.label}</strong>
                {p.sub && <div style={{ fontSize: 12 }}>{p.sub}</div>}
              </Popup>
            </CircleMarker>
          ),
        )}
        <Fit points={points} radius={radius} />
      </MapContainer>
      {noTiles && (
        <div className="absolute left-3 bottom-8 z-[1000] rounded bg-surface/95 border border-line px-3 py-2 text-[12px] text-muted shadow-card">
          Map background could not load (offline?). Markers and your service radius are still accurate.
        </div>
      )}
    </div>
  );
}
export default MapView;
