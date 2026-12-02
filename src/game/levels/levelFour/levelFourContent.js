// Educational content for Level 4: DNS Amplification.
const missionId = 'dns-amplification';

function evidence(id, description, sourceType, variant = 'default') {
  return { id, description, missionId, sourceType, variant };
}

export const levelFourInvestigationContent = Object.freeze({
  client: {
    title: 'Client',
    details: 'This is a client attempting to access a website. Before communicating with the web server, it is sending a DNS query to find the IP address associated with the website’s domain name.',
    meaning: 'When a client wants to access a website, it often needs to determine the IP address associated with the domain name. The client can send a DNS query to a DNS resolver, which helps find the requested information and returns a response.',
    learnMore: 'DNS stands for Domain Name System. It allows devices to look up information associated with domain names, including the IP addresses used to reach websites. For example, when a user enters a website address into a browser, the device may use DNS to find the corresponding IP address. DNS commonly uses UDP port 53 for traditional queries and responses, although it can also use TCP and other transports. DNS information may be cached, so a new DNS query is not required every time a website is accessed.',
    evidence: evidence('dns-client-lookup', 'Client is using DNS to find the web server’s IP address', 'client'),
  },
  server: {
    title: 'Web Server',
    details: 'This is the main web server you are responsible for protecting. It receives requests from clients and sends back responses so they can access the website.',
    meaning: 'When a client wants to access the website, it sends a request to the web server using its IP address. The server processes the request and sends back the requested information, such as a webpage or other website resources.',
    learnMore: 'A web server uses protocols such as HTTP to communicate with clients. After a client uses DNS to find the server’s IP address, it can establish a connection and send HTTP requests. The server processes these requests and returns HTTP responses containing the requested information or a status code indicating the result.',
    evidence: evidence('dns-web-server', 'Web server is receiving requests and sending responses', 'server'),
  },
  resolver: {
    title: 'DNS Resolver',
    layer: 'Layer 7: Application',
    details: 'This is a DNS resolver. It receives DNS queries from clients and helps find the requested information about domain names. DNS operates at the application layer.',
    meaning: 'A DNS resolver processes DNS queries and returns responses to clients. If it already has the requested information stored in its cache, it may respond immediately. Otherwise, it may contact other DNS resolvers to find the information before returning a response. DNS operates at the application layer, which provides network services used by applications, including domain name lookups.',
    learnMore: 'A recursive DNS resolver helps locate DNS records by performing the necessary lookups. It may communicate with root, top-level domain, and authoritative DNS servers when the requested information is not cached. DNS caching helps reduce repeated lookups and network traffic. Some servers are restricted to authorized users, while open recursive servers accept queries from a wider range of sources.',
    evidence: evidence('dns-resolver', 'DNS resolver is processing queries and returning responses', 'resolver'),
  },
  query: {
    title: 'DNS Query',
    details: 'This is a DNS query being sent from a client to a DNS resolver. The client is requesting information associated with a domain name.',
    meaning: 'A DNS query asks a DNS resolver for information about a domain name. For example, a client may request the IPv4 address associated with the website so it can communicate with the correct server.',
    learnMore: 'DNS queries contain information identifying the domain name and type of record being requested. An A record contains an IPv4 address, while an AAAA record contains an IPv6 address. Other DNS record types include MX records for mail routing and TXT records containing text information. The DNS resolver uses the query to determine what information the client is requesting.',
    evidence: evidence('dns-query', 'Client is sending a DNS query requesting domain information', 'packet'),
  },
  response: {
    title: 'DNS Response',
    details: "This is a DNS response traveling from a DNS resolver back to a client. It contains the information returned after processing the client's query.",
    meaning: 'After receiving a DNS query, the server sends a response containing the requested DNS information, if available, or a status indicating that the query could not be answered successfully. The client uses the returned information to locate the requested service.',
    learnMore: 'DNS responses can contain one or more resource records. The amount of information in a response depends on the query and the records being returned. Some DNS responses are small, while others can contain significantly more data than the original query. DNS extensions such as EDNS(0) allow larger DNS messages to be carried over UDP. This difference between query and response size is important because a small request can sometimes cause a DNS resolver to transmit a large response.',
    evidence: evidence('dns-response', 'DNS resolver is sending a response containing requested domain information', 'packet'),
  },
  serverPacket: {
    title: 'Request/Response Packet',
    details: 'This is a packet traveling from a client toward the web server. It contains information being sent as part of the client’s normal communication with the website.',
    meaning: 'After the client finds the web server’s IP address using DNS, it can begin communicating with the server.',
    learnMore: 'When a client communicates with a web server, information is transmitted using network packets. An IP packet contains a header with source and destination IP addresses, allowing network devices to forward it to the correct destination.',
    evidence: evidence('dns-web-request', 'Client is sending packets toward the web server', 'packet'),
  },
  suspiciousClient: {
    title: 'Suspicious Client',
    details: "This client is sending a large number of DNS queries toward multiple DNS resolvers. However, the source IP address in the queries does not match the client's actual IP address. Instead, the queries contain the web server's IP address as the source.",
    meaning: 'Normally, a DNS query contains the IP address of the device sending it so the DNS resolver knows where to return its response. This client is changing the source IP address to make the queries appear as though they came from the web server. As a result, the DNS resolvers may send their responses toward the web server instead of the actual sender.',
    learnMore: 'IP spoofing occurs when a device sends an IP packet containing a source IP address that does not belong to the actual sender. Traditional DNS queries commonly use UDP, which does not require a three-way handshake before sending data. If a DNS resolver accepts a query containing a spoofed source address, it may send its response to that address. This allows an attacker to redirect DNS response traffic toward another device without that device requesting that information.',
    evidence: evidence('dns-spoofing-client', "Client is sending DNS queries using the web server's IP address as the source", 'client', 'warning'),
  },
  suspiciousQuery: {
    title: 'Suspicious DNS Query',
    details: "This is a DNS query being sent to a DNS resolver. The query contains the web server's IP address as the source address, even though the web server did not send it.",
    meaning: "The DNS resolver receives the query and processes it as a request for DNS information. Because the query contains the web server's IP address as its source, the resolver may send a response toward the web server. The query is also requesting information that can produce a larger response than the original request.",
    learnMore: 'A DNS query is carried inside a transport-layer message, commonly a UDP datagram, which is then carried inside an IP packet. The source IP address is part of the IP header, not the DNS header. When an attacker spoofs that address, the DNS resolver may send its response to the wrong destination. Certain DNS queries can also produce responses much larger than the request, particularly when they return multiple records or additional DNS information. This allows a relatively small amount of ongoing query traffic to generate a large amount of response traffic toward another device.',
    evidence: evidence('dns-spoofed-query', 'DNS query contains a spoofed source IP address and requests a large response', 'packet', 'warning'),
  },
  amplifiedResponse: {
    title: 'Large DNS Response',
    details: 'This is a DNS response being sent from a DNS resolver toward the web server. The response contains significantly more data than the original DNS query.',
    meaning: 'The DNS resolver processes the query and sends the requested information to the source IP address included in the packet. Because the source address was spoofed, the response is sent toward the web server rather than the actual client. The larger response consumes more network bandwidth than the original query.',
    learnMore: 'Amplification occurs when a relatively small request causes a server to generate a much larger response. The amplification factor compares the amount of response traffic generated with the amount of request traffic sent. For example, if a 100-byte request produces a 1,000-byte response, the response is 10 times larger than the request. This is a simplified example, and actual amplification depends on the DNS records, protocol overhead, and server behavior. When many DNS resolvers generate large responses toward the same destination, the combined traffic can consume network bandwidth.',
    evidence: evidence('dns-amplified-response', 'DNS responses are significantly larger than the original queries', 'packet', 'warning'),
  },
  delayedClient: {
    title: 'Delayed Client',
    details: 'This client is attempting to access the website but is experiencing delays or failed requests. The network connection leading to the web server is currently handling a large amount of unwanted DNS traffic.',
    meaning: 'The client is trying to communicate with the web server normally, but the incoming DNS responses are consuming the network’s available capacity. This can cause legitimate packets to be delayed or dropped before reaching the server.',
    learnMore: 'Network congestion occurs when incoming traffic exceeds the capacity of a network connection or device. Routers may temporarily queue packets while waiting to forward them, but packets can be dropped when the queues become full. Excessive DNS response traffic can interfere with other services sharing the same network connection, including ordinary website communication. The website itself may still be functioning, but legitimate clients may be unable to reach it reliably.',
    evidence: evidence('dns-delayed-client', 'Legitimate client is experiencing delays', 'client', 'warning'),
  },
});

