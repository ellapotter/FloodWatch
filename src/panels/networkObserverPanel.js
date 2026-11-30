/**
 * Renders a client/server diagram as an interactive SVG and
 * connects its controls and investigable objects to the mission page.
 */
import { createIcon, decorateHeading, panelIconMappings } from '../icons/iconSystem.js';

const defaultClientStatusLabels = Object.freeze({
  waiting: 'Waiting...',
  disrupted: 'Communication disrupted',
  hinted: 'Review activity',
  connected: 'Connected',
  default: 'Connecting',
});

export function getClientPresentation(client, showHints = false, statusLabels = {}) {
  if (!client) return null;
  const labels = { ...defaultClientStatusLabels, ...statusLabels };
  const isDisrupted = client.behavior === 'disrupted';
  const isWaiting = client.behavior === 'waiting' || isDisrupted;
  const isSuspicious = client.behavior === 'suspicious';
  const statusLabel = isWaiting
    ? isDisrupted ? labels.disrupted : labels.waiting
    : isSuspicious && showHints
      ? labels.hinted
      : labels[client.state] ?? labels.default;
  return {
    isWaiting,
    statusLabel,
    ariaLabel: isWaiting
      ? isDisrupted
        ? `Investigate ${client.label}, communication disrupted by packet loss`
        : `Investigate ${client.label}, connection delayed`
      : `Investigate ${client.label}`,
  };
}

export function getPacketConnectionSlot(packet, state) {
  return packet.slotIndex ?? state?.visibleClients.find(
    (client) => client.id === packet.clientId,
  )?.slotIndex;
}

export function getPacketVisualPosition(packet, diagram) {
  const packetRouter = (diagram.routers ?? []).find(
    (router) => router.id === diagram.packetRouterId,
  );
  if (packetRouter && !packet.endpointRouting) {
    const stopsAtRouter = packet.stopsAtRouter || packet.willBeDropped;
    const stopsBeforeRouter = packet.stopsBeforeRouter === true;
    const source = { x: packet.sourceX, y: packet.sourceY };
    const destination = { x: packet.destinationX, y: packet.destinationY };
    const insetPoint = (from, toward, inset) => {
      const deltaX = toward.x - from.x;
      const deltaY = toward.y - from.y;
      const distance = Math.hypot(deltaX, deltaY) || 1;
      return {
        x: from.x + (deltaX / distance) * inset,
        y: from.y + (deltaY / distance) * inset,
      };
    };
    const routerDestination = stopsBeforeRouter
      ? insetPoint(packetRouter, source, 180)
      : { x: packetRouter.x, y: packetRouter.y };
    const points = [insetPoint(source, packetRouter, 70), routerDestination];
    if (!stopsAtRouter && !stopsBeforeRouter) {
      points.push(insetPoint(destination, packetRouter, 80));
    }
    const segmentLengths = points.slice(1).map((point, index) =>
      Math.hypot(point.x - points[index].x, point.y - points[index].y));
    const totalLength = segmentLengths.reduce((total, length) => total + length, 0) || 1;
    const maximumProgress = packet.willBeFiltered
      ? 0.08
      : packet.willBeBlocked && !stopsAtRouter && !stopsBeforeRouter
        ? 0.88
        : 1;
    let distanceRemaining = totalLength * Math.min(
      maximumProgress,
      Math.max(0, packet.progress ?? 0),
    );
    for (let index = 0; index < segmentLengths.length; index += 1) {
      const segmentLength = segmentLengths[index] || 1;
      if (distanceRemaining <= segmentLength || index === segmentLengths.length - 1) {
        const segmentProgress = Math.min(1, distanceRemaining / segmentLength);
        return {
          x: points[index].x + (points[index + 1].x - points[index].x) * segmentProgress,
          y: points[index].y + (points[index + 1].y - points[index].y) * segmentProgress,
        };
      }
      distanceRemaining -= segmentLength;
    }
  }
  if (packet.endpointRouting) {
    const rawProgress = Math.max(0, packet.progress ?? 0);
    const progress = Math.min(
      packet.willBeFiltered
        ? 0.7
        : packet.willBeBlocked || packet.willBeDropped
          ? 0.82
          : 1,
      rawProgress,
    );
    const deltaX = packet.destinationX - packet.sourceX;
    const deltaY = packet.destinationY - packet.sourceY;
    const distance = Math.hypot(deltaX, deltaY) || 1;
    const unitX = deltaX / distance;
    const unitY = deltaY / distance;
    const endpointInset = Math.min(70, distance / 4);
    const sourceX = packet.sourceX + unitX * endpointInset;
    const sourceY = packet.sourceY + unitY * endpointInset;
    const destinationX = packet.destinationX - unitX * endpointInset;
    const destinationY = packet.destinationY - unitY * endpointInset;
    const laneOffset = packet.visualLaneOffset ?? 0;
    return {
      x: sourceX + (destinationX - sourceX) * progress - unitY * laneOffset,
      y: sourceY + (destinationY - sourceY) * progress + unitX * laneOffset,
    };
  }
  const client = diagram.clients[packet.slotIndex];
  if (!client) return { x: packet.x, y: packet.y };
  const progress = Math.min(
    packet.willBeFiltered
      ? 0.08
      : packet.willBeBlocked || packet.willBeDropped
        ? 0.88
        : 1,
    Math.max(0, packet.progress ?? 0),
  );
  // Keep the full packet card between the device cards, not over their edges.
  const cardInset = 58;
  const clientBoundary = { x: client.x + 70 + cardInset, y: client.y };
  const serverBoundary = { x: diagram.server.x - 80 - cardInset, y: diagram.server.y };
  const toServer = packet.direction === 'client-to-server';
  const source = toServer ? clientBoundary : serverBoundary;
  const destination = toServer ? serverBoundary : clientBoundary;
  const laneOffset = (toServer ? -9 : 9) + (packet.visualLaneOffset ?? 0);
  return {
    x: source.x + (destination.x - source.x) * progress,
    y: source.y + (destination.y - source.y) * progress + laneOffset,
  };
}

