/**
 * handPoses.js — From MediaPipe landmarks to pointer and zoom poses
 *
 * Pure geometry: no camera and no MediaPipe import, so it runs in Node tests.
 */

const FINGER_JOINTS = [
  [8, 6],
  [12, 10],
  [16, 14],
  [20, 18],
];

export function landmarkToNDC(landmark) {
  const mirroredX = 1 - landmark.x;
  const ndcX = mirroredX * 2 - 1;
  const ndcY = -(landmark.y * 2 - 1);
  return { x: ndcX, y: ndcY };
}

export function ndcToScreen(ndc, width, height) {
  return {
    x: ((ndc.x + 1) / 2) * width,
    y: ((1 - ndc.y) / 2) * height,
  };
}

function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function fingerExtension(landmarks, tipIdx, pipIdx) {
  const wrist = landmarks[0];
  const tipDist = dist(landmarks[tipIdx], wrist);
  const pipDist = dist(landmarks[pipIdx], wrist);
  return tipDist / Math.max(pipDist, 0.001);
}

function countExtendedFingers(landmarks, threshold = 1.1) {
  return FINGER_JOINTS.filter(
    ([tip, pip]) => fingerExtension(landmarks, tip, pip) > threshold
  ).length;
}

function countCurledFingers(landmarks, threshold = 1.12) {
  return FINGER_JOINTS.filter(
    ([tip, pip]) => fingerExtension(landmarks, tip, pip) < threshold
  ).length;
}

function readFingerExtensions(landmarks) {
  return {
    index: fingerExtension(landmarks, 8, 6),
    middle: fingerExtension(landmarks, 12, 10),
    ring: fingerExtension(landmarks, 16, 14),
    pinky: fingerExtension(landmarks, 20, 18),
  };
}

/**
 * Left-hand zoom poses (priority: fist → zoom-out → palm).
 * fist = pause | palm = zoom in | zoom-out = ✌️ peace or index only
 */
export function detectLeftPose(landmarks) {
  const f = readFingerExtensions(landmarks);

  if (countCurledFingers(landmarks, 1.1) >= 3) return 'fist';
  if (f.middle < 1.08 && f.ring < 1.08 && f.pinky < 1.08 && f.index < 1.12) {
    return 'fist';
  }

  const isPeace =
    f.index > 1.04 &&
    f.middle > 1.04 &&
    f.ring < 1.22 &&
    f.pinky < 1.22;

  const isIndexOnly =
    f.index > 1.06 &&
    f.middle < 1.16 &&
    f.ring < 1.18 &&
    f.pinky < 1.18;

  if (isPeace || isIndexOnly) return 'zoom-out';

  const isPalm =
    countExtendedFingers(landmarks, 1.06) >= 3 &&
    (f.ring > 1.05 || f.pinky > 1.05);

  if (isPalm) return 'palm';

  return 'none';
}

/**
 * Which hand points and which one zooms. MediaPipe's label decides; when it is
 * missing, or both hands got the same one, position does: the camera image is
 * not mirrored, so the user's right hand appears on its left side (lower x).
 */
export function splitHands(results) {
  const hands = (results.landmarks ?? []).map((landmarks, i) => ({
    landmarks,
    label: results.handedness?.[i]?.[0]?.categoryName ?? '',
  }));

  if (hands.length === 0) return { rightHand: null, leftHand: null };

  if (hands.length === 1) {
    const [{ landmarks, label }] = hands;
    const isRight = label ? label === 'Right' : landmarks[0].x < 0.5;
    return isRight
      ? { rightHand: landmarks, leftHand: null }
      : { rightHand: null, leftHand: landmarks };
  }

  const right = hands.filter((hand) => hand.label === 'Right');
  const left = hands.filter((hand) => hand.label === 'Left');
  if (right.length === 1 && left.length === 1) {
    return { rightHand: right[0].landmarks, leftHand: left[0].landmarks };
  }

  const byX = [...hands].sort((a, b) => a.landmarks[0].x - b.landmarks[0].x);
  return { rightHand: byX[0].landmarks, leftHand: byX[byX.length - 1].landmarks };
}