// Report feedback focuses on reflection, spoofing, and amplified responses.
export const levelFourReport = {
  missionId,
  correctChoiceId: 'dns-amplification',
  minimumEvidenceCount: 1,
  requiredEvidenceIds: [],
  qualifyingEvidenceIds: ['dns-spoofing-client', 'dns-spoofed-query', 'dns-amplified-response', 'dns-delayed-client'],
  prompt: 'Review the evidence you have collected and identify the attack affecting the network.',
  choices: [
    {
      id: 'dns-amplification', name: 'DNS Amplification',
      description: 'An attack that uses DNS resolvers to generate large responses toward a target by sending queries with the target’s spoofed IP address, overwhelming its network with unwanted traffic.',
      feedback: "Correct! DNS amplification is a denial-of-service attack that combines IP spoofing, reflection, and amplification. The attacker sends DNS queries to third-party DNS resolvers using the victim's IP address as the source address. These servers send their responses to the victim instead of the attacker. When the responses are larger than the original queries, the amount of traffic reaching the victim is amplified. This matches the evidence collected because the suspicious client was sending spoofed DNS queries, multiple DNS resolvers were sending large responses toward the web server, and the server was receiving traffic it never requested.",
    },
    {
      id: 'dns-cache-poisoning', name: 'DNS Cache Poisoning',
      description: 'An attack that causes a DNS resolver to store false DNS information, potentially directing clients toward an incorrect IP address.',
      feedback: 'Incorrect. DNS cache poisoning attempts to corrupt the information stored by a DNS resolver. This can cause clients to receive incorrect DNS records and connect to unintended servers. However, the DNS responses observed in this mission are not shown to contain false domain information.',
    },
    {
      id: 'dns-query-flood', name: 'DNS Query Flood',
      description: 'An attack that overwhelms a DNS resolver by sending excessive DNS queries, consuming the resources needed to process legitimate lookups.',
      feedback: 'Incorrect. A DNS query flood targets a DNS resolver by sending more queries than it can efficiently process. This can prevent legitimate clients from resolving domain names. In this mission, however, the protected web server is receiving large DNS responses from multiple servers. The main target is the web server, not the DNS resolver.',
    },
    {
      id: 'udp-flood', name: 'UDP Flood',
      description: 'An attack that overwhelms a target by sending large amounts of UDP traffic directly toward it, consuming network bandwidth.',
      feedback: 'Incorrect. A UDP flood sends excessive UDP datagrams toward a target without relying on third-party servers to generate the traffic. Although the victim in this mission is receiving a large amount of UDP traffic, the packets are arriving from DNS resolvers rather than directly from the suspicious client.',
    },
  ],
};

