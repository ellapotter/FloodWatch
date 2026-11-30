const svgNamespace = 'http://www.w3.org/2000/svg';

// Builds the slot display used for the TCP backlog and HTTP processing queue.
export function createQueueVisual({ diagram, queueGroup, makeInvestigable }) {
  const config = diagram.pendingConnectionBacklog;
  if (!config) return () => {};

  const slotElements = [];
  const title = config.title ?? 'Pending TCP Connections';

  function buildSlots(slotCount) {
    const columns = Math.min(config.maxColumns ?? 5, slotCount);
    const rows = Math.max(1, Math.ceil(slotCount / columns));
    const padding = 8;
    const headerHeight = 27;
    const gap = 5;
    const slotHeight = 30;
    const slotWidth = (config.width - padding * 2 - gap * (columns - 1)) / columns;
    const panelHeight = headerHeight + rows * slotHeight + (rows - 1) * gap + padding;
    queueGroup.innerHTML = `
      <rect class="tcp-backlog__panel" width="${config.width}" height="${panelHeight}" rx="8"></rect>
      <text class="tcp-backlog__title" x="${padding}" y="17"></text>
      <text class="tcp-backlog__count" x="${config.width - padding}" y="17" text-anchor="end"></text>
      <g class="tcp-backlog__slots"></g>
    `;
    queueGroup.querySelector('.tcp-backlog__title').textContent = title;
    slotElements.length = 0;
    const slots = queueGroup.querySelector('.tcp-backlog__slots');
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
      slotElements.push({
        slot,
        label: slot.querySelector('text'),
        clock: slot.querySelector('.tcp-backlog__clock'),
      });
    }
    queueGroup.dataset.slotCount = String(slotCount);
  }

  function renderQueue(state) {
    const entries = config.getEntries?.(state)
      ?? state.displayedPendingConnections
      ?? state.pendingConnections
      ?? [];
    const capacity = config.getCapacity?.(state)
      ?? state.backlogCapacity
      ?? config.capacity;
    const slotCount = Math.max(capacity, entries.length);
    if (Number(queueGroup.dataset.slotCount) !== slotCount) buildSlots(slotCount);

    queueGroup.classList.toggle(
      'is-under-pressure',
      entries.length >= Math.ceil(capacity * 0.6),
    );
    queueGroup.querySelector('.tcp-backlog__count').textContent =
      `${entries.length} / ${capacity}`;
    queueGroup.setAttribute(
      'aria-label',
      `Investigate ${title}, ${entries.length} of ${capacity} slots filled`,
    );
    slotElements.forEach(({ slot, label, clock }, index) => {
      const entry = entries[index];
      slot.classList.toggle('is-occupied', Boolean(entry));
      slot.classList.toggle('is-attack', entry?.isAttack === true);
      label.textContent = entry?.clientLabel ?? '';
      clock.setAttribute('visibility', entry ? 'hidden' : 'visible');
    });
  }

  queueGroup.removeAttribute('hidden');
  queueGroup.setAttribute('transform', `translate(${config.x} ${config.y})`);
  renderQueue({ pendingConnections: [], backlogCapacity: config.capacity });
  queueGroup.investigationContext = {
    kind: config.investigationKind ?? 'backlog',
    objectId: config.objectId ?? 'tcp-backlog',
  };
  makeInvestigable(queueGroup, 'tcp-backlog', title);
  return renderQueue;
}
