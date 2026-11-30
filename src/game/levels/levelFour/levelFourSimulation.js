import { TrafficSimulation } from '../../trafficSimulation.js';

export class LevelFourSimulation extends TrafficSimulation {
  getPacketIdPrefix() { return 'dns-packet'; }

  // Restores DNS traffic, inbound bandwidth history, and mitigation state.
  resetBehavior() {
    this.activeClients = new Map();
    this.resolvers = this.configuration.resolvers;
    this.nextClientNumber = 1;
    this.exchangeSequence = 0;
    this.incomingHistory = [];
    this.admittedHistory = [];
    this.dropHistory = [];
    this.dnsQueries = 0;
    this.legitimateDnsQueries = 0;
    this.spoofedDnsQueries = 0;
    this.dnsResponses = 0;
    this.normalDnsResponses = 0;
    this.reflectedDnsResponses = 0;
    this.webRequests = 0;
    this.completedExchanges = 0;
    this.droppedPackets = 0;
    this.droppedLegitimatePackets = 0;
    this.filteredReflectedResponses = 0;
    this.filteredIndicatorUntil = 0;
    this.effectiveCapacityKbps = this.configuration.capacityKbps;
    this.upstreamFilteringActive = false;
    this.dnssecEnabled = false;
    this.scheduleInitialClients();
  }

  createClient(slotIndex, isAttackSource = false) {
    const slot = this.clientSlots[slotIndex];
    const number = this.nextClientNumber++;
    return {
      ...slot,
      id: `dns-client-${number}`,
      label: `Client ${number}`,
      slotIndex,
      isAttackSource,
      behavior: 'normal',
      awaitingExchangeId: null,
      disruptedUntil: 0,
      completedExchanges: 0,
    };
  }

  spawnClient(slotIndex) {
    if (this.isClientSlotOccupied(slotIndex)) return;
    if (this.shouldSpawnAttackClient(slotIndex)) return;
    const client = this.createClient(slotIndex);
    this.activeClients.set(client.id, client);
    this.schedule(0, 'begin-dns-lookup', { clientId: client.id });
  }

  createAttackClient(slotIndex) { return this.createClient(slotIndex, true); }
  getFloodPacketType() { return 'DNS Query'; }

  getVisibleClients() {
    return [...this.activeClients.values()].map((client) => ({
      id: client.id,
      label: client.label,
      slotIndex: client.slotIndex,
      state: 'communicating',
      protocol: 'dns',
      behavior: client.isAttackSource && this.spoofedDnsQueries >= 2
        ? 'suspicious'
        : client.disruptedUntil > this.simulationTime
          ? 'disrupted'
          : client.awaitingExchangeId !== null && this.serverShutdown
            ? 'waiting'
            : 'normal',
    }));
  }

  // Starts a normal DNS lookup before the client contacts the web server.
  beginLookup(client) {
    if (!client || client.isAttackSource || client.awaitingExchangeId !== null) return;
    const resolver = this.resolvers[(client.slotIndex + client.completedExchanges) % this.resolvers.length];
    const records = this.configuration.dnsRecords;
    const recordIndex = Math.min(
      records.length - 1,
      Math.floor(this.random() * records.length),
    );
    const dnsRecord = records[recordIndex];
    const exchangeId = `dns-exchange-${++this.exchangeSequence}`;
    client.awaitingExchangeId = exchangeId;
    this.dnsQueries += 1;
    this.legitimateDnsQueries += 1;
    this.spawnPacket('DNS Query', client, resolver, {
      clientId: client.id,
      resolverId: resolver.id,
      exchangeId,
      domain: dnsRecord.domain,
      resolvedIpAddress: dnsRecord.ipAddress,
      recordType: 'A',
      querySizeBytes: this.configuration.querySizeBytes,
      expectedResponseSizeBytes: this.configuration.normalResponseSizeBytes,
      sourceIpAddress: client.id,
      spoofedSource: false,
    });
    this.schedule(this.configuration.clientDisruptionDuration, 'exchange-timeout', {
      clientId: client.id,
      exchangeId,
    });
  }

