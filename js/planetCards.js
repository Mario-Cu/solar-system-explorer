/**

 * planetCards.js — Floating topic cards around a followed planet (screen-space)

 */



import * as THREE from 'three';

import { formatTopicHint } from './planetDetails.js';



let overlay = null;

let ringEl = null;

let titleEl = null;

let cardElements = [];

let activePlanet = null;

let activeTopicId = null;

let highlightTimeout = null;

let onTopicSelect = null;



let smoothX = 0;

let smoothY = 0;

let smoothReady = false;

let behindStreak = 0;



const _worldPos = new THREE.Vector3();

const POSITION_SMOOTH = 0.22;

const TITLE_OFFSET_Y = -68;



export function initPlanetCards(onSelect) {

  onTopicSelect = onSelect;

  overlay = document.getElementById('planet-cards-overlay');

  if (!overlay) {

    overlay = document.createElement('div');

    overlay.id = 'planet-cards-overlay';

    overlay.className = 'hidden';

    overlay.setAttribute('aria-live', 'polite');

    document.body.appendChild(overlay);

  }

}



export function showPlanetCards(planetName, topics) {

  if (!overlay) return;



  activePlanet = planetName;

  smoothReady = false;

  behindStreak = 0;

  overlay.innerHTML = '';

  cardElements = [];

  ringEl = null;

  titleEl = null;



  titleEl = document.createElement('div');

  titleEl.className = 'planet-cards-title';

  titleEl.textContent = planetName;

  overlay.appendChild(titleEl);



  ringEl = document.createElement('div');

  ringEl.className = 'planet-cards-ring';

  overlay.appendChild(ringEl);



  for (const topic of topics) {

    const card = document.createElement('button');

    card.type = 'button';

    card.className = 'planet-card';

    card.dataset.topicId = topic.id;

    card.innerHTML =

      `<span class="planet-card-icon">${topic.icon}</span>` +

      `<span class="planet-card-label">${topic.label}</span>` +

      `<span class="planet-card-hint">${formatTopicHint(topic)}</span>`;



    card.addEventListener('click', () => {

      if (onTopicSelect) onTopicSelect(topic.id, 'card');

      highlightCard(topic.id);

    });



    ringEl.appendChild(card);

    cardElements.push({ el: card, topicId: topic.id });

  }



  overlay.classList.remove('hidden', 'behind-camera');

  requestAnimationFrame(() => overlay.classList.add('visible'));

}



export function hidePlanetCards() {

  activePlanet = null;

  activeTopicId = null;

  cardElements = [];

  ringEl = null;

  titleEl = null;

  smoothReady = false;

  behindStreak = 0;

  if (!overlay) return;

  overlay.classList.remove('visible', 'behind-camera');

  overlay.classList.add('hidden');

  overlay.innerHTML = '';

}



export function highlightCard(topicId) {

  activeTopicId = topicId;

  for (const { el, topicId: id } of cardElements) {

    el.classList.toggle('active', id === topicId);

  }

  clearTimeout(highlightTimeout);

  highlightTimeout = setTimeout(() => {

    for (const { el } of cardElements) el.classList.remove('active');

    activeTopicId = null;

  }, 2800);

}



function updateBehindCamera(z) {

  if (z > 1.02) {

    behindStreak = Math.min(behindStreak + 1, 6);

  } else if (z < 0.98) {

    behindStreak = Math.max(behindStreak - 1, 0);

  }



  overlay?.classList.toggle('behind-camera', behindStreak >= 3);

}



export function updatePlanetCards(camera, renderer, planetMesh) {

  if (!overlay || overlay.classList.contains('hidden') || !planetMesh || !ringEl || !titleEl) {

    return;

  }



  // The camera has just moved: without this the cards tremble, one frame behind
  camera.updateMatrixWorld();
  planetMesh.getWorldPosition(_worldPos);

  _worldPos.project(camera);

  updateBehindCamera(_worldPos.z);



  const rect = renderer.domElement.getBoundingClientRect();

  const targetX = rect.left + (_worldPos.x * 0.5 + 0.5) * rect.width;

  const targetY = rect.top + (-_worldPos.y * 0.5 + 0.5) * rect.height;



  if (!smoothReady) {

    smoothX = targetX;

    smoothY = targetY;

    smoothReady = true;

  } else {

    smoothX += (targetX - smoothX) * POSITION_SMOOTH;

    smoothY += (targetY - smoothY) * POSITION_SMOOTH;

  }



  ringEl.style.transform = `translate3d(${smoothX}px, ${smoothY}px, 0)`;

  titleEl.style.transform =

    `translate3d(${smoothX}px, ${smoothY + TITLE_OFFSET_Y}px, 0) translate(-50%, -100%)`;

}



export function getActivePlanetName() {

  return activePlanet;

}


