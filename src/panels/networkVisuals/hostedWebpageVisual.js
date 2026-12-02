// Builds the small website preview used by the HTTP flood level.
export function createHostedWebpageVisual({ diagram, webpageGroup, connectionGroup, makeInvestigable }) {
  const config = diagram.hostedWebpage;
  if (!config) return () => {};

  const centerX = config.x + config.width / 2;
  connectionGroup.removeAttribute('hidden');
  connectionGroup.innerHTML = `
    <path d="M ${diagram.server.x} ${diagram.server.y - 55} L ${centerX} ${config.y + config.height}"></path>
  `;

  webpageGroup.removeAttribute('hidden');
  webpageGroup.setAttribute('role', 'img');
  webpageGroup.setAttribute('transform', `translate(${config.x} ${config.y})`);
  webpageGroup.innerHTML = `
    <rect class="hosted-webpage__frame" width="${config.width}" height="${config.height}" rx="8"></rect>
    <rect class="hosted-webpage__toolbar" x="1" y="1" width="${config.width - 2}" height="25" rx="7"></rect>
    <circle class="hosted-webpage__control hosted-webpage__control--close" cx="12" cy="13" r="3"></circle>
    <circle class="hosted-webpage__control hosted-webpage__control--minimize" cx="22" cy="13" r="3"></circle>
    <circle class="hosted-webpage__control hosted-webpage__control--maximize" cx="32" cy="13" r="3"></circle>
    <rect class="hosted-webpage__address-bar" x="42" y="6" width="${config.width - 50}" height="14" rx="5"></rect>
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
  webpageGroup.querySelector('.hosted-webpage__address').textContent = config.address;
  webpageGroup.querySelector('.hosted-webpage__title').textContent = config.title;
  webpageGroup.querySelector('.hosted-webpage__subtitle').textContent = config.subtitle;
  webpageGroup.investigationContext = {
    kind: config.investigationKind ?? 'web-application',
    objectId: config.objectId ?? 'hosted-web-application',
  };
  makeInvestigable(
    webpageGroup,
    config.objectId ?? 'hosted-web-application',
    config.title ?? 'web application',
  );

  // The preview follows the same shutdown state as the server card.
  return function renderHostedWebpage(state) {
    const isUnavailable = config.isUnavailable(state);
    webpageGroup.classList.toggle('is-unavailable', isUnavailable);
    connectionGroup.classList.toggle('is-unavailable', isUnavailable);
    webpageGroup.setAttribute(
      'aria-label',
      isUnavailable
        ? `${config.address}, 503 Service Unavailable, application overloaded`
        : `${config.address}, ${config.title}, website online`,
    );
  };
}
