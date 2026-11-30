import {
  createAttackHints,
  createClientServerDiagram,
  createInvestigationContext,
  createNetworkSimulation,
  defineNetworkMission,
  getPacketFacts,
  networkSimulationTiming,
} from '../../gameEngine.js';

import { LevelTwoSimulation } from './levelTwoSimulation.js';

import {
  levelTwoInvestigationContent as content,
  levelTwoMitigations,
  levelTwoReport,
} from './levelTwoContent.js';

// Level 2 uses the shared clock and packet animation timing.
export const levelTwoSimulation = Object.freeze({
    ...networkSimulationTiming,

  // Inbound link capacity. (set low for simulation purposes)
    capacityKbps: 8,
    increasedCapacityKbps: 14,
    datagramSizeBytes: 1000,
    statisticsWindow: 4000,
    // Normal UDP communication.
    normalTrafficInterval: 500,
    exchangesPerClient: 4,
    replacementDelay: 1000,

    // Fixed-rate UDP flood.
    floodInterval: 1000,

});

export function createLevelTwoNetworkSimulation(options) {
    return createNetworkSimulation(LevelTwoSimulation,levelTwoSimulation,options,);
}

export function formatLevelTwoBandwidth(state) {
    const displayedPercent = Math.min(100, Math.max(0, state?.bandwidthPercent ?? 0));
    return `${displayedPercent.toFixed(0)}% of ${state?.networkCapacityKbps ?? levelTwoSimulation.capacityKbps} kbps`;
}

export function getLevelTwoBandwidthStatus(state) {
    if (state.upstreamFilteringActive) {
        return {
            label: state.recoveryComplete ? 'Stable' : 'Filtering',
            tone: 'success',
        };
    }
    if (state.udpTrafficBlocked) return { label: 'UDP Blocked', tone: 'warning' };
    if (state.congestionActive) return { label: 'Packet Loss', tone: 'warning' };
    if (state.highUtilizationActive) return { label: 'High Traffic', tone: 'warning' };
    if (state.bandwidthPercent >= 55) return { label: 'Increasing', tone: 'warning' };
    return { label: 'Normal', tone: 'neutral' };
}

export function createLevelTwoDiagram(title) {
    // All Level 2 traffic crosses the router before reaching the server.
    const diagram = createClientServerDiagram(title);
    const router = Object.freeze({
        id: 'network-router',
        label: 'Router',
        x: 450,
        y: 210,
    });
    return Object.freeze({
        ...diagram,
        routers: Object.freeze([router]),
        packetRouterId: router.id,
        bandwidthMeter: Object.freeze({
            x: 345,
            y: 270,
            width: 210,
            label: 'Network Bandwidth',
            format: formatLevelTwoBandwidth,
            capacity: (state) => state.bandwidthPercent,
            status: getLevelTwoBandwidthStatus,
        }),
        connections: Object.freeze([
            ...diagram.clients.map((client) => Object.freeze({
                sourceId: client.id,
                destinationId: router.id,
            })),
            Object.freeze({ sourceId: router.id, destinationId: diagram.server.id }),
        ]),
    });
}

const levelTwoHints = createAttackHints({
    packetType: 'UDP Datagram',
    counterKey: 'attackDatagramsGenerated',
    threshold: 2,
});

export const shouldHintLevelTwoClient = levelTwoHints.shouldHintClient;

export const shouldHintLevelTwoPacket = levelTwoHints.shouldHintPacket;

// Returns the appropriate educational explanation.
export function getLevelTwoInvestigation(selection, state) {
    // Investigation content changes with the selected device or packet.
    if (!selection) return null;

    if (selection.kind === 'server') {
        return createInvestigationContext(content.server, {
            objectId: selection.objectId ?? 'server',
            dynamicFacts: [
                ['Packets processed', state?.processedUdpPackets ?? 0],
                ['Dropped packets', state?.droppedPackets ?? 0],
            ],
        });
    }

    if (selection.kind === 'router') {
        const congested = state?.routerUnresponsive || state?.congestionActive;
        return createInvestigationContext(
            congested ? content.highTraffic : content.router,
            {
                objectId: selection.router?.id ?? selection.objectId ?? 'network-router',
                dynamicFacts: [
                    ['Bandwidth demand', `${Math.min(100, Math.max(0, state?.bandwidthPercent ?? 0)).toFixed(0)}%`],
                    ['Dropped packets', state?.droppedPackets ?? 0],
                ],
            },
        );
    }

    if (selection.kind === 'client') {
        const client = selection.client;

        const definition = client.behavior === 'suspicious' ? content.suspiciousClient : client.behavior === 'disrupted' ? content.disruptedClient : content.client;

        return createInvestigationContext(definition, { objectId: client.id });
    }

    if (selection.kind === 'packet') {
        const packet = selection.packet;
        const definition = packet.type === 'UDP Response' ? content.response : packet.isAttack && state?.attackDatagramsGenerated >= 2 ? content.suspiciousDatagram : content.datagram;

        return createInvestigationContext(definition, {objectId: packet.id,dynamicFacts: getPacketFacts(packet), });
    }
  return null;
}

