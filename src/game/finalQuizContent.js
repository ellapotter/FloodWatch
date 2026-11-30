// Topics keep the final score grouped by the four completed missions.
export const finalQuizTopics = Object.freeze([
  Object.freeze({ id: 'tcp-syn', label: 'TCP & SYN Flood' }),
  Object.freeze({ id: 'udp-bandwidth', label: 'UDP & Bandwidth Flood' }),
  Object.freeze({ id: 'http-application', label: 'HTTP & Application Flood' }),
  Object.freeze({ id: 'dns-amplification', label: 'DNS & Amplification' }),
]);

// Creates one immutable question so attempts can safely shuffle their copies.
function question(id, topicId, prompt, choices, correctChoiceId, explanation) {
  return Object.freeze({
    id,
    topicId,
    prompt,
    choices: Object.freeze(choices.map(([choiceId, text]) => Object.freeze({ id: choiceId, text }))),
    correctChoiceId,
    explanation,
  });
}

export const finalQuizQuestions = Object.freeze([
  question('q1', 'tcp-syn', 'What is the purpose of a TCP three-way handshake?', [
    ['encrypt', 'To encrypt information before sending it'],
    ['establish', 'To establish a connection between a client and server'],
    ['bandwidth', 'To determine how much bandwidth is available'],
    ['dns', 'To translate a domain name into an IP address'],
  ], 'establish', 'The TCP three-way handshake establishes a connection and synchronizes the client and server before application data is exchanged.'),
  question('q2', 'tcp-syn', 'A server receives many SYN packets but very few final ACK packets. What attack is most likely happening?', [
    ['http', 'HTTP Flood'],
    ['dns', 'DNS Amplification'],
    ['syn', 'SYN Flood'],
    ['udp', 'UDP Flood'],
  ], 'syn', 'A SYN flood repeatedly begins TCP handshakes without completing them with the final ACK.'),
  question('q4', 'tcp-syn', 'Which defense is most appropriate for a SYN flood targeting the TCP connection backlog?', [
    ['timeout', 'Increase HTTP request timeout'],
    ['dnssec', 'Enable DNSSEC'],
    ['block', 'Block every TCP connection'],
    ['cookies', 'Enable SYN cookies'],
  ], 'cookies', 'SYN cookies let the server validate completed handshakes without reserving normal backlog state for every initial SYN.'),

  question('q6', 'udp-bandwidth', 'A suspicious client sends a large amount of UDP datagrams directly toward a server, consuming the available bandwidth. Which attack is this?', [
    ['dns', 'DNS Amplification'],
    ['syn', 'SYN Flood'],
    ['udp', 'UDP Flood'],
    ['cache', 'HTTP Cache-Busting'],
  ], 'udp', 'A direct stream of excessive UDP datagrams consuming bandwidth is a UDP flood.'),
  question('q7', 'udp-bandwidth', 'What happens when more there is more traffic on the network than it can handle?', [
    ['dropped', 'Packets may be dropped, disrupting legitimate communication'],
    ['increase', 'The network automatically increases its capacity'],
    ['guaranteed', 'Every packet is guaranteed to arrive eventually'],
    ['cookies', 'The server automatically enables SYN cookies'],
  ], 'dropped', 'When demand exceeds capacity, network queues can fill and packets may be delayed or dropped.'),
  question('q9', 'http-application', 'What is the purpose of an HTTP GET request?', [
    ['backlog', 'To create a TCP connection backlog'],
    ['resource', 'To request a webpage or resource from a web server'],
    ['spoof', 'To spoof a source IP address'],
    ['bandwidth', 'To increase network bandwidth'],
  ], 'resource', 'HTTP GET requests retrieve a representation of a webpage or another resource from a web server.'),
  question('q10', 'http-application', 'A client repeatedly requests the same resource from a webpage. The processing queue grows. What attack is most likely?', [
    ['syn', 'SYN Flood'],
    ['udp', 'Direct UDP Flood'],
    ['http', 'HTTP Flood'],
    ['poisoning', 'DNS Cache Poisoning'],
  ], 'http', 'An HTTP flood overwhelms application processing with excessive valid-looking requests rather than saturating bandwidth.'),
  question('q12', 'http-application', 'Which mitigation best addresses the HTTP flood demonstrated in Level 3?', [
    ['cookies', 'Enable SYN cookies'],
    ['dns-size', 'Increase DNS response sizes'],
    ['timeout', 'Increase HTTP request timeout'],
    ['waf', 'Apply HTTP rate limiting using a WAF'],
  ], 'waf', 'A WAF can rate-limit repeated HTTP requests before they consume the application’s processing capacity.'),

  question('q13', 'dns-amplification', 'What is the main purpose of DNS?', [
    ['processing', 'To increase server processing capacity'],
    ['translate', 'To translate domain names into information such as IP addresses'],
    ['handshake', 'To establish TCP handshakes'],
    ['prevent', 'To prevent every type of network attack'],
  ], 'translate', 'DNS lets clients look up information associated with domain names, including the IP addresses used to reach services.'),
  question('q14', 'dns-amplification', "An attacker sends DNS queries with the victim's IP address as the source. Where will the DNS resolvers send their responses?", [
    ['attacker', 'Always back to the actual attacker'],
    ['router', "Only to the attacker's router"],
    ['victim', 'Toward the spoofed victim IP address'],
    ['everywhere', 'To every client on the network'],
  ], 'victim', 'The resolver replies to the source IP written in the query, so a spoofed source redirects the response toward the victim.'),
  question('q16', 'dns-amplification', "Which defense best protects from reflected DNS response traffic?", [
    ['cookies', 'Enable SYN cookies'],
    ['timeout', 'Increase HTTP timeout'],
    ['dnssec', 'Enable DNSSEC'],
    ['filter', 'Apply upstream DNS response filtering'],
  ], 'filter', 'Upstream DNS response filtering blocks unsolicited reflected traffic before it consumes the victim’s inbound bandwidth.'),
]);

export const FINAL_QUIZ_PASSING_SCORE = 8;

// Shuffles a copy without changing the stored question bank.
export function shuffleItems(items, random = Math.random) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

// Starts a new attempt with randomized questions and answer choices.
export function createFinalQuizAttempt(random = Math.random) {
  return shuffleItems(finalQuizQuestions, random).map((item) => ({
    ...item,
    choices: shuffleItems(item.choices, random),
  }));
}

// Builds the total score, topic scores, and answer review shown at the end.
export function scoreFinalQuiz(attempt, answers) {
  const answerMap = answers instanceof Map ? answers : new Map(Object.entries(answers ?? {}));
  const topicScores = Object.fromEntries(finalQuizTopics.map((topic) => [topic.id, 0]));
  const topicTotals = Object.fromEntries(finalQuizTopics.map((topic) => [topic.id, 0]));
  const review = attempt.map((item) => {
    topicTotals[item.topicId] += 1;
    const selectedChoiceId = answerMap.get(item.id) ?? null;
    const isCorrect = selectedChoiceId === item.correctChoiceId;
    if (isCorrect) topicScores[item.topicId] += 1;
    return {
      question: item,
      selectedChoiceId,
      selectedChoice: item.choices.find((choice) => choice.id === selectedChoiceId) ?? null,
      correctChoice: item.choices.find((choice) => choice.id === item.correctChoiceId),
      isCorrect,
    };
  });
  const score = review.filter((item) => item.isCorrect).length;
  return {
    score,
    total: attempt.length,
    percentage: Math.round((score / attempt.length) * 100),
    passed: score >= FINAL_QUIZ_PASSING_SCORE,
    topicScores,
    topicTotals,
    review,
  };
}
