import {
  createInvestigationContext,
  createNetworkSimulation,
  defineNetworkMission,
  getPacketFacts,
  networkSimulationTiming,
} from '../../gameEngine.js';
import { LevelFourSimulation } from './levelFourSimulation.js';
import {
  levelFourInvestigationContent as content,
  levelFourMitigations,
  levelFourReport,
} from './levelFourContent.js';

const resolvers = Object.freeze([
  Object.freeze({ id: 'dns-resolver-1', label: 'DNS Resolver 1', x: 470, y: 80 }),
  Object.freeze({ id: 'dns-resolver-2', label: 'DNS Resolver 2', x: 470, y: 210 }),
  Object.freeze({ id: 'dns-resolver-3', label: 'DNS Resolver 3', x: 470, y: 340 }),
]);

export const levelFourSimulation = Object.freeze({
  ...networkSimulationTiming,
  resolvers,
  packetDuration: 2600,
  webPacketDuration: 5750,
  responseDelay: 300,
  resolverProcessingDelay: 250,
  clientStartInterval: 3200,
  normalTrafficInterval: 900,
  exchangesPerClient: 2,
  replacementDelay: 1000,
  floodInterval: 3000,
  reflectedResponseInterval: networkSimulationTiming.floodInterval,
  responsesPerAttackQuery: 3,
  clientDisruptionDuration: 24000,
  disruptedClientDuration: 3500,
  statisticsWindow: 4000,
  capacityKbps: 10, // Kept low so amplified responses visibly congest the link.
  increasedCapacityKbps: 18,
  querySizeBytes: 100,
  normalResponseSizeBytes: 300,
  amplifiedResponseSizeBytes: 1200,
  webRequestSizeBytes: 350,
  webResponseSizeBytes: 500,
  dnsRecords: Object.freeze([
    Object.freeze({ domain: 'floodwatch.com', ipAddress: '192.0.2.10' }),
  ]),
  attackDomain: 'floodwatch.com',
  victimIpAddress: '203.0.113.10',
});

export function formatLevelFourBandwidth(state) {
  const displayedPercent = Math.min(100, Math.max(0, state?.bandwidthPercent ?? 0));
  return `${displayedPercent.toFixed(0)}% of ${state?.networkCapacityKbps ?? levelFourSimulation.capacityKbps} kbps`;
}

export function getLevelFourBandwidthStatus(state) {
  if (state.upstreamFilteringActive) return { label: 'Filtered', tone: 'success' };
  if (state.congestionActive) return { label: 'Packet Loss', tone: 'warning' };
  if (state.highUtilizationActive) return { label: 'High Traffic', tone: 'warning' };
  return { label: 'Normal', tone: 'neutral' };
}

export function createLevelFourDiagram(title) {
  // Level 4 connects each client to the resolvers and protected server.
  const clients = [
    { id: 'client-1', label: 'Client 1', x: 90, y: 80 },
    { id: 'client-2', label: 'Client 2', x: 90, y: 210 },
    { id: 'client-3', label: 'Client 3', x: 90, y: 340 },
  ];
  const server = {
    id: 'web-server',
    label: 'Web Server',
    x: 930,
    y: 210,
  };
  const connections = [];
  clients.forEach((client) => {
    resolvers.forEach((resolver) => {
      connections.push({ sourceId: client.id, destinationId: resolver.id });
    });
    connections.push({ sourceId: client.id, destinationId: server.id });
  });
  resolvers.forEach((resolver) => {
    connections.push({ sourceId: server.id, destinationId: resolver.id });
  });
  return Object.freeze({
    heading: 'Network Observer',
    title,
    viewBox: '0 0 1040 420',
    clients,
    resolvers,
    server,
    connections,
    bandwidthMeter: Object.freeze({
      x: 825,
      y: 280,
      width: 210,
      label: 'Network Bandwidth',
      format: formatLevelFourBandwidth,
      capacity: (state) => state.bandwidthPercent,
      status: getLevelFourBandwidthStatus,
    }),
  });
}

export function createLevelFourNetworkSimulation(options) {
  return createNetworkSimulation(LevelFourSimulation, levelFourSimulation, options);
}

const levelFourHints = Object.freeze({
  shouldHintClient(client) {
    return client.behavior === 'suspicious';
  },
  shouldHintPacket(packet, state) {
    return (state?.spoofedDnsQueries ?? 0) >= 2
      && packet.isAttack
      && ['DNS Query', 'DNS Response'].includes(packet.type);
  },
});

