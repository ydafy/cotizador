// Bad gateway, service unavailable, gateway timeout.
const GATEWAY_STATUSES = new Set([502, 503, 504]);

/**
 * Whether something in front of the server gave the answer. The server may have
 * done the work, or may still do it.
 */
export const isGatewayError = (httpStatus: number | undefined): boolean =>
  httpStatus !== undefined && GATEWAY_STATUSES.has(httpStatus);
