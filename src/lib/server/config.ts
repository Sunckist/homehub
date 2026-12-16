export interface HubConfig {
  dataDir: string;
  dirigeraAccessToken?: string;
  dirigeraGatewayIP?: string;
  dirigeraRejectUnauthorized: boolean;
  enableMockIntegration: boolean;
}

function parseBool(value: string | undefined): boolean | undefined {
  if (value === undefined || value.trim() === '') return undefined;
  const normalized = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return undefined;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): HubConfig {
  const dirigeraAccessToken = env.DIRIGERA_ACCESS_TOKEN?.trim() || undefined;
  const dirigeraGatewayIP = env.DIRIGERA_GATEWAY_IP?.trim() || undefined;
  const dirigeraRejectUnauthorized = parseBool(env.DIRIGERA_REJECT_UNAUTHORIZED) ?? false;
  const explicitMock = parseBool(env.ENABLE_MOCK_INTEGRATION);

  return {
    dataDir: env.DATA_DIR?.trim() || './data',
    dirigeraAccessToken,
    dirigeraGatewayIP,
    dirigeraRejectUnauthorized,
    enableMockIntegration: explicitMock ?? !dirigeraAccessToken
  };
}
