// Bad gateway, service unavailable, gateway timeout, and Cloudflare's own: an
// unknown error of the server behind it (520) and its timeout (524).
const GATEWAY_STATUSES = new Set([502, 503, 504, 520, 524]);

/**
 * Whether something in front of the server gave the answer. The server may have
 * done the work, or may still do it.
 */
export const isGatewayError = (httpStatus: number | undefined): boolean =>
  httpStatus !== undefined && GATEWAY_STATUSES.has(httpStatus);
