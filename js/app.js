/**
 * app.js — Global orchestrator
 *
 * HCI: Mutual Disambiguation ("Put That There")
 * Fuses spatial context (gesture cursor / raycaster) with semantic voice
 * ("información de ESTE planeta") into a single unambiguous action.
 *
 * HCI: 60 FPS — single requestAnimationFrame render loop.
 */

import * as THREE from 'three';
import {
  createScene,
  setTimeScale,
  getTimeScale,
  adjustTimeScale,
  formatTimeScaleLabel,
  applyOrbitsVisible,
  highlightPlanet,
  animateCameraTo,
  applyGestureZoom,
  computeAimOffset,
  maintainCameraLook,
  resetZoomView,
  isGestureZoomBlocked,
  nudgeLookTowardAim,
  isPlanetFollowTracking,
  getFollowedPlanetMesh,
  getFollowedPlanetName,
} from './scene.js';
import {
  initSpeech,
  startListening,
  setMuted,
  onCommand,
  speak,
  setPlanetTopicMatcher,
} from './speech.js';
import {
  getPlanetIntro,
  getPlanetTopics,
  getPlanetTopicSpeech,
  matchPlanetTopic,
} from './planetDetails.js';
import {
  initPlanetCards,
  showPlanetCards,
  hidePlanetCards,
  updatePlanetCards,
  highlightCard,
  getActivePlanetName,
} from './planetCards.js';
import {
  initActivityLog,
  showPanel,
  setLiveStatus,
  setVoiceInput,
  setVoiceOutput,
  logAction,
  getActionLabel,
} from './activityLog.js';
import {
  initHelpMenu,
  showHelp,
  hideHelp,
  showHelpChrome,
} from './helpMenu.js';

const startPanel = document.getElementById('start-panel');
const btnStart = document.getElementById('btn-start');
const btnMouse = document.getElementById('btn-mouse');
const canvasContainer = document.getElementById('canvas-container');
const webcamContainer = document.getElementById('webcam-container');
const webcam = document.getElementById('webcam');
const gestureCursor = document.getElementById('gesture-cursor');
const errorBanner = document.getElementById('error-banner');
const topRightControls = document.getElementById('top-right-controls');
const mouseToolbar = document.getElementById('mouse-toolbar');

const EDGE_PAN_ZONE = 0.8;

let sceneApi = null;
let clock = null;
let raycaster = null;
const pointerNDC = new THREE.Vector2(0, 0);
let hoveredPlanet = null;
let isRunning = false;
let lastTrackingNDC = null;
let isStarting = false;
let lastLoggedPlanet = null;
let lastLeftHandPose = 'none';
let lastZoomLogTime = 0;
let zoomVelocity = 0;
const currentAimOffset = new THREE.Vector3();
let mouseActiveUntil = 0;
let useMousePointer = false;
let currentVoiceStatus = 'ready';
let isMuted = false;
let isVoiceInputOn = false;
let errorTimeout = null;

initActivityLog();
initHelpMenu((action) => executeAction(action, 'help'));

function showError(message) {
  if (!errorBanner) return;
  errorBanner.textContent = message;
  errorBanner.classList.remove('hidden');
  clearTimeout(errorTimeout);
  errorTimeout = setTimeout(clearError, 12000);
}

function clearError() {
  errorBanner?.classList.add('hidden');
}

/** While nothing is being said or heard, a changed clock is what matters. */
function refreshStatus() {
  const scale = getTimeScale();
  const isIdle = !['active', 'speaking'].includes(currentVoiceStatus);
  if (isIdle && scale === 0) {
    setLiveStatus('paused');
  } else if (isIdle && scale !== 1) {
    setLiveStatus(`Tiempo ${formatTimeScaleLabel(scale)}`);
  } else {
    setLiveStatus(currentVoiceStatus);
  }
}

function setVoiceStatus(status) {
  // Without a microphone there is no wake word to wait for
  currentVoiceStatus = status === 'passive' && !isVoiceInputOn ? 'ready' : status;
  document.body.classList.toggle('voice-on', isVoiceInputOn);
  refreshStatus();
}

