/**
 * activityLog.js — Multimodal activity monitor (top-left HUD)
 *
 * Shows live voice I/O and a rolling log of gesture/command actions
 * for debugging and academic demonstration of multimodal fusion.
 */

const MAX_LOG_ITEMS = 10;

let panel = null;
let statusDot = null;
let statusText = null;
let inputEl = null;
let outputEl = null;
let logEl = null;

const ACTION_LABELS = {
  TIME_PAUSE: 'Pausar simulación',
  TIME_RESUME: 'Reanudar simulación',
  TIME_FAST: 'Acelerar tiempo (+0.5×)',
  TIME_SLOW: 'Reducir tiempo (−0.5×)',
  ORBITS_SHOW: 'Mostrar órbitas',
  ORBITS_HIDE: 'Ocultar órbitas',
  PLANET_INFO: 'Información del planeta',
  PLANET_TOPIC: 'Detalle del planeta',
  HELP_SHOW: 'Mostrar ayuda',
  HELP_HIDE: 'Ocultar ayuda',
  ZOOM_IN: 'Zoom in',
  ZOOM_OUT: 'Zoom out',
  ZOOM_RESET: 'Resetear zoom',
  MUTE_TOGGLE: 'Activar o silenciar la voz',
};

export function initActivityLog() {
  panel = document.getElementById('activity-panel');
  statusDot = document.getElementById('activity-dot');
  statusText = document.getElementById('activity-status');
  inputEl = document.getElementById('activity-input');
  outputEl = document.getElementById('activity-output');
  logEl = document.getElementById('activity-log');
}

export function showPanel() {
  panel?.classList.remove('hidden');
}

export function setLiveStatus(mode) {
  if (!statusText || !statusDot) return;

  panel?.classList.remove('paused', 'listening', 'passive', 'active-listening', 'speaking');
  statusDot.className = '';

  switch (mode) {
    case 'starting':
      statusText.textContent = 'Iniciando';
      break;
    case 'passive':
      panel?.classList.add('passive');
      statusText.textContent = 'En espera — di "explorador"';
      break;
    case 'active':
      panel?.classList.add('active-listening');
      statusText.textContent = 'Escuchando (10 s)';
      break;
    case 'speaking':
      panel?.classList.add('speaking');
      statusText.textContent = 'Respondiendo';
      break;
    case 'listening':
      panel?.classList.add('active-listening');
      statusText.textContent = 'Escuchando (10 s)';
      break;
    case 'paused':
      panel?.classList.add('paused');
      statusText.textContent = 'Pausado';
      break;
    case 'ready':
      statusText.textContent = 'Listo';
      break;
    case 'error':
      panel?.classList.add('passive');
      statusText.textContent = 'Voz no disponible';
      break;
    default:
      statusText.textContent = mode;
  }
}

export function setVoiceInput(text, isFinal = false) {
  if (!inputEl) return;
  inputEl.textContent = text || '—';
  inputEl.classList.toggle('interim', !isFinal && !!text);
}

export function setVoiceOutput(text) {
  if (!outputEl) return;
  outputEl.textContent = text || '—';
}

export function logAction(channel, message, actionId = null) {
  if (!logEl) return;

  const item = document.createElement('li');
  item.className = `log-item log-${channel}`;

  const channelLabel =
    channel === 'voice' ? 'Voz' :
    channel === 'gesture' ? 'Gesto' :
    channel === 'mouse' ? 'Ratón' : 'Sistema';

  const actionSuffix = actionId && ACTION_LABELS[actionId]
    ? ` → ${ACTION_LABELS[actionId]}`
    : '';

  const time = new Date().toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  // Transcripts come from outside: write them as text, never as HTML
  const parts = [
    ['log-time', time],
    ['log-channel', `[${channelLabel}]`],
    ['log-msg', `${message}${actionSuffix}`],
  ];
  for (const [className, text] of parts) {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    item.append(span, ' ');
  }

  logEl.prepend(item);

  while (logEl.children.length > MAX_LOG_ITEMS) {
    logEl.removeChild(logEl.lastChild);
  }
}

export function getActionLabel(actionId) {
  return ACTION_LABELS[actionId] || actionId;
}
