import type { ConnectionInfo } from "./upload-tuning";

/** Downloads use downstream capacity, not the slower upload connection limits. */
export function offlineDownloadConcurrency(connection?: ConnectionInfo, memory?: number) {
  let limit = 12;
  if (connection?.effectiveType === "slow-2g" || connection?.effectiveType === "2g") limit = 1;
  else if (connection?.saveData || connection?.effectiveType === "3g") limit = 3;
  else if (connection?.type === "cellular" || (connection?.downlink !== undefined && connection.downlink < 1.5)) limit = 6;
  if (memory !== undefined && memory <= 2) limit = Math.min(limit, 3);
  return limit;
}

export function deviceDownloadConcurrency() {
  const device = navigator as Navigator & { connection?: ConnectionInfo; deviceMemory?: number };
  return offlineDownloadConcurrency(device.connection, device.deviceMemory);
}