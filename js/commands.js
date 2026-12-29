/**
 * commands.js — Wake word and fuzzy matching of voice commands
 *
 * Pure functions: no DOM and no Web Speech API, so they run in Node tests.
 */

import { hasWord, normalizeText } from './text.js';

const WAKE_WORD = 'explorador';

const COMMAND_RULES = [
  {
    action: 'HELP_HIDE',
    keywords: ['ocultar ayuda', 'cerrar ayuda', 'esconder ayuda', 'cierra ayuda'],
    minScore: 2,
  },
  {
    action: 'HELP_SHOW',
    keywords: ['mostrar ayuda', 'muestra ayuda', 'abrir ayuda', 'ver ayuda', 'ayuda', 'help'],
    minScore: 2,
  },
  {
    action: 'PLANET_INFO',
    keywords: ['informacion', 'planeta', 'cuentame', 'datos'],
    minScore: 2,
    anyOf: ['informacion', 'info', 'dato', 'datos', 'cuenta', 'cuentame', 'hablame', 'dime', 'este'],
  },
  {
    action: 'TIME_SLOW',
    keywords: ['reducir tiempo', 'reducir', 'tiempo'],
    minScore: 2,
    anyOf: ['reducir', 'reduce', 'lento', 'despacio', 'lentamente', 'bajar', 'baja'],
  },
  {
    action: 'TIME_FAST',
    keywords: ['acelerar', 'tiempo'],
    minScore: 2,
    anyOf: ['acelerar', 'acelera', 'rapido', 'veloz', 'subir', 'sube'],
  },
  {
    action: 'ORBITS_SHOW',
    keywords: ['mostrar', 'orbitas'],
    minScore: 2,
    anyOf: ['mostrar', 'muestra', 'ver'],
  },
  {
    action: 'ORBITS_HIDE',
    keywords: ['ocultar', 'orbitas'],
    minScore: 2,
    anyOf: ['ocultar', 'esconder', 'oculta'],
  },
  {
    action: 'ZOOM_RESET',
    keywords: ['resetear zoom', 'resetear', 'zoom'],
    minScore: 2,
    anyOf: ['resetear', 'reset', 'restablecer', 'reiniciar', 'volver'],
  },
  {
    action: 'TIME_RESUME',
    keywords: ['reanudar', 'continuar', 'seguir', 'resume'],
    minScore: 1,
  },
  {
    action: 'TIME_PAUSE',
    keywords: ['pausar', 'pausa', 'detener', 'para', 'deten'],
    minScore: 1,
  },
];

const HINT_KEYWORDS = [
  'pausar', 'pausa', 'reanudar', 'continuar', 'acelerar', 'orbitas', 'orbita',
  'informacion', 'info', 'planeta', 'ayuda', 'mostrar', 'ocultar', 'cerrar',
  'tiempo', 'detener', 'muestra', 'ver', 'reducir', 'lento', 'despacio',
  'resetear', 'zoom', 'restablecer', 'subir', 'bajar',
];

export function containsWakeWord(transcript) {
  return hasWord(normalizeText(transcript), WAKE_WORD);
}

export function stripWakeWord(transcript) {
  return normalizeText(transcript)
    .split(' ')
    .filter((word) => !hasWord(word, WAKE_WORD))
    .join(' ');
}

function scoreRule(normalized, rule) {
  let score = 0;

  for (const kw of rule.keywords) {
    if (hasWord(normalized, kw)) score += 2;
  }

  if (rule.anyOf) {
    for (const alt of rule.anyOf) {
      if (hasWord(normalized, alt)) score += 1;
    }
  }

  if (rule.action === 'ORBITS_SHOW' || rule.action === 'ORBITS_HIDE') {
    const hasOrbit = hasWord(normalized, 'orbita') || hasWord(normalized, 'orbitas');
    if (!hasOrbit) return 0;
  }

  if (rule.action === 'HELP_HIDE') {
    const hideWords = ['ocultar', 'esconder', 'cerrar', 'cierra'];
    const hasHide = hideWords.some((k) => hasWord(normalized, k));
    const hasAyuda = hasWord(normalized, 'ayuda');
    if (hasHide && hasAyuda) score = Math.max(score, 8);
    else return 0;
  }

  if (rule.action === 'HELP_SHOW') {
    const showWords = ['mostrar', 'muestra', 'abrir', 'ver'];
    const hasShow = showWords.some((k) => hasWord(normalized, k));
    const hasAyuda = hasWord(normalized, 'ayuda') || hasWord(normalized, 'help');
    if (hasShow && hasAyuda) score = Math.max(score, 8);
    else if (hasAyuda || hasWord(normalized, 'help')) score = Math.max(score, 3);
    else return 0;
  }

  if (rule.action === 'PLANET_INFO') {
    const infoWords = ['informacion', 'info', 'dato', 'datos', 'cuenta', 'cuentame', 'hablame', 'dime', 'este'];
    const hasInfo = infoWords.some((k) => hasWord(normalized, k));
    const hasPlanet = hasWord(normalized, 'planeta');
    if (hasInfo && hasPlanet) score = Math.max(score, 4);
    else if (hasInfo) score = Math.max(score, 3);
    else score = Math.min(score, 1);
  }

  if (rule.action === 'TIME_SLOW') {
    const slowWords = ['reducir', 'reduce', 'lento', 'despacio', 'lentamente', 'bajar', 'baja'];
    const hasSlow = slowWords.some((k) => hasWord(normalized, k));
    const hasTiempo = hasWord(normalized, 'tiempo');
    if (hasSlow && hasTiempo) score = Math.max(score, 4);
    else if (hasSlow) score = Math.max(score, 3);
    else score = Math.min(score, 1);
  }

  if (rule.action === 'TIME_FAST') {
    const fastWords = ['acelerar', 'acelera', 'rapido', 'veloz', 'subir', 'sube'];
    const hasFast = fastWords.some((k) => hasWord(normalized, k));
    const hasTiempo = hasWord(normalized, 'tiempo');
    if (hasFast && hasTiempo) score = Math.max(score, 4);
    else if (hasFast) score = Math.max(score, 3);
    else score = Math.min(score, 1);
  }

  if (rule.action === 'ZOOM_RESET') {
    const resetWords = ['resetear', 'reset', 'restablecer', 'reiniciar', 'volver'];
    const hasReset = resetWords.some((k) => hasWord(normalized, k));
    const hasZoom = hasWord(normalized, 'zoom');
    if (hasReset && hasZoom) score = Math.max(score, 4);
    else if (hasReset) score = Math.max(score, 2);
    else score = Math.min(score, 1);
  }

  return score;
}

export function parseCommand(transcript) {
  const normalized = normalizeText(transcript);
  if (!normalized) return null;

  let bestAction = null;
  let bestScore = 0;

  for (const rule of COMMAND_RULES) {
    const score = scoreRule(normalized, rule);
    if (score >= rule.minScore && score > bestScore) {
      bestScore = score;
      bestAction = rule.action;
    }
  }

  return bestAction;
}

export function mightBeCommand(transcript) {
  const normalized = normalizeText(transcript);
  return HINT_KEYWORDS.some((kw) => hasWord(normalized, kw));
}
