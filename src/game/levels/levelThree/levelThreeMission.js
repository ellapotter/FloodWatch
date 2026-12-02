import {
  createAttackHints,
  createClientServerDiagram,
  createInvestigationContext,
  createNetworkSimulation,
  defineNetworkMission,
  getPacketFacts,
  networkSimulationTiming,
} from '../../gameEngine.js';
import { LevelThreeSimulation } from './levelThreeSimulation.js';
import {
  levelThreeInvestigationContent as content,
  levelThreeMitigations,
  levelThreeReport,
} from './levelThreeContent.js';

export const levelThreeSimulation = Object.freeze({
  ...networkSimulationTiming,
  responseDelay: 0,
  maxConcurrentRequests: 1,
  increasedConcurrentRequests: 2,
  processingDuration: 1000,
  maxQueuedRequests: 5, // Small enough for the queue filling up to stay visible.
  increasedQueuedRequests: 10,
  overloadShutdownDelay: 3000, // Gives players time to see the full queue before shutdown.
  normalRequestInterval: 750,
  requestsPerClient: 3,
  replacementDelay: 1000,
  floodInterval: 800,
  floodAnimationInterval: 1000,
  clientResponseTimeout: 18000,
  increasedResponseTimeout: 26000,
  waitingThreshold: 13000,
  disruptedClientDuration: 4000,
  statisticsWindow: 10000,
  normalRequestPaths: Object.freeze(['/', '/about', '/support', '/products']),
  attackRequestPath: '/products',
});

export function createLevelThreeNetworkSimulation(options) {
  return createNetworkSimulation(LevelThreeSimulation, levelThreeSimulation, options);
}

export function createLevelThreeDiagram(title) {
  // Level 3 adds the hosted website and the visible application queue.
  const diagram = createClientServerDiagram(title);
  return Object.freeze({
    ...diagram,
    hostedWebpage: Object.freeze({
      x: 650,
      y: 18,
      width: 240,
      height: 112,
      address: 'floodwatch.com',
      title: 'FloodWatch',
      subtitle: 'Network Defense Simulator',
      isUnavailable: (state) => state.serverShutdown === true,
      investigationKind: 'web-application',
      objectId: 'hosted-web-application',
    }),
    pendingConnectionBacklog: Object.freeze({
      x: 650,
      y: 280,
      width: 240,
      capacity: levelThreeSimulation.maxQueuedRequests,
      maxColumns: 5,
      title: 'Processing Queue',
      getEntries: (state) => state.displayedProcessingQueue ?? [],
      getCapacity: (state) => state.processingQueueCapacity,
      investigationKind: 'server',
      objectId: 'processing-queue',
    }),
  });
}

const levelThreeHints = createAttackHints({
  packetType: 'HTTP GET',
  counterKey: 'attackRequestsGenerated',
  threshold: 2,
});

export const shouldHintLevelThreeClient = levelThreeHints.shouldHintClient;
export const shouldHintLevelThreePacket = levelThreeHints.shouldHintPacket;

export function getLevelThreeInvestigation(selection, state) {
  // Queue pressure changes the explanation shown for the web server.
  if (!selection) return null;
  if (selection.kind === 'web-application') {
    return createInvestigationContext(content.webApplication, {
      objectId: selection.objectId ?? 'hosted-web-application',
    });
  }
  if (selection.kind === 'server') {
    const definition = state?.serverProcessingQueue > 0 ? content.delayedRequests : content.server;
    return createInvestigationContext(definition, {
      objectId: selection.objectId ?? 'server',
      dynamicFacts: [
        ['Processing now', state?.activeProcessingRequests ?? 0],
        ['Waiting in queue', state?.serverProcessingQueue ?? 0],
      ],
    });
  }

  if (selection.kind === 'client') {
    const client = selection.client;
    const definition = client.behavior === 'suspicious'
      ? content.suspiciousClient
      : ['waiting', 'disrupted'].includes(client.behavior)
        ? content.waitingClient
        : content.client;
    return createInvestigationContext(definition, { objectId: client.id });
  }

  if (selection.kind === 'packet') {
    const packet = selection.packet;
    let definition = packet.type === 'HTTP Response' ? content.response : content.getRequest;
    if ( packet.type === 'HTTP GET' && packet.isAttack && (state?.attackRequestsGenerated ?? 0) >= 2) definition = content.highTraffic;
    const dynamicFacts = getPacketFacts(packet);
    if (packet.path) dynamicFacts.push(['Requested Path', packet.path]);
    if (packet.statusCode) dynamicFacts.push(['HTTP Status', packet.statusCode]);
    return createInvestigationContext(definition, {
      objectId: packet.id,
      dynamicFacts,
    });
  }
  return null;
}

