import './styles/global.css';
import './styles/glossary.css';
import './styles/layout.css';

import { renderHelpPage } from './pages/helpPage.js';
import { renderHomePage } from './pages/homePage.js';
import { renderFinalQuizPage } from './pages/finalQuizPage.js';
import { renderMissionPage } from './pages/missionPage.js';
import { renderSettingsPage } from './pages/settingsPage.js';
import { findMissionByRoute } from './panels/missionCardPanel.js';
import { markWelcomeBriefingViewed } from './panels/welcomeBriefingPanel.js';

const app = document.querySelector('#app');
let currentPage = null;
let currentRoute = null;
let suspendedMission = null;
let welcomeHelpActive = false;
const auxiliaryRoutes = new Set(['help', 'settings']);

function renderHome() {
  return renderHomePage({
    onReviewWelcomeHelp() {
      welcomeHelpActive = true;
      window.location.hash = 'help';
    },
    onStartFirstMission() {
      welcomeHelpActive = false;
      window.location.hash = 'mission/level-1';
    },
  });
}

const routes = {
  home: renderHome,
  final: renderFinalQuizPage,
};

// Reads the requested page from the URL; defaults to the home page.
function getRoute() {
  return window.location.hash.slice(1) || 'home';
}

// Renders the requested page and runs reset, pause, or resume when needed.
function renderCurrentRoute() {
  const route = getRoute();
  let page;
  let shouldCleanupCurrentPage = true;

  if (currentRoute === 'help' && route !== 'help') welcomeHelpActive = false;

  if (auxiliaryRoutes.has(route)) {
    if (currentRoute?.startsWith('mission/') && currentPage) {
      currentPage.suspend?.();
      suspendedMission = { route: currentRoute, page: currentPage };
      shouldCleanupCurrentPage = false;
    }

    if (route === 'help') {
      page = renderHelpPage({
        returnRoute: suspendedMission?.route,
        onContinueToLevelOne: welcomeHelpActive
          ? () => {
              markWelcomeBriefingViewed();
              welcomeHelpActive = false;
              window.location.hash = 'mission/level-1';
            }
          : null,
      });
    } else {
      page = renderSettingsPage({
        returnRoute: suspendedMission?.route,
        // Refreshes the home page after saved mission progress is cleared
        onProgressReset() {
          suspendedMission?.page.cleanup?.();
          suspendedMission = null;
        },
      });
    }
  } else if (suspendedMission && route === suspendedMission.route) {
    page = suspendedMission.page;
    suspendedMission = null;
    page.resume?.();
  } else if (route.startsWith('mission/')) {
    const missionRoute = route.replace('mission/', '');
    const mission = findMissionByRoute(missionRoute);
    page = mission?.kind === 'quiz'
      ? renderFinalQuizPage()
      : mission
        ? renderMissionPage(mission.id)
        : renderHome();
  } else {
    page = routes[route]?.() ?? renderHome();
  }

  if (shouldCleanupCurrentPage) currentPage?.cleanup?.();
  if (suspendedMission && !auxiliaryRoutes.has(route)) {
    suspendedMission.page.cleanup?.();
    suspendedMission = null;
  }
  currentPage = page;
  currentRoute = route;
  app.replaceChildren(currentPage);
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', renderCurrentRoute);
renderCurrentRoute();
