import { ApiEndpoint, ApiRequest, AuthSchemas } from '#lib/server/api.js';
import { AuthRequest } from '#lib/server/auth.js';
import { ConsoleError } from '../../../../../domain/errors.js';
import { Runtime } from '#lib/server/runtime.js';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
  const runtime = Runtime.get();
  return ApiEndpoint.run(runtime, async () => {
    const { admin } = AuthRequest.requireSession(runtime, event.locals);
    if (runtime.config.requireTotp) throw new ConsoleError('FORBIDDEN', 'two-factor authentication is required on this console and cannot be turned off');
    const limit = runtime.limiter.hit(`totp-disable:${admin.id}`, runtime.config.rateLimitMax);
    if (!limit.allowed) throw new ConsoleError('RATE_LIMITED', 'too many attempts, slow down', { retryAfterSec: limit.retryAfterSec });
    const body = await ApiRequest.json(event.request, AuthSchemas.disableTotp);
    await runtime.auth.disableTotp(admin, body, AuthRequest.context(event));
    return new Response(null, { status: 204 });
  });
};
