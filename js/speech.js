/**
 * speech.js — Web Speech API: recognition with a wake word, and spoken replies
 */

import { containsWakeWord, mightBeCommand, parseCommand, stripWakeWord } from './commands.js';

let recognition = null;
let commandHandlers = new Map();
let isListening = false;
let isSpeaking = false;
let onTranscriptCallback = null;
let onSpeakCallback = null;
let onUnrecognizedCallback = null;
let onErrorCallback = null;
let lastUnrecognizedLog = 0;
let speakGeneration = 0;
let voicesReady = false;
let cachedSpanishVoice = null;
let speechEngineReady = false;
let speechReadyPromise = null;
let speakQueue = [];
let isProcessingSpeakQueue = false;
let finishCurrentUtterance = null;
let isMuted = false;
let networkErrors = 0;
let planetTopicMatcher = null;
let onStatusChangeCallback = null;
let onWakeCallback = null;
let onPassiveCommandCallback = null;

const WAKE_WINDOW_MS = 10000;
const MAX_NETWORK_ERRORS = 3;
const FATAL_ERRORS = ['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'];
let wakeActiveUntil = 0;
let wakeTimeoutId = null;
let lastPassiveHintLog = 0;

function pickSpanishVoice() {
  if (cachedSpanishVoice) return cachedSpanishVoice;
  const voices = window.speechSynthesis?.getVoices() || [];
  cachedSpanishVoice =
    voices.find((v) => v.lang === 'es-ES') ||
    voices.find((v) => v.lang.startsWith('es')) ||
    null;
  return cachedSpanishVoice;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitWithResume(ms, generation) {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    if (generation !== speakGeneration) return false;
    if (window.speechSynthesis?.paused) {
      window.speechSynthesis.resume();
    }
    await sleep(40);
  }
  return generation === speakGeneration;
}

async function primeSpeechPipeline() {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.resume();
  await new Promise((resolve) => requestAnimationFrame(resolve));
  await new Promise((resolve) => requestAnimationFrame(resolve));
  await sleep(60);
}

function formatUtteranceText(text, options = {}) {
  const trimmed = text.trim();
  if (options.noLeadIn) return trimmed;
  return `…, ${trimmed}`;
}

export function prepareSpeechSynthesis() {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) {
      resolve();
      return;
    }

    const markReady = () => {
      voicesReady = window.speechSynthesis.getVoices().length > 0;
      if (voicesReady) pickSpanishVoice();
      resolve();
    };

    markReady();
    if (voicesReady) return;

    window.speechSynthesis.onvoiceschanged = markReady;
    setTimeout(markReady, 900);
  });
}

function warmUpSpeechEngine() {
  if (!window.speechSynthesis) return Promise.resolve();

  return new Promise((resolve) => {
    window.speechSynthesis.resume();

    const warmup = new SpeechSynthesisUtterance('Listo.');
    warmup.volume = 0.02;
    warmup.rate = 1;
    warmup.lang = 'es-ES';
    const voice = pickSpanishVoice();
    if (voice) warmup.voice = voice;

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    warmup.onend = finish;
    warmup.onerror = finish;
    window.speechSynthesis.speak(warmup);
    setTimeout(finish, 700);
  });
}

export async function ensureSpeechReady() {
  if (speechEngineReady) return;
  if (speechReadyPromise) return speechReadyPromise;

  speechReadyPromise = (async () => {
    await prepareSpeechSynthesis();
    await primeSpeechPipeline();
    await warmUpSpeechEngine();
    await sleep(180);
    await warmUpSpeechEngine();
    await sleep(120);
    speechEngineReady = true;
  })();

  return speechReadyPromise;
}

export function setPlanetTopicMatcher(matcher) {
  planetTopicMatcher = matcher;
}

export function isWakeWindowActive() {
  return Date.now() < wakeActiveUntil;
}

function updateVoiceStatus(status) {
  if (onStatusChangeCallback) onStatusChangeCallback(status);
}

function deactivateWakeWindow() {
  wakeActiveUntil = 0;
  clearTimeout(wakeTimeoutId);
  wakeTimeoutId = null;
  if (!isSpeaking) updateVoiceStatus('passive');
}