export function getLevelFourInvestigation(selection, state) {
  // Packet evidence exposes spoofed sources without adding live device statistics.
  if (!selection) return null;
  if (selection.kind === 'server') {
    return createInvestigationContext(content.server, {
      objectId: selection.objectId ?? 'web-server',
    });
  }
  if (selection.kind === 'resolver') {
    return createInvestigationContext(content.resolver, {
      objectId: selection.resolver.id,
    });
  }
  if (selection.kind === 'client') {
    const client = selection.client;
    const definition = client.behavior === 'suspicious'
      ? content.suspiciousClient
      : ['waiting', 'disrupted'].includes(client.behavior)
        ? content.delayedClient
        : content.client;
    return createInvestigationContext(definition, { objectId: client.id });
  }
  if (selection.kind === 'packet') {
    const packet = selection.packet;
    let definition;
    if (packet.type === 'DNS Query') {
      definition = packet.spoofedSource ? content.suspiciousQuery : content.query;
    } else if (packet.type === 'DNS Response') {
      definition = packet.reflected ? content.amplifiedResponse : content.response;
    } else if (packet.type === 'Request' || packet.type === 'Response') {
      definition = content.serverPacket;
    } else {
      return null;
    }
    const dynamicFacts = getPacketFacts(packet);
    if (packet.type === 'DNS Query' && packet.spoofedSource) {
      const sourceFact = dynamicFacts.find(([label]) => label === 'Source');
      if (sourceFact) sourceFact[1] = 'Web Server';
    }
    if (packet.type === 'DNS Query' && packet.domain) {
      dynamicFacts.push(['Domain', packet.domain]);
    }
    if (packet.type === 'DNS Response' && packet.resolvedIpAddress) {
      dynamicFacts.push(['Domain', packet.resolvedIpAddress]);
    }
    if (packet.sourceIpAddress) dynamicFacts.push(['Source IP field', packet.sourceIpAddress]);
    return createInvestigationContext(definition, { objectId: packet.id, dynamicFacts });
  }
  return null;
}

export function getLevelFourServerState(state) {
  let statusLabel = 'Online';
  const filteringRecovery = state.upstreamFilteringActive
    && (state.congestionActive || state.highUtilizationActive);
  if (state.upstreamFilteringActive) {
    statusLabel = filteringRecovery ? 'Filtering DNS' : 'Traffic Normal';
  } else if (state.activeMitigationId === 'increase-network-bandwidth') {
    statusLabel = 'Bandwidth Increased';
  } else if (state.serverShutdown) statusLabel = 'Server Unresponsive';
  else if (state.congestionActive) statusLabel = 'Network Congested';
  else if (state.highUtilizationActive) statusLabel = 'High Traffic';

  return {
    statusLabel,
    underPressure: !state.upstreamFilteringActive
      && (state.serverShutdown || state.congestionActive || state.highUtilizationActive),
    recovering: filteringRecovery,
    protected: state.upstreamFilteringActive,
    showBlockOverlay: state.upstreamFilteringActive,
    blockOverlayActive: state.filteredIndicatorActive,
    blockOverlayLabel: 'DNS Response Filter',
  };
}

export function getLevelFourResolverState(state) {
  return state.dnssecEnabled
    ? { statusLabel: 'DNSSEC Enabled', validated: true }
    : { statusLabel: 'Resolving', validated: false };
}

export const levelFourMission = defineNetworkMission({
  // The shared mission page reads this configuration for every Level 4 panel.
  id: 'dns-amplification',
  instructions: 'Observe how clients use DNS resolvers before contacting the web server. Investigate packet routes, source addresses, response sizes, inbound capacity, and packet loss to identify reflected traffic.',
  statistics: [
    {
      key: 'bandwidthPercent',
      label: 'Bandwidth Demand',
      primary: true,
      format: (value = 0, state) => formatLevelFourBandwidth({
        ...state,
        bandwidthPercent: value,
      }),
      capacity: (state) => state.bandwidthPercent,
      status: getLevelFourBandwidthStatus,
    },
    { key: 'dnsQueries', label: 'DNS Queries' },
    { key: 'dnsResponses', label: 'DNS Responses' },
    { key: 'droppedPackets', label: 'Dropped Packets' },
  ],
  report: levelFourReport,
  mitigation: levelFourMitigations,
  diagramTitle: 'DNS clients, third-party resolvers, and protected web server',
  createDiagram: createLevelFourDiagram,
  createSimulation: createLevelFourNetworkSimulation,
  getInvestigation: getLevelFourInvestigation,
  hints: levelFourHints,
  getRecoveryState: (state) => state.upstreamFilteringActive ? 'complete' : 'inactive',
  statusIndicator: {
    label: 'Mitigation Active',
    isActive: (state) => Boolean(state.activeMitigationId),
    getLabel(state) {
      if (state.upstreamFilteringActive) return 'Upstream DNS Response Filter: Active';
      if (state.dnssecEnabled) return 'DNSSEC: Enabled';
      if (state.activeMitigationId === 'increase-network-bandwidth') {
        return 'Network Bandwidth Increased';
      }
      return 'Mitigation Active';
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
  getServerState: getLevelFourServerState,
  getResolverState: getLevelFourResolverState,
  blockOverlayLabel: 'DNS Response Filter',
  completion: {
    defenseName: 'Upstream DNS Response Filtering',
    nextMissionId: 'final-mission',
    continueLabel: 'Continue to Final Knowledge Challenge',
  },
});
