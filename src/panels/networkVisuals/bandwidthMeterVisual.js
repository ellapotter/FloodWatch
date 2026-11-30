// Builds the bandwidth card shared by the UDP and DNS levels.
export function createBandwidthMeterVisual({ diagram, meterGroup }) {
  const config = diagram.bandwidthMeter;
  if (!config) return () => {};

  const meterWidth = config.width ?? 210;
  const trackWidth = meterWidth - 20;
  meterGroup.removeAttribute('hidden');
  meterGroup.setAttribute('transform', `translate(${config.x} ${config.y})`);
  meterGroup.innerHTML = `
    <rect class="network-bandwidth-meter__panel" width="${meterWidth}" height="66" rx="8"></rect>
    <text class="network-bandwidth-meter__title" x="10" y="17"></text>
    <text class="network-bandwidth-meter__status" x="${meterWidth - 10}" y="17" text-anchor="end"></text>
    <text class="network-bandwidth-meter__value" x="10" y="37"></text>
    <rect class="network-bandwidth-meter__track" x="10" y="48" width="${trackWidth}" height="8" rx="4"></rect>
    <rect class="network-bandwidth-meter__fill" x="10" y="48" width="0" height="8" rx="4"></rect>
  `;
  meterGroup.querySelector('.network-bandwidth-meter__title').textContent = config.label;
  const value = meterGroup.querySelector('.network-bandwidth-meter__value');
  const statusLabel = meterGroup.querySelector('.network-bandwidth-meter__status');
  const fill = meterGroup.querySelector('.network-bandwidth-meter__fill');

  return function renderBandwidthMeter(state) {
    const percent = Math.min(100, Math.max(0, config.capacity(state)));
    const formattedValue = config.format(state);
    const status = config.status(state);
    meterGroup.dataset.tone = status.tone;
    value.textContent = formattedValue;
    statusLabel.textContent = status.label;
    fill.setAttribute('width', String((trackWidth * percent) / 100));
    meterGroup.setAttribute(
      'aria-label',
      `${config.label}, ${formattedValue}, ${status.label}`,
    );
  };
}