function activateWakeWindow() {
  wakeActiveUntil = Date.now() + WAKE_WINDOW_MS;
  clearTimeout(wakeTimeoutId);
  wakeTimeoutId = setTimeout(deactivateWakeWindow, WAKE_WINDOW_MS);
  updateVoiceStatus('active');
}

function renewWakeWindow() {
  activateWakeWindow();
}

function notifyWakeActivated() {
  if (onWakeCallback) onWakeCallback();
}

function restartRecognition(delayMs = 120) {
  if (!isListening || !recognition || isSpeaking) return;

  setTimeout(() => {
    if (!isListening || isSpeaking) return;
    try {
      recognition.start();
    } catch {
      // Already running
    }
  }, delayMs);
}

export function onCommand(action, handler) {
  commandHandlers.set(action, handler);
}

function stopRecognitionForSpeech() {
  if (!recognition) return;
  try {
    recognition.stop();
  } catch {
    // ignore
  }
}

async function speakUtteranceOnce(text, options = {}) {
  if (!window.speechSynthesis) return;

  const generation = ++speakGeneration;
  const freshStart = options.freshStart !== false;
  const delayMs = options.delayMs ?? (freshStart ? 280 : 40);

  if (freshStart && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
    window.speechSynthesis.cancel();
    await sleep(100);
  }

  const ready = await waitWithResume(delayMs, generation);
  if (!ready) return;

  await primeSpeechPipeline();
  if (generation !== speakGeneration) return;

  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(formatUtteranceText(text, options));
    utterance.lang = options.lang || 'es-ES';
    utterance.rate = options.rate ?? 0.88;
    utterance.pitch = options.pitch ?? 1;
    utterance.volume = options.volume ?? 1;

    const voice = pickSpanishVoice();
    if (voice) utterance.voice = voice;

    const wasAwake = isWakeWindowActive();
    let started = false;
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      clearTimeout(timeout);
      finishCurrentUtterance = null;
      isSpeaking = false;
      // The microphone is off during the reply: give the user the full window back
      if (wasAwake) activateWakeWindow();
      else updateVoiceStatus('passive');
      restartRecognition(450);
      resolve();
    };
    finishCurrentUtterance = finish;

    utterance.onstart = () => {
      if (settled) return;
      started = true;
      isSpeaking = true;
      updateVoiceStatus('speaking');
      stopRecognitionForSpeech();
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    const watchdog = setTimeout(() => {
      if (started) return;
      window.speechSynthesis.resume();
      if (!window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
        window.speechSynthesis.speak(utterance);
      }
    }, 200);

    // Browsers without voices may never fire onend: do not block the queue
    const timeout = setTimeout(finish, 6000 + text.length * 120);

    window.speechSynthesis.resume();
    window.speechSynthesis.speak(utterance);
  });
}

async function processSpeakQueue() {
  if (isProcessingSpeakQueue) return;
  isProcessingSpeakQueue = true;

  await ensureSpeechReady();

  while (speakQueue.length > 0) {
    const item = speakQueue.shift();
    await speakUtteranceOnce(item.text, {
      ...item.options,
      freshStart: item.freshStart,
    });
  }

  isProcessingSpeakQueue = false;
}

/** Silence the current reply and drop the ones waiting. */
function cancelSpeech() {
  speakQueue = [];
  speakGeneration++;
  window.speechSynthesis?.cancel();
  finishCurrentUtterance?.();
}

/** With { interrupt: true } the new text replaces whatever is being said. */
export function speak(text, options = {}) {
  if (onSpeakCallback) onSpeakCallback(text);
  if (options.interrupt) cancelSpeech();
  if (!window.speechSynthesis || isMuted) return;

  const freshStart = speakQueue.length === 0 && !isProcessingSpeakQueue;
  speakQueue.push({ text, options, freshStart });
  processSpeakQueue();
}

export function setMuted(muted) {
  isMuted = muted;
  if (muted) cancelSpeech();
}

function tryParseFromResult(result) {
  for (let j = 0; j < result.length; j++) {
    const action = parseCommand(result[j].transcript);
    if (action) return { action, transcript: result[j].transcript.trim() };
  }
  return null;
}

