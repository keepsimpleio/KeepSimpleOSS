import type { IncomingMessage } from 'node:http';
import { BlockList, isIP } from 'node:net';

// The ranges Cloudflare publishes at cloudflare.com/ips. An address in them is
// Cloudflare's own machine, never the visitor.
const CLOUDFLARE_RANGES = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
];

const PRIVATE_RANGES = [
  '10.0.0.0/8',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.168.0.0/16',
  '::1/128',
  'fc00::/7',
  'fe80::/10',
];

const familyOf = (ip: string) => (isIP(ip) === 6 ? 'ipv6' : 'ipv4');

const toBlockList = (ranges: string[]) => {
  const list = new BlockList();
  for (const range of ranges) {
    const [network, prefix] = range.split('/');
    list.addSubnet(network, Number(prefix), familyOf(network));
  }
  return list;
};

const cloudflare = toBlockList(CLOUDFLARE_RANGES);
const privateNetworks = toBlockList(PRIVATE_RANGES);

// One IPv6 visitor usually holds a whole /64 and can change address inside it
// at will, so the /64 is what gets counted.
const toCountedAddress = (ip: string): string => {
  if (isIP(ip) !== 6) return ip;
  const [head, tail] = ip.toLowerCase().split('%')[0].split('::');
  const left = head ? head.split(':') : [];
  if (tail !== undefined) {
    const right = tail ? tail.split(':') : [];
    while (left.length + right.length < 8) left.push('0');
  }
  const network = left.slice(0, 4).map(group => parseInt(group, 16) || 0);
  return `${network.map(group => group.toString(16)).join(':')}::/64`;
};

const cleanAddress = (raw: string) => raw.trim().replace(/^::ffff:/i, '');

/**
 * The visitor's address for rate limits. The caller can write anything at the
 * start of X-Forwarded-For, while each proxy appends the address it was called
 * from, so the list is read from the end: our own proxies are skipped, and
 * then Cloudflare's machine if the request came through it.
 */
export const clientIp = (
  req: Pick<IncomingMessage, 'headers' | 'socket'>,
): string => {
  const hops = [req.headers['x-forwarded-for'] ?? []]
    .flat()
    .join(',')
    .split(',')
    .map(cleanAddress);

  let isPastCloudflare = false;
  for (const hop of hops.reverse()) {
    // Not an address, so no proxy of ours wrote it.
    if (!isIP(hop)) break;
    if (privateNetworks.check(hop, familyOf(hop))) continue;
    if (!isPastCloudflare && cloudflare.check(hop, familyOf(hop))) {
      isPastCloudflare = true;
      continue;
    }
    return toCountedAddress(hop);
  }

  const peer = cleanAddress(req.socket?.remoteAddress ?? '');
  return isIP(peer) ? toCountedAddress(peer) : 'unknown';
};
