import { icon } from './icons.js';
import { dockName, trucks } from './simulation.js';
import { YardView } from './viewer.js';

export async function mountDashboard(root, onDetails) {
  const byId = id => root.getElementById(id);
  for (const node of root.querySelectorAll('[data-icon]')) node.outerHTML = icon(node.dataset.icon);
  let yard;
  let selected = -1;
  let states = trucks.map(({ x }) => ({ x, z: 2.4, a: 0, stage: 6, visible: false, plate: '' }));
  let previousData = null;
  const dispose = () => { disposed = true; cancelAnimationFrame(frameId); yard?.dispose(); };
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
    const info = previousData?.carregando?.[index];
    if (info) onDetails(info, false);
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
      row.onclick = () => onDetails(traveling.find(item => item.placa === placa), true);
      return row;
    }));
    if (previousData && !traveling.length) byId('travel').textContent = 'Nenhum caminhão em viagem.';
  }
  const branding = new Image();
  branding.src = new URL('./radasa-lettering.png', import.meta.url).href;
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