  // Sends spoofed queries to every resolver using the server's source IP.
  sendFloodPacket(client) {
    const attackCycleId = `dns-attack-cycle-${++this.exchangeSequence}`;
    this.resolvers.forEach((resolver, resolverIndex) => {
      const exchangeId = `${attackCycleId}-${resolverIndex + 1}`;
      this.dnsQueries += 1;
      this.spoofedDnsQueries += 1;
      this.spawnPacket('DNS Query', client, resolver, {
        clientId: client.id,
        resolverId: resolver.id,
        exchangeId,
        attackCycleId,
        domain: this.configuration.attackDomain,
        resolvedIpAddress: this.configuration.dnsRecords[0].ipAddress,
        recordType: 'ANY',
        querySizeBytes: this.configuration.querySizeBytes,
        expectedResponseSizeBytes: this.configuration.amplifiedResponseSizeBytes,
        sourceIpAddress: this.configuration.victimIpAddress,
        spoofedSource: true,
        isAttack: true,
      });
    });
  }

  handleEvent(event) {
    if (this.handleFloodEvent(event)) return;
    if (event.type === 'spawn-client') {
      this.spawnClient(event.slotIndex);
      return;
    }
    if (event.type === 'begin-dns-lookup') {
      this.beginLookup(this.activeClients.get(event.clientId));
      return;
    }
    if (event.type === 'generate-dns-response') {
      this.generateDnsResponse(event.query, event.responseIndex);
      return;
    }
    if (event.type === 'send-web-response') {
      this.sendWebResponse(event);
      return;
    }
    const client = this.activeClients.get(event.clientId);
    if (!client) return;
    if (event.type === 'exchange-timeout' && client.awaitingExchangeId === event.exchangeId) {
      this.disruptClient(client);
    } else if (event.type === 'remove-client') {
      this.removeClient(client.id);
    }
  }

  // One spoofed query schedules several spaced-out responses for amplification.
  handlePacketArrival(packet) {
    if (packet.filteredAtUpstream || packet.droppedByCapacity) return;
    if (packet.type === 'DNS Query') {
      const responseCount = packet.spoofedSource
        ? this.configuration.responsesPerAttackQuery
        : 1;
      for (let responseIndex = 0; responseIndex < responseCount; responseIndex += 1) {
        const responseSpacing = packet.spoofedSource
          ? responseIndex * this.configuration.reflectedResponseInterval
          : 0;
        this.schedule(
          this.configuration.resolverProcessingDelay + responseSpacing,
          'generate-dns-response',
          { query: packet, responseIndex },
        );
      }
    } else if (packet.type === 'DNS Response' && !packet.isAttack) {
      this.receiveNormalDnsResponse(packet);
    } else if (packet.type === 'Request') {
      this.schedule(this.configuration.responseDelay, 'send-web-response', {
        clientId: packet.clientId,
        exchangeId: packet.exchangeId,
      });
    } else if (packet.type === 'Response') {
      this.completeExchange(packet);
    }
  }

  // Sends normal replies to clients and reflected replies toward the server.
  generateDnsResponse(query, responseIndex = 0) {
    const resolver = this.resolvers.find((item) => item.id === query.resolverId);
    if (!resolver) return;
    this.dnsResponses += 1;
    if (query.spoofedSource) {
      this.reflectedDnsResponses += 1;
      const filtered = this.upstreamFilteringActive;
      if (filtered) {
        this.filteredReflectedResponses += 1;
        this.filteredIndicatorUntil = this.simulationTime + 1200;
      }
      const dropped = filtered ? false : !this.admitInbound(
        this.configuration.amplifiedResponseSizeBytes,
        true,
      );
      this.spawnPacket('DNS Response', resolver, this.server, {
        clientId: query.clientId,
        resolverId: resolver.id,
        relatedQueryId: query.id,
        responseIndex,
        exchangeId: query.exchangeId,
        domain: query.domain,
        resolvedIpAddress: query.resolvedIpAddress,
        querySizeBytes: query.querySizeBytes,
        responseSizeBytes: this.configuration.amplifiedResponseSizeBytes,
        amplificationFactor: this.configuration.amplifiedResponseSizeBytes / query.querySizeBytes,
        sourceIpAddress: resolver.id,
        destinationIpAddress: query.sourceIpAddress,
        isAttack: true,
        reflected: true,
        filteredAtUpstream: filtered,
        droppedByCapacity: dropped,
      });
      return;
    }

    const client = this.activeClients.get(query.clientId);
    if (!client) return;
    this.normalDnsResponses += 1;
    this.spawnPacket('DNS Response', resolver, client, {
      clientId: client.id,
      resolverId: resolver.id,
      relatedQueryId: query.id,
      exchangeId: query.exchangeId,
      domain: query.domain,
      resolvedIpAddress: query.resolvedIpAddress,
      querySizeBytes: query.querySizeBytes,
      responseSizeBytes: this.configuration.normalResponseSizeBytes,
      amplificationFactor: this.configuration.normalResponseSizeBytes / query.querySizeBytes,
      sourceIpAddress: resolver.id,
      destinationIpAddress: client.id,
      isAttack: false,
      dnssecValidated: this.dnssecEnabled,
    });
  }

