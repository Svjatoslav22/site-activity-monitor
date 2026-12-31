import { BadRequestException } from '@nestjs/common';
import { promises as dns } from 'dns';
import { isIP } from 'net';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (
    parts.length !== 4 ||
    parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)
  ) {
    return true;
  }
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

function isPrivateOrReservedIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase();
  if (ip === '::' || ip === '::1') return true;
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
  if (/^fe[89ab]/.test(ip)) return true;

  // IPv4-mapped IPv6 addresses, e.g. ::ffff:127.0.0.1
  const mappedPrefix = '::ffff:';
  if (ip.startsWith(mappedPrefix)) {
    const tail = ip.slice(mappedPrefix.length);
    if (isIP(tail) === 4) {
      return isPrivateOrReservedIpv4(tail);
    }
    const hexParts = tail.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const ipv4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isPrivateOrReservedIpv4(ipv4);
      }
    }
  }

  return false;
}

export function isBlockedIpAddress(address: string): boolean {
  const cleaned = address.replace(/^\[|\]$/g, '');
  const version = isIP(cleaned);
  if (version === 4) return isPrivateOrReservedIpv4(cleaned);
  if (version === 6) return isPrivateOrReservedIpv6(cleaned);
  return false;
}

export function isBlockedHostname(hostname: string): boolean {
  const normalized = hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, '');
  if (!normalized) return true;
  if (
    normalized === 'localhost' ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.local')
  ) {
    return true;
  }
  return isBlockedIpAddress(normalized);
}

/**
 * Нормалізує URL монітора та перевіряє протокол і заборонені хости/IP.
 */
export function normalizeAndValidateMonitorUrl(rawUrl: string): string {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) {
    throw new BadRequestException('Вкажіть URL сайту');
  }

  const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new BadRequestException('Некоректний формат URL');
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new BadRequestException('Дозволено лише протоколи HTTP та HTTPS');
  }

  if (parsed.username || parsed.password) {
    throw new BadRequestException('URL не повинен містити облікових даних');
  }

  if (isBlockedHostname(parsed.hostname)) {
    throw new BadRequestException(
      'Локальні та приватні адреси заборонені для моніторингу',
    );
  }

  return parsed.toString();
}

/**
 * Перевіряє, що доменне ім'я не резолвиться у приватний або локальний IP.
 */
export async function assertSafeResolvedHost(hostname: string): Promise<void> {
  if (isBlockedHostname(hostname)) {
    throw new BadRequestException(
      'Локальні та приватні адреси заборонені для моніторингу',
    );
  }

  const cleaned = hostname.replace(/^\[|\]$/g, '');
  if (isIP(cleaned) !== 0) {
    return;
  }

  const records = await dns.lookup(cleaned, { all: true });
  if (records.some((record) => isBlockedIpAddress(record.address))) {
    throw new BadRequestException(
      'Локальні та приватні адреси заборонені для моніторингу',
    );
  }
}
