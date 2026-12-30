import type { RequestEvent, RequestHandler } from '@sveltejs/kit';
import type { ValidateFunction } from 'ajv';
import { ApiEndpoint, ApiRequest, ApiRequestError } from '#lib/server/api.js';
import { AuthRequest } from '#lib/server/auth.js';
import { Runtime, type ConsoleRuntime } from '#lib/server/runtime.js';
import { ActingAdmin } from '../../services/acting-admin.js';
import type { AdminRow, SessionRow } from '../../types.js';

type Schema = Record<string, unknown>;
type Auth = 'session' | 'admin';
type Params = Record<string, string>;
type Query = Record<string, string | string[] | undefined>;

/**
 * A JSON object from a service, read by key. Services' responses are typed by their OpenAPI contracts,
 * not by the console; a route reads the few fields it needs through this type.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- an index signature of `unknown` cannot be passed to the clients' typed parameters
export type JsonObject = Record<string, any>;

export type M4Context = {
  runtime: ConsoleRuntime;
  event: RequestEvent;
  params: Params;
  query: Query;
  // The body has passed the route's Ajv schema; the client method's JSDoc types its fields.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
  admin: AdminRow;
  session: SessionRow;
};

type Route = {
  auth: Auth;
  params?: Schema;
  query?: Schema;
  body?: Schema;
  status?: number;
  /** JSON body cap in bytes; defaults to BODY_LIMIT (64 KiB). */
  bodyLimit?: number;
  handler: (context: M4Context) => unknown | Promise<unknown>;
};

const validators = new WeakMap<Schema, ValidateFunction>();
const compile = (schema?: Schema) => {
  if (!schema) return undefined;
  let validate = validators.get(schema);
  if (!validate) {
    validate = ApiRequest.compile(schema as never);
    validators.set(schema, validate);
  }
  return validate;
};

const validateValue = (where: 'params' | 'querystring', value: unknown, validate?: ValidateFunction) => {
  if (!validate || validate(value)) return value;
  const details = (validate.errors ?? []).map((error) => ({
    path: error.instancePath,
    message: error.message,
  }));
  throw new ApiRequestError(400, 'VALIDATION_FAILED', `${where} ${details[0]?.message ?? 'is invalid'}`, details);
};

const queryObject = (url: URL): Query => {
  const query: Query = {};
  for (const [name, value] of url.searchParams) {
    const previous = query[name];
    query[name] = previous === undefined ? value : Array.isArray(previous) ? [...previous, value] : [previous, value];
  }
  return query;
};

/** Explicit filesystem endpoints share mechanics only; each +server.ts owns its route semantics. */
export const jsonRoute = (route: Route): RequestHandler => {
  const paramsValidator = compile(route.params);
  const queryValidator = compile(route.query);
  const bodyValidator = compile(route.body);
  return async (event) => {
    const runtime = Runtime.get();
    return ApiEndpoint.run(runtime, async () => {
      const params = validateValue('params', { ...event.params }, paramsValidator) as Params;
      const query = validateValue('querystring', queryObject(event.url), queryValidator) as Query;
      // Who is asking is settled before any body is read: an anonymous caller gets a 401, never a body
      // parse, a 413 or a validation report.
      const resolved = route.auth === 'admin'
        ? AuthRequest.requireAdmin(runtime, event.locals)
        : AuthRequest.requireSession(runtime, event.locals);
      AuthRequest.assertService(resolved.admin, (params as { sid?: string }).sid ?? event.params.sid);
      const body = bodyValidator ? await ApiRequest.json(event.request, bodyValidator, route.bodyLimit) : undefined;
      runtime.prepareM4();
      const output = await ActingAdmin.run({ username: resolved.admin.username, role: resolved.admin.role }, () => route.handler({ runtime, event, params, query, body, ...resolved }));
      if (output instanceof Response) return output;
      // A 204 route whose handler still hands back a body relays an upstream 202: the write became an approval request.
      if (route.status === 204) return output == null ? new Response(null, { status: 204 }) : Response.json(output, { status: 202 });
      return Response.json(output, { status: route.status ?? 200 });
    });
  };
};

export const number = (value: string | string[] | undefined) => (
  typeof value === 'string' && value ? Number(value) : undefined
);

export const text = (value: string | string[] | undefined) => (
  typeof value === 'string' ? value : undefined
);

/** Audit meta of a requeue: how many were asked for and queued, never an event's content. */
export const requeueMeta = (context: Pick<M4Context, 'body' | 'params'>, output: unknown) => ({
  service: context.params.sid,
  all: context.body.all === true,
  seqs: context.body.seqs?.length,
  requeued: (output as JsonObject).requeued,
});

export const record = (
  context: Pick<M4Context, 'runtime' | 'admin' | 'event'>,
  action: string,
  target: string | null,
  meta: object | null = null,
) => {
  context.runtime.audit.record({
    adminId: context.admin.id,
    adminUsername: context.admin.username,
    action,
    target,
    meta,
    ip: context.event.locals.clientIp,
  });
};