  receiveNormalDnsResponse(packet) {
    const client = this.activeClients.get(packet.clientId);
    if (!client || client.awaitingExchangeId !== packet.exchangeId) return;
    this.webRequests += 1;
    const admitted = this.admitInbound(this.configuration.webRequestSizeBytes, false);
    this.spawnPacket('Request', client, this.server, {
      clientId: client.id,
      exchangeId: packet.exchangeId,
      sizeBytes: this.configuration.webRequestSizeBytes,
      droppedByCapacity: !admitted,
      duration: this.configuration.webPacketDuration,
    });
    if (!admitted) this.disruptClient(client);
  }

  sendWebResponse({ clientId, exchangeId }) {
    const client = this.activeClients.get(clientId);
    if (!client || client.awaitingExchangeId !== exchangeId) return;
    this.spawnPacket('Response', this.server, client, {
      clientId,
      exchangeId,
      sizeBytes: this.configuration.webResponseSizeBytes,
      duration: this.configuration.webPacketDuration,
    });
  }

  completeExchange(packet) {
    const client = this.activeClients.get(packet.clientId);
    if (!client || client.awaitingExchangeId !== packet.exchangeId) return;
    client.awaitingExchangeId = null;
    client.completedExchanges += 1;
    this.completedExchanges += 1;
    this.cancelEvents(
      (event) => event.type === 'exchange-timeout'
        && event.clientId === client.id
        && event.exchangeId === packet.exchangeId,
    );
    if (client.completedExchanges >= this.configuration.exchangesPerClient) {
      this.removeClient(client.id);
    } else {
      this.schedule(this.configuration.normalTrafficInterval, 'begin-dns-lookup', {
        clientId: client.id,
      });
    }
  }

  disruptClient(client) {
    if (!client || client.isAttackSource || client.disruptedUntil > this.simulationTime) return;
    client.awaitingExchangeId = null;
    client.disruptedUntil = this.simulationTime + this.configuration.disruptedClientDuration;
    this.schedule(this.configuration.disruptedClientDuration, 'remove-client', {
      clientId: client.id,
    });
  }

  pruneHistory() {
    const cutoff = this.simulationTime - this.configuration.statisticsWindow;
    this.incomingHistory = this.incomingHistory.filter((entry) => entry.at > cutoff);
    this.admittedHistory = this.admittedHistory.filter((entry) => entry.at > cutoff);
    this.dropHistory = this.dropHistory.filter((at) => at > cutoff);
  }

  getWindowCapacityBytes() {
    return (this.effectiveCapacityKbps * 1000 / 8)
      * (this.configuration.statisticsWindow / 1000);
  }

  // Counts all inbound traffic and drops packets once the link is full.
  admitInbound(bytes, isReflected) {
    this.pruneHistory();
    this.incomingHistory.push({ at: this.simulationTime, bytes, isReflected });
    if (this.serverShutdown) {
      this.droppedPackets += 1;
      if (!isReflected) this.droppedLegitimatePackets += 1;
      this.dropHistory.push(this.simulationTime);
      return false;
    }
    const admittedBytes = this.admittedHistory.reduce((total, entry) => total + entry.bytes, 0);
    if (admittedBytes + bytes > this.getWindowCapacityBytes()) {
      this.droppedPackets += 1;
      if (!isReflected) this.droppedLegitimatePackets += 1;
      this.dropHistory.push(this.simulationTime);
      this.serverShutdown = true;
      return false;
    }
    this.admittedHistory.push({ at: this.simulationTime, bytes, isReflected });
    return true;
  }

  getMitigationActions() {
    const apply = (id) => () => this.applyMitigationEffects(id);
    return {
      'apply-upstream-dns-filtering': apply('apply-upstream-dns-filtering'),
      'enable-dnssec': apply('enable-dnssec'),
      'increase-network-bandwidth': apply('increase-network-bandwidth'),
    };
  }

  canApplyMitigation() { return this.attackClientSlot !== null; }

