import { useEffect, useRef, useState } from 'react';

type Point = { lat: number; lon: number };
const geocodes = new Map<string, Point>();
let geocodeTurn = Promise.resolve();
let lastGeocode = 0;
let leafletPromise: Promise<any> | null = null;
function loadLeaflet(): Promise<any> {
  if ((window as any).L) return Promise.resolve((window as any).L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-leaflet]')) {
      const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; link.dataset.leaflet = '1'; document.head.append(link);
    }
    const existing = document.querySelector('script[data-leaflet]') as HTMLScriptElement | null;
    const script = existing || document.createElement('script');
    script.addEventListener('load', () => resolve((window as any).L), { once: true });
    script.addEventListener('error', () => reject(new Error('Não foi possível carregar o mapa.')), { once: true });
    if (!existing) { script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; script.dataset.leaflet = '1'; document.head.append(script); }
  }).catch(error => { leafletPromise = null; throw error; });
  return leafletPromise;
}
async function geocode(name: string): Promise<Point> {
  const key = name.trim().toLocaleLowerCase('pt-BR');
  if (geocodes.has(key)) return geocodes.get(key)!;
  const job = geocodeTurn.then(async () => {
    if (geocodes.has(key)) return geocodes.get(key)!;
    const delay = Math.max(0, 1100 - (Date.now() - lastGeocode));
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    lastGeocode = Date.now();
    const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(`${name}, Brasil`)}`, { headers: { 'Accept-Language': 'pt-BR' } });
    if (!response.ok) throw new Error('O serviço de localização está indisponível.');
    const result = await response.json();
    if (!result?.[0]) throw new Error(`Não foi possível localizar ${name}.`);
    const point = { lat: Number(result[0].lat), lon: Number(result[0].lon) };
    geocodes.set(key, point); return point;
  });
  geocodeTurn = job.then(() => undefined, () => undefined);
  return job;
}

export function RouteMap({ points }: { points: string[] }) {
  const element = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState('Localizando as cidades…');
  useEffect(() => {
    let active = true;
    let map: any;
    const run = async () => {
      try {
        const L = await loadLeaflet();
        if (!active || !element.current) return;
        map = L.map(element.current, { scrollWheelZoom: false }).setView([-12.5, -55.5], 5);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap contributors', maxZoom: 19 }).addTo(map);
        requestAnimationFrame(() => map.invalidateSize());
        if (points.length < 2) { setStatus('Informe origem e destino para calcular a rota.'); return; }
        const locations = await Promise.all(points.map(geocode));
        if (!active) return;
        const coordinates = locations.map(p => `${p.lon},${p.lat}`).join(';');
        setStatus('Calculando trajeto rodoviário…');
        const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson&steps=false`);
        if (!response.ok) throw new Error('O serviço de rotas está indisponível.');
        const result = await response.json();
        if (!active) return;
        const geometry = result.routes?.[0]?.geometry?.coordinates;
        if (!geometry?.length) throw new Error('Não foi possível calcular o trajeto entre essas cidades.');
        const line = L.polyline(geometry.map(([lon, lat]: number[]) => [lat, lon]), { color: '#2376d4', weight: 5, opacity: .9 }).addTo(map);
        locations.forEach((p, index) => {
          const marker = L.circleMarker([p.lat, p.lon], { radius: 7, color: 'white', weight: 2, fillColor: index === locations.length - 1 ? '#0f9d7a' : '#2476d4', fillOpacity: 1 }).addTo(map);
          const label = document.createElement('strong'); label.textContent = `${index === 0 ? 'Origem' : index === locations.length - 1 ? 'Destino' : 'Parada'}: ${points[index]}`; marker.bindPopup(label);
        });
        map.fitBounds(line.getBounds(), { padding: [25, 25], maxZoom: 12 });
        setStatus('');
      } catch (error) { if (active) setStatus(error instanceof Error ? error.message : 'Não foi possível carregar a rota.'); }
    };
    void run();
    return () => { active = false; map?.remove(); };
  }, [points.join('\u0000')]);
  return <div className="relative overflow-hidden rounded-xl border border-slate-200"><div ref={element} className="h-[300px] w-full bg-slate-100" aria-label="Mapa interativo da rota" />{status && <div role="status" className="absolute left-3 top-3 z-[500] max-w-[90%] rounded-lg bg-white px-3 py-2 text-xs shadow">{status}</div>}</div>;
}
