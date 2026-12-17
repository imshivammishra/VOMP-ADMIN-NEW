// Developed by Builtify.

/**
 * @vomp/sdk — typed API client.
 *
 * `./generated/` is produced from the api's OpenAPI spec by:
 *   pnpm --filter @vomp/sdk generate
 *
 * Per ADR-0008, this is the ONLY way frontends call the api.
 */

import { OpenAPI } from './generated/core/OpenAPI';

export * from './generated';
export { OpenAPI } from './generated/core/OpenAPI';
export { api } from './extras';
export type { Api } from './extras';

export interface ApiClientOptions {
  baseUrl: string;
  /** Returns a fresh access token, or null if signed-out. */
  getAccessToken?: () => string | null | Promise<string | null>;
}

/**
 * Configures the generated client globally. Call once during app bootstrap.
 *
 * Example (apps/web):
 *   configureApiClient({
 *     baseUrl: process.env.NEXT_PUBLIC_API_BASE!,
 *     getAccessToken: () => useAuthStore.getState().accessToken,
 *   });
 */
export function configureApiClient(options: ApiClientOptions): void {
  OpenAPI.BASE = options.baseUrl;
  OpenAPI.WITH_CREDENTIALS = true;
  OpenAPI.CREDENTIALS = 'include';
  if (options.getAccessToken) {
    const getToken = options.getAccessToken;
    OpenAPI.TOKEN = async () => {
      const t = await Promise.resolve(getToken());
      return t ?? '';
    };
  }
}
