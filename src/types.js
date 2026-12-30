/** Shared JSDoc typedefs for the console. No runtime exports. */

/**
 * @typedef {object} ConfigValues
 * @property {number} port
 * @property {string} host
 * @property {string} logLevel
 * @property {string[]} trustedProxies  Reverse proxies whose forwarding headers count (`TRUSTED_PROXIES`); [] = none.
 * @property {{ certPath: string, keyPath: string }|null} tls
 * @property {string} dbPath
 * @property {string} [dbBackupDir]
 * @property {string} servicesFile
 * @property {boolean} cookieSecure
 * @property {number} sessionTtlMin        Absolute session lifetime.
 * @property {number} sessionIdleMin       Sliding inactivity timeout.
 * @property {number} loginMaxFailures
 * @property {number} loginLockoutMin
 * @property {number} scryptLogN
 * @property {string} totpIssuer
 * @property {boolean} requireTotp  Every admin and viewer must enrol a second factor before anything else works.
 * @property {Buffer|null} secretsKey      Seals TOTP secrets at rest; null = TOTP enrollment unavailable, existing sealed secrets still verify.
 * @property {Buffer|null} secretsPreviousKey  For rotation: decrypts (never encrypts with) the key being retired.
 * @property {number} auditRetentionDays
 * @property {number} serviceTimeoutMs
 * @property {number} rateLimitMax         Login attempts per IP per minute.
 * @property {number} auditDrainMs         Shutdown budget for forwarding the last console log entries to the audit service.
 */

/** @typedef {import('./config.js').Config} Config */

/** @typedef {'admin'|'viewer'} Role */

/**
 * @typedef {object} AdminRow
 * @property {string} id
 * @property {string} username
 * @property {string} name
 * @property {string} password_hash
 * @property {Role} role
 * @property {'active'|'disabled'} status
 * @property {string|null} totp_secret        Base32; set while enrolling and after.
 * @property {number|null} totp_enabled_at    Null until the first code was confirmed.
 * @property {number} failed_logins
 * @property {number|null} locked_until
 * @property {number} created_at
 * @property {number} updated_at
 * @property {number|null} last_login_at
 * @property {string|null} services  JSON array of service ids the account may use; null = all.
 */

/**
 * @typedef {object} SessionRow
 * @property {string} id
 * @property {string} admin_id
 * @property {string} token_hash
 * @property {number} created_at
 * @property {number} last_seen_at
 * @property {number} expires_at
 * @property {number} totp_pending           1 while the password step passed but the TOTP step has not.
 * @property {string|null} ip
 * @property {string|null} user_agent
 */

/**
 * @typedef {object} AuditRow
 * @property {number} id
 * @property {string|null} admin_id
 * @property {string|null} admin_username
 * @property {string} action
 * @property {string|null} target
 * @property {string|null} meta
 * @property {string|null} ip
 * @property {number} at
 */

/** @typedef {'atc-notify'|'atc-auth'|'atc-media'|'atc-gateway'|'atc-audit'|'atc-shortlink'|'atc-flags'|'atc-scheduler'|'atc-webhook-out'|'atc-search'|'atc-ratelimit'|'atc-geo'|'atc-content'|'atc-export'|'atc-render'|'atc-queue'|'atc-backup'|'atc-status'|'atc-payments'} ServiceType */

/**
 * One entry of services.json after validation and secret resolution.
 * @typedef {object} ServiceDef
 * @property {string} id
 * @property {ServiceType} type
 * @property {string} url             Internal origin, no trailing slash.
 * @property {string|null} apiKey     Resolved secret (null for gateway).
 * @property {string|null} metricsToken
 * @property {string|null} actorSigningKey  The service's `ACTOR_SIGNING_KEY`: every request names the signed-in admin in a signed `X-Actor`. Null = the service gets no name.
 * @property {string} actorKeyId          The id this console's key has on that service (the signature is bound to it).
 * @property {string|null} publicUrl  Browser-facing origin, if different.
 * @property {string} label
 * @property {{ enabled: boolean, intervalSec: number }} polling  Auto-refresh of the service's own page in the UI.
 */

/**
 * @typedef {object} Logger
 * @property {(...args: any[]) => void} trace
 * @property {(...args: any[]) => void} debug
 * @property {(...args: any[]) => void} info
 * @property {(...args: any[]) => void} warn
 * @property {(...args: any[]) => void} error
 * @property {(...args: any[]) => void} fatal
 * @property {(bindings: object) => Logger} child
 */

export {};
