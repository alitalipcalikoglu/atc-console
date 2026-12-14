import { randomUUID } from 'node:crypto';
import { RequestContext } from '@atc-web/atc-service-core/request-context';
import { TraceContext } from '@atc-web/atc-service-core/trace';
import type { Handle } from '@sveltejs/kit/hooks';
import { ConsoleError } from './domain/errors.js';
import { ApiResponse } from '#lib/server/api.js';
import { AuthRequest, CSRF_HEADER } from '#lib/server/auth.js';
import { OperationalResponse } from '#lib/server/operational.js';
import { Runtime } from '#lib/server/runtime.js';

const CSRF_EXEMPT = new Set(['/api/session/login', '/api/session/totp']);

// Behind one trusted proxy the LAST X-Forwarded-For entry is the address that proxy saw; everything
// before it was written by the client and would let it pick its own rate-limit key and audit IP.
const clientIp = (event: Parameters<Handle>[0]['event'], trustProxy: boolean) => {
  const direct = event.getClientAddress() || null;
  if (!trustProxy) return direct;
  return event.request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || direct;
};

/** The answer to every request while the console stops: 503, a retry hint and no keep-alive. */
const drained = (config: Parameters<typeof OperationalResponse.json>[0]) => {
  const response = OperationalResponse.json(config, { error: { code: 'SHUTTING_DOWN', message: 'the console is shutting down' } }, 503);
  response.headers.set('connection', 'close');
  response.headers.set('retry-after', String(Runtime.RETRY_AFTER_SEC));
  return response;
};

export const handle: Handle = async ({ event, resolve }) => {
  const current = Runtime.peek();
  // SIGTERM arrived: the listener is closing, requests that still reach us are told to go elsewhere.
  if (Runtime.isStopping(current)) return drained(current.config);
  const runtime = current;
  const trace = TraceContext.forRequest(event.request.headers.get('traceparent'), runtime.config.trustProxy);
  const context = new RequestContext({ requestId: randomUUID(), trace });

  return RequestContext.run(context, async () => {
    event.locals.requestId = context.requestId;
    event.locals.trace = {
      traceId: trace.traceId,
      spanId: trace.spanId,
      parentSpanId: trace.parentSpanId,
      traceparent: trace.toString(),
    };
    event.locals.clientIp = clientIp(event, runtime.config.trustProxy);
    AuthRequest.attach(runtime, event.cookies, event.locals);
    const mutation = !['GET', 'HEAD', 'OPTIONS'].includes(event.request.method);
    // Login and TOTP skip the header only for JSON, which a cross-site form cannot send without CORS.
    const json = event.request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() === 'application/json';
    event.locals.csrf = {
      required: mutation && (event.route.id?.startsWith('/api/') ?? false) && !(CSRF_EXEMPT.has(event.route.id ?? '') && json),
      valid: event.request.headers.get(CSRF_HEADER) === '1',
    };

    let response: Response;
    try {
      response = await resolve(event);
    } catch (error) {
      // A request that began before SIGTERM and reached `Runtime.get()` after it gets the same answer, not a 500.
      if (error instanceof ConsoleError && error.code === 'SHUTTING_DOWN') return drained(runtime.config);
      if (!event.url.pathname.startsWith('/api/')) throw error;
      response = ApiResponse.error(error, runtime.log);
    }

    if (event.url.pathname.startsWith('/api/') && event.route.id === null && response.status === 404) {
      response = Response.json({ error: { code: 'NOT_FOUND', message: 'route not found' } }, { status: 404 });
    }

    for (const [name, value] of Object.entries(OperationalResponse.securityHeaders(runtime.config))) {
      if (!response.headers.has(name)) response.headers.set(name, value);
    }
    if (!response.headers.get('content-type')?.startsWith('text/html') && !response.headers.has('content-security-policy')) {
      response.headers.set('content-security-policy', OperationalResponse.contentSecurityPolicy());
    }
    response.headers.set('traceparent', trace.toString());
    if (event.url.pathname.startsWith('/api/')) {
      // Binary routes (media bytes, QR) declare their own private cache lifetime; everything else is no-store.
      if (!response.headers.has('cache-control')) response.headers.set('cache-control', 'no-store');
      if (response.headers.get('content-type') === 'application/json') {
        response.headers.set('content-type', 'application/json; charset=utf-8');
      }
    }
    if (response.headers.get('content-type')?.startsWith('text/html')) {
      response.headers.set('cache-control', event.locals.session ? 'no-store' : 'no-cache');
    }
    // Every Set-Cookie is kept as its own header; only the session cookie's attribute order is normalised.
    const cookies = response.headers.getSetCookie();
    if (cookies.length) {
      response.headers.delete('set-cookie');
      for (const cookie of cookies) {
        response.headers.append('set-cookie', cookie.startsWith('console_session=') ? cookie.replace('; Secure; SameSite=Strict', '; SameSite=Strict; Secure') : cookie);
      }
    }
    return response;
  });
};