function timeScaleVoiceLine(scale) {
  if (scale === 0) return 'Simulación pausada.';
  if (scale === 1) return 'Tiempo normal.';
  const label = Number.isInteger(scale) ? `${scale}` : scale.toFixed(1).replace('.', ' punto ');
  return `Velocidad ${label}.`;
}

function onTrackingUpdate(data) {
  zoomVelocity = isGestureZoomBlocked() ? 0 : (data.zoomVelocity || 0);

  const leftPose = data.leftHandPose || 'none';
  if (leftPose !== lastLeftHandPose) {
    if (leftPose === 'palm') {
      logAction('gesture', 'Mano izquierda: palma abierta → zoom in');
    } else if (leftPose === 'fist') {
      logAction('gesture', 'Mano izquierda: puño → pausa zoom');
    } else if (leftPose === 'zoom-out') {
      logAction('gesture', 'Mano izquierda: ✌️ dos dedos → zoom out');
    } else if (lastLeftHandPose !== 'none') {
      logAction('gesture', 'Mano izquierda: neutral → pausa');
    }
    lastLeftHandPose = leftPose;
  }

  if (Date.now() < mouseActiveUntil) return;

  if (data.rightHandVisible && data.ndc) {
    lastTrackingNDC = data.ndc;
    pointerNDC.set(data.ndc.x, data.ndc.y);
    useMousePointer = false;
  } else if (!useMousePointer) {
    lastTrackingNDC = null;
  }
}

function updatePointerFromMouse(event) {
  if (!sceneApi?.renderer) return;

  const rect = sceneApi.renderer.domElement.getBoundingClientRect();
  pointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  lastTrackingNDC = { x: pointerNDC.x, y: pointerNDC.y };
  mouseActiveUntil = Date.now() + 2000;
  useMousePointer = true;
}

function onMouseMove(event) {
  if (!isRunning) return;
  updatePointerFromMouse(event);
}

function onMouseLeave() {
  if (useMousePointer) lastTrackingNDC = null;
}

function onKeyDown(event) {
  if (isRunning && event.key === 'Escape') executeAction('ZOOM_RESET', 'mouse');
}

function onMouseClick(event) {
  if (!isRunning) return;
  updatePointerFromMouse(event);
  updateRaycastHighlight();

  if (hoveredPlanet) {
    executeAction('PLANET_INFO', 'mouse');
  }
}

function onMouseWheel(event) {
  if (!isRunning) return;
  event.preventDefault();
  updatePointerFromMouse(event);
  pulseZoom(event.deltaY < 0 ? 10 : -10);
}

/** Pan only from the border; anywhere else the planets would run from the pointer. */
function isNearEdge(ndc) {
  return Math.max(Math.abs(ndc.x), Math.abs(ndc.y)) > EDGE_PAN_ZONE;
}

function captureAimOffset() {
  if (!lastTrackingNDC || !sceneApi) return null;
  const clampedNDC = new THREE.Vector2(
    pointerNDC.x,
    THREE.MathUtils.clamp(pointerNDC.y, -0.7, 0.7)
  );
  currentAimOffset.copy(
    computeAimOffset(sceneApi.camera, raycaster, clampedNDC, sceneApi.planetMeshes)
  );
  return currentAimOffset;
}

function pulseZoom(amount) {
  if (!sceneApi || isGestureZoomBlocked()) return;

  applyGestureZoom(sceneApi.camera, amount, captureAimOffset());
  maintainCameraLook(sceneApi.camera);
}

function setupMouseControls() {
  const canvas = sceneApi.renderer.domElement;
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mouseleave', onMouseLeave);
  canvas.addEventListener('click', onMouseClick);
  canvas.addEventListener('wheel', onMouseWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);

  topRightControls?.classList.remove('hidden');
  mouseToolbar?.querySelectorAll('button[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      executeAction(btn.dataset.action, 'mouse');
    });
  });
}