function dispatchCommand(handler, transcript, payload) {
  renewWakeWindow();
  handler(transcript, payload);
}

/** Connect the callbacks. Enough for spoken replies, without the microphone. */
export function initSpeech(callbacks = {}) {
  const { onStatusChange, onTranscript, onSpeak, onUnrecognized, onError, onWake, onPassiveCommand } =
    callbacks;
  onStatusChangeCallback = onStatusChange;
  onTranscriptCallback = onTranscript;
  onSpeakCallback = onSpeak;
  onUnrecognizedCallback = onUnrecognized;
  onErrorCallback = onError;
  onWakeCallback = onWake;
  onPassiveCommandCallback = onPassiveCommand;
}

/** Start listening. Returns false when the browser has no speech recognition. */
export function startListening() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    console.warn('SpeechRecognition not supported in this browser.');
    return false;
  }

  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'es-ES';
  recognition.maxAlternatives = 5;

  recognition.onresult = (event) => {
    networkErrors = 0;
    let interim = '';
    let finalText = '';

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      if (result.isFinal) {
        finalText += result[0].transcript;
      } else {
        interim += result[0].transcript;
      }
    }

    const display = (finalText || interim).trim();
    if (onTranscriptCallback && display) {
      onTranscriptCallback(display, !!finalText);
    }

    if (!finalText || isSpeaking) return;

    let commandText = finalText.trim();

    if (containsWakeWord(commandText)) {
      activateWakeWindow();
      const remainder = stripWakeWord(commandText);
      if (!remainder) {
        notifyWakeActivated();
        return;
      }
      commandText = remainder;
    } else if (!isWakeWindowActive()) {
      if (mightBeCommand(commandText)) {
        const now = Date.now();
        if (now - lastPassiveHintLog > 3000 && onPassiveCommandCallback) {
          lastPassiveHintLog = now;
          onPassiveCommandCallback(commandText);
        }
      }
      return;
    }

    if (planetTopicMatcher) {
      const topic = planetTopicMatcher(commandText);
      if (topic && commandHandlers.has('PLANET_TOPIC')) {
        dispatchCommand(commandHandlers.get('PLANET_TOPIC'), commandText, topic);
        return;
      }
    }

    let parsed = null;
    const directAction = parseCommand(commandText);
    if (directAction) {
      parsed = { action: directAction, transcript: commandText };
    } else {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (!event.results[i].isFinal) continue;
        parsed = tryParseFromResult(event.results[i]);
        if (parsed) {
          if (containsWakeWord(parsed.transcript)) {
            parsed.transcript = stripWakeWord(parsed.transcript);
          }
          break;
        }
      }
    }

    if (parsed && commandHandlers.has(parsed.action)) {
      dispatchCommand(commandHandlers.get(parsed.action), parsed.transcript, parsed.action);
      return;
    }

    if (onUnrecognizedCallback && mightBeCommand(commandText)) {
      const now = Date.now();
      if (now - lastUnrecognizedLog > 2500) {
        lastUnrecognizedLog = now;
        onUnrecognizedCallback(commandText);
      }
    }
  };

  recognition.onend = () => restartRecognition(150);

  recognition.onerror = (event) => {
    if (event.error === 'no-speech' || event.error === 'aborted') {
      restartRecognition(300);
      return;
    }

    // Chromium builds without Google's speech service fail with 'network' forever
    if (event.error === 'network') networkErrors++;
    const isFatal = FATAL_ERRORS.includes(event.error) || networkErrors >= MAX_NETWORK_ERRORS;
    if (isFatal) {
      isListening = false;
      deactivateWakeWindow();
      updateVoiceStatus('error');
    }
    onErrorCallback?.(event.error, isFatal);
  };

  recognition.onstart = () => {
    if (!isSpeaking) updateVoiceStatus(isWakeWindowActive() ? 'active' : 'passive');
  };

  ensureSpeechReady().catch(() => {});

  isListening = true;
  try {
    recognition.start();
  } catch {
    restartRecognition(300);
  }

  return true;
}
