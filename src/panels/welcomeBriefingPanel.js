import { createIcon } from '../icons/iconSystem.js';

export const WELCOME_STORAGE_KEY = 'floodwatch-welcome-viewed';
let sessionWelcomeViewed = false;

const briefingSteps = [
  ['Observe the Network', 'Watch how clients communicate with the server before an attack begins.', 'eye'],
  ['Investigate and Collect Evidence', "Select devices and packets to learn what they're doing and collect evidence of suspicious behavior.", 'search'],
  ['Identify and Defend', 'Use the evidence you collected to report the attack and choose an appropriate mitigation.', 'shield-check'],
];

export function hasViewedWelcomeBriefing() {
  if (sessionWelcomeViewed) return true;
  try {
    return localStorage.getItem(WELCOME_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markWelcomeBriefingViewed() {
  sessionWelcomeViewed = true;
  try {
    localStorage.setItem(WELCOME_STORAGE_KEY, 'true');
  } catch {
    // The mission can continue when browser storage is unavailable.
  }
}

export function createWelcomeBriefingPanel({ onReviewHelp, onStartMission }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'panel welcome-briefing';
  dialog.setAttribute('aria-labelledby', 'welcome-briefing-title');
  dialog.innerHTML = `
    <button class="welcome-briefing__close" type="button" aria-label="Close welcome briefing">&times;</button>
    <header class="welcome-briefing__header">
      <span class="welcome-briefing__icon" aria-hidden="true"></span>
      <div>
        <span class="welcome-briefing__eyebrow">Defender briefing</span>
        <h2 id="welcome-briefing-title">Welcome to FloodWatch</h2>
      </div>
    </header>
    <p class="welcome-briefing__introduction">You have accepted a new job as a Network Defender. Your job is to investigate suspicious network activity, identify attacks, and choose the right defense to keep the web server available.</p>
    <section aria-labelledby="welcome-steps-title">
      <h3 id="welcome-steps-title">During Your Missions</h3>
      <ol class="welcome-briefing__steps"></ol>
    </section>
    <section class="welcome-briefing__help" aria-labelledby="welcome-help-title">
      <h3 id="welcome-help-title">New to Networking?</h3>
      <p>The Help Center explains how to play FloodWatch, how to use the controls, and the basic networking concepts covered in the game.</p>
      <p>We recommend reviewing it before starting your first mission.</p>
    </section>
    <footer class="welcome-briefing__actions">
      <button class="welcome-review-help button--primary" type="button">Review Help Center</button>
      <button class="welcome-start-mission button--secondary" type="button">Start First Mission</button>
    </footer>
  `;

  dialog.querySelector('.welcome-briefing__icon').append(
    createIcon('shield-check', { size: 28 }),
  );
  const stepList = dialog.querySelector('.welcome-briefing__steps');
  briefingSteps.forEach(([title, description, icon]) => {
    const item = document.createElement('li');
    item.innerHTML = '<span aria-hidden="true"></span><div><h4></h4><p></p></div>';
    item.querySelector('span').append(createIcon(icon, { size: 19 }));
    item.querySelector('h4').textContent = title;
    item.querySelector('p').textContent = description;
    stepList.append(item);
  });

  dialog.querySelector('.welcome-briefing__close').addEventListener('click', () => dialog.close());
  dialog.querySelector('.welcome-review-help').addEventListener('click', () => {
    dialog.close();
    onReviewHelp();
  });
  dialog.querySelector('.welcome-start-mission').addEventListener('click', () => {
    markWelcomeBriefingViewed();
    dialog.close();
    onStartMission();
  });

  return {
    element: dialog,
    open() {
      if (!dialog.open) dialog.showModal();
    },
  };
}
