/**
 * helpMenu.js — Collapsible help panel (top-right)
 */

export const COMMAND_CATALOG = [
  {
    action: 'WAKE_WORD',
    label: 'Activar comandos de voz',
    voice: '"Explorador" + comando (ventana de 10 s)',
    gesture: null,
    mouse: null,
    clickable: false,
  },
  {
    action: 'HELP_SHOW',
    label: 'Mostrar ayuda',
    voice: '"Explorador, mostrar ayuda"',
    gesture: null,
    mouse: 'Botón Ayuda',
    clickable: true,
  },
  {
    action: 'HELP_HIDE',
    label: 'Ocultar ayuda',
    voice: '"Explorador, ocultar ayuda"',
    gesture: null,
    mouse: 'Cerrar menú',
    clickable: true,
  },
  {
    action: 'TIME_PAUSE',
    label: 'Pausar simulación',
    voice: '"Explorador, pausar"',
    gesture: null,
    mouse: 'Botón ⏸',
    clickable: true,
  },
  {
    action: 'TIME_RESUME',
    label: 'Reanudar',
    voice: '"Explorador, reanudar"',
    gesture: null,
    mouse: 'Botón ▶',
    clickable: true,
  },
  {
    action: 'TIME_FAST',
    label: 'Acelerar tiempo (+0.5×)',
    voice: '"Explorador, acelerar tiempo"',
    gesture: null,
    mouse: 'Botón ⏩',
    clickable: true,
  },
  {
    action: 'TIME_SLOW',
    label: 'Reducir tiempo (−0.5×)',
    voice: '"Explorador, reducir tiempo"',
    gesture: null,
    mouse: 'Botón ⏪',
    clickable: true,
  },
  {
    action: 'ORBITS_SHOW',
    label: 'Mostrar órbitas',
    voice: '"Explorador, mostrar órbitas"',
    gesture: null,
    mouse: 'Botón órbitas',
    clickable: true,
  },
  {
    action: 'ORBITS_HIDE',
    label: 'Ocultar órbitas',
    voice: '"Explorador, ocultar órbitas"',
    gesture: null,
    mouse: 'Botón órbitas',
    clickable: true,
  },
  {
    action: 'PLANET_INFO',
    label: 'Info del Sol / planeta',
    voice: '"Explorador, información de este planeta"',
    gesture: 'Apuntar al Sol o planeta + voz',
    mouse: 'Clic en Sol o planeta',
    clickable: false,
  },
  {
    action: 'PLANET_TOPIC',
    label: 'Detalles extra (con zoom activo)',
    voice: '"Explorador, tamaño" / "composición" / "curiosidad"...',
    gesture: null,
    mouse: 'Tarjetas alrededor del planeta',
    clickable: false,
  },
  {
    action: 'ZOOM_IN',
    label: 'Zoom in',
    voice: null,
    gesture: 'Mano izq.: palma abierta',
    mouse: 'Botón 🔍+ o rueda',
    clickable: true,
  },
  {
    action: 'ZOOM_OUT',
    label: 'Zoom out',
    voice: null,
    gesture: 'Mano izq.: ✌️ dos dedos',
    mouse: 'Botón 🔍− o rueda',
    clickable: true,
  },
  {
    action: 'ZOOM_PAUSE',
    label: 'Pausar zoom',
    voice: null,
    gesture: 'Mano izq.: puño cerrado',
    mouse: null,
    clickable: false,
  },
  {
    action: 'ZOOM_RESET',
    label: 'Resetear zoom',
    voice: '"Explorador, resetear zoom"',
    gesture: null,
    mouse: 'Botón 🏠 o tecla Esc',
    clickable: true,
  },
];

let menuRoot = null;
let controlsRoot = null;
let dropdown = null;
let onActionCallback = null;
let isOpen = false;

function renderList(container, items, field, section) {
  container.innerHTML = '';
  for (const item of items) {
    const li = document.createElement('li');
    const text = item[field];
    if (!text) continue;

    if (item.clickable && field === 'mouse' && onActionCallback) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'help-action-btn';
      btn.textContent = `${item.label} — ${text}`;
      btn.addEventListener('click', () => onActionCallback(item.action, 'help'));
      li.appendChild(btn);
    } else {
      li.innerHTML = `<strong>${item.label}</strong><span>${text}</span>`;
    }
    container.appendChild(li);
  }
}

export function initHelpMenu(onAction) {
  onActionCallback = onAction;
  menuRoot = document.getElementById('help-menu');
  controlsRoot = document.getElementById('top-right-controls');
  dropdown = document.getElementById('help-dropdown');
  const toggle = document.getElementById('help-toggle');
  const closeBtn = document.getElementById('help-close');

  const voiceList = document.getElementById('help-voice-list');
  const gestureList = document.getElementById('help-gesture-list');
  const mouseList = document.getElementById('help-mouse-list');

  renderList(voiceList, COMMAND_CATALOG.filter((c) => c.voice), 'voice', 'voice');
  renderList(gestureList, COMMAND_CATALOG.filter((c) => c.gesture), 'gesture', 'gesture');
  renderList(mouseList, COMMAND_CATALOG.filter((c) => c.mouse && c.clickable), 'mouse', 'mouse');

  toggle?.addEventListener('click', () => toggleHelp());
  closeBtn?.addEventListener('click', () => hideHelp());
}

export function showHelp() {
  isOpen = true;
  dropdown?.classList.remove('hidden');
  document.getElementById('help-toggle')?.setAttribute('aria-expanded', 'true');
}

export function hideHelp() {
  isOpen = false;
  dropdown?.classList.add('hidden');
  document.getElementById('help-toggle')?.setAttribute('aria-expanded', 'false');
}

export function toggleHelp() {
  if (isOpen) hideHelp();
  else showHelp();
}

export function showHelpChrome() {
  controlsRoot?.classList.remove('hidden');
}
