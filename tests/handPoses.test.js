import assert from 'node:assert/strict';
import test from 'node:test';

import { detectLeftPose, landmarkToNDC, ndcToScreen, splitHands } from '../js/handPoses.js';

/** A schematic hand: the wrist, and each finger straight (1) or folded (0). */
function hand({ index, middle, ring, pinky }, wristX = 0.5) {
  const landmarks = Array.from({ length: 21 }, () => ({ x: wristX, y: 0.9 }));
  [index, middle, ring, pinky].forEach((straight, finger) => {
    const pip = 6 + finger * 4;
    const x = wristX - 0.06 + finger * 0.04;
    landmarks[pip] = { x, y: 0.6 };
    landmarks[pip + 2] = { x, y: straight ? 0.45 : 0.7 };
  });
  return landmarks;
}

const PALM = { index: 1, middle: 1, ring: 1, pinky: 1 };
const FIST = { index: 0, middle: 0, ring: 0, pinky: 0 };
const PEACE = { index: 1, middle: 1, ring: 0, pinky: 0 };

const results = (...hands) => ({
  landmarks: hands.map(([landmarks]) => landmarks),
  handedness: hands.map(([, label]) => (label ? [{ categoryName: label }] : [])),
});

test('zoom poses', () => {
  assert.equal(detectLeftPose(hand(PALM)), 'palm');
  assert.equal(detectLeftPose(hand(PEACE)), 'zoom-out');
  assert.equal(detectLeftPose(hand(FIST)), 'fist');
});

test('one hand is only one hand, wherever it is', () => {
  for (const x of [0.2, 0.8]) {
    const only = hand(PALM, x);
    assert.deepEqual(splitHands(results([only, 'Left'])), { rightHand: null, leftHand: only });
    assert.deepEqual(splitHands(results([only, 'Right'])), { rightHand: only, leftHand: null });
  }
});

test('position decides when the labels are missing or repeated', () => {
  const a = hand(PALM, 0.8);
  const b = hand(PALM, 0.2);
  for (const label of ['Right', 'Left', '']) {
    assert.deepEqual(splitHands(results([a, label], [b, label])), { rightHand: b, leftHand: a });
  }
  assert.equal(splitHands(results([b, ''])).rightHand, b);
});

test('no hands', () => {
  assert.deepEqual(splitHands({ landmarks: [] }), { rightHand: null, leftHand: null });
  assert.deepEqual(splitHands({}), { rightHand: null, leftHand: null });
});

test('the cursor is mirrored, like looking in a mirror', () => {
  const ndc = landmarkToNDC({ x: 0.25, y: 0.25 });
  assert.deepEqual(ndc, { x: 0.5, y: 0.5 });
  assert.deepEqual(ndcToScreen(ndc, 1000, 800), { x: 750, y: 200 });
});
