import {
  PROTOCOL_ID,
  SUBNET_PROBE_CONCURRENCY,
  SUBNET_PROBE_TIMEOUT_MS,
  WS_PORT,
  type DiscoveredHost,
} from "riscomyscreen-shared";

export type DiscoveryResult = {
  hosts: DiscoveredHost[];
  localIp: string | null;
  wifiConnected: boolean;
};

async function probeHello(ip: string, port: number, timeoutMs: number): Promise<DiscoveredHost | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`http://${ip}:${port}/hello`, {
      method: "GET",
      signal: controller.signal,
    });
    if (!response.ok) {
      return null;
    }
    const json = (await response.json()) as {
      protocol?: string;
      deviceName?: string;
      appVersion?: string;
      os?: string;
      port?: number;
    };
    if (json.protocol !== PROTOCOL_ID || !json.deviceName) {
      return null;
    }
    return {
      deviceName: json.deviceName,
      ip,
      port: json.port ?? port,
      protocol: json.protocol,
      version: json.appVersion ?? "0.1.0",
      os: json.os,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function subnetHosts(localIp: string): string[] {
  const parts = localIp.split(".");
  if (parts.length !== 4) {
    return [];
  }
  const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
  const hosts: string[] = [];
  for (let i = 1; i <= 254; i += 1) {
    hosts.push(`${prefix}.${i}`);
  }
  return hosts;
}

export async function scanLan(options: {
  localIp: string | null;
  port?: number;
  signal?: AbortSignal;
  onFound?: (host: DiscoveredHost) => void;
}): Promise<DiscoveredHost[]> {
  const port = options.port ?? WS_PORT;
  const found = new Map<string, DiscoveredHost>();

  const remember = (host: DiscoveredHost) => {
    if (!found.has(host.ip)) {
      found.set(host.ip, host);
      options.onFound?.(host);
    }
  };

  if (!options.localIp) {
    return [];
  }

  const targets = subnetHosts(options.localIp);
  for (let i = 0; i < targets.length; i += SUBNET_PROBE_CONCURRENCY) {
    if (options.signal?.aborted) {
      break;
    }
    const slice = targets.slice(i, i + SUBNET_PROBE_CONCURRENCY);
    const results = await Promise.all(
      slice.map((ip) => probeHello(ip, port, SUBNET_PROBE_TIMEOUT_MS)),
    );
    for (const host of results) {
      if (host) {
        remember(host);
      }
    }
  }

  return [...found.values()];
}

export { probeHello };
