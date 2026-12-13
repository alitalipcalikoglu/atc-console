import { ApiEndpoint, ApiRequest, AuthSchemas } from '#lib/server/api.js';
import { ConsoleError } from '../../../../../domain/errors.js';
import { AuthRequest } from '#lib/server/auth.js';
import { Runtime } from '#lib/server/runtime.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
  const runtime = Runtime.get();
  return ApiEndpoint.run(runtime, async () => {
    const { admin } = AuthRequest.requireSession(runtime, event.locals, { enrolling: true });
    // A six-digit code is guessable: the same per-minute cap as the sign-in second step, per account.
    const limit = runtime.limiter.hit(`totp-confirm:${admin.id}`, runtime.config.rateLimitMax);
    if (!limit.allowed) throw new ConsoleError('RATE_LIMITED', 'too many attempts, slow down', { retryAfterSec: limit.retryAfterSec });
    const body = await ApiRequest.json(event.request, AuthSchemas.totp);
    runtime.auth.confirmTotp(admin, body.code, AuthRequest.context(event));
    return new Response(null, { status: 204 });
  });
};