export function getLevelThreeServerState(state) {
  // The server card and website preview follow the same application state.
  const processingPressure = state.serverProcessingQueue >= 3;
  let statusLabel = 'Application Online';
  if (state.wafRateLimitingActive) {
    statusLabel = state.recoveryComplete ? 'Traffic Normal' : 'Queue Recovering';
  } else if (state.serverShutdown) statusLabel = 'Application Unresponsive';
  else if (processingPressure) statusLabel = 'Processing Delayed';
  else if (state.activeMitigationId === 'increase-processing-capacity') {
    statusLabel = 'Processing Capacity Increased';
  } else if (state.activeMitigationId === 'increase-http-timeout') {
    statusLabel = 'HTTP Timeout Increased';
  }

  return {
    statusLabel,
    underPressure: !state.wafRateLimitingActive && (state.serverShutdown || processingPressure),
    recovering: state.wafRateLimitingActive && !state.recoveryComplete,
    protected: state.wafRateLimitingActive,
    showBlockOverlay: state.wafRateLimitingActive,
    blockOverlayActive: state.wafFilteredIndicatorActive,
    blockOverlayAllClients: state.wafRateLimitingActive,
    blockOverlaySlot: state.attackClientSlot,
    blockOverlayLabel: 'WAF Rate Limit',
  };
}

export const levelThreeMission = defineNetworkMission({
  id: 'http-flood',
  instructions: 'Observe how browsers request website resources using HTTP. Watch the application processing queue, response times, and dropped requests to identify behavior that disrupts legitimate visitors.',
  blockOverlayLabel: 'WAF Rate Limit',
  statistics: [
    {
      key: 'serverProcessingQueue',
      label: 'Processing Queue',
      primary: true,
      capacity: (state) => state.serverProcessingQueue / state.processingQueueCapacity * 100,
      status(state) {
        if (state.wafRateLimitingActive) return { label: 'Rate Limited', tone: 'success' };
        if (state.serverShutdown) return { label: 'Full', tone: 'warning' };
        if (state.serverProcessingQueue >= 3) return { label: 'Increasing', tone: 'warning' };
        return { label: 'Normal', tone: 'neutral' };
      },
    },
    {
      key: 'averageResponseTime',
      label: 'Average Response Time',
      format: (value) => Number.isFinite(value)
        ? value >= 1000
          ? `${(value / 1000).toFixed(1)} s`
          : `${Math.round(value)} ms`
        : 'No recent responses',
    },
    {
      key: 'droppedHttpRequests',
      label: 'Dropped HTTP Requests',
    },
  ],
  report: levelThreeReport,
  mitigation: levelThreeMitigations,
  diagramTitle: 'HTTP client and web application network',
  createDiagram: createLevelThreeDiagram,
  createSimulation: createLevelThreeNetworkSimulation,
  getInvestigation: getLevelThreeInvestigation,
  hints: levelThreeHints,
  getRecoveryState: (state) => state.recoveryComplete
    ? 'complete'
    : state.wafRateLimitingActive
      ? 'recovering'
      : 'inactive',
  statusIndicator: {
    label: 'Mitigation Active',
    isActive: (state) => Boolean(state.activeMitigationId),
    getLabel(state) {
      if (state.wafRateLimitingActive) return 'WAF Rate Limiting Active';
      if (state.activeMitigationId === 'increase-processing-capacity') {
        return 'Processing Capacity Increased';
      }
      return 'HTTP Request Timeout Increased';
    },
  },
  clientStatusLabels: {
    communicating: 'Communicating',
    waiting: 'Waiting',
    disrupted: 'Waiting',
    hinted: 'Review activity',
    connected: 'Communicating',
    default: 'Communicating',
  },
  getServerState: getLevelThreeServerState,
  completion: {
    defenseName: 'Apply HTTP Rate Limiting Using a WAF',
    nextMissionId: 'dns-amplification',
    continueLabel: 'Continue to Level Four',
  },
});
