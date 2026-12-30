declare module '@atc-web/atc-service-core/proxy-chain' {
  export class ProxyChain {
    constructor(entries: readonly string[]);
    trusts(address: string | undefined): boolean;
    clientAddress(header: string | string[] | null | undefined, socketAddress: string): string;
  }
}

declare module '@atc-web/atc-service-core/trace' {
  export class TraceContext {
    readonly traceId: string;
    readonly spanId: string;
    readonly flags: string;
    readonly parentSpanId: string | null;
    static forRequest(header: unknown, trusted: boolean): TraceContext;
    span(): TraceContext;
    toString(): string;
  }
}

declare module '@atc-web/atc-service-core/request-context' {
  import type { TraceContext } from '@atc-web/atc-service-core/trace';

  export class RequestContext {
    readonly requestId: string;
    readonly trace: TraceContext;
    constructor(options: { requestId: string; trace: TraceContext });
    propagationHeaders(): { 'x-request-id': string; traceparent: string };
    static run<T>(context: RequestContext, callback: () => T): T;
    static get(): RequestContext | null;
  }
}
