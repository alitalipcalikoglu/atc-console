import Ajv, { type ErrorObject, type JSONSchemaType, type ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';
import { ConsoleError } from '../../domain/errors.js';
import { ServiceError } from '../../services/client.js';

/** Default JSON body cap. Routes that carry documents (content import, render preview) pass a larger one. */
export const BODY_LIMIT = 64 * 1024;
/** The larger cap for those document-carrying routes. */
export const DOCUMENT_BODY_LIMIT = 2 * 1024 * 1024;
const ajv = new Ajv({ coerceTypes: false, removeAdditional: false });
addFormats(ajv);

export class ApiRequestError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: { path: string; message?: string }[],
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export class ApiRequest {
  static compile<T>(schema: JSONSchemaType<T>) {
    return ajv.compile(schema);
  }

  static async json<T>(request: Request, validate: ValidateFunction<T>, limit = BODY_LIMIT): Promise<T> {
    const mediaType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() ?? '';
    const jsonMedia = mediaType === 'application/json' || /^application\/[a-z0-9!#$&^_.+-]+\+json$/.test(mediaType);
    if (mediaType && mediaType !== 'text/plain' && !jsonMedia) {
      throw new ApiRequestError(415, 'FST_ERR_CTP_INVALID_MEDIA_TYPE', 'Unsupported Media Type');
    }
    const declared = Number(request.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > limit) {
      throw new ApiRequestError(413, 'FST_ERR_CTP_BODY_TOO_LARGE', 'Request body is too large');
    }

    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = request.body?.getReader();
    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) {
          await reader.cancel();
          throw new ApiRequestError(413, 'FST_ERR_CTP_BODY_TOO_LARGE', 'Request body is too large');
        }
        chunks.push(value);
      }
    }

    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const text = new TextDecoder().decode(bytes);
    let body: unknown = size === 0 ? undefined : text;
    if (jsonMedia) {
      if (size === 0) throw new ApiRequestError(400, 'FST_ERR_CTP_EMPTY_JSON_BODY', "Body cannot be empty when content-type is set to 'application/json'");
      try {
        body = JSON.parse(text);
      } catch {
        throw new ApiRequestError(
          400,
          'FST_ERR_CTP_INVALID_JSON_BODY',
          "Body is not valid JSON but content-type is set to 'application/json'",
        );
      }
    }
    if (validate(body)) return body;

    const errors = (validate.errors ?? []).map((error: ErrorObject) => ({
      path: error.instancePath,
      message: error.message,
    }));
    const message = `body ${errors[0]?.message ?? 'is invalid'}`;
    throw new ApiRequestError(400, 'VALIDATION_FAILED', message, errors);
  }
}

export class ApiResponse {
  /** Codes of a 403 that mean the console's own API key was refused (a 401 always means that). */
  static UPSTREAM_AUTH_CODES = new Set(['UNAUTHENTICATED', 'INVALID_API_KEY']);

  static isServiceError(error: unknown): error is ServiceError {
    return error instanceof ServiceError || (
      error instanceof Error
      && error.name === 'ServiceError'
      && 'statusCode' in error
      && 'code' in error
    );
  }

  static isUpstreamAuthFailure(error: ServiceError) {
    if (error.statusCode === 401) return true;
    return error.statusCode === 403 && ApiResponse.UPSTREAM_AUTH_CODES.has(error.code);
  }

  static error(error: unknown, log: { error: (...args: unknown[]) => void }) {
    const consoleError = error instanceof ConsoleError || (
      error instanceof Error
      && error.name === 'ConsoleError'
      && 'code' in error
      && 'statusCode' in error
      && typeof error.code === 'string'
      && typeof error.statusCode === 'number'
    ) ? error as ConsoleError : null;
    if (consoleError) {
      const retryAfterSec = (consoleError.details as { retryAfterSec?: number } | undefined)?.retryAfterSec;
      return Response.json(
        { error: { code: consoleError.code, message: consoleError.message, ...(consoleError.details ? { details: consoleError.details } : {}) } },
        { status: consoleError.statusCode, headers: retryAfterSec ? { 'retry-after': String(retryAfterSec) } : undefined },
      );
    }
    if (error instanceof ApiRequestError) {
      return Response.json(
        { error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) } },
        { status: error.statusCode },
      );
    }
    if (ApiResponse.isServiceError(error)) {
      const serviceError = error;
      // A service that rejects the console's own key (a 401, or a 403 INVALID_API_KEY/UNAUTHENTICATED)
      // is a misconfiguration between the two hosts, not the admin's session: it is reported as a bad
      // upstream, never relayed as a 401 that would make the browser sign the admin out. Every other
      // 403 (FORBIDDEN, UPSTREAM_REJECTED, a domain code such as a protected environment) is the
      // service's decision about the actor or the action and is relayed as a 403 with its code,
      // message and service.
      if (ApiResponse.isUpstreamAuthFailure(serviceError)) {
        return Response.json({
          error: {
            code: 'UPSTREAM_AUTH',
            message: `${serviceError.service ?? 'the service'} rejected the console's credentials (${serviceError.statusCode})`,
            service: serviceError.service,
            upstreamCode: serviceError.code,
            ...(serviceError.details ? { details: serviceError.details } : {}),
          },
        }, { status: 502 });
      }
      return Response.json({
        error: {
          code: serviceError.code,
          message: serviceError.message,
          service: serviceError.service,
          ...(serviceError.details ? { details: serviceError.details } : {}),
        },
      }, { status: serviceError.statusCode });
    }
    log.error({ err: error }, 'unhandled API error');
    return Response.json({ error: { code: 'INTERNAL_ERROR', message: 'internal error' } }, { status: 500 });
  }
}

export class ApiEndpoint {
  static async run(runtime: { log: { error: (...args: unknown[]) => void } }, handler: () => Response | Promise<Response>) {
    try {
      return await handler();
    } catch (error) {
      return ApiResponse.error(error, runtime.log);
    }
  }
}

const object = <T extends Record<string, unknown>>(
  required: (keyof T)[],
  properties: JSONSchemaType<T>['properties'],
): JSONSchemaType<T> => ({
  type: 'object',
  additionalProperties: false,
  required,
  properties,
} as unknown as JSONSchemaType<T>);

const password = { type: 'string', minLength: 1, maxLength: 1024 } as const;
const code = { type: 'string', pattern: '^[0-9]{6}$' } as const;

export const AuthSchemas = {
  login: ApiRequest.compile(object<{ username: string; password: string }>(['username', 'password'], {
    username: { type: 'string', minLength: 1, maxLength: 128 },
    password,
  })),
  totp: ApiRequest.compile(object<{ code: string }>(['code'], { code })),
  changePassword: ApiRequest.compile(object<{ currentPassword: string; newPassword: string }>(
    ['currentPassword', 'newPassword'],
    { currentPassword: password, newPassword: password },
  )),
  disableTotp: ApiRequest.compile(object<{ password: string; code: string }>(
    ['password', 'code'],
    { password, code },
  )),
};