// Mitigation feedback explains what filtering, DNSSEC, and added bandwidth change.
export const levelFourMitigations = {
  missionId,
  correctChoiceId: 'apply-upstream-dns-filtering',
  instructions: 'Choose a defense that prevents unsolicited reflected DNS responses from consuming the protected inbound connection while preserving legitimate communication.',
  choices: [
    {
      id: 'apply-upstream-dns-filtering', name: 'Upstream DNS Response Filtering',
      feedback: 'Correct! Upstream DNS response filtering is a defense that identifies and blocks unwanted DNS response traffic before it reaches the victim’s congested network connection. An Internet service provider can inspect incoming traffic and apply rules to limit unsolicited DNS responses while allowing legitimate traffic to continue. Since the web server in this mission is receiving large amounts of DNS responses that it never requested, filtering this traffic upstream can reduce network congestion and restore service. The filtering rules must be targeted carefully to avoid disrupting legitimate DNS communication.',
    },
    {
      id: 'enable-dnssec', name: 'Domain Name System Security Extensions',
      feedback: 'Incorrect. DNSSEC (Domain Name System Security Extensions) helps protect the authenticity and integrity of DNS information by using digital signatures. It allows DNS resolvers to verify that supported DNS records have not been altered or forged. However, DNSSEC does not prevent an attacker from spoofing the source IP address of a DNS query or causing a DNS resolver to send a response toward a victim.',
    },
    {
      id: 'increase-network-bandwidth', name: 'Increase Network Bandwidth',
      feedback: "Incorrect. Increasing the available network bandwidth allows the network to carry more traffic before becoming congested. This may temporarily reduce packet loss and improve the website's availability. However, it does not prevent the attacker from continuing to spread spoofed queries or the DNS resolvers from generating unwanted responses. If the amount of reflected traffic continues to increase, the larger network connection may also become overwhelmed.",
    },
  ],
};