function updateRaycastHighlight() {
  if (!sceneApi || !lastTrackingNDC) {
    if (hoveredPlanet) {
      highlightPlanet(hoveredPlanet, false);
      hoveredPlanet = null;
    }
    return;
  }

  raycaster.setFromCamera(pointerNDC, sceneApi.camera);
  const visibleBodies = sceneApi.bodyMeshes.filter((mesh) => mesh.visible);
  const hits = raycaster.intersectObjects(visibleBodies, false);
  const next = hits.length > 0 ? hits[0].object : null;

  if (next !== hoveredPlanet) {
    if (hoveredPlanet) highlightPlanet(hoveredPlanet, false);
    if (next) highlightPlanet(next, true);
    hoveredPlanet = next;

    const planetName = next?.userData?.name || null;
    if (planetName && planetName !== lastLoggedPlanet) {
      const channel = useMousePointer ? 'mouse' : 'gesture';
      logAction(channel, `Seleccionado: ${planetName}`);
      lastLoggedPlanet = planetName;
    } else if (!planetName) {
      lastLoggedPlanet = null;
    }
  }
}

function executeAction(action, source = 'voice', transcript = '') {
  if (source === 'voice' && transcript && action !== 'PLANET_INFO') {
    logAction('voice', `"${transcript}"`, action);
  } else if ((source === 'mouse' || source === 'help') && action !== 'PLANET_INFO') {
    logAction('mouse', getActionLabel(action));
  }

  const voiceConfirm = source === 'voice';

  switch (action) {
    case 'HELP_SHOW':
      showHelp();
      break;
    case 'HELP_HIDE':
      hideHelp();
      break;
    case 'TIME_PAUSE':
      setTimeScale(0);
      refreshStatus();
      if (voiceConfirm) speak('Simulación pausada.');
      break;
    case 'TIME_RESUME':
      setTimeScale(1);
      refreshStatus();
      if (voiceConfirm) speak('Tiempo normal.');
      break;
    case 'TIME_FAST': {
      const scale = adjustTimeScale(0.5);
      refreshStatus();
      if (voiceConfirm) speak(timeScaleVoiceLine(scale));
      break;
    }
    case 'TIME_SLOW': {
      const scale = adjustTimeScale(-0.5);
      refreshStatus();
      if (voiceConfirm) speak(timeScaleVoiceLine(scale));
      break;
    }
    case 'ORBITS_SHOW':
      applyOrbitsVisible(sceneApi.orbitLines, true);
      if (voiceConfirm) speak('Órbitas visibles.');
      break;
    case 'ORBITS_HIDE':
      applyOrbitsVisible(sceneApi.orbitLines, false);
      if (voiceConfirm) speak('Órbitas ocultas.');
      break;
    case 'PLANET_INFO':
      if (!hoveredPlanet) {
        if (voiceConfirm) speak('Apunta o haz clic en el Sol o en un planeta primero.');
        else logAction('system', 'Sin cuerpo seleccionado');
        return;
      }
      showPlanetInfo(hoveredPlanet, source, transcript);
      break;
    case 'ZOOM_IN':
      pulseZoom(14);
      break;
    case 'ZOOM_OUT':
      pulseZoom(-14);
      break;
    case 'ZOOM_RESET':
      hidePlanetCards();
      resetZoomView(sceneApi.camera);
      if (voiceConfirm) speak('Zoom restablecido. El Sol vuelve a ser el centro.');
      break;
    case 'MUTE_TOGGLE':
      toggleMute();
      break;
    default:
      break;
  }
}

function toggleMute() {
  isMuted = !isMuted;
  setMuted(isMuted);
  const button = mouseToolbar?.querySelector('[data-action="MUTE_TOGGLE"]');
  if (!button) return;
  button.textContent = isMuted ? '🔇' : '🔊';
  button.title = isMuted ? 'Activar la voz' : 'Silenciar la voz';
  button.setAttribute('aria-label', button.title);
}

function showPlanetInfo(planetMesh, source, transcript = '') {
  const name = planetMesh.userData.name;
  hidePlanetCards();
  zoomVelocity = 0;
  animateCameraTo(sceneApi.camera, planetMesh);

  if (source === 'voice' && transcript) {
    logAction('voice', `"${transcript}" → ${name}`, 'PLANET_INFO');
  } else {
    logAction('system', `Info → ${name}`);
  }

  speak(getPlanetIntro(name), { interrupt: true });
}

