import assert from 'node:assert/strict';
import test from 'node:test';

import {
  containsWakeWord,
  mightBeCommand,
  parseCommand,
  stripWakeWord,
} from '../js/commands.js';
import { levenshtein } from '../js/text.js';

const PHRASES = {
  HELP_SHOW: ['mostrar ayuda', 'ayuda', 'abrir ayuda'],
  HELP_HIDE: ['ocultar ayuda', 'cierra ayuda'],
  TIME_PAUSE: ['pausar', 'pausa', 'detener', 'para la simulación'],
  TIME_RESUME: ['reanudar', 'reanuda', 'continuar'],
  TIME_FAST: ['acelerar tiempo', 'acelera el tiempo', 'más rápido'],
  TIME_SLOW: ['reducir tiempo', 'más lento', 'despacio'],
  ORBITS_SHOW: ['mostrar órbitas', 'muestra las órbitas'],
  ORBITS_HIDE: ['ocultar órbitas', 'oculta las órbitas'],
  PLANET_INFO: ['información de este planeta', 'háblame de este', 'cuéntame datos'],
  ZOOM_RESET: ['resetear zoom', 'restablecer zoom'],
};

for (const [action, phrases] of Object.entries(PHRASES)) {
  for (const phrase of phrases) {
    test(`"${phrase}" is ${action}`, () => assert.equal(parseCommand(phrase), action));
  }
}

test('one misheard letter is forgiven', () => {
  assert.equal(parseCommand('mostrar orbites'), 'ORBITS_SHOW');
  assert.equal(parseCommand('resetar zoom'), 'ZOOM_RESET');
});

test('small words and unrelated sentences are not commands', () => {
  for (const phrase of ['', 'a', 'e', 'hola a todos', 'vamos a comer', 'el universo es enorme']) {
    assert.equal(parseCommand(phrase), null, phrase);
  }
  assert.equal(mightBeCommand('hola a todos'), false);
});

test('the wake word is found and removed, also when misheard', () => {
  assert.ok(containsWakeWord('Explorador, mostrar ayuda'));
  assert.ok(containsWakeWord('esplorador pausar'));
  assert.equal(stripWakeWord('Explorador, mostrar ayuda'), 'mostrar ayuda');
  assert.equal(stripWakeWord('esplorador pausar'), 'pausar');
  assert.equal(stripWakeWord('Explorador'), '');
});

test('a one-letter word does not wake the system', () => {
  assert.equal(containsWakeWord('Marte e Ío'), false);
});

test('levenshtein', () => {
  assert.equal(levenshtein('orbita', 'orbita'), 0);
  assert.equal(levenshtein('gato', 'pato'), 1);
  assert.equal(levenshtein('kitten', 'sitting'), 3);
  assert.equal(levenshtein('', 'sol'), 3);
});