  // Filtering blocks reflected traffic, while the other choices only change visuals or capacity.
  applyMitigationEffects(mitigationId) {
    this.upstreamFilteringActive = mitigationId === 'apply-upstream-dns-filtering';
    this.dnssecEnabled = mitigationId === 'enable-dnssec';
    this.effectiveCapacityKbps = mitigationId === 'increase-network-bandwidth'
      ? this.configuration.increasedCapacityKbps
      : this.configuration.capacityKbps;
    this.filteredIndicatorUntil = 0;
    this.recoveryComplete = this.upstreamFilteringActive;
    if (this.upstreamFilteringActive || mitigationId === 'increase-network-bandwidth') {
      this.serverShutdown = false;
    }
    this.simulationPhase = this.upstreamFilteringActive
      ? 'network-recovered'
      : 'mitigation-ineffective';
  }

  updateSimulationPhase() {
    this.pruneHistory();
    if (this.upstreamFilteringActive) {
      this.serverShutdown = false;
      this.recoveryComplete = true;
      this.simulationPhase = 'network-recovered';
    } else if (this.activeMitigationId) {
      this.simulationPhase = 'mitigation-ineffective';
    } else if (this.serverShutdown) {
      this.simulationPhase = 'server-unresponsive';
    } else if (this.dropHistory.length > 0) {
      this.simulationPhase = 'network-congestion';
    }
  }

  packetSnapshotExtras(packet) {
    const sourceIsClient = packet.source.id.startsWith('dns-client-');
    const destinationIsClient = packet.destination.id.startsWith('dns-client-');
    return {
      endpointRouting: true,
      direction: sourceIsClient || !destinationIsClient
        ? 'client-to-server'
        : 'server-to-client',
      willBeFiltered: packet.filteredAtUpstream === true,
      dnssecValidated: packet.dnssecValidated === true,
      domain: packet.domain,
      resolvedIpAddress: packet.resolvedIpAddress,
      recordType: packet.recordType,
      querySizeBytes: packet.querySizeBytes,
      expectedResponseSizeBytes: packet.expectedResponseSizeBytes,
      responseSizeBytes: packet.responseSizeBytes,
      amplificationFactor: packet.amplificationFactor,
      sourceIpAddress: packet.sourceIpAddress,
      destinationIpAddress: packet.destinationIpAddress,
      spoofedSource: packet.spoofedSource === true,
      reflected: packet.reflected === true,
      relatedQueryId: packet.relatedQueryId,
      responseIndex: packet.responseIndex,
      startedAt: packet.startedAt,
    };
  }

  getState() {
    this.pruneHistory();
    // Bandwidth uses the same rolling window as the packet-loss display.
    const windowSeconds = this.configuration.statisticsWindow / 1000;
    const offeredBytes = this.incomingHistory.reduce((total, entry) => total + entry.bytes, 0);
    const bandwidthKbps = offeredBytes * 8 / windowSeconds / 1000;
    const bandwidthPercent = bandwidthKbps / this.effectiveCapacityKbps * 100;
    return {
      isPlaying: this.isPlaying,
      simulationPhase: this.simulationPhase,
      visibleClients: this.getVisibleClients(),
      activePackets: this.getPackets(),
      attackClientSlot: this.attackClientSlot,
      dnsQueries: this.dnsQueries,
      legitimateDnsQueries: this.legitimateDnsQueries,
      spoofedDnsQueries: this.spoofedDnsQueries,
      dnsResponses: this.dnsResponses,
      normalDnsResponses: this.normalDnsResponses,
      reflectedDnsResponses: this.reflectedDnsResponses,
      webRequests: this.webRequests,
      completedExchanges: this.completedExchanges,
      droppedPackets: this.droppedPackets,
      droppedLegitimatePackets: this.droppedLegitimatePackets,
      filteredReflectedResponses: this.filteredReflectedResponses,
      bandwidthKbps,
      bandwidthPercent,
      networkCapacityKbps: this.effectiveCapacityKbps,
      congestionActive: this.dropHistory.length > 0,
      highUtilizationActive: bandwidthPercent >= 80,
      serverShutdown: this.serverShutdown,
      upstreamFilteringActive: this.upstreamFilteringActive,
      dnssecEnabled: this.dnssecEnabled,
      filteredIndicatorActive: this.simulationTime < this.filteredIndicatorUntil,
      activeMitigationId: this.activeMitigationId,
      recoveryComplete: this.recoveryComplete,
    };
  }
}