function executePlanetTopic(topic, source, transcript = '') {
  const planet = getFollowedPlanetName();
  if (!planet || !topic || !isPlanetFollowTracking()) {
    if (source === 'voice') {
      speak('Primero selecciona el Sol o un planeta y espera a que termine el acercamiento.');
    }
    return;
  }

  const speech = getPlanetTopicSpeech(planet, topic.id);
  if (!speech) return;

  highlightCard(topic.id);

  if (source === 'voice' && transcript) {
    logAction('voice', `"${transcript}" → ${topic.label}`, 'PLANET_TOPIC');
  } else {
    logAction('mouse', `${topic.label} (${planet})`, 'PLANET_TOPIC');
  }

  speak(speech, { interrupt: true });
}

function registerTopicHandlers() {
  setPlanetTopicMatcher((text) => {
    const name = getFollowedPlanetName();
    if (!name || !isPlanetFollowTracking()) return null;
    return matchPlanetTopic(text, name);
  });

  initPlanetCards((topicId, cardSource) => {
    const planet = getFollowedPlanetName();
    const topics = getPlanetTopics(planet);
    const topic = topics.find((t) => t.id === topicId);
    if (topic) executePlanetTopic(topic, cardSource);
  });

  const actions = [
    'HELP_SHOW', 'HELP_HIDE',
    'TIME_PAUSE', 'TIME_RESUME', 'TIME_FAST', 'TIME_SLOW',
    'ORBITS_SHOW', 'ORBITS_HIDE', 'PLANET_INFO', 'ZOOM_RESET',
  ];
  for (const action of actions) {
    onCommand(action, (transcript) => executeAction(action, 'voice', transcript));
  }

  onCommand('PLANET_TOPIC', (transcript, topic) => {
    executePlanetTopic(topic, 'voice', transcript);
  });
}

function renderLoop() {
  requestAnimationFrame(renderLoop);

  const delta = clock.getDelta();
  sceneApi.update(delta);

  updateRaycastHighlight();

  if (zoomVelocity !== 0 && !isGestureZoomBlocked()) {
    applyGestureZoom(sceneApi.camera, zoomVelocity * delta, captureAimOffset());

    const now = Date.now();
    if (now - lastZoomLogTime > 800) {
      const label = hoveredPlanet?.userData?.name ?? 'centro';
      const dir = zoomVelocity > 0 ? 'acercar' : 'alejar';
      logAction('gesture', `Zoom ${dir} (sesgo → ${label})`);
      lastZoomLogTime = now;
    }
  } else {
    if (lastTrackingNDC && isNearEdge(pointerNDC)) {
      nudgeLookTowardAim(captureAimOffset());
    }
    maintainCameraLook(sceneApi.camera);
  }

  if (isPlanetFollowTracking()) {
    const name = getFollowedPlanetName();
    if (getActivePlanetName() !== name) showPlanetCards(name, getPlanetTopics(name));
    updatePlanetCards(sceneApi.camera, sceneApi.renderer, getFollowedPlanetMesh());
  } else if (getActivePlanetName()) {
    hidePlanetCards();
  }

  sceneApi.render();
}

function onResize() {
  sceneApi?.resize();
}

/** The scene is alive from the first moment; the start panel only adds inputs. */
function startScene() {
  sceneApi = createScene(canvasContainer);
  clock = new THREE.Clock();
  raycaster = new THREE.Raycaster();
  window.addEventListener('resize', onResize);
  renderLoop();
}

/**
 * Ask for camera and microphone, together or with whichever exists. Must be the
 * first await after the click: Chrome only shows the dialog inside the gesture.
 */
