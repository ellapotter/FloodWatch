import {
  createMissionCardPanel,
  createProgressPanel,
  getMissionStatus,
  loadProgress,
  missions,
} from '../panels/missionCardPanel.js';
import { createNavigationPanel } from '../panels/navigationPanel.js';
import {
  createIcon,
  decorateHeading,
  gameFlowIconMappings,
} from '../icons/iconSystem.js';
import {
  createWelcomeBriefingPanel,
  hasViewedWelcomeBriefing,
  markWelcomeBriefingViewed,
} from '../panels/welcomeBriefingPanel.js';

// Summarizes the shared mission loop beside the mission cards.
const gameSteps = [
  ['Observe', 'Watch how the network behaves.'],
  ['Investigate', 'Examine network devices and packets to collect evidence.'],
  ['Report', 'Identify the attack using the evidence collected.'],
  ['Defend', 'Choose an appropriate mitigation strategy.'],
  ['Complete', 'Restore the network and finish the mission.'],
];

// Builds the home page with mission cards, game steps, and saved progress.
export function renderHomePage({ onReviewWelcomeHelp, onStartFirstMission } = {}) {
  const page = document.createElement('div');
  const main = document.createElement('main');
  const progress = loadProgress();

  main.className = 'page-layout home-layout';
  main.innerHTML = `
    <div class="home-primary">
      <section class="panel home-introduction" aria-labelledby="introduction-title">
        <h1 id="introduction-title">You are a Network Defender</h1>
        <p>
          Your job is to monitor network traffic, collect evidence, identify attacks, and choose the right defense to keep the web server available. 
          Complete the missions while learning how different denial-of-service attacks affect a network.
        </p>
      </section>

      <section class="panel home-missions" aria-labelledby="missions-title">
        <h2 id="missions-title">Mission Selection</h2>
        <div class="mission-list"></div>
      </section>
    </div>

    <aside class="home-sidebar" aria-label="Game information">
      <section class="panel" aria-labelledby="flow-title">
        <h2 id="flow-title">Game Flow Overview</h2>
        <ol class="game-flow">
          ${gameSteps.map(([title, description]) => `<li><span><strong>${title}</strong> – ${description}</span></li>`).join('')}
        </ol>
        <button class="home-how-to-play button--secondary" type="button">How to Play</button>
      </section>
    </aside>
  `;

  const startFirstMission = () => {
    if (onStartFirstMission) onStartFirstMission();
    else window.location.hash = 'mission/level-1';
  };
  const welcomeBriefing = createWelcomeBriefingPanel({
    onReviewHelp() {
      if (onReviewWelcomeHelp) onReviewWelcomeHelp();
      else window.location.hash = 'help';
    },
    onStartMission: startFirstMission,
  });
  page.append(welcomeBriefing.element);

  const missionList = main.querySelector('.mission-list');
  missions.forEach((mission) => {
    const onPlay = mission.level === 1 && mission.kind !== 'quiz'
      ? () => {
          if (hasViewedWelcomeBriefing()) startFirstMission();
          else welcomeBriefing.open();
        }
      : null;
    missionList.append(createMissionCardPanel(
      mission,
      getMissionStatus(mission, progress),
      { onPlay },
    ));
  });
  main.querySelector('.home-how-to-play').addEventListener('click', () => welcomeBriefing.open());
  decorateHeading(main.querySelector('#flow-title'), 'eye');
  main.querySelectorAll('.game-flow li').forEach((item) => {
    const title = item.querySelector('strong')?.textContent;
    const iconName = gameFlowIconMappings[title];
    if (iconName) item.prepend(createIcon(iconName, { size: 18 }));
  });
  main.querySelector('.home-sidebar').append(createProgressPanel(progress));
  page.append(createNavigationPanel(), main);

  // A modal dialog must be connected to the document before showModal() runs.
  // Defer the first-visit briefing until the router has mounted this page.
  if (!hasViewedWelcomeBriefing()) {
    queueMicrotask(() => {
      if (welcomeBriefing.element.isConnected) {
        welcomeBriefing.open();
        markWelcomeBriefingViewed();
      }
    });
  }

  return page;
}
