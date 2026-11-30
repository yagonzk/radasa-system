import brandingUrl from './radasa-lettering.png';
import { icon } from './icons.js';
import { dockName, trucks } from './simulation.js';
import { YardView } from './viewer.js';

export async function mountDashboard(root) {
  const byId = id => root.getElementById(id);
  for (const node of root.querySelectorAll('[data-icon]')) node.outerHTML = icon(node.dataset.icon);
  let yard;
  let selected = -1;
  let states = trucks.map(({ x }) => ({ x, z: 2.4, a: 0, stage: 6, visible: false, plate: '' }));
  let previousData = null;
  let detailPlate = null;
  let returnFocus = null;
  const overlay = byId('detail-overlay');
  const setText = (id, value) => { byId(id).textContent = value || 'Não informado'; };
  function closeDetail() {
    overlay.hidden = true; detailPlate = null;
    returnFocus?.focus?.();
  }
  function showDetail(info, traveling) {
    if (!info) return;
    returnFocus = root.activeElement;
    detailPlate = info.placa;
    overlay.hidden = false;
    setText('detail-heading', traveling ? 'Situação da carga' : 'Veículo na doca');
    setText('detail-status', traveling ? 'Em viagem' : 'Carregando');
    setText('detail-plate', info.placa);
    setText('detail-vehicle-plate', info.placa);
    setText('detail-model', [info.marca, info.modelo].filter(Boolean).join(' '));
    setText('detail-vehicle-name', [info.marca, info.modelo].filter(Boolean).join(' ') || 'Caminhão de carga');
    setText('detail-year', info.ano);
    setText('detail-driver', info.motorista);
    byId('detail-trip').hidden = !traveling;
    if (traveling) {
      setText('detail-date', info.dataManifesto ? info.dataManifesto.slice(0,10).split('-').reverse().join('/') : '');
      setText('map-origin', info.origem);
      setText('map-destination', info.cidade);
      setText('detail-distance', info.distanciaKm > 0 ? info.distanciaKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' km' : '');
      const stops = [info.origem, ...(info.rotas || []), info.cidade].map(value => String(value || '').trim()).filter(Boolean);
      byId('detail-stops').replaceChildren(...stops.map((stop, index) => {
        const item = document.createElement('li');
        const caption = document.createElement('span');
        const place = document.createElement('strong');
        caption.textContent = index === 0 ? 'Origem' : index === stops.length - 1 ? 'Destino' : `Parada ${index}`;
        place.textContent = stop;
        item.append(caption, place);
        return item;
      }));
    }
    byId('detail-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    byId('detail-close').focus();
  }
  byId('detail-close').onclick = closeDetail;
  const onEscape = event => { if (event.key === 'Escape' && !overlay.hidden) { event.stopImmediatePropagation(); closeDetail(); } };
  document.addEventListener('keydown', onEscape, true);
  const dispose = () => { disposed = true; cancelAnimationFrame(frameId); yard?.dispose(); document.removeEventListener('keydown', onEscape, true); };
  let disposed = false;
  let frameId = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function highlightDock() {
    Array.from(byId('monitor').children).forEach((row, index) => {
      row.classList.toggle('primary', index === selected);
      row.setAttribute('aria-pressed', String(index === selected));
    });
  }
  function selectDock(index, kind = 'dock') {
    selected = index;
    yard?.focus(index, kind);
    highlightDock();
    showDetail(previousData?.carregando?.[index], false);
  }
  function update(data) {
    if (disposed) return;
    if (data) previousData = data;
    const loading = previousData?.carregando ?? [];
    const traveling = previousData?.emViagem ?? [];
    byId('data-status').textContent = previousData ? '' : 'Consultando acertos…';
    states = trucks.map(({ x }, index) => ({ x, z: 2.4, a: 0,
      stage: loading[index] ? 3 : 6, visible: Boolean(loading[index]), plate: loading[index]?.placa ?? '' }));
    if (yard) yard.force = true;
    byId('monitor').replaceChildren(...trucks.map(({ bay }, index) => {
      const row = document.createElement('button');
      row.className = 'dock-row'; row.type = 'button';
      row.innerHTML = '<span class="dock-copy"><strong class="dock-name"></strong><span class="dock-sub"></span></span>';
      row.querySelector('.dock-name').textContent = dockName(bay);
      row.querySelector('.dock-sub').textContent = loading[index]?.placa ?? (previousData ? 'Livre' : '—');
      row.onclick = () => selectDock(index);
      row.disabled = !loading[index];
      return row;
    }));
    highlightDock();
    byId('waiting').textContent = loading.length > trucks.length
      ? 'Sem doca na maquete: ' + loading.slice(trucks.length).map(({ placa }) => placa).join(', ') : '';
    byId('travel').replaceChildren(...traveling.map(({ placa, cidade }) => {
      const row = document.createElement('button');row.className = 'travel-row';row.type = 'button';
      row.innerHTML = icon('truck') + '<span><strong></strong><small></small></span>';
      row.querySelector('strong').textContent = placa;
      row.querySelector('small').textContent = cidade || 'Destino não informado';
      row.onclick = () => showDetail(traveling.find(item => item.placa === placa), true);
      return row;
    }));
    if (previousData && !traveling.length) byId('travel').textContent = 'Nenhum caminhão em viagem.';
    if (detailPlate && ![...loading, ...traveling].some(item => item.placa === detailPlate)) closeDetail();
  }
  const branding = new Image();
  branding.src = brandingUrl;
  try {
    await Promise.all([document.fonts.ready, branding.decode()]);
    if (disposed) return { update, dispose };
    yard = new YardView(branding, selectDock, index => { selected = index; highlightDock(); }, root);
    let previous = performance.now(), elapsed = 0;
    const frame = now => {
      if (disposed) return;
      const dt = Math.min(.08, (now - previous) / 1000); previous = now;
      if (!reducedMotion.matches && states.some(state => state.visible)) elapsed += dt;
      yard.draw(now / 1000, dt, elapsed, states);
      frameId = requestAnimationFrame(frame);
    };
    frameId = requestAnimationFrame(frame);
  } catch (error) {
    console.error('Falha ao iniciar a maquete do pátio', error);
    byId('data-status').textContent = 'Não foi possível iniciar o mapa 3D.';
  }
  return { update, dispose };
}