// Describes the diagram without revealing mission-specific behavior or attack clues.
export function getNetworkDiagramDescription(diagram) {
  const clientCount = diagram.clients.length;
  const resolverCount = diagram.resolvers?.length ?? 0;
  const routerCount = diagram.routers?.length ?? 0;
  const resolverDescription = resolverCount
    ? `, ${resolverCount} DNS resolver${resolverCount === 1 ? '' : 's'},`
    : '';
  const routerDescription = routerCount
    ? `, ${routerCount} router${routerCount === 1 ? '' : 's'},`
    : '';
  const hostedWebpageDescription = diagram.hostedWebpage
    ? ` The server hosts ${diagram.hostedWebpage.address}.`
    : '';
  return `Interactive network diagram with ${clientCount} client${clientCount === 1 ? '' : 's'}${resolverDescription}${routerDescription} and one server.${hostedWebpageDescription} Select a device or packet to investigate.`;
}


export function createNetworkObserverPanel({
  diagram,
  createSimulation,
  statusIndicator = null,
  isPacketInvestigable = () => true,
  shouldHintClient = () => false,
  shouldHintPacket = () => false,
  clientStatusLabels = {},
  getServerState = () => ({ statusLabel: 'Online' }),
  getRouterState = () => ({ statusLabel: 'Forwarding', underPressure: false }),
  getResolverState = () => ({ statusLabel: 'Resolving', validated: false }),
  blockOverlayLabel = '',
  attackPacketType = null,
  onStateChange,
  onInvestigate = () => {},
  onRestart = () => {},
  onSpeedChange = () => {},
  speedMultiplier = 1,
  speedOptions = [],
  hintsEnabled = false,
}) {
  const section = document.createElement('section');
  section.className = 'panel network-observer';
  section.setAttribute('aria-labelledby', 'observer-title');
  section.innerHTML = `
    <div class="section-heading">
      <h2 id="observer-title"></h2>
      <span class="observer-status-indicator" hidden></span>
    </div>
    <svg class="network-diagram" viewBox="${diagram.viewBox ?? '0 0 900 420'}" role="group" aria-labelledby="network-title network-description">
      <title id="network-title"></title>
      <desc id="network-description"></desc>

      <defs>
        <marker id="packet-arrow-forward" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" markerUnits="userSpaceOnUse" orient="auto">
          <path d="M0 0 8 4 0 8Z"></path>
        </marker>
        <marker id="packet-arrow-reverse" viewBox="0 0 8 8" refX="1" refY="4" markerWidth="5" markerHeight="5" markerUnits="userSpaceOnUse" orient="auto">
          <path d="M8 0 0 4 8 8Z"></path>
        </marker>
      </defs>

      <g class="connection-lines"></g>
      <g class="hosted-webpage-connection" hidden></g>
      <g class="network-packets"></g>
      <g class="tcp-filter" aria-hidden="true" hidden>
        <rect x="-9" y="-48" width="18" height="96" rx="7"></rect>
        <path d="M-4-16 4-16M-4-8 4-8M-4 0 4 0M-4 8 4 8M-4 16 4 16"></path>
        <text class="traffic-block-label" y="65" text-anchor="middle"></text>
      </g>
      <g class="network-devices"></g>
      <g class="hosted-webpage" hidden></g>
      <g class="network-bandwidth-meter" hidden></g>
      <g class="tcp-backlog" hidden></g>
    </svg>
    <div class="simulation-controls" aria-label="Simulation controls">
      <div class="simulation-playback-controls">
        <button class="button--primary" type="button" data-action="play" aria-pressed="false">Play</button>
        <button class="button--secondary" type="button" data-action="pause" aria-pressed="false">Pause</button>
        <button class="button--secondary" type="button" data-action="restart">Restart</button>
      </div>
      <div class="simulation-speed-control" role="group" aria-label="Simulation speed">
        <span>Speed</span>
        <div class="simulation-speed-options">
          ${speedOptions.map((option) => `
            <button
              class="simulation-speed-button${option.multiplier === speedMultiplier ? ' is-selected' : ''}"
              type="button"
              data-speed="${option.multiplier}"
              aria-label="${option.label}, ${option.multiplier} times speed"
              aria-pressed="${option.multiplier === speedMultiplier}"
            >${option.multiplier}×</button>
          `).join('')}
        </div>
      </div>
    </div>
    <span class="investigation-hover-hint" aria-hidden="true" hidden></span>
  `;

  section.querySelector('#observer-title').textContent = diagram.heading ?? 'Network Observer';
  decorateHeading(section.querySelector('#observer-title'), panelIconMappings.networkObserver);
  section.querySelector('#network-title').textContent = diagram.title;
  section.querySelector('#network-description').textContent = getNetworkDiagramDescription(diagram);

  const svgNamespace = 'http://www.w3.org/2000/svg';
  const linesGroup = section.querySelector('.connection-lines');
  const devicesGroup = section.querySelector('.network-devices');
  const packetsGroup = section.querySelector('.network-packets');
  const hostedWebpageGroup = section.querySelector('.hosted-webpage');
  const hostedWebpageConnection = section.querySelector('.hosted-webpage-connection');
  const bandwidthMeterGroup = section.querySelector('.network-bandwidth-meter');
  const hoverHint = section.querySelector('.investigation-hover-hint');
  hoverHint.append(createIcon('search', { size: 16 }));
  const observerStatusIndicator = section.querySelector('.observer-status-indicator');
  if (statusIndicator) {
    observerStatusIndicator.textContent = statusIndicator.label;
  }
  const clientSlotElements = [];
  const connectionPathElements = new Map();
  const persistentConnectionKeysBySlot = new Map();
  const packetElements = new Map();
  const blockOverlay = section.querySelector('.tcp-filter');
  blockOverlay.querySelector('.traffic-block-label').textContent = blockOverlayLabel;
  blockOverlay.setAttribute(
    'transform',
    `translate(${diagram.server.x - 105} ${diagram.server.y})`,
  );
  // Upstream filters sit just beyond the point where filtered packet cards stop.
  const clientFilterOffset = 165;
  const clientFilterOverlays = diagram.clients.map((client) => {
    const overlay = blockOverlay.cloneNode(true);
    overlay.hidden = true;
    overlay.setAttribute(
      'transform',
      `translate(${client.x + clientFilterOffset} ${client.y})`,
    );
    blockOverlay.parentNode.insertBefore(overlay, blockOverlay);
    return overlay;
  });
  let showHints = hintsEnabled;
  let latestSimulationState = null;

  const hostedWebpage = diagram.hostedWebpage;
  if (hostedWebpage) {
    const centerX = hostedWebpage.x + hostedWebpage.width / 2;
    hostedWebpageConnection.removeAttribute('hidden');
    hostedWebpageConnection.innerHTML = `
      <path d="M ${diagram.server.x} ${diagram.server.y - 55} L ${centerX} ${hostedWebpage.y + hostedWebpage.height}"></path>
    `;
    hostedWebpageGroup.removeAttribute('hidden');
    hostedWebpageGroup.setAttribute('role', 'img');
    hostedWebpageGroup.setAttribute(
      'transform',
      `translate(${hostedWebpage.x} ${hostedWebpage.y})`,
    );
    hostedWebpageGroup.innerHTML = `
      <rect class="hosted-webpage__frame" width="${hostedWebpage.width}" height="${hostedWebpage.height}" rx="8"></rect>
      <rect class="hosted-webpage__toolbar" x="1" y="1" width="${hostedWebpage.width - 2}" height="25" rx="7"></rect>
      <circle class="hosted-webpage__control hosted-webpage__control--close" cx="12" cy="13" r="3"></circle>
      <circle class="hosted-webpage__control hosted-webpage__control--minimize" cx="22" cy="13" r="3"></circle>
      <circle class="hosted-webpage__control hosted-webpage__control--maximize" cx="32" cy="13" r="3"></circle>
      <rect class="hosted-webpage__address-bar" x="42" y="6" width="${hostedWebpage.width - 50}" height="14" rx="5"></rect>
      <text class="hosted-webpage__address" x="49" y="16"></text>
      <g class="hosted-webpage__normal">
        <path class="hosted-webpage__shield" d="M120 38l9 4v7c0 7-4 11-9 13-5-2-9-6-9-13v-7z"></path>
        <text class="hosted-webpage__title" x="120" y="79" text-anchor="middle"></text>
        <text class="hosted-webpage__subtitle" x="120" y="94" text-anchor="middle"></text>
      </g>
      <g class="hosted-webpage__error">
        <text class="hosted-webpage__error-code" x="120" y="60" text-anchor="middle">503</text>
        <text class="hosted-webpage__error-title" x="120" y="79" text-anchor="middle">Service Unavailable</text>
        <text class="hosted-webpage__error-detail" x="120" y="95" text-anchor="middle">Application overloaded</text>
      </g>
    `;
    hostedWebpageGroup.querySelector('.hosted-webpage__address').textContent =
      hostedWebpage.address;
    hostedWebpageGroup.querySelector('.hosted-webpage__title').textContent =
      hostedWebpage.title;
    hostedWebpageGroup.querySelector('.hosted-webpage__subtitle').textContent =
      hostedWebpage.subtitle;
  }

  function renderHostedWebpage(state) {
    if (!hostedWebpage) return;
    const isUnavailable = hostedWebpage.isUnavailable(state);
    hostedWebpageGroup.classList.toggle('is-unavailable', isUnavailable);
    hostedWebpageConnection.classList.toggle('is-unavailable', isUnavailable);
    hostedWebpageGroup.setAttribute(
      'aria-label',
      isUnavailable
        ? `${hostedWebpage.address}, 503 Service Unavailable, application overloaded`
        : `${hostedWebpage.address}, ${hostedWebpage.title}, website online`,
    );
  }

  const bandwidthMeter = diagram.bandwidthMeter;
  if (bandwidthMeter) {
    const meterWidth = bandwidthMeter.width ?? 210;
    const trackWidth = meterWidth - 20;
    bandwidthMeterGroup.removeAttribute('hidden');
    bandwidthMeterGroup.setAttribute(
      'transform',
      `translate(${bandwidthMeter.x} ${bandwidthMeter.y})`,
    );
    bandwidthMeterGroup.innerHTML = `
      <rect class="network-bandwidth-meter__panel" width="${meterWidth}" height="66" rx="8"></rect>
      <text class="network-bandwidth-meter__title" x="10" y="17"></text>
      <text class="network-bandwidth-meter__status" x="${meterWidth - 10}" y="17" text-anchor="end"></text>
      <text class="network-bandwidth-meter__value" x="10" y="37"></text>
      <rect class="network-bandwidth-meter__track" x="10" y="48" width="${trackWidth}" height="8" rx="4"></rect>
      <rect class="network-bandwidth-meter__fill" x="10" y="48" width="0" height="8" rx="4"></rect>
    `;
    bandwidthMeterGroup.querySelector('.network-bandwidth-meter__title').textContent =
      bandwidthMeter.label;
  }

  function renderBandwidthMeter(state) {
    if (!bandwidthMeter) return;
    const meterWidth = bandwidthMeter.width ?? 210;
    const capacity = Math.min(100, Math.max(0, bandwidthMeter.capacity(state)));
    const formattedValue = bandwidthMeter.format(state);
    const status = bandwidthMeter.status(state);
    bandwidthMeterGroup.dataset.tone = status.tone;
    bandwidthMeterGroup.querySelector('.network-bandwidth-meter__value').textContent =
      formattedValue;
    bandwidthMeterGroup.querySelector('.network-bandwidth-meter__status').textContent =
      status.label;
    bandwidthMeterGroup.querySelector('.network-bandwidth-meter__fill').setAttribute(
      'width',
      String(((meterWidth - 20) * capacity) / 100),
    );
    bandwidthMeterGroup.setAttribute(
      'aria-label',
      `${bandwidthMeter.label}, ${formattedValue}, ${status.label}`,
    );
  }

  if (diagram.connections) {
    diagram.connections.forEach(({ sourceId, destinationId }) => {
      const endpoints = [
        ...diagram.clients,
        ...(diagram.routers ?? []),
        ...(diagram.resolvers ?? []),
        diagram.server,
      ];
      const source = endpoints.find((endpoint) => endpoint.id === sourceId);
      const destination = endpoints.find((endpoint) => endpoint.id === destinationId);
      if (!source || !destination) return;
      const deltaX = destination.x - source.x;
      const horizontalDirection = Math.sign(deltaX) || 1;
      const getHorizontalInset = (endpoint) => {
        if (endpoint.id === diagram.server.id) return 80;
        if ((diagram.resolvers ?? []).some((resolver) => resolver.id === endpoint.id)) {
          return 67;
        }
        if ((diagram.routers ?? []).some((router) => router.id === endpoint.id)) return 67;
        return 70;
      };
      const sourceInset = getHorizontalInset(source);
      const destinationInset = getHorizontalInset(destination);

      function createDirectionalPath(className, laneOffset, markerName, markerValue) {
        const path = document.createElementNS(svgNamespace, 'path');
        const startX = source.x + horizontalDirection * sourceInset;
        const startY = source.y + laneOffset;
        const endX = destination.x - horizontalDirection * destinationInset;
        const endY = destination.y + laneOffset;
        path.classList.add('connection-path', className);
        path.setAttribute(
          'd',
          `M ${startX} ${startY} L ${endX} ${endY}`,
        );
        path.setAttribute(markerName, markerValue);
        path.setAttribute('visibility', 'hidden');
        linesGroup.append(path);
        return path;
      }

      connectionPathElements.set(
        `${sourceId}->${destinationId}`,
        createDirectionalPath(
          'connection-path--outbound',
          -9,
          'marker-end',
          'url(#packet-arrow-forward)',
        ),
      );
      connectionPathElements.set(
        `${destinationId}->${sourceId}`,
        createDirectionalPath(
          'connection-path--inbound',
          9,
          'marker-start',
          'url(#packet-arrow-reverse)',
        ),
      );
    });
  }

  // Applies mission-defined packet hints to the packet nodes already on screen.
  function updatePacketHints(state = latestSimulationState) {
    packetElements.forEach((element) => {
      element.classList.toggle(
        'is-hinted',
        Boolean(showHints && element.packetData && shouldHintPacket(element.packetData, state)),
      );
    });
  }

  // Updates the reusable client positions from the latest simulation state.
  function renderClients(state) {
    const clientsBySlot = new Map(
      state.visibleClients.map((client) => [client.slotIndex, client]),
    );

    clientSlotElements.forEach((slotElements, slotIndex) => {
      const client = clientsBySlot.get(slotIndex);
      const presentation = getClientPresentation(client, showHints, clientStatusLabels);
      const visibility = client ? 'visible' : 'hidden';
      if (client) {
        if (slotElements.label.textContent !== client.label) {
          slotElements.label.textContent = client.label;
        }
        if (slotElements.device.dataset.objectId !== client.id) {
          slotElements.device.dataset.objectId = client.id;
        }
        if (slotElements.device.getAttribute('aria-label') !== presentation.ariaLabel) {
          slotElements.device.setAttribute('aria-label', presentation.ariaLabel);
        }
        slotElements.device.investigationContext = { kind: 'client', client };
      } else {
        delete slotElements.device.dataset.objectId;
        slotElements.device.investigationContext = null;
        slotElements.device.removeAttribute('aria-label');
      }
      slotElements.device.classList.toggle(
        'is-hinted',
        Boolean(client && showHints && shouldHintClient(client, state)),
      );
      slotElements.device.classList.toggle('is-waiting', presentation?.isWaiting === true);
      slotElements.device.classList.toggle(
        'is-connected',
        ['connected', 'communicating'].includes(client?.state),
      );
      slotElements.device.classList.toggle(
        'is-connecting',
        Boolean(
          client
          && !['connected', 'communicating'].includes(client.state)
          && !presentation?.isWaiting,
        ),
      );
      slotElements.statusLabel.textContent = presentation?.statusLabel ?? '';
      slotElements.statusLabel.setAttribute(
        'visibility',
        client ? 'visible' : 'hidden',
      );
      if (slotElements.device.getAttribute('visibility') !== visibility) {
        slotElements.outboundPath?.setAttribute('visibility', visibility);
        slotElements.inboundPath?.setAttribute('visibility', visibility);
        slotElements.device.setAttribute('visibility', visibility);
      }
      const tabIndex = client ? '0' : '-1';
      if (slotElements.device.getAttribute('tabindex') !== tabIndex) {
        slotElements.device.setAttribute('tabindex', tabIndex);
      }
    });
  }

  function renderPersistentConnections(state) {
    if (!diagram.connections) return;
    const clientsBySlot = new Map(
      state.visibleClients.map((client) => [client.slotIndex, client]),
    );
    persistentConnectionKeysBySlot.forEach((connection, slotIndex) => {
      const client = clientsBySlot.get(slotIndex);
      if (!client || (connection.clientId && connection.clientId !== client.id)) {
        persistentConnectionKeysBySlot.delete(slotIndex);
      }
    });
    const visibleConnectionKeys = new Set();
    persistentConnectionKeysBySlot.forEach(({ keys }) => {
      keys.forEach((key) => visibleConnectionKeys.add(key));
    });
    connectionPathElements.forEach((path, key) => {
      path.setAttribute(
        'visibility',
        visibleConnectionKeys.has(key) ? 'visible' : 'hidden',
      );
    });
  }

  // Places the magnifying-glass beside an investigable object.
  function showHoverHint(event) {
    hoverHint.hidden = false;
    hoverHint.style.left = `${event.clientX + 14}px`;
    hoverHint.style.top = `${event.clientY + 14}px`;
  }

  function hideHoverHint() {
    hoverHint.hidden = true;
  }

  // Adds mouse investigation behavior to an SVG element.
  function makeInvestigable(element, objectId, label, getContext = null) {
    // Sends the selected object's current data back to the mission page.
    function investigate() {
      const context = getContext ? getContext() : element.investigationContext;
      if (!context) return;
      onInvestigate(element.dataset.objectId, context);
    }

    element.classList.add('investigable');
    element.dataset.objectId = objectId;
    element.setAttribute('role', 'button');
    element.setAttribute('tabindex', '0');
    element.setAttribute('aria-label', `Investigate ${label}`);
    element.addEventListener('click', investigate);
    element.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      investigate();
    });
    element.addEventListener('pointerenter', showHoverHint);
    element.addEventListener('pointermove', showHoverHint);
    element.addEventListener('pointerleave', hideHoverHint);
  }

  diagram.clients.forEach((client, slotIndex) => {
    let outboundPath = null;
    let inboundPath = null;
    if (!diagram.connections) {
      outboundPath = document.createElementNS(svgNamespace, 'path');
      outboundPath.classList.add('connection-path', 'connection-path--outbound');
      outboundPath.setAttribute(
        'd',
        `M ${client.x + 70} ${client.y - 9} L ${diagram.server.x - 80} ${diagram.server.y - 9}`,
      );
      outboundPath.setAttribute('marker-end', 'url(#packet-arrow-forward)');
      outboundPath.setAttribute('visibility', 'hidden');
      linesGroup.append(outboundPath);

      inboundPath = document.createElementNS(svgNamespace, 'path');
      inboundPath.classList.add('connection-path', 'connection-path--inbound');
      inboundPath.setAttribute(
        'd',
        `M ${client.x + 70} ${client.y + 9} L ${diagram.server.x - 80} ${diagram.server.y + 9}`,
      );
      inboundPath.setAttribute('marker-start', 'url(#packet-arrow-reverse)');
      inboundPath.setAttribute('visibility', 'hidden');
      linesGroup.append(inboundPath);
    }

    const device = document.createElementNS(svgNamespace, 'g');
    device.classList.add('network-device');
    device.setAttribute('visibility', 'hidden');
    device.setAttribute('transform', `translate(${client.x} ${client.y})`);
    device.innerHTML = `
      <rect class="network-device__card" x="-65" y="-40" width="130" height="80" rx="8"></rect>
      <g class="network-device__icon network-device__icon--client" aria-hidden="true">
        <rect x="-18" y="-27" width="36" height="24" rx="3"></rect>
        <path d="M-7 3h14M0-3v6"></path>
      </g>
      <circle class="network-device__state-dot" cx="49" cy="-25" r="4"></circle>
      <text class="network-device__label" y="15" text-anchor="middle" dominant-baseline="middle">${client.label}</text>
      <text class="network-device__status" y="30" text-anchor="middle" dominant-baseline="middle" visibility="hidden"></text>
    `;
    makeInvestigable(device, client.id, client.label);
    devicesGroup.append(device);
    clientSlotElements[slotIndex] = {
      outboundPath,
      inboundPath,
      device,
      label: device.querySelector('.network-device__label'),
      statusLabel: device.querySelector('.network-device__status'),
    };
  });

  const resolverElements = (diagram.resolvers ?? []).map((resolver) => {
    const device = document.createElementNS(svgNamespace, 'g');
    device.classList.add('network-device', 'network-device--resolver', 'is-connected');
    device.setAttribute('transform', `translate(${resolver.x} ${resolver.y})`);
    device.innerHTML = `
      <rect class="network-device__card" x="-62" y="-38" width="124" height="76" rx="8"></rect>
      <g class="network-device__icon network-device__icon--resolver" aria-hidden="true">
        <circle cx="0" cy="-15" r="13"></circle>
        <path d="M-13-15h26M0-28c5 7 5 19 0 26M0-28c-5 7-5 19 0 26"></path>
      </g>
      <circle class="network-device__state-dot" cx="47" cy="-24" r="4"></circle>
      <text class="network-device__label" y="14" text-anchor="middle" dominant-baseline="middle">${resolver.label}</text>
      <text class="network-device__status" y="28" text-anchor="middle" dominant-baseline="middle">Resolving</text>
    `;
    device.investigationContext = { kind: 'resolver', resolver };
    makeInvestigable(device, resolver.id, resolver.label);
    devicesGroup.append(device);
    return {
      device,
      statusLabel: device.querySelector('.network-device__status'),
    };
  });

  function renderResolvers(state) {
    const presentation = getResolverState(state);
    resolverElements.forEach(({ device, statusLabel }) => {
      device.classList.toggle('is-dnssec-enabled', presentation.validated === true);
      statusLabel.textContent = presentation.statusLabel ?? 'Resolving';
    });
  }

  const routerElements = (diagram.routers ?? []).map((router) => {
    const device = document.createElementNS(svgNamespace, 'g');
    device.classList.add('network-device', 'network-device--router', 'is-connected');
    device.setAttribute('transform', `translate(${router.x} ${router.y})`);
    device.innerHTML = `
      <rect class="network-device__card" x="-62" y="-38" width="124" height="76" rx="8"></rect>
      <g class="network-device__icon network-device__icon--router" aria-hidden="true">
        <rect x="-22" y="-29" width="44" height="25" rx="5"></rect>
        <path d="M-12-17h24M-8-22-13-17-8-12M8-22 13-17 8-12"></path>
      </g>
      <circle class="network-device__state-dot" cx="47" cy="-24" r="4"></circle>
      <text class="network-device__label" y="14" text-anchor="middle" dominant-baseline="middle">${router.label}</text>
      <text class="network-device__status" y="28" text-anchor="middle" dominant-baseline="middle">Forwarding</text>
    `;
    device.investigationContext = { kind: 'router', router };
    makeInvestigable(device, router.id, router.label);
    devicesGroup.append(device);
    return {
      device,
      statusLabel: device.querySelector('.network-device__status'),
    };
  });

  function renderRouters(state) {
    const presentation = getRouterState(state);
    routerElements.forEach(({ device, statusLabel }) => {
      device.classList.toggle('is-under-pressure', presentation.underPressure === true);
      device.classList.toggle('is-unresponsive', presentation.unresponsive === true);
      device.classList.toggle('is-recovering', presentation.recovering === true);
      statusLabel.textContent = presentation.statusLabel ?? 'Forwarding';
    });
  }

  const serverDevice = document.createElementNS(svgNamespace, 'g');
  serverDevice.classList.add('network-device', 'network-device--server');
  serverDevice.setAttribute(
    'transform',
    `translate(${diagram.server.x} ${diagram.server.y})`,
  );
  serverDevice.innerHTML = `
    <rect class="network-device__card" x="-75" y="-55" width="150" height="110" rx="10"></rect>
    <g class="network-device__icon network-device__icon--server" aria-hidden="true">
      <rect x="-28" y="-38" width="56" height="19" rx="3"></rect>
      <rect x="-28" y="-15" width="56" height="19" rx="3"></rect>
      <circle cx="17" cy="-28.5" r="2"></circle>
      <circle cx="17" cy="-5.5" r="2"></circle>
      <path d="M-19-29h20M-19-6h20"></path>
    </g>
    <circle class="network-device__state-dot" cx="58" cy="-39" r="5"></circle>
    <text class="network-device__label" y="24" text-anchor="middle" dominant-baseline="middle">${diagram.server.label}</text>
    <text class="network-device__status" y="42" text-anchor="middle" dominant-baseline="middle">Online</text>
  `;
  makeInvestigable(serverDevice, diagram.server.id, diagram.server.label);
  serverDevice.investigationContext = {
    kind: diagram.server.investigationKind ?? 'server',
  };
  devicesGroup.append(serverDevice);
  const serverStatus = serverDevice.querySelector('.network-device__status');

  const backlogConfig = diagram.pendingConnectionBacklog ?? null;
  const backlogGroup = section.querySelector('.tcp-backlog');
  const backlogSlotElements = [];

  function buildPendingBacklog(slotCount) {
    if (!backlogConfig) return;
    const columns = Math.min(backlogConfig.maxColumns ?? 5, slotCount);
    const rows = Math.max(1, Math.ceil(slotCount / columns));
    const padding = 8;
    const headerHeight = 27;
    const gap = 5;
    const slotHeight = 30;
    const slotWidth = (
      backlogConfig.width - padding * 2 - gap * (columns - 1)
    ) / columns;
    const panelHeight = headerHeight + rows * slotHeight + (rows - 1) * gap + padding;
    backlogGroup.innerHTML = `
      <rect class="tcp-backlog__panel" width="${backlogConfig.width}" height="${panelHeight}" rx="8"></rect>
      <text class="tcp-backlog__title" x="${padding}" y="17"></text>
      <text class="tcp-backlog__count" x="${backlogConfig.width - padding}" y="17" text-anchor="end"></text>
      <g class="tcp-backlog__slots"></g>
    `;
    backlogGroup.querySelector('.tcp-backlog__title').textContent =
      backlogConfig.title ?? 'Pending TCP Connections';
    backlogSlotElements.length = 0;
    const slots = backlogGroup.querySelector('.tcp-backlog__slots');
    for (let index = 0; index < slotCount; index += 1) {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const slot = document.createElementNS(svgNamespace, 'g');
      slot.classList.add('tcp-backlog__slot');
      slot.setAttribute(
        'transform',
        `translate(${padding + column * (slotWidth + gap)} ${headerHeight + row * (slotHeight + gap)})`,
      );
      slot.innerHTML = `
        <rect width="${slotWidth}" height="${slotHeight}" rx="5"></rect>
        <g class="tcp-backlog__clock" transform="translate(${slotWidth / 2} ${slotHeight / 2})" aria-hidden="true">
          <circle r="6"></circle>
          <path d="M0-3V0L3 2"></path>
        </g>
        <text x="${slotWidth / 2}" y="${slotHeight / 2 + 3}" text-anchor="middle"></text>
      `;
      slots.append(slot);
      backlogSlotElements.push({
        slot,
        label: slot.querySelector('text'),
        clock: slot.querySelector('.tcp-backlog__clock'),
      });
    }
    backlogGroup.dataset.slotCount = String(slotCount);
  }

  function renderPendingBacklog(state) {
    if (!backlogConfig) return;
    const entries = backlogConfig.getEntries?.(state)
      ?? state.displayedPendingConnections
      ?? state.pendingConnections
      ?? [];
    const capacity = backlogConfig.getCapacity?.(state)
      ?? state.backlogCapacity
      ?? backlogConfig.capacity;
    const slotCount = Math.max(capacity, entries.length);
    if (Number(backlogGroup.dataset.slotCount) !== slotCount) {
      buildPendingBacklog(slotCount);
    }
    backlogGroup.classList.toggle(
      'is-under-pressure',
      entries.length >= Math.ceil(capacity * 0.6),
    );
    backlogGroup.querySelector('.tcp-backlog__count').textContent =
      `${entries.length} / ${capacity}`;
    backlogGroup.setAttribute(
      'aria-label',
      `Investigate ${backlogConfig.title ?? 'pending TCP connections'}, ${entries.length} of ${capacity} slots filled`,
    );
    backlogSlotElements.forEach(({ slot, label, clock }, index) => {
      const entry = entries[index];
      slot.classList.toggle('is-occupied', Boolean(entry));
      slot.classList.toggle('is-attack', entry?.isAttack === true);
      label.textContent = entry?.clientLabel ?? '';
      clock.setAttribute('visibility', entry ? 'hidden' : 'visible');
    });
  }

  if (backlogConfig) {
    backlogGroup.removeAttribute('hidden');
    backlogGroup.setAttribute(
      'transform',
      `translate(${backlogConfig.x} ${backlogConfig.y})`,
    );
    renderPendingBacklog({
      pendingConnections: [],
      backlogCapacity: backlogConfig.capacity,
    });
    backlogGroup.investigationContext = {
      kind: backlogConfig.investigationKind ?? 'backlog',
      objectId: backlogConfig.objectId ?? 'tcp-backlog',
    };
    makeInvestigable(
      backlogGroup,
      'tcp-backlog',
      backlogConfig.title ?? 'pending TCP connections',
    );
  }

  function renderServer(state) {
    const presentation = getServerState(state);
    serverDevice.classList.toggle('is-under-pressure', presentation.underPressure === true);
    serverDevice.classList.toggle('is-recovering', presentation.recovering === true);
    serverDevice.classList.toggle('is-protected', presentation.protected === true);
    serverStatus.textContent = presentation.statusLabel;
    serverStatus.classList.toggle(
      'is-compact',
      String(presentation.statusLabel ?? '').length > 20,
    );
    const showAllClientFilters = presentation.blockOverlayAllClients === true;
    blockOverlay.toggleAttribute(
      'hidden',
      presentation.showBlockOverlay !== true || showAllClientFilters,
    );
    blockOverlay.classList.toggle('is-active', presentation.blockOverlayActive === true);
    blockOverlay.querySelector('.traffic-block-label').textContent =
      presentation.blockOverlayLabel ?? blockOverlayLabel;
    const filterClient = diagram.clients[presentation.blockOverlaySlot];
    const overlayTarget = [
      ...(diagram.routers ?? []),
      ...(diagram.resolvers ?? []),
      diagram.server,
    ].find((endpoint) => endpoint.id === presentation.blockOverlayTargetId);
    blockOverlay.setAttribute(
      'transform',
      filterClient
        ? `translate(${filterClient.x + 105} ${filterClient.y})`
        : overlayTarget
          ? `translate(${overlayTarget.x - 105} ${overlayTarget.y})`
          : `translate(${diagram.server.x - 105} ${diagram.server.y})`,
    );
    clientFilterOverlays.forEach((overlay) => {
      overlay.toggleAttribute('hidden', !showAllClientFilters);
      overlay.classList.toggle(
        'is-active',
        presentation.blockOverlayActive === true,
      );
      overlay.querySelector('.traffic-block-label').textContent =
        presentation.blockOverlayLabel ?? blockOverlayLabel;
    });
  }

  const playButton = section.querySelector('[data-action="play"]');
  const pauseButton = section.querySelector('[data-action="pause"]');
  const speedButtons = [...section.querySelectorAll('[data-speed]')];

  // Creates, moves, and removes packet elements 
  function renderPackets(packets) {
    // Packet IDs let existing SVG nodes move each frame without recreating the whole diagram.
    const activePacketIds = new Set(packets.map((packet) => packet.id));
    packetElements.forEach((element, packetId) => {
      if (!activePacketIds.has(packetId)) {
        element.remove();
        packetElements.delete(packetId);
      }
    });

    clientSlotElements.forEach(({ outboundPath, inboundPath }) => {
      outboundPath?.classList.remove('is-active');
      inboundPath?.classList.remove('is-active');
    });
    new Set(connectionPathElements.values()).forEach((path) => {
      path.classList.remove('is-active');
    });

    const connectionKeysBySlotThisFrame = new Map();

    packets.forEach((packet) => {
      let element = packetElements.get(packet.id);
      if (!element) {
        element = document.createElementNS(svgNamespace, 'g');
        element.classList.add('network-packet');
        element.innerHTML = `
          <rect class="network-packet__hit-area" x="-60" y="-25" width="120" height="50" rx="10"></rect>
          <rect class="network-packet__body" x="-56" y="-21" width="112" height="42" rx="8"></rect>
          <text class="network-packet__type" y="-7" text-anchor="middle" dominant-baseline="middle"></text>
          <text class="network-packet__route" y="9" text-anchor="middle" dominant-baseline="middle"></text>
          <g class="network-packet__validation" transform="translate(47 -13)" aria-hidden="true">
            <circle r="7"></circle>
            <path d="M-3 0l2 2 4-5"></path>
          </g>
        `;
        if (isPacketInvestigable(packet)) {
          makeInvestigable(element, packet.id, `${packet.type} packet`);
        }
        packetsGroup.append(element);
        packetElements.set(packet.id, element);
      }
      if (isPacketInvestigable(packet)) {
        element.dataset.objectId = packet.id;
        element.investigationContext = { kind: 'packet', packet };
      }
      element.packetData = packet;
      element.classList.toggle(
        'is-hinted',
        Boolean(showHints && shouldHintPacket(packet, latestSimulationState)),
      );
      const position = getPacketVisualPosition(packet, diagram);
      element.classList.toggle('is-server-bound', packet.direction === 'client-to-server');
      element.classList.toggle('is-client-bound', packet.direction === 'server-to-client');
      element.classList.toggle(
        'is-response-packet',
        ['DNS Response', 'HTTP Response', 'Response'].includes(packet.type),
      );
      element.classList.toggle('uses-syn-cookie', packet.usesSynCookie === true);
      element.classList.toggle('is-dnssec-validated', packet.dnssecValidated === true);
      element.classList.toggle('will-be-blocked', packet.willBeBlocked === true);
      element.classList.toggle(
        'is-attack-traffic',
        Boolean(attackPacketType) && packet.isAttack === true && packet.type === attackPacketType,
      );
      element.setAttribute('transform', `translate(${position.x} ${position.y})`);
      element.setAttribute(
        'aria-label',
        `Investigate ${packet.type} packet from ${packet.sourceLabel} to ${packet.destinationLabel}`,
      );
      element.querySelector('.network-packet__type').textContent =
        packet.usesSynCookie ? `${packet.type} · Cookie` : packet.type;
      element.querySelector('.network-packet__route').textContent =
        `${packet.sourceLabel} → ${packet.destinationLabel}`;
      const packetSlotIndex = getPacketConnectionSlot(packet, latestSimulationState);
      const slotElements = clientSlotElements[packetSlotIndex];
      const diagramClientId = diagram.clients[packetSlotIndex]?.id;
      const staticEndpointIds = new Set([
        ...diagram.clients.map((client) => client.id),
        ...(diagram.routers ?? []).map((router) => router.id),
        ...(diagram.resolvers ?? []).map((resolver) => resolver.id),
        diagram.server.id,
      ]);
      const normalizeEndpointId = (endpointId) =>
        staticEndpointIds.has(endpointId) ? endpointId : diagramClientId;
      const sourcePathId = normalizeEndpointId(packet.sourceId);
      const destinationPathId = normalizeEndpointId(packet.destinationId);
      const activateConnection = (sourceId, destinationId) => {
        const activeKey = `${sourceId}->${destinationId}`;
        const returnKey = `${destinationId}->${sourceId}`;
        const activePath = connectionPathElements.get(activeKey);
        const returnPath = connectionPathElements.get(returnKey);
        activePath?.classList.add('is-active');
        activePath?.setAttribute('visibility', 'visible');
        returnPath?.setAttribute('visibility', 'visible');
        if (activePath || returnPath) {
          const connection = connectionKeysBySlotThisFrame.get(packetSlotIndex) ?? {
            clientId: packet.clientId,
            keys: new Set(),
          };
          if (activePath) connection.keys.add(activeKey);
          if (returnPath) connection.keys.add(returnKey);
          connectionKeysBySlotThisFrame.set(packetSlotIndex, connection);
        }
      };
      if (diagram.packetRouterId) {
        activateConnection(sourcePathId, diagram.packetRouterId);
        if (!packet.stopsAtRouter
            && !packet.stopsBeforeRouter
            && !packet.willBeDropped
            && !packet.willBeFiltered) {
          activateConnection(diagram.packetRouterId, destinationPathId);
        }
      } else if (diagram.connections) {
        activateConnection(sourcePathId, destinationPathId);
      } else {
        const activePath = connectionPathElements.get(
          `${sourcePathId}->${destinationPathId}`,
        ) ?? (packet.direction === 'client-to-server'
          ? slotElements?.outboundPath
          : slotElements?.inboundPath);
        const returnPath = connectionPathElements.get(
          `${destinationPathId}->${sourcePathId}`,
        );
        activePath?.classList.add('is-active');
        activePath?.setAttribute('visibility', 'visible');
        returnPath?.setAttribute('visibility', 'visible');
      }
    });
    connectionKeysBySlotThisFrame.forEach((connection, slotIndex) => {
      persistentConnectionKeysBySlot.set(slotIndex, connection);
    });
  }

  const simulation = createSimulation({
    clients: diagram.clients,
    routers: diagram.routers ?? [],
    server: diagram.server,
    speedMultiplier,
    onPacketsChange: renderPackets,
    
    onStateChange(state) {
      latestSimulationState = state;
      playButton.classList.toggle('is-active', state.isPlaying);
      pauseButton.classList.toggle('is-active', !state.isPlaying);
      playButton.setAttribute('aria-pressed', state.isPlaying);
      pauseButton.setAttribute('aria-pressed', !state.isPlaying);
      observerStatusIndicator.hidden = !statusIndicator?.isActive(state);
      if (!observerStatusIndicator.hidden) {
        observerStatusIndicator.textContent = statusIndicator.getLabel?.(state)
          ?? statusIndicator.label;
      }
      section.querySelector('.network-diagram').classList.toggle('is-paused', !state.isPlaying);
      renderClients(state);
      renderPersistentConnections(state);
      updatePacketHints(state);
      renderResolvers(state);
      renderRouters(state);
      renderServer(state);
      renderHostedWebpage(state);
      renderBandwidthMeter(state);
      renderPendingBacklog(state);
      onStateChange(state);
    },
  });

  // Starts or resumes the simulation from the Play button.
  playButton.addEventListener('click', () => simulation.play());
  // Freezes the simulation from the Pause button.
  pauseButton.addEventListener('click', () => simulation.pause());
  // Changes the live simulation speed, highlights its button, and saves the preference.
  speedButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const multiplier = Number(button.dataset.speed);
      speedButtons.forEach((speedButton) => {
        const selected = speedButton === button;
        speedButton.classList.toggle('is-selected', selected);
        speedButton.setAttribute('aria-pressed', selected);
      });
      simulation.setSpeed(multiplier);
      onSpeedChange(multiplier);
    });
  });
  // Resets the simulation
  section.querySelector('[data-action="restart"]').addEventListener('click', () => {
    simulation.reset();
    hideHoverHint();
    onRestart();
  });

  return {
    element: section,
    simulation,
    // Highlights the SVG object selected by the player.
    selectObject(objectId) {
      section.querySelectorAll('.investigable').forEach((element) => {
        element.classList.toggle('is-selected', element.dataset.objectId === objectId);
      });
    },
    // Removes the selection highlight from every investigable object.
    clearSelection() {
      section.querySelectorAll('.investigable').forEach((element) => {
        element.classList.remove('is-selected');
      });
    },
    // Turns mission-defined client and packet hints on or off without restarting.
    setHints(isEnabled) {
      showHints = Boolean(isEnabled);
      latestSimulationState = simulation.getState();
      renderClients(latestSimulationState);
      updatePacketHints(latestSimulationState);
    },
  };
}