export function getLevelTwoServerState(state) {
    let statusLabel = 'Online';

    if (state.udpTrafficBlocked) statusLabel = 'UDP Blocked';
    else if (state.upstreamFilteringActive) statusLabel = state.recoveryComplete ? 'Traffic Normal' : 'Filtering UDP';
    else if (state.activeMitigationId === 'increase-bandwidth') statusLabel = state.routerUnresponsive ? 'Network Congested' : 'Bandwidth Increased';
    else if (state.routerUnresponsive || state.congestionActive) statusLabel = 'Network Congested';
    else if (state.highUtilizationActive) statusLabel = 'High Traffic';

    return {
        statusLabel,
        underPressure: state.routerUnresponsive || state.congestionActive || state.udpTrafficBlocked,
        recovering: state.upstreamFilteringActive && !state.recoveryComplete,
        protected: state.upstreamFilteringActive,
        showBlockOverlay: state.udpTrafficBlocked || state.upstreamFilteringActive,
        blockOverlayActive: state.upstreamFilteringActive ? state.filteredIndicatorActive: state.blockedIndicatorActive,
        blockOverlayLabel: state.upstreamFilteringActive? 'UDP Filter': 'UDP Blocked',
        blockOverlayAllClients: state.upstreamFilteringActive,
        blockOverlaySlot: state.upstreamFilteringActive? state.attackClientSlot: null,
        blockOverlayTargetId: state.udpTrafficBlocked ? 'network-router' : null,
    };
}

export function getLevelTwoRouterState(state) {
    let statusLabel = 'Forwarding';
    if (state.upstreamFilteringActive) {
        statusLabel = state.recoveryComplete ? 'Forwarding' : 'Recovering';
    } else if (state.udpTrafficBlocked) {
        statusLabel = 'UDP Blocked';
    } else if (state.routerUnresponsive) {
        statusLabel = 'Unresponsive';
    } else if (state.congestionActive) {
        statusLabel = 'Congested';
    } else if (state.highUtilizationActive) {
        statusLabel = 'High Traffic';
    }
    return {
        statusLabel,
        underPressure: state.routerUnresponsive || state.congestionActive || state.udpTrafficBlocked,
        unresponsive: state.routerUnresponsive === true,
        recovering: state.upstreamFilteringActive && !state.recoveryComplete,
    };
}

export const levelTwoMission = defineNetworkMission({
    // The mission definition connects content, statistics, visuals, and simulation behavior.
    id: 'udp-flood',
    instructions: 'Observe how clients exchange UDP datagrams with the server. Watch the incoming traffic, bandwidth demand, and packet loss to identify behavior that disrupts legitimate communication.',
    blockOverlayLabel: 'UDP Blocked',
    statistics: [
    {
        key: 'bandwidthPercent',
        label: 'Bandwidth Demand',
        primary: true,

        format: (value = 0, state) => formatLevelTwoBandwidth({
            ...state,
            bandwidthPercent: value,
        }),
        capacity: (state) => state.bandwidthPercent,
        status: getLevelTwoBandwidthStatus,
    },

    {
        key: 'processedUdpPackets',
        label: 'Packets Processed',
    },

    {
        key: 'droppedPackets',
        label: 'Dropped Packets',
    },
  ],

    report: levelTwoReport,
    mitigation: levelTwoMitigations,

    diagramTitle: 'UDP client and server network',
    createDiagram: createLevelTwoDiagram,
    createSimulation: createLevelTwoNetworkSimulation,
    getInvestigation: getLevelTwoInvestigation,
    hints: levelTwoHints,

    getRecoveryState: (state) => state.recoveryComplete ? 'complete': state.upstreamFilteringActive ? 'recovering' : 'inactive',

    statusIndicator: {
        label: 'Mitigation Active',

        isActive: (state) => Boolean(state.activeMitigationId),

        getLabel(state) {
            if (state.upstreamFilteringActive) return state.recoveryComplete ? 'Upstream UDP Filter: Network Stabilized' : 'Upstream UDP Filter: Active';
            if (state.udpTrafficBlocked) return 'Inbound UDP Block: Active';
            if (state.activeMitigationId === 'increase-bandwidth') return 'Network Bandwidth Increased';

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

    getServerState: getLevelTwoServerState,
    getRouterState: getLevelTwoRouterState,

    completion: {
        defenseName: 'Apply Upstream UDP Filtering',
        nextMissionId: 'http-flood',
        continueLabel: 'Continue to Level Three',
    },
});