async function requestMediaAccess() {
  if (!navigator.mediaDevices?.getUserMedia) {
    return {
      stream: null,
      problem:
        'La cámara y el micrófono necesitan HTTPS o http://localhost. Puedes seguir con el ratón.',
    };
  }

  const video = { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' };
  let lastError = null;
  for (const constraints of [{ video, audio: true }, { video }, { audio: true }]) {
    try {
      return { stream: await navigator.mediaDevices.getUserMedia(constraints), problem: null };
    } catch (err) {
      lastError = err;
      if (err.name === 'NotAllowedError') break;
    }
  }

  const problem =
    lastError.name === 'NotAllowedError'
      ? 'Sin permiso de cámara y micrófono: sigues con el ratón. Para cambiarlo, usa el icono ' +
        'junto a la dirección de la página y recarga.'
      : 'No se ha encontrado cámara ni micrófono. Puedes seguir con el ratón.';
  return { stream: null, problem };
}

function initVoiceOutput() {
  initSpeech({
    onStatusChange: setVoiceStatus,
    onTranscript: (text, isFinal) => setVoiceInput(text, isFinal),
    onSpeak: (text) => setVoiceOutput(text),
    onWake: () => logAction('voice', 'Explorador — 10 s para tu comando'),
    onPassiveCommand: (text) => logAction('voice', `"${text}" — di "explorador" primero`),
    onUnrecognized: (text) => {
      logAction('voice', `"${text}" (casi reconocido, prueba de nuevo)`);
    },
    onError: (err, isFatal) => {
      logAction('system', `Error de voz: ${err}`);
      if (isFatal) {
        isVoiceInputOn = false;
        showError('El reconocimiento de voz no responde. Usa Chrome o Edge, o sigue con el ratón.');
      }
    },
  });
}

async function startHandTracking() {
  try {
    const { initTracking } = await import('./tracking.js');
    await initTracking(webcam, gestureCursor, onTrackingUpdate);
    logAction('system', 'Seguimiento de manos listo');
  } catch (err) {
    console.error('Tracking init failed:', err);
    showError('Gestos no disponibles. El resto sigue activo.');
  }
}

async function startSystem(withSensors) {
  if (isStarting || isRunning || !sceneApi) return;
  isStarting = true;
  clearError();
  btnStart.disabled = true;
  btnMouse.disabled = true;

  let stream = null;
  if (withSensors) {
    btnStart.textContent = 'Esperando permiso...';
    const access = await requestMediaAccess();
    stream = access.stream;
    if (access.problem) showError(access.problem);
  }
  const hasCamera = !!stream?.getVideoTracks().length;
  const hasMicrophone = !!stream?.getAudioTracks().length;

  isRunning = true;
  isStarting = false;
  startPanel.classList.add('hidden');
  registerTopicHandlers();
  initVoiceOutput();
  setupMouseControls();
  showHelpChrome();
  showPanel();
  logAction('system', 'Sistema iniciado');

  // The microphone was only opened to get the permission: recognition opens its own
  stream?.getAudioTracks().forEach((track) => track.stop());

  isVoiceInputOn = hasMicrophone && startListening();
  if (hasMicrophone && !isVoiceInputOn) {
    showError('Este navegador no reconoce voz. Usa Chrome o Edge.');
  }
  setVoiceStatus('passive');

  if (hasCamera) {
    webcam.srcObject = new MediaStream(stream.getVideoTracks());
    webcamContainer.classList.remove('hidden');
    await webcam.play();
    startHandTracking();
  }

  speak(
    isVoiceInputOn
      ? 'Di explorador y luego tu comando. Por ejemplo: explorador, mostrar ayuda.'
      : 'Haz clic en el Sol o en un planeta para acercarte.'
  );
}

try {
  startScene();
  btnStart.addEventListener('click', () => startSystem(true));
  btnMouse.addEventListener('click', () => startSystem(false));
} catch (err) {
  console.error('Scene init failed:', err);
  startPanel.classList.add('hidden');
  showError('Este navegador no puede mostrar gráficos 3D (WebGL 2).');
}

window.addEventListener('error', (event) => {
  console.error(event.error || event.message);
  showError(`Error: ${event.message}`);
});

window.addEventListener('unhandledrejection', (event) => {
  console.error(event.reason);
  showError(`Error: ${event.reason?.message || event.reason}`);
});
