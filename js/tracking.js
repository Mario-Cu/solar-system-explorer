/**
 * tracking.js — MediaPipe HandLandmarker (bimanual)
 *
 * Right hand → pointing (smoothed cursor)
 * Left hand  → zoom (palm = in, peace/index = out, fist = pause)
 */

import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { detectLeftPose, landmarkToNDC, ndcToScreen, splitHands } from './handPoses.js';

const WASM_ROOT = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const INDEX_TIP = 8;
const CURSOR_SMOOTHING = 0.18;
const HAND_MISS_GRACE = 8;
const ZOOM_IN_SPEED = 32;
const ZOOM_OUT_SPEED = -32;

let handLandmarker = null;
let lastTimestamp = -1;
let onTrackingCallback = null;
let cursorElement = null;
let isRunning = false;

let smoothedNdc = { x: 0, y: 0 };
let hasSmoothedNdc = false;
let rightHandMisses = 0;
let stableLeftPose = 'none';

let pendingLeftPose = 'none';
let leftPoseFrames = 0;

function updateLeftPose(rawPose) {
  if (rawPose === stableLeftPose) return stableLeftPose;

  const framesNeeded = rawPose === 'fist' ? 2 : 1;

  if (rawPose === pendingLeftPose) {
    leftPoseFrames++;
    if (leftPoseFrames >= framesNeeded) {
      stableLeftPose = rawPose;
      leftPoseFrames = 0;
    }
  } else {
    pendingLeftPose = rawPose;
    leftPoseFrames = 1;
  }

  return stableLeftPose;
}

function smoothNdc(target) {
  if (!hasSmoothedNdc) {
    smoothedNdc.x = target.x;
    smoothedNdc.y = target.y;
    hasSmoothedNdc = true;
    return { x: smoothedNdc.x, y: smoothedNdc.y };
  }

  smoothedNdc.x += (target.x - smoothedNdc.x) * CURSOR_SMOOTHING;
  smoothedNdc.y += (target.y - smoothedNdc.y) * CURSOR_SMOOTHING;
  return { x: smoothedNdc.x, y: smoothedNdc.y };
}

function updateCursor(screen, visible) {
  if (!cursorElement) return;

  cursorElement.classList.remove('hidden', 'mode-point');

  if (!visible) {
    cursorElement.classList.add('hidden');
    return;
  }

  cursorElement.style.left = `${screen.x}px`;
  cursorElement.style.top = `${screen.y}px`;
  cursorElement.classList.add('mode-point');
}

async function processFrame(video) {
  if (!handLandmarker || !isRunning || video.readyState < 2) return;

  const now = performance.now();
  if (now <= lastTimestamp) return;
  lastTimestamp = now;

  const results = handLandmarker.detectForVideo(video, now);
  const { rightHand, leftHand } = splitHands(results);

  let ndc = null;
  let screen = null;
  let rightVisible = false;
  let leftPose = 'none';
  let zoomVelocity = 0;

  if (rightHand) {
    rightHandMisses = 0;
    const rawNdc = landmarkToNDC(rightHand[INDEX_TIP]);
    ndc = smoothNdc(rawNdc);
    screen = ndcToScreen(ndc, window.innerWidth, window.innerHeight);
    rightVisible = true;
    updateCursor(screen, true);
  } else if (rightHandMisses < HAND_MISS_GRACE && hasSmoothedNdc) {
    rightHandMisses++;
    ndc = { x: smoothedNdc.x, y: smoothedNdc.y };
    screen = ndcToScreen(ndc, window.innerWidth, window.innerHeight);
    rightVisible = true;
    updateCursor(screen, true);
  } else {
    rightHandMisses = 0;
    hasSmoothedNdc = false;
    updateCursor({ x: 0, y: 0 }, false);
  }

  if (leftHand) {
    const rawPose = detectLeftPose(leftHand);
    leftPose = updateLeftPose(rawPose);
    if (leftPose === 'palm') zoomVelocity = ZOOM_IN_SPEED;
    else if (leftPose === 'zoom-out') zoomVelocity = ZOOM_OUT_SPEED;
  } else if (stableLeftPose !== 'none') {
    leftPose = updateLeftPose('none');
  }

  if (onTrackingCallback) {
    onTrackingCallback({
      rightHandVisible: rightVisible,
      leftHandPose: leftPose,
      ndc,
      screen,
      zoomVelocity,
    });
  }
}

function trackingLoop(video) {
  if (!isRunning) return;
  processFrame(video);
  requestAnimationFrame(() => trackingLoop(video));
}

/** videoElement must already be playing the camera stream. */
export async function initTracking(videoElement, cursorEl, onTracking) {
  cursorElement = cursorEl;
  onTrackingCallback = onTracking;
  hasSmoothedNdc = false;
  rightHandMisses = 0;
  stableLeftPose = 'none';
  pendingLeftPose = 'none';
  leftPoseFrames = 0;

  const vision = await FilesetResolver.forVisionTasks(WASM_ROOT);
  const landmarkerOptions = {
    baseOptions: {
      modelAssetPath: MODEL_URL,
      delegate: 'GPU',
    },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.55,
    minHandPresenceConfidence: 0.55,
    minTrackingConfidence: 0.55,
  };

  try {
    handLandmarker = await HandLandmarker.createFromOptions(vision, landmarkerOptions);
  } catch {
    landmarkerOptions.baseOptions.delegate = 'CPU';
    handLandmarker = await HandLandmarker.createFromOptions(vision, landmarkerOptions);
  }

  isRunning = true;
  trackingLoop(videoElement);
}
