export interface TabGeckoClientOptions {
  token: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  maxRetries?: number;
  retryBaseDelayMs?: number;
  retryMaxDelayMs?: number;
  signal?: AbortSignal;
}

export type AdbrowserClientOptions = TabGeckoClientOptions;

export interface ConnectProfileOptions {
  headless?: boolean;
  stopOnDisconnect?: boolean;
  disconnectGraceSeconds?: number;
  skipProxyCheck?: boolean;
}

export interface ConnectOnceOptions extends ConnectProfileOptions {
  durationSeconds?: number;
  config?: Record<string, unknown>;
}

export interface PlaywrightBrowserLike {
  close(): Promise<void>;
  contexts?(): unknown[];
  [key: string]: unknown;
}

export interface PlaywrightChromiumLike {
  connectOverCDP(
    endpointURL: string,
    options?: { headers?: Record<string, string>; timeout?: number; slowMo?: number },
  ): Promise<PlaywrightBrowserLike>;
}

export interface ConnectPlaywrightOptions extends ConnectProfileOptions {
  chromium?: PlaywrightChromiumLike;
  playwright?: { chromium: PlaywrightChromiumLike };
  timeout?: number;
  slowMo?: number;
}

export interface ConnectOncePlaywrightOptions extends ConnectOnceOptions {
  chromium?: PlaywrightChromiumLike;
  playwright?: { chromium: PlaywrightChromiumLike };
  timeout?: number;
  slowMo?: number;
}

export interface PuppeteerBrowserLike {
  disconnect?(): Promise<void> | void;
  close?(): Promise<void>;
  [key: string]: unknown;
}

export interface PuppeteerLike {
  connect(options: {
    browserWSEndpoint: string;
    headers?: Record<string, string>;
    [key: string]: unknown;
  }): Promise<PuppeteerBrowserLike>;
}

export interface ConnectPuppeteerOptions extends ConnectProfileOptions {
  puppeteer?: PuppeteerLike;
  connectOptions?: Record<string, unknown>;
}

export interface ConnectOncePuppeteerOptions extends ConnectOnceOptions {
  puppeteer?: PuppeteerLike;
  connectOptions?: Record<string, unknown>;
}

export interface ConnectedBrowser<T = PlaywrightBrowserLike> {
  browser: T;
  wsEndpoint: string;
  close: () => Promise<void>;
}

export class TabGeckoError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: unknown,
    readonly requestId?: string,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = 'TabGeckoError';
  }
}

export const AdbrowserError = TabGeckoError;
export type AdbrowserError = TabGeckoError;

type Query = Record<string, string | number | boolean | readonly (string | number | boolean)[] | null | undefined>;

function parseRetryAfterMs(header: string | null): number | null {
  if (!header) return null;
  const trimmed = header.trim();
  if (!trimmed) return null;
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) ? Math.max(0, Math.round(seconds * 1000)) : null;
  }
  const timestamp = Date.parse(trimmed);
  if (!Number.isFinite(timestamp)) return null;
  return Math.max(0, timestamp - Date.now());
}

function abortReason(signal: AbortSignal): unknown {
  if (signal.reason !== undefined) return signal.reason;
  const error = new Error('The operation was aborted.');
  error.name = 'AbortError';
  return error;
}

function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(abortReason(signal));
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortReason(signal!));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function loadOptionalModule(specifier: string): Promise<Record<string, unknown>> {
  return (await import(specifier)) as Record<string, unknown>;
}

async function loadPlaywrightChromium(): Promise<PlaywrightChromiumLike> {
  for (const name of ['playwright-core', 'playwright']) {
    try {
      const mod = await loadOptionalModule(name);
      const candidate = (mod.chromium ?? (mod.default as { chromium?: PlaywrightChromiumLike } | undefined)?.chromium) as
        | PlaywrightChromiumLike
        | undefined;
      if (candidate && typeof candidate.connectOverCDP === 'function') return candidate;
    } catch {
      continue;
    }
  }
  throw new Error('Playwright is not installed. Install playwright-core or pass options.chromium.');
}

async function loadPuppeteer(): Promise<PuppeteerLike> {
  for (const name of ['puppeteer-core', 'puppeteer']) {
    try {
      const mod = await loadOptionalModule(name);
      const candidate = (typeof mod.connect === 'function' ? mod : mod.default) as PuppeteerLike | undefined;
      if (candidate && typeof candidate.connect === 'function') return candidate;
    } catch {
      continue;
    }
  }
  throw new Error('Puppeteer is not installed. Install puppeteer-core or pass options.puppeteer.');
}

export class TabGeckoClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly fetchImpl: typeof fetch;
  private readonly maxRetries: number;
  private readonly retryBaseDelayMs: number;
  private readonly retryMaxDelayMs: number;
  private readonly signal?: AbortSignal;

  readonly profiles;
  readonly runtime;
  readonly proxies;
  readonly cookies;
  readonly storageState;
  readonly webhooks;
  readonly tokens;

  constructor(options: TabGeckoClientOptions) {
    this.baseUrl = (options.baseUrl ?? 'http://127.0.0.1:47300').replace(/\/+$/, '');
    this.token = options.token;
    this.fetchImpl = options.fetch ?? fetch;
    this.maxRetries = Math.max(0, Math.floor(options.maxRetries ?? 3));
    this.retryBaseDelayMs = Math.max(0, options.retryBaseDelayMs ?? 250);
    this.retryMaxDelayMs = Math.max(0, options.retryMaxDelayMs ?? 30000);
    this.signal = options.signal;

    this.profiles = {
      list: (...args: Parameters<TabGeckoClient['getProfiles']>) => this.getProfiles(...args),
      get: (...args: Parameters<TabGeckoClient['getProfilesId']>) => this.getProfilesId(...args),
      getByNo: (...args: Parameters<TabGeckoClient['getProfilesByNoNo']>) => this.getProfilesByNoNo(...args),
      create: (...args: Parameters<TabGeckoClient['postProfiles']>) => this.postProfiles(...args),
      update: (...args: Parameters<TabGeckoClient['patchProfilesId']>) => this.patchProfilesId(...args),
      start: (id: Parameters<TabGeckoClient['postProfilesIdStart']>[0], body?: Parameters<TabGeckoClient['postProfilesIdStart']>[1]) => this.postProfilesIdStart(id, (body ?? {}) as Parameters<TabGeckoClient['postProfilesIdStart']>[1]),
      stop: (...args: Parameters<TabGeckoClient['postProfilesIdStop']>) => this.postProfilesIdStop(...args),
      restart: (id: Parameters<TabGeckoClient['postProfilesIdRestart']>[0], body?: Parameters<TabGeckoClient['postProfilesIdRestart']>[1]) => this.postProfilesIdRestart(id, (body ?? {}) as Parameters<TabGeckoClient['postProfilesIdRestart']>[1]),
      delete: (...args: Parameters<TabGeckoClient['deleteProfilesId']>) => this.deleteProfilesId(...args),
      switchProxy: (...args: Parameters<TabGeckoClient['postProfilesIdRuntimeProxy']>) => this.postProfilesIdRuntimeProxy(...args),
    };
    this.runtime = {
      list: (...args: Parameters<TabGeckoClient['getRuntime']>) => this.getRuntime(...args),
      status: (...args: Parameters<TabGeckoClient['getProfilesIdRuntime']>) => this.getProfilesIdRuntime(...args),
      once: (body?: Parameters<TabGeckoClient['postRuntimeOnce']>[0]) => this.postRuntimeOnce((body ?? {}) as Parameters<TabGeckoClient['postRuntimeOnce']>[0]),
      listOnce: (...args: Parameters<TabGeckoClient['getRuntimeOnce']>) => this.getRuntimeOnce(...args),
      stopOnce: (...args: Parameters<TabGeckoClient['deleteRuntimeOnceId']>) => this.deleteRuntimeOnceId(...args),
      promoteOnce: (id: Parameters<TabGeckoClient['postRuntimeOnceIdPromote']>[0], body?: Parameters<TabGeckoClient['postRuntimeOnceIdPromote']>[1]) => this.postRuntimeOnceIdPromote(id, (body ?? {}) as Parameters<TabGeckoClient['postRuntimeOnceIdPromote']>[1]),
      stopAll: (body?: Parameters<TabGeckoClient['postRuntimeStopAll']>[0]) => this.postRuntimeStopAll((body ?? {}) as Parameters<TabGeckoClient['postRuntimeStopAll']>[0]),
    };
    this.proxies = {
      list: (...args: Parameters<TabGeckoClient['getProxies']>) => this.getProxies(...args),
      get: (...args: Parameters<TabGeckoClient['getProxiesId']>) => this.getProxiesId(...args),
      create: (...args: Parameters<TabGeckoClient['postProxies']>) => this.postProxies(...args),
      update: (...args: Parameters<TabGeckoClient['patchProxiesId']>) => this.patchProxiesId(...args),
      delete: (...args: Parameters<TabGeckoClient['deleteProxiesId']>) => this.deleteProxiesId(...args),
      test: (id: Parameters<TabGeckoClient['postProxiesIdTest']>[0], body?: Parameters<TabGeckoClient['postProxiesIdTest']>[1], query?: Parameters<TabGeckoClient['postProxiesIdTest']>[2]) => this.postProxiesIdTest(id, (body ?? {}) as Parameters<TabGeckoClient['postProxiesIdTest']>[1], query),
      changeIp: (...args: Parameters<TabGeckoClient['postProxiesIdChangeIp']>) => this.postProxiesIdChangeIp(...args),
    };
    this.cookies = {
      get: (...args: Parameters<TabGeckoClient['getProfilesIdCookies']>) => this.getProfilesIdCookies(...args),
      export: (...args: Parameters<TabGeckoClient['getProfilesIdCookies']>) => this.getProfilesIdCookies(...args),
      put: (...args: Parameters<TabGeckoClient['putProfilesIdCookies']>) => this.putProfilesIdCookies(...args),
      import: (...args: Parameters<TabGeckoClient['putProfilesIdCookies']>) => this.putProfilesIdCookies(...args),
      clear: (...args: Parameters<TabGeckoClient['deleteProfilesIdCookies']>) => this.deleteProfilesIdCookies(...args),
      delete: (...args: Parameters<TabGeckoClient['deleteProfilesIdCookies']>) => this.deleteProfilesIdCookies(...args),
    };
    this.storageState = {
      get: (...args: Parameters<TabGeckoClient['getProfilesIdStorageState']>) => this.getProfilesIdStorageState(...args),
      put: (...args: Parameters<TabGeckoClient['putProfilesIdStorageState']>) => this.putProfilesIdStorageState(...args),
    };
    this.webhooks = {
      list: (...args: Parameters<TabGeckoClient['getWebhooks']>) => this.getWebhooks(...args),
      create: (...args: Parameters<TabGeckoClient['postWebhooks']>) => this.postWebhooks(...args),
      update: (...args: Parameters<TabGeckoClient['putWebhooksId']>) => this.putWebhooksId(...args),
      delete: (...args: Parameters<TabGeckoClient['deleteWebhooksId']>) => this.deleteWebhooksId(...args),
      test: (...args: Parameters<TabGeckoClient['postWebhooksIdTest']>) => this.postWebhooksIdTest(...args),
      deliveries: (...args: Parameters<TabGeckoClient['getWebhooksIdDeliveries']>) => this.getWebhooksIdDeliveries(...args),
    };
    this.tokens = {
      list: (...args: Parameters<TabGeckoClient['getTokens']>) => this.getTokens(...args),
      create: (...args: Parameters<TabGeckoClient['postTokens']>) => this.postTokens(...args),
      update: (...args: Parameters<TabGeckoClient['patchTokensId']>) => this.patchTokensId(...args),
      delete: (...args: Parameters<TabGeckoClient['deleteTokensId']>) => this.deleteTokensId(...args),
    };
  }

  connectHeaders(): Record<string, string> {
    return { Authorization: `Bearer ${this.token}` };
  }

  connectWsUrl(profileId: string, options?: ConnectProfileOptions): string {
    const url = new URL(this.baseUrl);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const prefix = url.pathname.replace(/\/+$/, '');
    url.pathname = `${prefix}/api/v1/connect/${encodeURIComponent(String(profileId))}`;
    url.search = '';
    if (options?.headless !== undefined) url.searchParams.set('headless', String(options.headless));
    if (options?.stopOnDisconnect !== undefined)
      url.searchParams.set('stop_on_disconnect', String(options.stopOnDisconnect));
    if (options?.disconnectGraceSeconds !== undefined)
      url.searchParams.set('disconnect_grace_seconds', String(options.disconnectGraceSeconds));
    if (options?.skipProxyCheck !== undefined)
      url.searchParams.set('skip_proxy_check', String(options.skipProxyCheck));
    return url.href;
  }

  connectOnceWsUrl(options?: ConnectOnceOptions): string {
    const url = new URL(this.baseUrl);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const prefix = url.pathname.replace(/\/+$/, '');
    url.pathname = `${prefix}/api/v1/connect/once`;
    url.search = '';
    if (options?.headless !== undefined) url.searchParams.set('headless', String(options.headless));
    if (options?.stopOnDisconnect !== undefined)
      url.searchParams.set('stop_on_disconnect', String(options.stopOnDisconnect));
    if (options?.disconnectGraceSeconds !== undefined)
      url.searchParams.set('disconnect_grace_seconds', String(options.disconnectGraceSeconds));
    if (options?.skipProxyCheck !== undefined)
      url.searchParams.set('skip_proxy_check', String(options.skipProxyCheck));
    if (options?.durationSeconds !== undefined)
      url.searchParams.set('duration_seconds', String(options.durationSeconds));
    if (options?.config !== undefined) url.searchParams.set('config', JSON.stringify(options.config));
    return url.href;
  }

  async connectPlaywright(
    profileId: string,
    options?: ConnectPlaywrightOptions,
  ): Promise<ConnectedBrowser<PlaywrightBrowserLike>> {
    const wsEndpoint = this.connectWsUrl(profileId, options);
    const chromium = options?.chromium ?? options?.playwright?.chromium ?? (await loadPlaywrightChromium());
    const browser = await chromium.connectOverCDP(wsEndpoint, {
      headers: this.connectHeaders(),
      ...(options?.timeout !== undefined ? { timeout: options.timeout } : {}),
      ...(options?.slowMo !== undefined ? { slowMo: options.slowMo } : {}),
    });
    return {
      browser,
      wsEndpoint,
      close: async () => {
        await browser.close();
      },
    };
  }

  async connectOncePlaywright(
    options?: ConnectOncePlaywrightOptions,
  ): Promise<ConnectedBrowser<PlaywrightBrowserLike>> {
    const wsEndpoint = this.connectOnceWsUrl(options);
    const chromium = options?.chromium ?? options?.playwright?.chromium ?? (await loadPlaywrightChromium());
    const browser = await chromium.connectOverCDP(wsEndpoint, {
      headers: this.connectHeaders(),
      ...(options?.timeout !== undefined ? { timeout: options.timeout } : {}),
      ...(options?.slowMo !== undefined ? { slowMo: options.slowMo } : {}),
    });
    return {
      browser,
      wsEndpoint,
      close: async () => {
        await browser.close();
      },
    };
  }

  async connectPuppeteer(
    profileId: string,
    options?: ConnectPuppeteerOptions,
  ): Promise<ConnectedBrowser<PuppeteerBrowserLike>> {
    const wsEndpoint = this.connectWsUrl(profileId, options);
    const puppeteer = options?.puppeteer ?? (await loadPuppeteer());
    const extraHeaders = (options?.connectOptions?.headers as Record<string, string> | undefined) ?? {};
    const browser = await puppeteer.connect({
      ...(options?.connectOptions ?? {}),
      browserWSEndpoint: wsEndpoint,
      headers: { ...extraHeaders, ...this.connectHeaders() },
    });
    return {
      browser,
      wsEndpoint,
      close: async () => {
        if (typeof browser.disconnect === 'function') await browser.disconnect();
        else if (typeof browser.close === 'function') await browser.close();
      },
    };
  }

  async connectOncePuppeteer(
    options?: ConnectOncePuppeteerOptions,
  ): Promise<ConnectedBrowser<PuppeteerBrowserLike>> {
    const wsEndpoint = this.connectOnceWsUrl(options);
    const puppeteer = options?.puppeteer ?? (await loadPuppeteer());
    const extraHeaders = (options?.connectOptions?.headers as Record<string, string> | undefined) ?? {};
    const browser = await puppeteer.connect({
      ...(options?.connectOptions ?? {}),
      browserWSEndpoint: wsEndpoint,
      headers: { ...extraHeaders, ...this.connectHeaders() },
    });
    return {
      browser,
      wsEndpoint,
      close: async () => {
        if (typeof browser.disconnect === 'function') await browser.disconnect();
        else if (typeof browser.close === 'function') await browser.close();
      },
    };
  }

  private async request<T>(method: string, path: string, query?: Query, body?: unknown, binary = false): Promise<T> {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value === undefined || value === null) continue;
      for (const item of Array.isArray(value) ? value : [value]) search.append(key, String(item));
    }
    const qs = search.toString();
    const hasBody = body !== undefined;
    const url = `${this.baseUrl}${path}${qs ? `?${qs}` : ''}`;
    const headers: Record<string, string> = {
      authorization: `Bearer ${this.token}`,
      ...(hasBody || method === 'POST' || method === 'PUT' || method === 'PATCH'
        ? { 'content-type': 'application/json' }
        : {}),
    };
    const serialized = hasBody ? JSON.stringify(body) : undefined;
    for (let attempt = 0; ; attempt++) {
      if (this.signal?.aborted) throw abortReason(this.signal);
      const response = await this.fetchImpl(url, {
        method,
        headers,
        body: serialized,
        ...(this.signal ? { signal: this.signal } : {}),
      });
      const retryAfterMs = response.status === 429 ? parseRetryAfterMs(response.headers.get('retry-after')) : null;
      if (response.status === 429 && attempt < this.maxRetries &&
          (retryAfterMs === null || retryAfterMs <= this.retryMaxDelayMs)) {
        await response.body?.cancel().catch(() => undefined);
        const delayMs = retryAfterMs ?? Math.min(this.retryMaxDelayMs, this.retryBaseDelayMs * 2 ** attempt);
        await sleepWithSignal(delayMs, this.signal);
        continue;
      }
      if (binary && response.ok) return (await response.arrayBuffer()) as T;
      const text = await response.text();
      let data: unknown;
      try {
        data = text ? JSON.parse(text) : undefined;
      } catch (error) {
        if (response.ok) throw error;
      }
      if (!response.ok) {
        const envelope = data as { error?: { code?: unknown; message?: unknown; details?: unknown }; request_id?: unknown } | null;
        const error = envelope?.error;
        throw new TabGeckoError(
          response.status,
          typeof error?.code === 'string' ? error.code : 'http.error',
          typeof error?.message === 'string' ? error.message : `HTTP ${response.status}`,
          error?.details,
          typeof envelope?.request_id === 'string' && envelope.request_id
            ? envelope.request_id
            : response.headers.get('x-request-id') ?? undefined,
          retryAfterMs ?? undefined,
        );
      }
      return data as T;
    }
  }

  /**
   * Serverbestätigten Kontostatus abrufen
   *
   * `GET /api/v1/account/status`
   */
  getAccountStatus(): Promise<{
      authenticated: boolean;
      offline?: boolean;
      verifiedUntil: number;
      validForMs: number;
      account: {
        permissions?: string[];
        membership: {
          plan: "free" | "trial" | "premium";
          trialEndsAt: number | null;
          premiumExpiresAt: number | null;
          periodStartedAt?: number | null;
        };
        entitlements: {
          profiles: boolean;
          api: boolean;
          automation: boolean;
          synchronizer: boolean;
          teamSync: boolean;
        };
        limits: {
          profiles: number | null;
          runningProfiles: number | null;
          groups: number | null;
          members?: number | null;
          dailyStarts?: number | null;
          apiRequestsPerMinute?: number | null;
        };
        usage?: {
          profiles: number;
          members: number;
          startsToday: number;
          profileNumbers?: boolean;
          day: string;
          resetAt: number;
        };
        team?: {
          id: string;
          name: string;
          role: "owner" | "admin" | "member";
          ownerId: string;
        };
        isAdmin: boolean;
        notificationsUnread: number;
        serverTime: number;
        validUntil: number;
      } | null;
      error: string | null;
    }> {
    return this.request('GET', `/api/v1/account/status`, undefined, undefined);
  }

  /**
   * Zugriffsregeln für MCP-Zugänge lesen
   *
   * `GET /api/v1/agent-policies`
   */
  getAgentPolicies(): Promise<{
      default: {
        allowed_domains: null | string[];
        blocked_domains: string[];
        confirm: ("login" | "upload" | "script" | "sensitive_click" | "delete")[];
      } | null;
      tokens: Record<string, {
          allowed_domains: null | string[];
          blocked_domains: string[];
          confirm: ("login" | "upload" | "script" | "sensitive_click" | "delete")[];
        }>;
    }> {
    return this.request('GET', `/api/v1/agent-policies`, undefined, undefined);
  }

  /**
   * Zugriffsregeln für einen MCP-Zugang oder als Standard festlegen
   *
   * `PUT /api/v1/agent-policies/{id}`
   */
  putAgentPoliciesId(id: string, body: {
      allowed_domains: null | string[];
      blocked_domains: string[];
      confirm: ("login" | "upload" | "script" | "sensitive_click" | "delete")[];
    }): Promise<{
      allowed_domains: null | string[];
      blocked_domains: string[];
      confirm: ("login" | "upload" | "script" | "sensitive_click" | "delete")[];
    }> {
    return this.request('PUT', `/api/v1/agent-policies/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Zugriffsregeln eines MCP-Zugangs entfernen
   *
   * `DELETE /api/v1/agent-policies/{id}`
   */
  deleteAgentPoliciesId(id: string): Promise<{
      id: string;
      deleted: true;
    }> {
    return this.request('DELETE', `/api/v1/agent-policies/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Audit-Log mit Filtern, neueste zuerst; Weiterblättern über before_seq
   *
   * `GET /api/v1/audit`
   */
  getAudit(query?: {
      category?: "account" | "profile" | "startup" | "proxy" | "team";
      from?: number;
      to?: number;
      action?: string;
      source?: string;
      actor_type?: string;
      entity_id?: string;
      entity_no?: number;
      result?: "ok" | "denied" | "error";
      search?: string;
      request_id?: string;
      before_seq?: number;
      limit?: number;
    }): Promise<{
      items: ({
        seq: number;
        id: string;
        ts: number;
        actor_type: string;
        actor_id: null | string;
        actor_label: string;
        source: string;
        action: string;
        entity_type: null | string;
        entity_id: null | string;
        entity_no: null | number;
        result: string;
        error_code: null | string;
        details: Record<string, unknown> | null;
        request_id: null | string;
      })[];
      next_before_seq: null | number;
    }> {
    return this.request('GET', `/api/v1/audit`, query, undefined);
  }

  /**
   * Audit-Log als CSV oder JSONL exportieren (Filter wie bei der Liste)
   *
   * `GET /api/v1/audit/export`
   */
  getAuditExport(query: {
      category?: "account" | "profile" | "startup" | "proxy" | "team";
      from?: number;
      to?: number;
      action?: string;
      source?: string;
      actor_type?: string;
      entity_id?: string;
      entity_no?: number;
      result?: "ok" | "denied" | "error";
      search?: string;
      request_id?: string;
      format: "csv" | "jsonl";
    }): Promise<{
      file_name: string;
      count: number;
      content_base64: string;
    }> {
    return this.request('GET', `/api/v1/audit/export`, query, undefined);
  }

  /**
   * Hash-Kette und Tagesanker prüfen; meldet die erste Abweichung
   *
   * `GET /api/v1/audit/verify`
   */
  getAuditVerify(): Promise<{
      ok: boolean;
      checked: number;
      compacted?: number;
      anchors: number;
      first_bad_seq: null | number;
      missing_anchor: null | string;
    }> {
    return this.request('GET', `/api/v1/audit/verify`, undefined, undefined);
  }

  /**
   * Status des ZenRows-API-Schlüssels ohne Schlüsselwert
   *
   * `GET /api/v1/automation/browsers/zenrows`
   */
  getAutomationBrowsersZenrows(): Promise<{
      configured: boolean;
    }> {
    return this.request('GET', `/api/v1/automation/browsers/zenrows`, undefined, undefined);
  }

  /**
   * ZenRows-API-Schlüssel verschlüsselt speichern oder entfernen
   *
   * `PUT /api/v1/automation/browsers/zenrows`
   */
  putAutomationBrowsersZenrows(body: {
      api_key: string | null;
    }): Promise<{
      configured: boolean;
    }> {
    return this.request('PUT', `/api/v1/automation/browsers/zenrows`, undefined, body);
  }

  /**
   * Cookie-Roboter ausführen: Profile optional headless öffnen, Zieladressen mit Scrollen und Verweildauer besuchen und Cookies speichern
   *
   * `POST /api/v1/automation/cookie-robot/run`
   */
  postAutomationCookieRobotRun(body: {
      profile_id?: string;
      profile_ids?: string[];
      urls: string[];
      dwell_ms?: number;
      scroll?: boolean;
      headless?: boolean;
      close_after?: boolean;
      shuffle?: boolean;
      accept_consent?: boolean;
      timeout_ms?: number;
    }): Promise<{
      ok: boolean;
      total_profiles: number;
      succeeded_profiles: number;
      failed_profiles: number;
      results: ({
        profile_id: string;
        ok: boolean;
        cookie_count: number;
        cookies_added: number;
        closed: boolean;
        duration_ms: number;
        error: null | string;
        urls: ({
          url: string;
          final_url: null | string;
          ok: boolean;
          duration_ms: number;
          consent_accepted: boolean;
          error: null | string;
        })[];
      })[];
    }> {
    return this.request('POST', `/api/v1/automation/cookie-robot/run`, undefined, body);
  }

  /**
   * Zeitpläne des Cookie-Roboters auflisten
   *
   * `GET /api/v1/automation/cookie-robot/schedules`
   */
  getAutomationCookieRobotSchedules(): Promise<{
      items: ({
        id: string;
        name: string;
        enabled: boolean;
        running: boolean;
        schedule: {
          next_at: number;
          interval_minutes: number;
          time_zone?: string;
          remaining_runs?: number;
          end_at?: number;
          revision?: string;
          calendar?: {
            frequency: "daily" | "weekly" | "monthly" | "yearly";
            start_date: string;
            time: string;
            weekdays?: number[];
            month?: number;
            month_day?: -1 | number;
          };
        } | null;
        robot: {
          profile_id?: string;
          profile_ids?: string[];
          urls: string[];
          dwell_ms?: number;
          scroll?: boolean;
          headless?: boolean;
          close_after?: boolean;
          shuffle?: boolean;
          accept_consent?: boolean;
          timeout_ms?: number;
        };
        created_at: number;
        updated_at: number;
        last_run: {
          started_at: number;
          finished_at: number;
          ok: boolean;
          succeeded_profiles: number;
          failed_profiles: number;
          error: string | null;
        } | null;
      })[];
    }> {
    return this.request('GET', `/api/v1/automation/cookie-robot/schedules`, undefined, undefined);
  }

  /**
   * Zeitplan für den Cookie-Roboter anlegen
   *
   * `POST /api/v1/automation/cookie-robot/schedules`
   */
  postAutomationCookieRobotSchedules(body: {
      name: string;
      enabled?: boolean;
      schedule: {
        next_at: number;
        interval_minutes: number;
        time_zone?: string;
        remaining_runs?: number;
        end_at?: number;
        revision?: string;
        calendar?: {
          frequency: "daily" | "weekly" | "monthly" | "yearly";
          start_date: string;
          time: string;
          weekdays?: number[];
          month?: number;
          month_day?: -1 | number;
        };
      };
      robot: {
        profile_id?: string;
        profile_ids?: string[];
        urls: string[];
        dwell_ms?: number;
        scroll?: boolean;
        headless?: boolean;
        close_after?: boolean;
        shuffle?: boolean;
        accept_consent?: boolean;
        timeout_ms?: number;
      };
    }): Promise<{
      id: string;
      name: string;
      enabled: boolean;
      running: boolean;
      schedule: {
        next_at: number;
        interval_minutes: number;
        time_zone?: string;
        remaining_runs?: number;
        end_at?: number;
        revision?: string;
        calendar?: {
          frequency: "daily" | "weekly" | "monthly" | "yearly";
          start_date: string;
          time: string;
          weekdays?: number[];
          month?: number;
          month_day?: -1 | number;
        };
      } | null;
      robot: {
        profile_id?: string;
        profile_ids?: string[];
        urls: string[];
        dwell_ms?: number;
        scroll?: boolean;
        headless?: boolean;
        close_after?: boolean;
        shuffle?: boolean;
        accept_consent?: boolean;
        timeout_ms?: number;
      };
      created_at: number;
      updated_at: number;
      last_run: {
        started_at: number;
        finished_at: number;
        ok: boolean;
        succeeded_profiles: number;
        failed_profiles: number;
        error: string | null;
      } | null;
    }> {
    return this.request('POST', `/api/v1/automation/cookie-robot/schedules`, undefined, body);
  }

  /**
   * Zeitplan des Cookie-Roboters ändern, pausieren oder fortsetzen
   *
   * `PATCH /api/v1/automation/cookie-robot/schedules/{id}`
   */
  patchAutomationCookieRobotSchedulesId(id: string, body: {
      name?: string;
      enabled?: boolean;
      schedule?: {
        next_at: number;
        interval_minutes: number;
        time_zone?: string;
        remaining_runs?: number;
        end_at?: number;
        revision?: string;
        calendar?: {
          frequency: "daily" | "weekly" | "monthly" | "yearly";
          start_date: string;
          time: string;
          weekdays?: number[];
          month?: number;
          month_day?: -1 | number;
        };
      };
      robot?: {
        profile_id?: string;
        profile_ids?: string[];
        urls: string[];
        dwell_ms?: number;
        scroll?: boolean;
        headless?: boolean;
        close_after?: boolean;
        shuffle?: boolean;
        accept_consent?: boolean;
        timeout_ms?: number;
      };
    }): Promise<{
      id: string;
      name: string;
      enabled: boolean;
      running: boolean;
      schedule: {
        next_at: number;
        interval_minutes: number;
        time_zone?: string;
        remaining_runs?: number;
        end_at?: number;
        revision?: string;
        calendar?: {
          frequency: "daily" | "weekly" | "monthly" | "yearly";
          start_date: string;
          time: string;
          weekdays?: number[];
          month?: number;
          month_day?: -1 | number;
        };
      } | null;
      robot: {
        profile_id?: string;
        profile_ids?: string[];
        urls: string[];
        dwell_ms?: number;
        scroll?: boolean;
        headless?: boolean;
        close_after?: boolean;
        shuffle?: boolean;
        accept_consent?: boolean;
        timeout_ms?: number;
      };
      created_at: number;
      updated_at: number;
      last_run: {
        started_at: number;
        finished_at: number;
        ok: boolean;
        succeeded_profiles: number;
        failed_profiles: number;
        error: string | null;
      } | null;
    }> {
    return this.request('PATCH', `/api/v1/automation/cookie-robot/schedules/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Zeitplan des Cookie-Roboters löschen
   *
   * `DELETE /api/v1/automation/cookie-robot/schedules/{id}`
   */
  deleteAutomationCookieRobotSchedulesId(id: string): Promise<{
      deleted: boolean;
    }> {
    return this.request('DELETE', `/api/v1/automation/cookie-robot/schedules/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * RPA-Dateien auflisten
   *
   * `GET /api/v1/automation/files`
   */
  getAutomationFiles(): Promise<{
      directory: string;
      items: {
        name: string;
        size_bytes: number;
      }[];
    }> {
    return this.request('GET', `/api/v1/automation/files`, undefined, undefined);
  }

  /**
   * Eine RPA-Datei importieren, ohne bestehende Dateien zu ersetzen
   *
   * `POST /api/v1/automation/files`
   */
  postAutomationFiles(body: {
      name: string;
      base64: string;
    }): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/automation/files`, undefined, body);
  }

  /**
   * Eine RPA-Datei exportieren
   *
   * `GET /api/v1/automation/files/content`
   */
  getAutomationFilesContent(query: {
      name: string;
    }): Promise<{
      base64: string;
    }> {
    return this.request('GET', `/api/v1/automation/files/content`, query, undefined);
  }

  /**
   * Globale RPA-Variablen ohne Werte auflisten
   *
   * `GET /api/v1/automation/globals`
   */
  getAutomationGlobals(): Promise<{
      items: {
        name: string;
        revision: number;
        bytes: number;
        updated_at: number;
      }[];
    }> {
    return this.request('GET', `/api/v1/automation/globals`, undefined, undefined);
  }

  /**
   * Globale RPA-Variable lesen
   *
   * `GET /api/v1/automation/globals/{name}`
   */
  getAutomationGlobalsName(name: string): Promise<{
      value: string;
      revision: number;
    }> {
    return this.request('GET', `/api/v1/automation/globals/${encodeURIComponent(String(name))}`, undefined, undefined);
  }

  /**
   * Globale RPA-Variable mit Versionsprüfung speichern
   *
   * `PUT /api/v1/automation/globals/{name}`
   */
  putAutomationGlobalsName(name: string, body: {
      value: string;
      expected_revision: number;
    }): Promise<{
      name: string;
      revision: number;
      bytes: number;
      updated_at: number;
    }> {
    return this.request('PUT', `/api/v1/automation/globals/${encodeURIComponent(String(name))}`, undefined, body);
  }

  /**
   * Globale RPA-Variable mit Versionsprüfung löschen
   *
   * `DELETE /api/v1/automation/globals/{name}`
   */
  deleteAutomationGlobalsName(name: string, query: {
      expected_revision: number;
    }): Promise<{
      ok: true;
    }> {
    return this.request('DELETE', `/api/v1/automation/globals/${encodeURIComponent(String(name))}`, query, undefined);
  }

  /**
   * Ablaufgruppen mit Anzahl
   *
   * `GET /api/v1/automation/groups`
   */
  getAutomationGroups(): Promise<{
      items: {
        name: string;
        count: number;
      }[];
    }> {
    return this.request('GET', `/api/v1/automation/groups`, undefined, undefined);
  }

  /**
   * Ablaufgruppe umbenennen oder Zuordnung entfernen
   *
   * `PUT /api/v1/automation/groups`
   */
  putAutomationGroups(body: {
      name: string;
      new_name: string | null;
    }): Promise<{
      items: {
        name: string;
        count: number;
      }[];
    }> {
    return this.request('PUT', `/api/v1/automation/groups`, undefined, body);
  }

  /**
   * Alle RPA-Schritte mit Pflichtfeldern, Feldschemas und Beispiel auflisten
   *
   * `GET /api/v1/automation/node-types`
   */
  getAutomationNodeTypes(): Promise<{
      items: {
        action: string;
        category: string;
        title: string;
        description: string;
        required: string[];
        optional: string[];
        fields: Record<string, unknown>;
        example: Record<string, unknown>;
      }[];
      common_fields: Record<string, unknown>;
      limits: {
        max_steps: number;
        max_profiles: number;
        max_concurrency: number;
      };
    }> {
    return this.request('GET', `/api/v1/automation/node-types`, undefined, undefined);
  }

  /**
   * Ausgewählte Abläufe und Vorlagen als verschlüsseltes Paket exportieren
   *
   * `POST /api/v1/automation/package/export`
   */
  postAutomationPackageExport(body: {
      ids: string[];
      target_path: string;
      password: string;
      include_secrets?: boolean;
    }): Promise<{
      path: string;
      size_bytes: number;
      sha256: string;
      count: number;
    }> {
    return this.request('POST', `/api/v1/automation/package/export`, undefined, body);
  }

  /**
   * Geprüfte Abläufe als neue Kopien ohne Profile und aktive Zeitpläne importieren
   *
   * `POST /api/v1/automation/package/import`
   */
  postAutomationPackageImport(body: {
      path: string;
      password: string;
      sha256: string;
      ids: string[];
    }): Promise<{
      items: {
        id: string;
        name: string;
        is_template: boolean;
      }[];
    }> {
    return this.request('POST', `/api/v1/automation/package/import`, undefined, body);
  }

  /**
   * Verschlüsseltes Ablaufpaket prüfen und Inhalte ohne Eingabewerte anzeigen
   *
   * `POST /api/v1/automation/package/preview`
   */
  postAutomationPackagePreview(body: {
      path: string;
      password: string;
    }): Promise<{
      sha256: string;
      created_at: string;
      items: ({
        id: string;
        name: string;
        dependencies: string[];
        group: string | null;
        description: string | null;
        missing_values: number;
        is_template: boolean;
        steps: number;
        protected_values: number;
      })[];
    }> {
    return this.request('POST', `/api/v1/automation/package/preview`, undefined, body);
  }

  /**
   * Noch nicht freigegebene RPA-Profile auflisten
   *
   * `GET /api/v1/automation/profiles/pending`
   */
  getAutomationProfilesPending(query?: {
      limit?: number;
      offset?: number;
    }): Promise<{
      items: {
        id: string;
        no: number;
        name: string;
        created_at: number;
        busy: boolean;
      }[];
      total: number;
    }> {
    return this.request('GET', `/api/v1/automation/profiles/pending`, query, undefined);
  }

  /**
   * Unbenutzte RPA-Vorbereitungen in den Papierkorb verschieben
   *
   * `POST /api/v1/automation/profiles/pending/discard`
   */
  postAutomationProfilesPendingDiscard(body: {
      ids: string[];
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/automation/profiles/pending/discard`, undefined, body);
  }

  /**
   * Aktuelle RPA-Aufzeichnung und bearbeitbare Schritte lesen
   *
   * `GET /api/v1/automation/recorder`
   */
  getAutomationRecorder(): Promise<{
      id: string;
      name: string;
      profile_id: string;
      state: "recording" | "paused" | "stopped";
      started_at: number;
      steps: ({
        node_id?: string;
        next_step?: string | null;
        else_step?: string | null;
        route_when?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        route_value?: string;
        input_format?: "text" | "html";
        editable_selection?: {
          anchor: {
            path: number[];
            offset: number;
            text: number;
          };
          focus: {
            path: number[];
            offset: number;
            text: number;
          };
        };
        editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
        editor_selections?: {
          anchor: number;
          head: number;
        }[];
        editor_primary?: number;
        selection_only?: boolean;
        input_mode?: "append" | "replace";
        text_selection?: {
          start: number;
          end: number;
          direction: "forward" | "backward" | "none";
        };
        navigation_mode?: "always" | "if_needed";
        scroll_mode?: "relative" | "absolute";
        tab_reuse?: boolean;
        breakpoint?: boolean;
        position?: {
          x: number;
          y: number;
        };
        action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
        data?: {
          operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
          source_variable?: string;
        };
        global?: {
          operation: "read" | "write" | "delete";
          name: string;
          source_variable?: string;
          expected_revision?: number;
        };
        page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
        file?: {
          operation: "read" | "write" | "append";
          format: "txt" | "json" | "csv" | "xlsx";
          name: string;
          source_variable?: string;
          delimiter?: "," | ";" | "\t" | "|";
          sheet?: string;
          overwrite?: boolean;
        };
        service?: {
          kind: "http" | "google_sheets" | "otp" | "imap";
          source_variable?: string;
        };
        network?: {
          operation: "start" | "read" | "stop";
          url_contains?: string;
          phase?: "all" | "request" | "response" | "error";
          include_headers?: boolean;
          include_bodies?: boolean;
          max_events?: number;
        };
        selector?: string;
        element_ref?: string;
        workflow_id?: string;
        else_workflow_id?: string;
        predicate?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        data_variable?: string;
        item_variable?: string;
        index_variable?: string;
        loop_start?: number;
        max_iterations?: number;
        script_variables?: string[];
        element_index?: number;
        element_random_min?: number;
        element_random_max?: number;
        tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
        tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
        tab_wrap?: boolean;
        scroll_x?: number;
        scroll_y?: number;
        full_page?: boolean;
        screenshot_format?: "png" | "jpeg";
        screenshot_frame_content?: boolean;
        screenshot_output?: "file" | "base64";
        screenshot_quality?: number;
        screenshot_name?: string;
        dialog?: {
          type: "alert" | "confirm" | "prompt" | "beforeunload";
          accept: boolean;
          message?: string;
        };
        drag?: {
          target?: string;
          target_tab?: string;
          target_frames?: string[];
          coordinate_space?: "top";
          offset?: {
            x: number;
            y: number;
          };
          path: {
            x: number;
            y: number;
            t: number;
            tab?: string;
            scroll?: {
              selector?: string;
              frames?: string[];
              x: number;
              y: number;
            }[];
          }[];
        };
        file_chooser?: "select" | "cancel";
        uploads?: {
          id: string;
          name: string;
          size: number;
          sha256: string;
          last_modified?: number;
        }[];
        selection?: {
          value: string;
          index?: number;
        }[];
        pointer_offset?: {
          x: number;
          y: number;
        };
        pointer_x?: number;
        pointer_y?: number;
        wait_ms?: number;
        attribute_name?: string;
        secret_value?: boolean;
        value_missing?: boolean;
        cookie_domain?: string;
        cookie_name?: string;
        cookie_path?: string;
        cookie_mode?: "merge" | "replace";
        cookie_output?: "json" | "netscape" | "header" | "value";
        value?: string;
        save_as?: string;
        repeat?: number;
        retries?: number;
        timeout_ms?: number;
        on_error?: "stop" | "continue";
        condition?: {
          variable: string;
          equals: string;
        };
      })[];
      warnings: string[];
      pending_files?: number;
    } | null> {
    return this.request('GET', `/api/v1/automation/recorder`, undefined, undefined);
  }

  /**
   * Web-Aktionen eines geöffneten Profils aufzeichnen
   *
   * `POST /api/v1/automation/recorder/start`
   */
  postAutomationRecorderStart(body: {
      profile_id: string;
      name: string;
    }): Promise<{
      id: string;
      name: string;
      profile_id: string;
      state: "recording" | "paused" | "stopped";
      started_at: number;
      steps: ({
        node_id?: string;
        next_step?: string | null;
        else_step?: string | null;
        route_when?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        route_value?: string;
        input_format?: "text" | "html";
        editable_selection?: {
          anchor: {
            path: number[];
            offset: number;
            text: number;
          };
          focus: {
            path: number[];
            offset: number;
            text: number;
          };
        };
        editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
        editor_selections?: {
          anchor: number;
          head: number;
        }[];
        editor_primary?: number;
        selection_only?: boolean;
        input_mode?: "append" | "replace";
        text_selection?: {
          start: number;
          end: number;
          direction: "forward" | "backward" | "none";
        };
        navigation_mode?: "always" | "if_needed";
        scroll_mode?: "relative" | "absolute";
        tab_reuse?: boolean;
        breakpoint?: boolean;
        position?: {
          x: number;
          y: number;
        };
        action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
        data?: {
          operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
          source_variable?: string;
        };
        global?: {
          operation: "read" | "write" | "delete";
          name: string;
          source_variable?: string;
          expected_revision?: number;
        };
        page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
        file?: {
          operation: "read" | "write" | "append";
          format: "txt" | "json" | "csv" | "xlsx";
          name: string;
          source_variable?: string;
          delimiter?: "," | ";" | "\t" | "|";
          sheet?: string;
          overwrite?: boolean;
        };
        service?: {
          kind: "http" | "google_sheets" | "otp" | "imap";
          source_variable?: string;
        };
        network?: {
          operation: "start" | "read" | "stop";
          url_contains?: string;
          phase?: "all" | "request" | "response" | "error";
          include_headers?: boolean;
          include_bodies?: boolean;
          max_events?: number;
        };
        selector?: string;
        element_ref?: string;
        workflow_id?: string;
        else_workflow_id?: string;
        predicate?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        data_variable?: string;
        item_variable?: string;
        index_variable?: string;
        loop_start?: number;
        max_iterations?: number;
        script_variables?: string[];
        element_index?: number;
        element_random_min?: number;
        element_random_max?: number;
        tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
        tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
        tab_wrap?: boolean;
        scroll_x?: number;
        scroll_y?: number;
        full_page?: boolean;
        screenshot_format?: "png" | "jpeg";
        screenshot_frame_content?: boolean;
        screenshot_output?: "file" | "base64";
        screenshot_quality?: number;
        screenshot_name?: string;
        dialog?: {
          type: "alert" | "confirm" | "prompt" | "beforeunload";
          accept: boolean;
          message?: string;
        };
        drag?: {
          target?: string;
          target_tab?: string;
          target_frames?: string[];
          coordinate_space?: "top";
          offset?: {
            x: number;
            y: number;
          };
          path: {
            x: number;
            y: number;
            t: number;
            tab?: string;
            scroll?: {
              selector?: string;
              frames?: string[];
              x: number;
              y: number;
            }[];
          }[];
        };
        file_chooser?: "select" | "cancel";
        uploads?: {
          id: string;
          name: string;
          size: number;
          sha256: string;
          last_modified?: number;
        }[];
        selection?: {
          value: string;
          index?: number;
        }[];
        pointer_offset?: {
          x: number;
          y: number;
        };
        pointer_x?: number;
        pointer_y?: number;
        wait_ms?: number;
        attribute_name?: string;
        secret_value?: boolean;
        value_missing?: boolean;
        cookie_domain?: string;
        cookie_name?: string;
        cookie_path?: string;
        cookie_mode?: "merge" | "replace";
        cookie_output?: "json" | "netscape" | "header" | "value";
        value?: string;
        save_as?: string;
        repeat?: number;
        retries?: number;
        timeout_ms?: number;
        on_error?: "stop" | "continue";
        condition?: {
          variable: string;
          equals: string;
        };
      })[];
      warnings: string[];
      pending_files?: number;
    }> {
    return this.request('POST', `/api/v1/automation/recorder/start`, undefined, body);
  }

  /**
   * RPA-Aufzeichnung pausieren oder fortsetzen
   *
   * `PATCH /api/v1/automation/recorder/{id}`
   */
  patchAutomationRecorderId(id: string, body: {
      paused: boolean;
    }): Promise<{
      id: string;
      name: string;
      profile_id: string;
      state: "recording" | "paused" | "stopped";
      started_at: number;
      steps: ({
        node_id?: string;
        next_step?: string | null;
        else_step?: string | null;
        route_when?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        route_value?: string;
        input_format?: "text" | "html";
        editable_selection?: {
          anchor: {
            path: number[];
            offset: number;
            text: number;
          };
          focus: {
            path: number[];
            offset: number;
            text: number;
          };
        };
        editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
        editor_selections?: {
          anchor: number;
          head: number;
        }[];
        editor_primary?: number;
        selection_only?: boolean;
        input_mode?: "append" | "replace";
        text_selection?: {
          start: number;
          end: number;
          direction: "forward" | "backward" | "none";
        };
        navigation_mode?: "always" | "if_needed";
        scroll_mode?: "relative" | "absolute";
        tab_reuse?: boolean;
        breakpoint?: boolean;
        position?: {
          x: number;
          y: number;
        };
        action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
        data?: {
          operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
          source_variable?: string;
        };
        global?: {
          operation: "read" | "write" | "delete";
          name: string;
          source_variable?: string;
          expected_revision?: number;
        };
        page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
        file?: {
          operation: "read" | "write" | "append";
          format: "txt" | "json" | "csv" | "xlsx";
          name: string;
          source_variable?: string;
          delimiter?: "," | ";" | "\t" | "|";
          sheet?: string;
          overwrite?: boolean;
        };
        service?: {
          kind: "http" | "google_sheets" | "otp" | "imap";
          source_variable?: string;
        };
        network?: {
          operation: "start" | "read" | "stop";
          url_contains?: string;
          phase?: "all" | "request" | "response" | "error";
          include_headers?: boolean;
          include_bodies?: boolean;
          max_events?: number;
        };
        selector?: string;
        element_ref?: string;
        workflow_id?: string;
        else_workflow_id?: string;
        predicate?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        data_variable?: string;
        item_variable?: string;
        index_variable?: string;
        loop_start?: number;
        max_iterations?: number;
        script_variables?: string[];
        element_index?: number;
        element_random_min?: number;
        element_random_max?: number;
        tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
        tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
        tab_wrap?: boolean;
        scroll_x?: number;
        scroll_y?: number;
        full_page?: boolean;
        screenshot_format?: "png" | "jpeg";
        screenshot_frame_content?: boolean;
        screenshot_output?: "file" | "base64";
        screenshot_quality?: number;
        screenshot_name?: string;
        dialog?: {
          type: "alert" | "confirm" | "prompt" | "beforeunload";
          accept: boolean;
          message?: string;
        };
        drag?: {
          target?: string;
          target_tab?: string;
          target_frames?: string[];
          coordinate_space?: "top";
          offset?: {
            x: number;
            y: number;
          };
          path: {
            x: number;
            y: number;
            t: number;
            tab?: string;
            scroll?: {
              selector?: string;
              frames?: string[];
              x: number;
              y: number;
            }[];
          }[];
        };
        file_chooser?: "select" | "cancel";
        uploads?: {
          id: string;
          name: string;
          size: number;
          sha256: string;
          last_modified?: number;
        }[];
        selection?: {
          value: string;
          index?: number;
        }[];
        pointer_offset?: {
          x: number;
          y: number;
        };
        pointer_x?: number;
        pointer_y?: number;
        wait_ms?: number;
        attribute_name?: string;
        secret_value?: boolean;
        value_missing?: boolean;
        cookie_domain?: string;
        cookie_name?: string;
        cookie_path?: string;
        cookie_mode?: "merge" | "replace";
        cookie_output?: "json" | "netscape" | "header" | "value";
        value?: string;
        save_as?: string;
        repeat?: number;
        retries?: number;
        timeout_ms?: number;
        on_error?: "stop" | "continue";
        condition?: {
          variable: string;
          equals: string;
        };
      })[];
      warnings: string[];
      pending_files?: number;
    }> {
    return this.request('PATCH', `/api/v1/automation/recorder/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Aufzeichnung verwerfen; Browser geöffnet lassen
   *
   * `DELETE /api/v1/automation/recorder/{id}`
   */
  deleteAutomationRecorderId(id: string): Promise<{
      ok: boolean;
    }> {
    return this.request('DELETE', `/api/v1/automation/recorder/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Aufzeichnung als bearbeitbaren Ablauf speichern
   *
   * `POST /api/v1/automation/recorder/{id}/save`
   */
  postAutomationRecorderIdSave(id: string, query?: {
      operation_id?: string;
    }): Promise<{
      name: string;
      group?: string;
      description?: string;
      is_template?: boolean;
      steps: ({
        node_id?: string;
        next_step?: string | null;
        else_step?: string | null;
        route_when?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        route_value?: string;
        input_format?: "text" | "html";
        editable_selection?: {
          anchor: {
            path: number[];
            offset: number;
            text: number;
          };
          focus: {
            path: number[];
            offset: number;
            text: number;
          };
        };
        editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
        editor_selections?: {
          anchor: number;
          head: number;
        }[];
        editor_primary?: number;
        selection_only?: boolean;
        input_mode?: "append" | "replace";
        text_selection?: {
          start: number;
          end: number;
          direction: "forward" | "backward" | "none";
        };
        navigation_mode?: "always" | "if_needed";
        scroll_mode?: "relative" | "absolute";
        tab_reuse?: boolean;
        breakpoint?: boolean;
        position?: {
          x: number;
          y: number;
        };
        action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
        data?: {
          operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
          source_variable?: string;
        };
        global?: {
          operation: "read" | "write" | "delete";
          name: string;
          source_variable?: string;
          expected_revision?: number;
        };
        page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
        file?: {
          operation: "read" | "write" | "append";
          format: "txt" | "json" | "csv" | "xlsx";
          name: string;
          source_variable?: string;
          delimiter?: "," | ";" | "\t" | "|";
          sheet?: string;
          overwrite?: boolean;
        };
        service?: {
          kind: "http" | "google_sheets" | "otp" | "imap";
          source_variable?: string;
        };
        network?: {
          operation: "start" | "read" | "stop";
          url_contains?: string;
          phase?: "all" | "request" | "response" | "error";
          include_headers?: boolean;
          include_bodies?: boolean;
          max_events?: number;
        };
        selector?: string;
        element_ref?: string;
        workflow_id?: string;
        else_workflow_id?: string;
        predicate?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        data_variable?: string;
        item_variable?: string;
        index_variable?: string;
        loop_start?: number;
        max_iterations?: number;
        script_variables?: string[];
        element_index?: number;
        element_random_min?: number;
        element_random_max?: number;
        tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
        tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
        tab_wrap?: boolean;
        scroll_x?: number;
        scroll_y?: number;
        full_page?: boolean;
        screenshot_format?: "png" | "jpeg";
        screenshot_frame_content?: boolean;
        screenshot_output?: "file" | "base64";
        screenshot_quality?: number;
        screenshot_name?: string;
        dialog?: {
          type: "alert" | "confirm" | "prompt" | "beforeunload";
          accept: boolean;
          message?: string;
        };
        drag?: {
          target?: string;
          target_tab?: string;
          target_frames?: string[];
          coordinate_space?: "top";
          offset?: {
            x: number;
            y: number;
          };
          path: {
            x: number;
            y: number;
            t: number;
            tab?: string;
            scroll?: {
              selector?: string;
              frames?: string[];
              x: number;
              y: number;
            }[];
          }[];
        };
        file_chooser?: "select" | "cancel";
        uploads?: {
          id: string;
          name: string;
          size: number;
          sha256: string;
          last_modified?: number;
        }[];
        selection?: {
          value: string;
          index?: number;
        }[];
        pointer_offset?: {
          x: number;
          y: number;
        };
        pointer_x?: number;
        pointer_y?: number;
        wait_ms?: number;
        attribute_name?: string;
        secret_value?: boolean;
        value_missing?: boolean;
        cookie_domain?: string;
        cookie_name?: string;
        cookie_path?: string;
        cookie_mode?: "merge" | "replace";
        cookie_output?: "json" | "netscape" | "header" | "value";
        value?: string;
        save_as?: string;
        repeat?: number;
        retries?: number;
        timeout_ms?: number;
        on_error?: "stop" | "continue";
        condition?: {
          variable: string;
          equals: string;
        };
      })[];
      profile_ids: string[];
      concurrency: number;
      priority?: "low" | "normal" | "high";
      close_after: boolean;
      headless?: boolean;
      browser?: {
        provider: "zenrows";
        persist_cookies?: boolean;
        persist_tabs?: boolean;
        persist_local_storage?: boolean;
        persist_indexed_db?: boolean;
        persist_history?: boolean;
        session_ttl: number;
        proxy_country?: string;
      };
      delay_ms: number;
      input_timing?: {
        key_min_ms: number;
        key_max_ms: number;
        step_jitter_ms: number;
        mouse_min_ms?: number;
        mouse_max_ms?: number;
      };
      schedule: {
        next_at: number;
        interval_minutes: number;
        time_zone?: string;
        remaining_runs?: number;
        end_at?: number;
        revision?: string;
        calendar?: {
          frequency: "daily" | "weekly" | "monthly" | "yearly";
          start_date: string;
          time: string;
          weekdays?: number[];
          month?: number;
          month_day?: -1 | number;
        };
      } | null;
      id: string;
    }> {
    return this.request('POST', `/api/v1/automation/recorder/${encodeURIComponent(String(id))}/save`, query, undefined);
  }

  /**
   * Aufzeichnung beenden und Schritte behalten
   *
   * `POST /api/v1/automation/recorder/{id}/stop`
   */
  postAutomationRecorderIdStop(id: string): Promise<{
      id: string;
      name: string;
      profile_id: string;
      state: "recording" | "paused" | "stopped";
      started_at: number;
      steps: ({
        node_id?: string;
        next_step?: string | null;
        else_step?: string | null;
        route_when?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        route_value?: string;
        input_format?: "text" | "html";
        editable_selection?: {
          anchor: {
            path: number[];
            offset: number;
            text: number;
          };
          focus: {
            path: number[];
            offset: number;
            text: number;
          };
        };
        editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
        editor_selections?: {
          anchor: number;
          head: number;
        }[];
        editor_primary?: number;
        selection_only?: boolean;
        input_mode?: "append" | "replace";
        text_selection?: {
          start: number;
          end: number;
          direction: "forward" | "backward" | "none";
        };
        navigation_mode?: "always" | "if_needed";
        scroll_mode?: "relative" | "absolute";
        tab_reuse?: boolean;
        breakpoint?: boolean;
        position?: {
          x: number;
          y: number;
        };
        action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
        data?: {
          operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
          source_variable?: string;
        };
        global?: {
          operation: "read" | "write" | "delete";
          name: string;
          source_variable?: string;
          expected_revision?: number;
        };
        page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
        file?: {
          operation: "read" | "write" | "append";
          format: "txt" | "json" | "csv" | "xlsx";
          name: string;
          source_variable?: string;
          delimiter?: "," | ";" | "\t" | "|";
          sheet?: string;
          overwrite?: boolean;
        };
        service?: {
          kind: "http" | "google_sheets" | "otp" | "imap";
          source_variable?: string;
        };
        network?: {
          operation: "start" | "read" | "stop";
          url_contains?: string;
          phase?: "all" | "request" | "response" | "error";
          include_headers?: boolean;
          include_bodies?: boolean;
          max_events?: number;
        };
        selector?: string;
        element_ref?: string;
        workflow_id?: string;
        else_workflow_id?: string;
        predicate?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        data_variable?: string;
        item_variable?: string;
        index_variable?: string;
        loop_start?: number;
        max_iterations?: number;
        script_variables?: string[];
        element_index?: number;
        element_random_min?: number;
        element_random_max?: number;
        tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
        tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
        tab_wrap?: boolean;
        scroll_x?: number;
        scroll_y?: number;
        full_page?: boolean;
        screenshot_format?: "png" | "jpeg";
        screenshot_frame_content?: boolean;
        screenshot_output?: "file" | "base64";
        screenshot_quality?: number;
        screenshot_name?: string;
        dialog?: {
          type: "alert" | "confirm" | "prompt" | "beforeunload";
          accept: boolean;
          message?: string;
        };
        drag?: {
          target?: string;
          target_tab?: string;
          target_frames?: string[];
          coordinate_space?: "top";
          offset?: {
            x: number;
            y: number;
          };
          path: {
            x: number;
            y: number;
            t: number;
            tab?: string;
            scroll?: {
              selector?: string;
              frames?: string[];
              x: number;
              y: number;
            }[];
          }[];
        };
        file_chooser?: "select" | "cancel";
        uploads?: {
          id: string;
          name: string;
          size: number;
          sha256: string;
          last_modified?: number;
        }[];
        selection?: {
          value: string;
          index?: number;
        }[];
        pointer_offset?: {
          x: number;
          y: number;
        };
        pointer_x?: number;
        pointer_y?: number;
        wait_ms?: number;
        attribute_name?: string;
        secret_value?: boolean;
        value_missing?: boolean;
        cookie_domain?: string;
        cookie_name?: string;
        cookie_path?: string;
        cookie_mode?: "merge" | "replace";
        cookie_output?: "json" | "netscape" | "header" | "value";
        value?: string;
        save_as?: string;
        repeat?: number;
        retries?: number;
        timeout_ms?: number;
        on_error?: "stop" | "continue";
        condition?: {
          variable: string;
          equals: string;
        };
      })[];
      warnings: string[];
      pending_files?: number;
    }> {
    return this.request('POST', `/api/v1/automation/recorder/${encodeURIComponent(String(id))}/stop`, undefined, undefined);
  }

  /**
   * RPA-Ressourcenstatus lesen
   *
   * `GET /api/v1/automation/resources`
   */
  getAutomationResources(): Promise<{
      worker_limit: number;
      active_workers: number;
      queued_profiles: number;
      active_runs: number;
      memory_total_bytes: number;
      memory_free_bytes: number;
      memory_used_ratio: number;
      load_1m: number | null;
    }> {
    return this.request('GET', `/api/v1/automation/resources`, undefined, undefined);
  }

  /**
   * RPA-Ausführungen und Ergebnisse
   *
   * `GET /api/v1/automation/runs`
   */
  getAutomationRuns(): Promise<{
      items: ({
        control?: {
          state: "pausing" | "paused";
          requested_at: number;
        };
        recovery?: {
          available: boolean;
          requires_browser: boolean;
          browser_snapshot?: boolean;
          reason?: string;
        };
        checkpoint?: {
          updated_at: number;
          safe: boolean;
          results: {
            profile_id: string;
            step: number;
            step_path?: number[];
          }[];
        };
        debug?: {
          paused: boolean;
          location?: {
            profile_id: string;
            workflow_id: string;
            path: number[];
          };
        };
        id: string;
        workflow_id: string;
        name: string;
        state: "running" | "completed" | "failed" | "cancelled" | "interrupted";
        started_at: number;
        ended_at: number | null;
        results: ({
          profile_id: string;
          state: "queued" | "running" | "completed" | "failed" | "cancelled";
          step: number;
          error_phase?: "saving_session";
          phase?: "connecting" | "waiting_for_cloud" | "waiting_for_worker" | "saving_session";
          step_path?: number[];
          diagnostics?: ({
            screenshot?: string;
            selector?: string;
            screenshot_omitted?: boolean;
            workflow_id: string;
            path: number[];
            action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
            repeat: number;
            attempt: number;
            started_at: number;
            duration_ms: number;
            state: "completed" | "failed" | "cancelled" | "control";
            error_code?: string;
          })[];
          diagnostics_dropped?: number;
          error: string | null;
          error_code?: string;
          cleanup_errors?: {
            phase: string;
            code?: string;
            message: string;
          }[];
          variables: Record<string, string>;
        })[];
      })[];
    }> {
    return this.request('GET', `/api/v1/automation/runs`, undefined, undefined);
  }

  /**
   * Ausführungsstatus und neue Protokolleinträge ab Cursor lesen
   *
   * `GET /api/v1/automation/runs/{id}`
   */
  getAutomationRunsId(id: string, query?: {
      since?: number;
      limit?: number;
    }): Promise<{
      id: string;
      workflow_id: string;
      name: string;
      state: "running" | "completed" | "failed" | "cancelled" | "interrupted";
      started_at: number;
      ended_at: number | null;
      debug?: {
        paused: boolean;
        location?: {
          profile_id: string;
          workflow_id: string;
          path: number[];
        };
      };
      control?: {
        state: "pausing" | "paused";
        requested_at: number;
      };
      recovery?: {
        available: boolean;
        requires_browser: boolean;
        browser_snapshot?: boolean;
        reason?: string;
      };
      checkpoint?: {
        updated_at: number;
        safe: boolean;
        results: {
          profile_id: string;
          step: number;
          step_path?: number[];
        }[];
      };
      results: {
        profile_id: string;
        state: string;
        step: number;
        step_path?: number[];
        error?: string;
        error_code?: string;
        error_phase?: "saving_session";
        cleanup_errors?: {
          phase: string;
          code?: string;
          message: string;
        }[];
      }[];
      log: {
        items: ({
          sequence: number;
          time: number;
          type: "run_started" | "profile_started" | "step_finished" | "profile_finished" | "run_finished";
          profile_id?: string;
          state?: string;
          diagnostic?: {
            screenshot?: string;
            selector?: string;
            screenshot_omitted?: boolean;
            workflow_id: string;
            path: number[];
            action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
            repeat: number;
            attempt: number;
            started_at: number;
            duration_ms: number;
            state: "completed" | "failed" | "cancelled" | "control";
            error_code?: string;
          };
        })[];
        next: number;
        first_available: number;
        has_more: boolean;
        truncated: boolean;
        available: boolean;
      };
    }> {
    return this.request('GET', `/api/v1/automation/runs/${encodeURIComponent(String(id))}`, query, undefined);
  }

  /**
   * RPA-Aufgabe abbrechen
   *
   * `POST /api/v1/automation/runs/{id}/cancel`
   */
  postAutomationRunsIdCancel(id: string): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/automation/runs/${encodeURIComponent(String(id))}/cancel`, undefined, undefined);
  }

  /**
   * Angehaltenen Debug-Testlauf fortsetzen
   *
   * `POST /api/v1/automation/runs/{id}/debug/run`
   */
  postAutomationRunsIdDebugRun(id: string, body: {
      action: "continue" | "step" | "pause";
    }): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/automation/runs/${encodeURIComponent(String(id))}/debug/run`, undefined, body);
  }

  /**
   * RPA-Aufgabe nach dem aktuellen Schritt pausieren
   *
   * `POST /api/v1/automation/runs/{id}/pause`
   */
  postAutomationRunsIdPause(id: string): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/automation/runs/${encodeURIComponent(String(id))}/pause`, undefined, undefined);
  }

  /**
   * Pausierte oder sicher unterbrochene RPA-Aufgabe fortsetzen
   *
   * `POST /api/v1/automation/runs/{id}/resume`
   */
  postAutomationRunsIdResume(id: string, query?: {
      confirm_browser_state?: boolean;
      restore_browser_state?: boolean;
    }): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/automation/runs/${encodeURIComponent(String(id))}/resume`, query, undefined);
  }

  /**
   * Die nächsten fünf Startzeiten eines RPA-Zeitplans berechnen
   *
   * `POST /api/v1/automation/schedule/preview`
   */
  postAutomationSchedulePreview(body: {
      next_at: number;
      interval_minutes: number;
      time_zone?: string;
      remaining_runs?: number;
      end_at?: number;
      revision?: string;
      calendar?: {
        frequency: "daily" | "weekly" | "monthly" | "yearly";
        start_date: string;
        time: string;
        weekdays?: number[];
        month?: number;
        month_day?: -1 | number;
      };
    }): Promise<{
      time_zone: string;
      next_at: number;
      starts: number[];
    }> {
    return this.request('POST', `/api/v1/automation/schedule/preview`, undefined, body);
  }

  /**
   * Lokale Ablauffreigaben auflisten
   *
   * `GET /api/v1/automation/shares`
   */
  getAutomationShares(): Promise<{
      items: {
        id: string;
        name: string;
        expires_at: number;
        max_uses: number;
        uses: number;
        size: number;
        sha256: string;
      }[];
    }> {
    return this.request('GET', `/api/v1/automation/shares`, undefined, undefined);
  }

  /**
   * Verschlüsselten Freigabecode mit Ablauf und Abruflimit erzeugen
   *
   * `POST /api/v1/automation/shares`
   */
  postAutomationShares(body: {
      ids: string[];
      name: string;
      expires_in_minutes: number;
      max_uses: number;
      include_secrets?: boolean;
    }): Promise<{
      id: string;
      name: string;
      expires_at: number;
      max_uses: number;
      uses: number;
      size: number;
      sha256: string;
      code: string;
    }> {
    return this.request('POST', `/api/v1/automation/shares`, undefined, body);
  }

  /**
   * Vorbereitetes Freigabepaket als neue Abläufe importieren
   *
   * `POST /api/v1/automation/shares/import`
   */
  postAutomationSharesImport(body: {
      ticket: string;
      ids: string[];
    }): Promise<{
      items: {
        id: string;
        name: string;
        is_template: boolean;
      }[];
    }> {
    return this.request('POST', `/api/v1/automation/shares/import`, undefined, body);
  }

  /**
   * Freigabecode einmal abrufen und Importvorschau erstellen
   *
   * `POST /api/v1/automation/shares/redeem`
   */
  postAutomationSharesRedeem(body: {
      code: string;
    }): Promise<{
      sha256: string;
      created_at: string;
      items: ({
        id: string;
        name: string;
        dependencies: string[];
        group: string | null;
        description: string | null;
        missing_values: number;
        is_template: boolean;
        steps: number;
        protected_values: number;
      })[];
      ticket: string;
      expires_at: number;
    }> {
    return this.request('POST', `/api/v1/automation/shares/redeem`, undefined, body);
  }

  /**
   * Ablauffreigabe widerrufen
   *
   * `DELETE /api/v1/automation/shares/{id}`
   */
  deleteAutomationSharesId(id: string): Promise<{
      ok: true;
    }> {
    return this.request('DELETE', `/api/v1/automation/shares/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Synchronizer-Status
   *
   * `GET /api/v1/automation/synchronizer`
   */
  getAutomationSynchronizer(): Promise<{
      running: boolean;
      paused: boolean;
      state: "off" | "active" | "paused";
      source_id: string | null;
      follower_ids: string[];
      mode: "element" | "coordinates";
      options: {
        mouse: boolean;
        keyboard: boolean;
        scroll: boolean;
        navigation: boolean;
        tabs: boolean;
        native_controls: boolean;
        extension_pages: boolean;
        delay_min_ms: number;
        delay_max_ms: number;
      };
      tabs: {
        id: string;
        url: string;
      }[];
      events: number;
      error: string | null;
      followers: ({
        profile_id: string;
        state: "ok" | "warning" | "lost";
        message: string | null;
      })[];
    }> {
    return this.request('GET', `/api/v1/automation/synchronizer`, undefined, undefined);
  }

  /**
   * Synchronizer-Optionen ändern
   *
   * `PATCH /api/v1/automation/synchronizer/options`
   */
  patchAutomationSynchronizerOptions(body: {
      mouse?: boolean;
      keyboard?: boolean;
      scroll?: boolean;
      navigation?: boolean;
      tabs?: boolean;
      native_controls?: boolean;
      extension_pages?: boolean;
      delay_min_ms?: number;
      delay_max_ms?: number;
    }): Promise<{
      running: boolean;
      paused: boolean;
      state: "off" | "active" | "paused";
      source_id: string | null;
      follower_ids: string[];
      mode: "element" | "coordinates";
      options: {
        mouse: boolean;
        keyboard: boolean;
        scroll: boolean;
        navigation: boolean;
        tabs: boolean;
        native_controls: boolean;
        extension_pages: boolean;
        delay_min_ms: number;
        delay_max_ms: number;
      };
      tabs: {
        id: string;
        url: string;
      }[];
      events: number;
      error: string | null;
      followers: ({
        profile_id: string;
        state: "ok" | "warning" | "lost";
        message: string | null;
      })[];
    }> {
    return this.request('PATCH', `/api/v1/automation/synchronizer/options`, undefined, body);
  }

  /**
   * Live-Synchronisierung pausieren; Verbindungen und Tab-Zuordnung bleiben bestehen
   *
   * `POST /api/v1/automation/synchronizer/pause`
   */
  postAutomationSynchronizerPause(): Promise<{
      running: boolean;
      paused: boolean;
      state: "off" | "active" | "paused";
      source_id: string | null;
      follower_ids: string[];
      mode: "element" | "coordinates";
      options: {
        mouse: boolean;
        keyboard: boolean;
        scroll: boolean;
        navigation: boolean;
        tabs: boolean;
        native_controls: boolean;
        extension_pages: boolean;
        delay_min_ms: number;
        delay_max_ms: number;
      };
      tabs: {
        id: string;
        url: string;
      }[];
      events: number;
      error: string | null;
      followers: ({
        profile_id: string;
        state: "ok" | "warning" | "lost";
        message: string | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/automation/synchronizer/pause`, undefined, undefined);
  }

  /**
   * Steuerzugang der geöffneten Profile für den Synchronizer
   *
   * `GET /api/v1/automation/synchronizer/profiles`
   */
  getAutomationSynchronizerProfiles(): Promise<{
      items: ({
        profile_id: string;
        engine: string;
        access: "open" | "standby" | "none";
      })[];
    }> {
    return this.request('GET', `/api/v1/automation/synchronizer/profiles`, undefined, undefined);
  }

  /**
   * Pausierte Live-Synchronisierung fortsetzen
   *
   * `POST /api/v1/automation/synchronizer/resume`
   */
  postAutomationSynchronizerResume(): Promise<{
      running: boolean;
      paused: boolean;
      state: "off" | "active" | "paused";
      source_id: string | null;
      follower_ids: string[];
      mode: "element" | "coordinates";
      options: {
        mouse: boolean;
        keyboard: boolean;
        scroll: boolean;
        navigation: boolean;
        tabs: boolean;
        native_controls: boolean;
        extension_pages: boolean;
        delay_min_ms: number;
        delay_max_ms: number;
      };
      tabs: {
        id: string;
        url: string;
      }[];
      events: number;
      error: string | null;
      followers: ({
        profile_id: string;
        state: "ok" | "warning" | "lost";
        message: string | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/automation/synchronizer/resume`, undefined, undefined);
  }

  /**
   * Steuernden Browser im laufenden Betrieb wechseln
   *
   * `POST /api/v1/automation/synchronizer/source`
   */
  postAutomationSynchronizerSource(body: {
      source_id: string;
    }): Promise<{
      running: boolean;
      paused: boolean;
      state: "off" | "active" | "paused";
      source_id: string | null;
      follower_ids: string[];
      mode: "element" | "coordinates";
      options: {
        mouse: boolean;
        keyboard: boolean;
        scroll: boolean;
        navigation: boolean;
        tabs: boolean;
        native_controls: boolean;
        extension_pages: boolean;
        delay_min_ms: number;
        delay_max_ms: number;
      };
      tabs: {
        id: string;
        url: string;
      }[];
      events: number;
      error: string | null;
      followers: ({
        profile_id: string;
        state: "ok" | "warning" | "lost";
        message: string | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/automation/synchronizer/source`, undefined, body);
  }

  /**
   * Live-Synchronisierung starten
   *
   * `POST /api/v1/automation/synchronizer/start`
   */
  postAutomationSynchronizerStart(body: {
      source_id: string;
      follower_ids: string[];
      mode: "element" | "coordinates";
      options?: {
        mouse?: boolean;
        keyboard?: boolean;
        scroll?: boolean;
        navigation?: boolean;
        tabs?: boolean;
        native_controls?: boolean;
        extension_pages?: boolean;
        delay_min_ms?: number;
        delay_max_ms?: number;
      };
    }): Promise<{
      running: boolean;
      paused: boolean;
      state: "off" | "active" | "paused";
      source_id: string | null;
      follower_ids: string[];
      mode: "element" | "coordinates";
      options: {
        mouse: boolean;
        keyboard: boolean;
        scroll: boolean;
        navigation: boolean;
        tabs: boolean;
        native_controls: boolean;
        extension_pages: boolean;
        delay_min_ms: number;
        delay_max_ms: number;
      };
      tabs: {
        id: string;
        url: string;
      }[];
      events: number;
      error: string | null;
      followers: ({
        profile_id: string;
        state: "ok" | "warning" | "lost";
        message: string | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/automation/synchronizer/start`, undefined, body);
  }

  /**
   * Live-Synchronisierung stoppen
   *
   * `POST /api/v1/automation/synchronizer/stop`
   */
  postAutomationSynchronizerStop(): Promise<{
      running: boolean;
      paused: boolean;
      state: "off" | "active" | "paused";
      source_id: string | null;
      follower_ids: string[];
      mode: "element" | "coordinates";
      options: {
        mouse: boolean;
        keyboard: boolean;
        scroll: boolean;
        navigation: boolean;
        tabs: boolean;
        native_controls: boolean;
        extension_pages: boolean;
        delay_min_ms: number;
        delay_max_ms: number;
      };
      tabs: {
        id: string;
        url: string;
      }[];
      events: number;
      error: string | null;
      followers: ({
        profile_id: string;
        state: "ok" | "warning" | "lost";
        message: string | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/automation/synchronizer/stop`, undefined, undefined);
  }

  /**
   * Gemeinsame Tab-Befehle ausführen
   *
   * `POST /api/v1/automation/synchronizer/tabs`
   */
  postAutomationSynchronizerTabs(body: {
      action: "open" | "align" | "activate" | "reload" | "close" | "close_others" | "close_blank";
      target_id?: string;
      urls?: string[];
      reuse_current?: boolean;
      close_extra?: boolean;
    }): Promise<{
      running: boolean;
      paused: boolean;
      state: "off" | "active" | "paused";
      source_id: string | null;
      follower_ids: string[];
      mode: "element" | "coordinates";
      options: {
        mouse: boolean;
        keyboard: boolean;
        scroll: boolean;
        navigation: boolean;
        tabs: boolean;
        native_controls: boolean;
        extension_pages: boolean;
        delay_min_ms: number;
        delay_max_ms: number;
      };
      tabs: {
        id: string;
        url: string;
      }[];
      events: number;
      error: string | null;
      followers: ({
        profile_id: string;
        state: "ok" | "warning" | "lost";
        message: string | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/automation/synchronizer/tabs`, undefined, body);
  }

  /**
   * Text oder Zufallszahlen auf synchronisierte Fenster verteilen
   *
   * `POST /api/v1/automation/synchronizer/text`
   */
  postAutomationSynchronizerText(body: {
      target_id: string;
      selector?: string;
      frames?: string[];
      include_source?: boolean;
      append?: boolean;
      mode: "same" | "lines" | "shuffle" | "random";
      text?: string;
      minimum?: number;
      maximum?: number;
      unique?: boolean;
      key_min_ms?: number;
      key_max_ms?: number;
    }): Promise<{
      results: {
        profile_id: string;
        ok: boolean;
        error?: string;
      }[];
    }> {
    return this.request('POST', `/api/v1/automation/synchronizer/text`, undefined, body);
  }

  /**
   * Öffentlicher RPA-Vorlagenkatalog mit lokalem Rückfall
   *
   * `GET /api/v1/automation/templates`
   */
  getAutomationTemplates(): Promise<{
      items: ({
        id: string;
        name: string;
        description: string;
        steps: ({
          node_id?: string;
          next_step?: string | null;
          else_step?: string | null;
          route_when?: {
            variable: string;
            operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
            type?: "text" | "number";
          };
          route_value?: string;
          input_format?: "text" | "html";
          editable_selection?: {
            anchor: {
              path: number[];
              offset: number;
              text: number;
            };
            focus: {
              path: number[];
              offset: number;
              text: number;
            };
          };
          editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
          editor_selections?: {
            anchor: number;
            head: number;
          }[];
          editor_primary?: number;
          selection_only?: boolean;
          input_mode?: "append" | "replace";
          text_selection?: {
            start: number;
            end: number;
            direction: "forward" | "backward" | "none";
          };
          navigation_mode?: "always" | "if_needed";
          scroll_mode?: "relative" | "absolute";
          tab_reuse?: boolean;
          breakpoint?: boolean;
          position?: {
            x: number;
            y: number;
          };
          action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
          data?: {
            operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
            source_variable?: string;
          };
          global?: {
            operation: "read" | "write" | "delete";
            name: string;
            source_variable?: string;
            expected_revision?: number;
          };
          page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
          file?: {
            operation: "read" | "write" | "append";
            format: "txt" | "json" | "csv" | "xlsx";
            name: string;
            source_variable?: string;
            delimiter?: "," | ";" | "\t" | "|";
            sheet?: string;
            overwrite?: boolean;
          };
          service?: {
            kind: "http" | "google_sheets" | "otp" | "imap";
            source_variable?: string;
          };
          network?: {
            operation: "start" | "read" | "stop";
            url_contains?: string;
            phase?: "all" | "request" | "response" | "error";
            include_headers?: boolean;
            include_bodies?: boolean;
            max_events?: number;
          };
          selector?: string;
          element_ref?: string;
          workflow_id?: string;
          else_workflow_id?: string;
          predicate?: {
            variable: string;
            operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
            type?: "text" | "number";
          };
          data_variable?: string;
          item_variable?: string;
          index_variable?: string;
          loop_start?: number;
          max_iterations?: number;
          script_variables?: string[];
          element_index?: number;
          element_random_min?: number;
          element_random_max?: number;
          tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
          tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
          tab_wrap?: boolean;
          scroll_x?: number;
          scroll_y?: number;
          full_page?: boolean;
          screenshot_format?: "png" | "jpeg";
          screenshot_frame_content?: boolean;
          screenshot_output?: "file" | "base64";
          screenshot_quality?: number;
          screenshot_name?: string;
          dialog?: {
            type: "alert" | "confirm" | "prompt" | "beforeunload";
            accept: boolean;
            message?: string;
          };
          drag?: {
            target?: string;
            target_tab?: string;
            target_frames?: string[];
            coordinate_space?: "top";
            offset?: {
              x: number;
              y: number;
            };
            path: {
              x: number;
              y: number;
              t: number;
              tab?: string;
              scroll?: {
                selector?: string;
                frames?: string[];
                x: number;
                y: number;
              }[];
            }[];
          };
          file_chooser?: "select" | "cancel";
          uploads?: {
            id: string;
            name: string;
            size: number;
            sha256: string;
            last_modified?: number;
          }[];
          selection?: {
            value: string;
            index?: number;
          }[];
          pointer_offset?: {
            x: number;
            y: number;
          };
          pointer_x?: number;
          pointer_y?: number;
          wait_ms?: number;
          attribute_name?: string;
          secret_value?: boolean;
          value_missing?: boolean;
          cookie_domain?: string;
          cookie_name?: string;
          cookie_path?: string;
          cookie_mode?: "merge" | "replace";
          cookie_output?: "json" | "netscape" | "header" | "value";
          value?: string;
          save_as?: string;
          repeat?: number;
          retries?: number;
          timeout_ms?: number;
          on_error?: "stop" | "continue";
          condition?: {
            variable: string;
            equals: string;
          };
        })[];
      })[];
    }> {
    return this.request('GET', `/api/v1/automation/templates`, undefined, undefined);
  }

  /**
   * RPA-Entwurf ohne Speicherung testen
   *
   * `POST /api/v1/automation/test/run`
   */
  postAutomationTestRun(body: {
      name: string;
      group?: string;
      description?: string;
      is_template?: boolean;
      steps: ({
        node_id?: string;
        next_step?: string | null;
        else_step?: string | null;
        route_when?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        route_value?: string;
        input_format?: "text" | "html";
        editable_selection?: {
          anchor: {
            path: number[];
            offset: number;
            text: number;
          };
          focus: {
            path: number[];
            offset: number;
            text: number;
          };
        };
        editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
        editor_selections?: {
          anchor: number;
          head: number;
        }[];
        editor_primary?: number;
        selection_only?: boolean;
        input_mode?: "append" | "replace";
        text_selection?: {
          start: number;
          end: number;
          direction: "forward" | "backward" | "none";
        };
        navigation_mode?: "always" | "if_needed";
        scroll_mode?: "relative" | "absolute";
        tab_reuse?: boolean;
        breakpoint?: boolean;
        position?: {
          x: number;
          y: number;
        };
        action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
        data?: {
          operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
          source_variable?: string;
        };
        global?: {
          operation: "read" | "write" | "delete";
          name: string;
          source_variable?: string;
          expected_revision?: number;
        };
        page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
        file?: {
          operation: "read" | "write" | "append";
          format: "txt" | "json" | "csv" | "xlsx";
          name: string;
          source_variable?: string;
          delimiter?: "," | ";" | "\t" | "|";
          sheet?: string;
          overwrite?: boolean;
        };
        service?: {
          kind: "http" | "google_sheets" | "otp" | "imap";
          source_variable?: string;
        };
        network?: {
          operation: "start" | "read" | "stop";
          url_contains?: string;
          phase?: "all" | "request" | "response" | "error";
          include_headers?: boolean;
          include_bodies?: boolean;
          max_events?: number;
        };
        selector?: string;
        element_ref?: string;
        workflow_id?: string;
        else_workflow_id?: string;
        predicate?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        data_variable?: string;
        item_variable?: string;
        index_variable?: string;
        loop_start?: number;
        max_iterations?: number;
        script_variables?: string[];
        element_index?: number;
        element_random_min?: number;
        element_random_max?: number;
        tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
        tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
        tab_wrap?: boolean;
        scroll_x?: number;
        scroll_y?: number;
        full_page?: boolean;
        screenshot_format?: "png" | "jpeg";
        screenshot_frame_content?: boolean;
        screenshot_output?: "file" | "base64";
        screenshot_quality?: number;
        screenshot_name?: string;
        dialog?: {
          type: "alert" | "confirm" | "prompt" | "beforeunload";
          accept: boolean;
          message?: string;
        };
        drag?: {
          target?: string;
          target_tab?: string;
          target_frames?: string[];
          coordinate_space?: "top";
          offset?: {
            x: number;
            y: number;
          };
          path: {
            x: number;
            y: number;
            t: number;
            tab?: string;
            scroll?: {
              selector?: string;
              frames?: string[];
              x: number;
              y: number;
            }[];
          }[];
        };
        file_chooser?: "select" | "cancel";
        uploads?: {
          id: string;
          name: string;
          size: number;
          sha256: string;
          last_modified?: number;
        }[];
        selection?: {
          value: string;
          index?: number;
        }[];
        pointer_offset?: {
          x: number;
          y: number;
        };
        pointer_x?: number;
        pointer_y?: number;
        wait_ms?: number;
        attribute_name?: string;
        secret_value?: boolean;
        value_missing?: boolean;
        cookie_domain?: string;
        cookie_name?: string;
        cookie_path?: string;
        cookie_mode?: "merge" | "replace";
        cookie_output?: "json" | "netscape" | "header" | "value";
        value?: string;
        save_as?: string;
        repeat?: number;
        retries?: number;
        timeout_ms?: number;
        on_error?: "stop" | "continue";
        condition?: {
          variable: string;
          equals: string;
        };
      })[];
      profile_ids: string[];
      concurrency: number;
      priority?: "low" | "normal" | "high";
      close_after: boolean;
      headless?: boolean;
      browser?: {
        provider: "zenrows";
        persist_cookies?: boolean;
        persist_tabs?: boolean;
        persist_local_storage?: boolean;
        persist_indexed_db?: boolean;
        persist_history?: boolean;
        session_ttl: number;
        proxy_country?: string;
      };
      delay_ms: number;
      input_timing?: {
        key_min_ms: number;
        key_max_ms: number;
        step_jitter_ms: number;
        mouse_min_ms?: number;
        mouse_max_ms?: number;
      };
      schedule: {
        next_at: number;
        interval_minutes: number;
        time_zone?: string;
        remaining_runs?: number;
        end_at?: number;
        revision?: string;
        calendar?: {
          frequency: "daily" | "weekly" | "monthly" | "yearly";
          start_date: string;
          time: string;
          weekdays?: number[];
          month?: number;
          month_day?: -1 | number;
        };
      } | null;
    }, query?: {
      debug?: boolean;
      start_step?: number;
    }): Promise<{
      control?: {
        state: "pausing" | "paused";
        requested_at: number;
      };
      recovery?: {
        available: boolean;
        requires_browser: boolean;
        browser_snapshot?: boolean;
        reason?: string;
      };
      checkpoint?: {
        updated_at: number;
        safe: boolean;
        results: {
          profile_id: string;
          step: number;
          step_path?: number[];
        }[];
      };
      debug?: {
        paused: boolean;
        location?: {
          profile_id: string;
          workflow_id: string;
          path: number[];
        };
      };
      id: string;
      workflow_id: string;
      name: string;
      state: "running" | "completed" | "failed" | "cancelled" | "interrupted";
      started_at: number;
      ended_at: number | null;
      results: ({
        profile_id: string;
        state: "queued" | "running" | "completed" | "failed" | "cancelled";
        step: number;
        error_phase?: "saving_session";
        phase?: "connecting" | "waiting_for_cloud" | "waiting_for_worker" | "saving_session";
        step_path?: number[];
        diagnostics?: ({
          screenshot?: string;
          selector?: string;
          screenshot_omitted?: boolean;
          workflow_id: string;
          path: number[];
          action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
          repeat: number;
          attempt: number;
          started_at: number;
          duration_ms: number;
          state: "completed" | "failed" | "cancelled" | "control";
          error_code?: string;
        })[];
        diagnostics_dropped?: number;
        error: string | null;
        error_code?: string;
        cleanup_errors?: {
          phase: string;
          code?: string;
          message: string;
        }[];
        variables: Record<string, string>;
      })[];
    }> {
    return this.request('POST', `/api/v1/automation/test/run`, query, body);
  }

  /**
   * Upload-Datei verschlüsselt für einen RPA-Ablauf speichern
   *
   * `POST /api/v1/automation/uploads`
   */
  postAutomationUploads(body: {
      name: string;
      base64: string;
      last_modified?: number;
    }): Promise<{
      id: string;
      name: string;
      size: number;
      sha256: string;
      last_modified?: number;
    }> {
    return this.request('POST', `/api/v1/automation/uploads`, undefined, body);
  }

  /**
   * Gespeicherte RPA-Abläufe
   *
   * `GET /api/v1/automation/workflows`
   */
  getAutomationWorkflows(): Promise<{
      items: ({
        name: string;
        group?: string;
        description?: string;
        is_template?: boolean;
        steps: ({
          node_id?: string;
          next_step?: string | null;
          else_step?: string | null;
          route_when?: {
            variable: string;
            operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
            type?: "text" | "number";
          };
          route_value?: string;
          input_format?: "text" | "html";
          editable_selection?: {
            anchor: {
              path: number[];
              offset: number;
              text: number;
            };
            focus: {
              path: number[];
              offset: number;
              text: number;
            };
          };
          editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
          editor_selections?: {
            anchor: number;
            head: number;
          }[];
          editor_primary?: number;
          selection_only?: boolean;
          input_mode?: "append" | "replace";
          text_selection?: {
            start: number;
            end: number;
            direction: "forward" | "backward" | "none";
          };
          navigation_mode?: "always" | "if_needed";
          scroll_mode?: "relative" | "absolute";
          tab_reuse?: boolean;
          breakpoint?: boolean;
          position?: {
            x: number;
            y: number;
          };
          action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
          data?: {
            operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
            source_variable?: string;
          };
          global?: {
            operation: "read" | "write" | "delete";
            name: string;
            source_variable?: string;
            expected_revision?: number;
          };
          page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
          file?: {
            operation: "read" | "write" | "append";
            format: "txt" | "json" | "csv" | "xlsx";
            name: string;
            source_variable?: string;
            delimiter?: "," | ";" | "\t" | "|";
            sheet?: string;
            overwrite?: boolean;
          };
          service?: {
            kind: "http" | "google_sheets" | "otp" | "imap";
            source_variable?: string;
          };
          network?: {
            operation: "start" | "read" | "stop";
            url_contains?: string;
            phase?: "all" | "request" | "response" | "error";
            include_headers?: boolean;
            include_bodies?: boolean;
            max_events?: number;
          };
          selector?: string;
          element_ref?: string;
          workflow_id?: string;
          else_workflow_id?: string;
          predicate?: {
            variable: string;
            operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
            type?: "text" | "number";
          };
          data_variable?: string;
          item_variable?: string;
          index_variable?: string;
          loop_start?: number;
          max_iterations?: number;
          script_variables?: string[];
          element_index?: number;
          element_random_min?: number;
          element_random_max?: number;
          tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
          tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
          tab_wrap?: boolean;
          scroll_x?: number;
          scroll_y?: number;
          full_page?: boolean;
          screenshot_format?: "png" | "jpeg";
          screenshot_frame_content?: boolean;
          screenshot_output?: "file" | "base64";
          screenshot_quality?: number;
          screenshot_name?: string;
          dialog?: {
            type: "alert" | "confirm" | "prompt" | "beforeunload";
            accept: boolean;
            message?: string;
          };
          drag?: {
            target?: string;
            target_tab?: string;
            target_frames?: string[];
            coordinate_space?: "top";
            offset?: {
              x: number;
              y: number;
            };
            path: {
              x: number;
              y: number;
              t: number;
              tab?: string;
              scroll?: {
                selector?: string;
                frames?: string[];
                x: number;
                y: number;
              }[];
            }[];
          };
          file_chooser?: "select" | "cancel";
          uploads?: {
            id: string;
            name: string;
            size: number;
            sha256: string;
            last_modified?: number;
          }[];
          selection?: {
            value: string;
            index?: number;
          }[];
          pointer_offset?: {
            x: number;
            y: number;
          };
          pointer_x?: number;
          pointer_y?: number;
          wait_ms?: number;
          attribute_name?: string;
          secret_value?: boolean;
          value_missing?: boolean;
          cookie_domain?: string;
          cookie_name?: string;
          cookie_path?: string;
          cookie_mode?: "merge" | "replace";
          cookie_output?: "json" | "netscape" | "header" | "value";
          value?: string;
          save_as?: string;
          repeat?: number;
          retries?: number;
          timeout_ms?: number;
          on_error?: "stop" | "continue";
          condition?: {
            variable: string;
            equals: string;
          };
        })[];
        profile_ids: string[];
        concurrency: number;
        priority?: "low" | "normal" | "high";
        close_after: boolean;
        headless?: boolean;
        browser?: {
          provider: "zenrows";
          persist_cookies?: boolean;
          persist_tabs?: boolean;
          persist_local_storage?: boolean;
          persist_indexed_db?: boolean;
          persist_history?: boolean;
          session_ttl: number;
          proxy_country?: string;
        };
        delay_ms: number;
        input_timing?: {
          key_min_ms: number;
          key_max_ms: number;
          step_jitter_ms: number;
          mouse_min_ms?: number;
          mouse_max_ms?: number;
        };
        schedule: {
          next_at: number;
          interval_minutes: number;
          time_zone?: string;
          remaining_runs?: number;
          end_at?: number;
          revision?: string;
          calendar?: {
            frequency: "daily" | "weekly" | "monthly" | "yearly";
            start_date: string;
            time: string;
            weekdays?: number[];
            month?: number;
            month_day?: -1 | number;
          };
        } | null;
        id: string;
      })[];
    }> {
    return this.request('GET', `/api/v1/automation/workflows`, undefined, undefined);
  }

  /**
   * RPA-Ablauf speichern
   *
   * `POST /api/v1/automation/workflows`
   */
  postAutomationWorkflows(body: {
      name: string;
      group?: string;
      description?: string;
      is_template?: boolean;
      steps: ({
        node_id?: string;
        next_step?: string | null;
        else_step?: string | null;
        route_when?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        route_value?: string;
        input_format?: "text" | "html";
        editable_selection?: {
          anchor: {
            path: number[];
            offset: number;
            text: number;
          };
          focus: {
            path: number[];
            offset: number;
            text: number;
          };
        };
        editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
        editor_selections?: {
          anchor: number;
          head: number;
        }[];
        editor_primary?: number;
        selection_only?: boolean;
        input_mode?: "append" | "replace";
        text_selection?: {
          start: number;
          end: number;
          direction: "forward" | "backward" | "none";
        };
        navigation_mode?: "always" | "if_needed";
        scroll_mode?: "relative" | "absolute";
        tab_reuse?: boolean;
        breakpoint?: boolean;
        position?: {
          x: number;
          y: number;
        };
        action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
        data?: {
          operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
          source_variable?: string;
        };
        global?: {
          operation: "read" | "write" | "delete";
          name: string;
          source_variable?: string;
          expected_revision?: number;
        };
        page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
        file?: {
          operation: "read" | "write" | "append";
          format: "txt" | "json" | "csv" | "xlsx";
          name: string;
          source_variable?: string;
          delimiter?: "," | ";" | "\t" | "|";
          sheet?: string;
          overwrite?: boolean;
        };
        service?: {
          kind: "http" | "google_sheets" | "otp" | "imap";
          source_variable?: string;
        };
        network?: {
          operation: "start" | "read" | "stop";
          url_contains?: string;
          phase?: "all" | "request" | "response" | "error";
          include_headers?: boolean;
          include_bodies?: boolean;
          max_events?: number;
        };
        selector?: string;
        element_ref?: string;
        workflow_id?: string;
        else_workflow_id?: string;
        predicate?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        data_variable?: string;
        item_variable?: string;
        index_variable?: string;
        loop_start?: number;
        max_iterations?: number;
        script_variables?: string[];
        element_index?: number;
        element_random_min?: number;
        element_random_max?: number;
        tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
        tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
        tab_wrap?: boolean;
        scroll_x?: number;
        scroll_y?: number;
        full_page?: boolean;
        screenshot_format?: "png" | "jpeg";
        screenshot_frame_content?: boolean;
        screenshot_output?: "file" | "base64";
        screenshot_quality?: number;
        screenshot_name?: string;
        dialog?: {
          type: "alert" | "confirm" | "prompt" | "beforeunload";
          accept: boolean;
          message?: string;
        };
        drag?: {
          target?: string;
          target_tab?: string;
          target_frames?: string[];
          coordinate_space?: "top";
          offset?: {
            x: number;
            y: number;
          };
          path: {
            x: number;
            y: number;
            t: number;
            tab?: string;
            scroll?: {
              selector?: string;
              frames?: string[];
              x: number;
              y: number;
            }[];
          }[];
        };
        file_chooser?: "select" | "cancel";
        uploads?: {
          id: string;
          name: string;
          size: number;
          sha256: string;
          last_modified?: number;
        }[];
        selection?: {
          value: string;
          index?: number;
        }[];
        pointer_offset?: {
          x: number;
          y: number;
        };
        pointer_x?: number;
        pointer_y?: number;
        wait_ms?: number;
        attribute_name?: string;
        secret_value?: boolean;
        value_missing?: boolean;
        cookie_domain?: string;
        cookie_name?: string;
        cookie_path?: string;
        cookie_mode?: "merge" | "replace";
        cookie_output?: "json" | "netscape" | "header" | "value";
        value?: string;
        save_as?: string;
        repeat?: number;
        retries?: number;
        timeout_ms?: number;
        on_error?: "stop" | "continue";
        condition?: {
          variable: string;
          equals: string;
        };
      })[];
      profile_ids: string[];
      concurrency: number;
      priority?: "low" | "normal" | "high";
      close_after: boolean;
      headless?: boolean;
      browser?: {
        provider: "zenrows";
        persist_cookies?: boolean;
        persist_tabs?: boolean;
        persist_local_storage?: boolean;
        persist_indexed_db?: boolean;
        persist_history?: boolean;
        session_ttl: number;
        proxy_country?: string;
      };
      delay_ms: number;
      input_timing?: {
        key_min_ms: number;
        key_max_ms: number;
        step_jitter_ms: number;
        mouse_min_ms?: number;
        mouse_max_ms?: number;
      };
      schedule: {
        next_at: number;
        interval_minutes: number;
        time_zone?: string;
        remaining_runs?: number;
        end_at?: number;
        revision?: string;
        calendar?: {
          frequency: "daily" | "weekly" | "monthly" | "yearly";
          start_date: string;
          time: string;
          weekdays?: number[];
          month?: number;
          month_day?: -1 | number;
        };
      } | null;
    }, query?: {
      operation_id?: string;
    }): Promise<{
      name: string;
      group?: string;
      description?: string;
      is_template?: boolean;
      steps: ({
        node_id?: string;
        next_step?: string | null;
        else_step?: string | null;
        route_when?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        route_value?: string;
        input_format?: "text" | "html";
        editable_selection?: {
          anchor: {
            path: number[];
            offset: number;
            text: number;
          };
          focus: {
            path: number[];
            offset: number;
            text: number;
          };
        };
        editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
        editor_selections?: {
          anchor: number;
          head: number;
        }[];
        editor_primary?: number;
        selection_only?: boolean;
        input_mode?: "append" | "replace";
        text_selection?: {
          start: number;
          end: number;
          direction: "forward" | "backward" | "none";
        };
        navigation_mode?: "always" | "if_needed";
        scroll_mode?: "relative" | "absolute";
        tab_reuse?: boolean;
        breakpoint?: boolean;
        position?: {
          x: number;
          y: number;
        };
        action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
        data?: {
          operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
          source_variable?: string;
        };
        global?: {
          operation: "read" | "write" | "delete";
          name: string;
          source_variable?: string;
          expected_revision?: number;
        };
        page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
        file?: {
          operation: "read" | "write" | "append";
          format: "txt" | "json" | "csv" | "xlsx";
          name: string;
          source_variable?: string;
          delimiter?: "," | ";" | "\t" | "|";
          sheet?: string;
          overwrite?: boolean;
        };
        service?: {
          kind: "http" | "google_sheets" | "otp" | "imap";
          source_variable?: string;
        };
        network?: {
          operation: "start" | "read" | "stop";
          url_contains?: string;
          phase?: "all" | "request" | "response" | "error";
          include_headers?: boolean;
          include_bodies?: boolean;
          max_events?: number;
        };
        selector?: string;
        element_ref?: string;
        workflow_id?: string;
        else_workflow_id?: string;
        predicate?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        data_variable?: string;
        item_variable?: string;
        index_variable?: string;
        loop_start?: number;
        max_iterations?: number;
        script_variables?: string[];
        element_index?: number;
        element_random_min?: number;
        element_random_max?: number;
        tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
        tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
        tab_wrap?: boolean;
        scroll_x?: number;
        scroll_y?: number;
        full_page?: boolean;
        screenshot_format?: "png" | "jpeg";
        screenshot_frame_content?: boolean;
        screenshot_output?: "file" | "base64";
        screenshot_quality?: number;
        screenshot_name?: string;
        dialog?: {
          type: "alert" | "confirm" | "prompt" | "beforeunload";
          accept: boolean;
          message?: string;
        };
        drag?: {
          target?: string;
          target_tab?: string;
          target_frames?: string[];
          coordinate_space?: "top";
          offset?: {
            x: number;
            y: number;
          };
          path: {
            x: number;
            y: number;
            t: number;
            tab?: string;
            scroll?: {
              selector?: string;
              frames?: string[];
              x: number;
              y: number;
            }[];
          }[];
        };
        file_chooser?: "select" | "cancel";
        uploads?: {
          id: string;
          name: string;
          size: number;
          sha256: string;
          last_modified?: number;
        }[];
        selection?: {
          value: string;
          index?: number;
        }[];
        pointer_offset?: {
          x: number;
          y: number;
        };
        pointer_x?: number;
        pointer_y?: number;
        wait_ms?: number;
        attribute_name?: string;
        secret_value?: boolean;
        value_missing?: boolean;
        cookie_domain?: string;
        cookie_name?: string;
        cookie_path?: string;
        cookie_mode?: "merge" | "replace";
        cookie_output?: "json" | "netscape" | "header" | "value";
        value?: string;
        save_as?: string;
        repeat?: number;
        retries?: number;
        timeout_ms?: number;
        on_error?: "stop" | "continue";
        condition?: {
          variable: string;
          equals: string;
        };
      })[];
      profile_ids: string[];
      concurrency: number;
      priority?: "low" | "normal" | "high";
      close_after: boolean;
      headless?: boolean;
      browser?: {
        provider: "zenrows";
        persist_cookies?: boolean;
        persist_tabs?: boolean;
        persist_local_storage?: boolean;
        persist_indexed_db?: boolean;
        persist_history?: boolean;
        session_ttl: number;
        proxy_country?: string;
      };
      delay_ms: number;
      input_timing?: {
        key_min_ms: number;
        key_max_ms: number;
        step_jitter_ms: number;
        mouse_min_ms?: number;
        mouse_max_ms?: number;
      };
      schedule: {
        next_at: number;
        interval_minutes: number;
        time_zone?: string;
        remaining_runs?: number;
        end_at?: number;
        revision?: string;
        calendar?: {
          frequency: "daily" | "weekly" | "monthly" | "yearly";
          start_date: string;
          time: string;
          weekdays?: number[];
          month?: number;
          month_day?: -1 | number;
        };
      } | null;
      id: string;
    }> {
    return this.request('POST', `/api/v1/automation/workflows`, query, body);
  }

  /**
   * Ablauf und JavaScript-Syntax ohne Speicherung oder Ausführung prüfen
   *
   * `POST /api/v1/automation/workflows/validate`
   */
  postAutomationWorkflowsValidate(body: {
      workflow: {
        name: string;
        group?: string;
        description?: string;
        is_template?: boolean;
        steps: ({
          node_id?: string;
          next_step?: string | null;
          else_step?: string | null;
          route_when?: {
            variable: string;
            operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
            type?: "text" | "number";
          };
          route_value?: string;
          input_format?: "text" | "html";
          editable_selection?: {
            anchor: {
              path: number[];
              offset: number;
              text: number;
            };
            focus: {
              path: number[];
              offset: number;
              text: number;
            };
          };
          editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
          editor_selections?: {
            anchor: number;
            head: number;
          }[];
          editor_primary?: number;
          selection_only?: boolean;
          input_mode?: "append" | "replace";
          text_selection?: {
            start: number;
            end: number;
            direction: "forward" | "backward" | "none";
          };
          navigation_mode?: "always" | "if_needed";
          scroll_mode?: "relative" | "absolute";
          tab_reuse?: boolean;
          breakpoint?: boolean;
          position?: {
            x: number;
            y: number;
          };
          action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
          data?: {
            operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
            source_variable?: string;
          };
          global?: {
            operation: "read" | "write" | "delete";
            name: string;
            source_variable?: string;
            expected_revision?: number;
          };
          page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
          file?: {
            operation: "read" | "write" | "append";
            format: "txt" | "json" | "csv" | "xlsx";
            name: string;
            source_variable?: string;
            delimiter?: "," | ";" | "\t" | "|";
            sheet?: string;
            overwrite?: boolean;
          };
          service?: {
            kind: "http" | "google_sheets" | "otp" | "imap";
            source_variable?: string;
          };
          network?: {
            operation: "start" | "read" | "stop";
            url_contains?: string;
            phase?: "all" | "request" | "response" | "error";
            include_headers?: boolean;
            include_bodies?: boolean;
            max_events?: number;
          };
          selector?: string;
          element_ref?: string;
          workflow_id?: string;
          else_workflow_id?: string;
          predicate?: {
            variable: string;
            operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
            type?: "text" | "number";
          };
          data_variable?: string;
          item_variable?: string;
          index_variable?: string;
          loop_start?: number;
          max_iterations?: number;
          script_variables?: string[];
          element_index?: number;
          element_random_min?: number;
          element_random_max?: number;
          tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
          tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
          tab_wrap?: boolean;
          scroll_x?: number;
          scroll_y?: number;
          full_page?: boolean;
          screenshot_format?: "png" | "jpeg";
          screenshot_frame_content?: boolean;
          screenshot_output?: "file" | "base64";
          screenshot_quality?: number;
          screenshot_name?: string;
          dialog?: {
            type: "alert" | "confirm" | "prompt" | "beforeunload";
            accept: boolean;
            message?: string;
          };
          drag?: {
            target?: string;
            target_tab?: string;
            target_frames?: string[];
            coordinate_space?: "top";
            offset?: {
              x: number;
              y: number;
            };
            path: {
              x: number;
              y: number;
              t: number;
              tab?: string;
              scroll?: {
                selector?: string;
                frames?: string[];
                x: number;
                y: number;
              }[];
            }[];
          };
          file_chooser?: "select" | "cancel";
          uploads?: {
            id: string;
            name: string;
            size: number;
            sha256: string;
            last_modified?: number;
          }[];
          selection?: {
            value: string;
            index?: number;
          }[];
          pointer_offset?: {
            x: number;
            y: number;
          };
          pointer_x?: number;
          pointer_y?: number;
          wait_ms?: number;
          attribute_name?: string;
          secret_value?: boolean;
          value_missing?: boolean;
          cookie_domain?: string;
          cookie_name?: string;
          cookie_path?: string;
          cookie_mode?: "merge" | "replace";
          cookie_output?: "json" | "netscape" | "header" | "value";
          value?: string;
          save_as?: string;
          repeat?: number;
          retries?: number;
          timeout_ms?: number;
          on_error?: "stop" | "continue";
          condition?: {
            variable: string;
            equals: string;
          };
        })[];
        profile_ids: string[];
        concurrency: number;
        priority?: "low" | "normal" | "high";
        close_after: boolean;
        headless?: boolean;
        browser?: {
          provider: "zenrows";
          persist_cookies?: boolean;
          persist_tabs?: boolean;
          persist_local_storage?: boolean;
          persist_indexed_db?: boolean;
          persist_history?: boolean;
          session_ttl: number;
          proxy_country?: string;
        };
        delay_ms: number;
        input_timing?: {
          key_min_ms: number;
          key_max_ms: number;
          step_jitter_ms: number;
          mouse_min_ms?: number;
          mouse_max_ms?: number;
        };
        schedule: {
          next_at: number;
          interval_minutes: number;
          time_zone?: string;
          remaining_runs?: number;
          end_at?: number;
          revision?: string;
          calendar?: {
            frequency: "daily" | "weekly" | "monthly" | "yearly";
            start_date: string;
            time: string;
            weekdays?: number[];
            month?: number;
            month_day?: -1 | number;
          };
        } | null;
      };
      id?: string;
    }): Promise<{
      valid: true;
      steps: number;
      workflows: number;
      warnings: {
        code: string;
        message: string;
      }[];
    }> {
    return this.request('POST', `/api/v1/automation/workflows/validate`, undefined, body);
  }

  /**
   * Ablauf mit aktuellem Versionsstand lesen
   *
   * `GET /api/v1/automation/workflows/{id}`
   */
  getAutomationWorkflowsId(id: string): Promise<{
      workflow: {
        name: string;
        group?: string;
        description?: string;
        is_template?: boolean;
        steps: ({
          node_id?: string;
          next_step?: string | null;
          else_step?: string | null;
          route_when?: {
            variable: string;
            operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
            type?: "text" | "number";
          };
          route_value?: string;
          input_format?: "text" | "html";
          editable_selection?: {
            anchor: {
              path: number[];
              offset: number;
              text: number;
            };
            focus: {
              path: number[];
              offset: number;
              text: number;
            };
          };
          editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
          editor_selections?: {
            anchor: number;
            head: number;
          }[];
          editor_primary?: number;
          selection_only?: boolean;
          input_mode?: "append" | "replace";
          text_selection?: {
            start: number;
            end: number;
            direction: "forward" | "backward" | "none";
          };
          navigation_mode?: "always" | "if_needed";
          scroll_mode?: "relative" | "absolute";
          tab_reuse?: boolean;
          breakpoint?: boolean;
          position?: {
            x: number;
            y: number;
          };
          action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
          data?: {
            operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
            source_variable?: string;
          };
          global?: {
            operation: "read" | "write" | "delete";
            name: string;
            source_variable?: string;
            expected_revision?: number;
          };
          page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
          file?: {
            operation: "read" | "write" | "append";
            format: "txt" | "json" | "csv" | "xlsx";
            name: string;
            source_variable?: string;
            delimiter?: "," | ";" | "\t" | "|";
            sheet?: string;
            overwrite?: boolean;
          };
          service?: {
            kind: "http" | "google_sheets" | "otp" | "imap";
            source_variable?: string;
          };
          network?: {
            operation: "start" | "read" | "stop";
            url_contains?: string;
            phase?: "all" | "request" | "response" | "error";
            include_headers?: boolean;
            include_bodies?: boolean;
            max_events?: number;
          };
          selector?: string;
          element_ref?: string;
          workflow_id?: string;
          else_workflow_id?: string;
          predicate?: {
            variable: string;
            operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
            type?: "text" | "number";
          };
          data_variable?: string;
          item_variable?: string;
          index_variable?: string;
          loop_start?: number;
          max_iterations?: number;
          script_variables?: string[];
          element_index?: number;
          element_random_min?: number;
          element_random_max?: number;
          tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
          tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
          tab_wrap?: boolean;
          scroll_x?: number;
          scroll_y?: number;
          full_page?: boolean;
          screenshot_format?: "png" | "jpeg";
          screenshot_frame_content?: boolean;
          screenshot_output?: "file" | "base64";
          screenshot_quality?: number;
          screenshot_name?: string;
          dialog?: {
            type: "alert" | "confirm" | "prompt" | "beforeunload";
            accept: boolean;
            message?: string;
          };
          drag?: {
            target?: string;
            target_tab?: string;
            target_frames?: string[];
            coordinate_space?: "top";
            offset?: {
              x: number;
              y: number;
            };
            path: {
              x: number;
              y: number;
              t: number;
              tab?: string;
              scroll?: {
                selector?: string;
                frames?: string[];
                x: number;
                y: number;
              }[];
            }[];
          };
          file_chooser?: "select" | "cancel";
          uploads?: {
            id: string;
            name: string;
            size: number;
            sha256: string;
            last_modified?: number;
          }[];
          selection?: {
            value: string;
            index?: number;
          }[];
          pointer_offset?: {
            x: number;
            y: number;
          };
          pointer_x?: number;
          pointer_y?: number;
          wait_ms?: number;
          attribute_name?: string;
          secret_value?: boolean;
          value_missing?: boolean;
          cookie_domain?: string;
          cookie_name?: string;
          cookie_path?: string;
          cookie_mode?: "merge" | "replace";
          cookie_output?: "json" | "netscape" | "header" | "value";
          value?: string;
          save_as?: string;
          repeat?: number;
          retries?: number;
          timeout_ms?: number;
          on_error?: "stop" | "continue";
          condition?: {
            variable: string;
            equals: string;
          };
        })[];
        profile_ids: string[];
        concurrency: number;
        priority?: "low" | "normal" | "high";
        close_after: boolean;
        headless?: boolean;
        browser?: {
          provider: "zenrows";
          persist_cookies?: boolean;
          persist_tabs?: boolean;
          persist_local_storage?: boolean;
          persist_indexed_db?: boolean;
          persist_history?: boolean;
          session_ttl: number;
          proxy_country?: string;
        };
        delay_ms: number;
        input_timing?: {
          key_min_ms: number;
          key_max_ms: number;
          step_jitter_ms: number;
          mouse_min_ms?: number;
          mouse_max_ms?: number;
        };
        schedule: {
          next_at: number;
          interval_minutes: number;
          time_zone?: string;
          remaining_runs?: number;
          end_at?: number;
          revision?: string;
          calendar?: {
            frequency: "daily" | "weekly" | "monthly" | "yearly";
            start_date: string;
            time: string;
            weekdays?: number[];
            month?: number;
            month_day?: -1 | number;
          };
        } | null;
        id: string;
      };
      revision: string;
    }> {
    return this.request('GET', `/api/v1/automation/workflows/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * RPA-Ablauf ändern
   *
   * `PUT /api/v1/automation/workflows/{id}`
   */
  putAutomationWorkflowsId(id: string, body: {
      name: string;
      group?: string;
      description?: string;
      is_template?: boolean;
      steps: ({
        node_id?: string;
        next_step?: string | null;
        else_step?: string | null;
        route_when?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        route_value?: string;
        input_format?: "text" | "html";
        editable_selection?: {
          anchor: {
            path: number[];
            offset: number;
            text: number;
          };
          focus: {
            path: number[];
            offset: number;
            text: number;
          };
        };
        editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
        editor_selections?: {
          anchor: number;
          head: number;
        }[];
        editor_primary?: number;
        selection_only?: boolean;
        input_mode?: "append" | "replace";
        text_selection?: {
          start: number;
          end: number;
          direction: "forward" | "backward" | "none";
        };
        navigation_mode?: "always" | "if_needed";
        scroll_mode?: "relative" | "absolute";
        tab_reuse?: boolean;
        breakpoint?: boolean;
        position?: {
          x: number;
          y: number;
        };
        action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
        data?: {
          operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
          source_variable?: string;
        };
        global?: {
          operation: "read" | "write" | "delete";
          name: string;
          source_variable?: string;
          expected_revision?: number;
        };
        page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
        file?: {
          operation: "read" | "write" | "append";
          format: "txt" | "json" | "csv" | "xlsx";
          name: string;
          source_variable?: string;
          delimiter?: "," | ";" | "\t" | "|";
          sheet?: string;
          overwrite?: boolean;
        };
        service?: {
          kind: "http" | "google_sheets" | "otp" | "imap";
          source_variable?: string;
        };
        network?: {
          operation: "start" | "read" | "stop";
          url_contains?: string;
          phase?: "all" | "request" | "response" | "error";
          include_headers?: boolean;
          include_bodies?: boolean;
          max_events?: number;
        };
        selector?: string;
        element_ref?: string;
        workflow_id?: string;
        else_workflow_id?: string;
        predicate?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        data_variable?: string;
        item_variable?: string;
        index_variable?: string;
        loop_start?: number;
        max_iterations?: number;
        script_variables?: string[];
        element_index?: number;
        element_random_min?: number;
        element_random_max?: number;
        tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
        tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
        tab_wrap?: boolean;
        scroll_x?: number;
        scroll_y?: number;
        full_page?: boolean;
        screenshot_format?: "png" | "jpeg";
        screenshot_frame_content?: boolean;
        screenshot_output?: "file" | "base64";
        screenshot_quality?: number;
        screenshot_name?: string;
        dialog?: {
          type: "alert" | "confirm" | "prompt" | "beforeunload";
          accept: boolean;
          message?: string;
        };
        drag?: {
          target?: string;
          target_tab?: string;
          target_frames?: string[];
          coordinate_space?: "top";
          offset?: {
            x: number;
            y: number;
          };
          path: {
            x: number;
            y: number;
            t: number;
            tab?: string;
            scroll?: {
              selector?: string;
              frames?: string[];
              x: number;
              y: number;
            }[];
          }[];
        };
        file_chooser?: "select" | "cancel";
        uploads?: {
          id: string;
          name: string;
          size: number;
          sha256: string;
          last_modified?: number;
        }[];
        selection?: {
          value: string;
          index?: number;
        }[];
        pointer_offset?: {
          x: number;
          y: number;
        };
        pointer_x?: number;
        pointer_y?: number;
        wait_ms?: number;
        attribute_name?: string;
        secret_value?: boolean;
        value_missing?: boolean;
        cookie_domain?: string;
        cookie_name?: string;
        cookie_path?: string;
        cookie_mode?: "merge" | "replace";
        cookie_output?: "json" | "netscape" | "header" | "value";
        value?: string;
        save_as?: string;
        repeat?: number;
        retries?: number;
        timeout_ms?: number;
        on_error?: "stop" | "continue";
        condition?: {
          variable: string;
          equals: string;
        };
      })[];
      profile_ids: string[];
      concurrency: number;
      priority?: "low" | "normal" | "high";
      close_after: boolean;
      headless?: boolean;
      browser?: {
        provider: "zenrows";
        persist_cookies?: boolean;
        persist_tabs?: boolean;
        persist_local_storage?: boolean;
        persist_indexed_db?: boolean;
        persist_history?: boolean;
        session_ttl: number;
        proxy_country?: string;
      };
      delay_ms: number;
      input_timing?: {
        key_min_ms: number;
        key_max_ms: number;
        step_jitter_ms: number;
        mouse_min_ms?: number;
        mouse_max_ms?: number;
      };
      schedule: {
        next_at: number;
        interval_minutes: number;
        time_zone?: string;
        remaining_runs?: number;
        end_at?: number;
        revision?: string;
        calendar?: {
          frequency: "daily" | "weekly" | "monthly" | "yearly";
          start_date: string;
          time: string;
          weekdays?: number[];
          month?: number;
          month_day?: -1 | number;
        };
      } | null;
    }, query?: {
      operation_id?: string;
    }): Promise<{
      name: string;
      group?: string;
      description?: string;
      is_template?: boolean;
      steps: ({
        node_id?: string;
        next_step?: string | null;
        else_step?: string | null;
        route_when?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        route_value?: string;
        input_format?: "text" | "html";
        editable_selection?: {
          anchor: {
            path: number[];
            offset: number;
            text: number;
          };
          focus: {
            path: number[];
            offset: number;
            text: number;
          };
        };
        editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
        editor_selections?: {
          anchor: number;
          head: number;
        }[];
        editor_primary?: number;
        selection_only?: boolean;
        input_mode?: "append" | "replace";
        text_selection?: {
          start: number;
          end: number;
          direction: "forward" | "backward" | "none";
        };
        navigation_mode?: "always" | "if_needed";
        scroll_mode?: "relative" | "absolute";
        tab_reuse?: boolean;
        breakpoint?: boolean;
        position?: {
          x: number;
          y: number;
        };
        action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
        data?: {
          operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
          source_variable?: string;
        };
        global?: {
          operation: "read" | "write" | "delete";
          name: string;
          source_variable?: string;
          expected_revision?: number;
        };
        page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
        file?: {
          operation: "read" | "write" | "append";
          format: "txt" | "json" | "csv" | "xlsx";
          name: string;
          source_variable?: string;
          delimiter?: "," | ";" | "\t" | "|";
          sheet?: string;
          overwrite?: boolean;
        };
        service?: {
          kind: "http" | "google_sheets" | "otp" | "imap";
          source_variable?: string;
        };
        network?: {
          operation: "start" | "read" | "stop";
          url_contains?: string;
          phase?: "all" | "request" | "response" | "error";
          include_headers?: boolean;
          include_bodies?: boolean;
          max_events?: number;
        };
        selector?: string;
        element_ref?: string;
        workflow_id?: string;
        else_workflow_id?: string;
        predicate?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        data_variable?: string;
        item_variable?: string;
        index_variable?: string;
        loop_start?: number;
        max_iterations?: number;
        script_variables?: string[];
        element_index?: number;
        element_random_min?: number;
        element_random_max?: number;
        tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
        tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
        tab_wrap?: boolean;
        scroll_x?: number;
        scroll_y?: number;
        full_page?: boolean;
        screenshot_format?: "png" | "jpeg";
        screenshot_frame_content?: boolean;
        screenshot_output?: "file" | "base64";
        screenshot_quality?: number;
        screenshot_name?: string;
        dialog?: {
          type: "alert" | "confirm" | "prompt" | "beforeunload";
          accept: boolean;
          message?: string;
        };
        drag?: {
          target?: string;
          target_tab?: string;
          target_frames?: string[];
          coordinate_space?: "top";
          offset?: {
            x: number;
            y: number;
          };
          path: {
            x: number;
            y: number;
            t: number;
            tab?: string;
            scroll?: {
              selector?: string;
              frames?: string[];
              x: number;
              y: number;
            }[];
          }[];
        };
        file_chooser?: "select" | "cancel";
        uploads?: {
          id: string;
          name: string;
          size: number;
          sha256: string;
          last_modified?: number;
        }[];
        selection?: {
          value: string;
          index?: number;
        }[];
        pointer_offset?: {
          x: number;
          y: number;
        };
        pointer_x?: number;
        pointer_y?: number;
        wait_ms?: number;
        attribute_name?: string;
        secret_value?: boolean;
        value_missing?: boolean;
        cookie_domain?: string;
        cookie_name?: string;
        cookie_path?: string;
        cookie_mode?: "merge" | "replace";
        cookie_output?: "json" | "netscape" | "header" | "value";
        value?: string;
        save_as?: string;
        repeat?: number;
        retries?: number;
        timeout_ms?: number;
        on_error?: "stop" | "continue";
        condition?: {
          variable: string;
          equals: string;
        };
      })[];
      profile_ids: string[];
      concurrency: number;
      priority?: "low" | "normal" | "high";
      close_after: boolean;
      headless?: boolean;
      browser?: {
        provider: "zenrows";
        persist_cookies?: boolean;
        persist_tabs?: boolean;
        persist_local_storage?: boolean;
        persist_indexed_db?: boolean;
        persist_history?: boolean;
        session_ttl: number;
        proxy_country?: string;
      };
      delay_ms: number;
      input_timing?: {
        key_min_ms: number;
        key_max_ms: number;
        step_jitter_ms: number;
        mouse_min_ms?: number;
        mouse_max_ms?: number;
      };
      schedule: {
        next_at: number;
        interval_minutes: number;
        time_zone?: string;
        remaining_runs?: number;
        end_at?: number;
        revision?: string;
        calendar?: {
          frequency: "daily" | "weekly" | "monthly" | "yearly";
          start_date: string;
          time: string;
          weekdays?: number[];
          month?: number;
          month_day?: -1 | number;
        };
      } | null;
      id: string;
    }> {
    return this.request('PUT', `/api/v1/automation/workflows/${encodeURIComponent(String(id))}`, query, body);
  }

  /**
   * RPA-Ablauf löschen
   *
   * `DELETE /api/v1/automation/workflows/{id}`
   */
  deleteAutomationWorkflowsId(id: string): Promise<{
      ok: true;
    }> {
    return this.request('DELETE', `/api/v1/automation/workflows/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Ablauf als Playwright-Code ausgeben
   *
   * `GET /api/v1/automation/workflows/{id}/code`
   */
  getAutomationWorkflowsIdCode(id: string, query?: {
      language?: "javascript" | "python";
    }): Promise<{
      language: string;
      file_name: string;
      code: string;
      inputs: string[];
      files: string[];
      unsupported: {
        workflow: string;
        step: number;
        action: string;
        reason: string;
      }[];
    }> {
    return this.request('GET', `/api/v1/automation/workflows/${encodeURIComponent(String(id))}/code`, query, undefined);
  }

  /**
   * Ablauf oder eigene Vorlage kopieren
   *
   * `POST /api/v1/automation/workflows/{id}/copy`
   */
  postAutomationWorkflowsIdCopy(id: string, body: {
      name?: string;
      as_template?: boolean;
    }): Promise<{
      name: string;
      group?: string;
      description?: string;
      is_template?: boolean;
      steps: ({
        node_id?: string;
        next_step?: string | null;
        else_step?: string | null;
        route_when?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        route_value?: string;
        input_format?: "text" | "html";
        editable_selection?: {
          anchor: {
            path: number[];
            offset: number;
            text: number;
          };
          focus: {
            path: number[];
            offset: number;
            text: number;
          };
        };
        editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
        editor_selections?: {
          anchor: number;
          head: number;
        }[];
        editor_primary?: number;
        selection_only?: boolean;
        input_mode?: "append" | "replace";
        text_selection?: {
          start: number;
          end: number;
          direction: "forward" | "backward" | "none";
        };
        navigation_mode?: "always" | "if_needed";
        scroll_mode?: "relative" | "absolute";
        tab_reuse?: boolean;
        breakpoint?: boolean;
        position?: {
          x: number;
          y: number;
        };
        action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
        data?: {
          operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
          source_variable?: string;
        };
        global?: {
          operation: "read" | "write" | "delete";
          name: string;
          source_variable?: string;
          expected_revision?: number;
        };
        page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
        file?: {
          operation: "read" | "write" | "append";
          format: "txt" | "json" | "csv" | "xlsx";
          name: string;
          source_variable?: string;
          delimiter?: "," | ";" | "\t" | "|";
          sheet?: string;
          overwrite?: boolean;
        };
        service?: {
          kind: "http" | "google_sheets" | "otp" | "imap";
          source_variable?: string;
        };
        network?: {
          operation: "start" | "read" | "stop";
          url_contains?: string;
          phase?: "all" | "request" | "response" | "error";
          include_headers?: boolean;
          include_bodies?: boolean;
          max_events?: number;
        };
        selector?: string;
        element_ref?: string;
        workflow_id?: string;
        else_workflow_id?: string;
        predicate?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        data_variable?: string;
        item_variable?: string;
        index_variable?: string;
        loop_start?: number;
        max_iterations?: number;
        script_variables?: string[];
        element_index?: number;
        element_random_min?: number;
        element_random_max?: number;
        tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
        tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
        tab_wrap?: boolean;
        scroll_x?: number;
        scroll_y?: number;
        full_page?: boolean;
        screenshot_format?: "png" | "jpeg";
        screenshot_frame_content?: boolean;
        screenshot_output?: "file" | "base64";
        screenshot_quality?: number;
        screenshot_name?: string;
        dialog?: {
          type: "alert" | "confirm" | "prompt" | "beforeunload";
          accept: boolean;
          message?: string;
        };
        drag?: {
          target?: string;
          target_tab?: string;
          target_frames?: string[];
          coordinate_space?: "top";
          offset?: {
            x: number;
            y: number;
          };
          path: {
            x: number;
            y: number;
            t: number;
            tab?: string;
            scroll?: {
              selector?: string;
              frames?: string[];
              x: number;
              y: number;
            }[];
          }[];
        };
        file_chooser?: "select" | "cancel";
        uploads?: {
          id: string;
          name: string;
          size: number;
          sha256: string;
          last_modified?: number;
        }[];
        selection?: {
          value: string;
          index?: number;
        }[];
        pointer_offset?: {
          x: number;
          y: number;
        };
        pointer_x?: number;
        pointer_y?: number;
        wait_ms?: number;
        attribute_name?: string;
        secret_value?: boolean;
        value_missing?: boolean;
        cookie_domain?: string;
        cookie_name?: string;
        cookie_path?: string;
        cookie_mode?: "merge" | "replace";
        cookie_output?: "json" | "netscape" | "header" | "value";
        value?: string;
        save_as?: string;
        repeat?: number;
        retries?: number;
        timeout_ms?: number;
        on_error?: "stop" | "continue";
        condition?: {
          variable: string;
          equals: string;
        };
      })[];
      profile_ids: string[];
      concurrency: number;
      priority?: "low" | "normal" | "high";
      close_after: boolean;
      headless?: boolean;
      browser?: {
        provider: "zenrows";
        persist_cookies?: boolean;
        persist_tabs?: boolean;
        persist_local_storage?: boolean;
        persist_indexed_db?: boolean;
        persist_history?: boolean;
        session_ttl: number;
        proxy_country?: string;
      };
      delay_ms: number;
      input_timing?: {
        key_min_ms: number;
        key_max_ms: number;
        step_jitter_ms: number;
        mouse_min_ms?: number;
        mouse_max_ms?: number;
      };
      schedule: {
        next_at: number;
        interval_minutes: number;
        time_zone?: string;
        remaining_runs?: number;
        end_at?: number;
        revision?: string;
        calendar?: {
          frequency: "daily" | "weekly" | "monthly" | "yearly";
          start_date: string;
          time: string;
          weekdays?: number[];
          month?: number;
          month_day?: -1 | number;
        };
      } | null;
      id: string;
    }> {
    return this.request('POST', `/api/v1/automation/workflows/${encodeURIComponent(String(id))}/copy`, undefined, body);
  }

  /**
   * RPA-Aufgabe einmalig auf mehreren Profilen starten; gespeicherte Zuordnung bleibt erhalten
   *
   * `POST /api/v1/automation/workflows/{id}/profiles/run`
   */
  postAutomationWorkflowsIdProfilesRun(id: string, body: {
      profile_ids: string[];
      concurrency?: number;
    }, query?: {
      operation_id?: string;
    }): Promise<{
      control?: {
        state: "pausing" | "paused";
        requested_at: number;
      };
      recovery?: {
        available: boolean;
        requires_browser: boolean;
        browser_snapshot?: boolean;
        reason?: string;
      };
      checkpoint?: {
        updated_at: number;
        safe: boolean;
        results: {
          profile_id: string;
          step: number;
          step_path?: number[];
        }[];
      };
      debug?: {
        paused: boolean;
        location?: {
          profile_id: string;
          workflow_id: string;
          path: number[];
        };
      };
      id: string;
      workflow_id: string;
      name: string;
      state: "running" | "completed" | "failed" | "cancelled" | "interrupted";
      started_at: number;
      ended_at: number | null;
      results: ({
        profile_id: string;
        state: "queued" | "running" | "completed" | "failed" | "cancelled";
        step: number;
        error_phase?: "saving_session";
        phase?: "connecting" | "waiting_for_cloud" | "waiting_for_worker" | "saving_session";
        step_path?: number[];
        diagnostics?: ({
          screenshot?: string;
          selector?: string;
          screenshot_omitted?: boolean;
          workflow_id: string;
          path: number[];
          action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
          repeat: number;
          attempt: number;
          started_at: number;
          duration_ms: number;
          state: "completed" | "failed" | "cancelled" | "control";
          error_code?: string;
        })[];
        diagnostics_dropped?: number;
        error: string | null;
        error_code?: string;
        cleanup_errors?: {
          phase: string;
          code?: string;
          message: string;
        }[];
        variables: Record<string, string>;
      })[];
    }> {
    return this.request('POST', `/api/v1/automation/workflows/${encodeURIComponent(String(id))}/profiles/run`, query, body);
  }

  /**
   * RPA-Aufgabe einmalig auf einem Profil starten; gespeicherte Zuordnung bleibt erhalten
   *
   * `POST /api/v1/automation/workflows/{id}/profiles/{profileId}/run`
   */
  postAutomationWorkflowsIdProfilesProfileidRun(id: string, profileId: string, query?: {
      operation_id?: string;
    }): Promise<{
      control?: {
        state: "pausing" | "paused";
        requested_at: number;
      };
      recovery?: {
        available: boolean;
        requires_browser: boolean;
        browser_snapshot?: boolean;
        reason?: string;
      };
      checkpoint?: {
        updated_at: number;
        safe: boolean;
        results: {
          profile_id: string;
          step: number;
          step_path?: number[];
        }[];
      };
      debug?: {
        paused: boolean;
        location?: {
          profile_id: string;
          workflow_id: string;
          path: number[];
        };
      };
      id: string;
      workflow_id: string;
      name: string;
      state: "running" | "completed" | "failed" | "cancelled" | "interrupted";
      started_at: number;
      ended_at: number | null;
      results: ({
        profile_id: string;
        state: "queued" | "running" | "completed" | "failed" | "cancelled";
        step: number;
        error_phase?: "saving_session";
        phase?: "connecting" | "waiting_for_cloud" | "waiting_for_worker" | "saving_session";
        step_path?: number[];
        diagnostics?: ({
          screenshot?: string;
          selector?: string;
          screenshot_omitted?: boolean;
          workflow_id: string;
          path: number[];
          action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
          repeat: number;
          attempt: number;
          started_at: number;
          duration_ms: number;
          state: "completed" | "failed" | "cancelled" | "control";
          error_code?: string;
        })[];
        diagnostics_dropped?: number;
        error: string | null;
        error_code?: string;
        cleanup_errors?: {
          phase: string;
          code?: string;
          message: string;
        }[];
        variables: Record<string, string>;
      })[];
    }> {
    return this.request('POST', `/api/v1/automation/workflows/${encodeURIComponent(String(id))}/profiles/${encodeURIComponent(String(profileId))}/run`, query, undefined);
  }

  /**
   * RPA-Aufgabe starten; dieselbe operation_id startet nur einmal
   *
   * `POST /api/v1/automation/workflows/{id}/run`
   */
  postAutomationWorkflowsIdRun(id: string, query?: {
      operation_id?: string;
    }): Promise<{
      control?: {
        state: "pausing" | "paused";
        requested_at: number;
      };
      recovery?: {
        available: boolean;
        requires_browser: boolean;
        browser_snapshot?: boolean;
        reason?: string;
      };
      checkpoint?: {
        updated_at: number;
        safe: boolean;
        results: {
          profile_id: string;
          step: number;
          step_path?: number[];
        }[];
      };
      debug?: {
        paused: boolean;
        location?: {
          profile_id: string;
          workflow_id: string;
          path: number[];
        };
      };
      id: string;
      workflow_id: string;
      name: string;
      state: "running" | "completed" | "failed" | "cancelled" | "interrupted";
      started_at: number;
      ended_at: number | null;
      results: ({
        profile_id: string;
        state: "queued" | "running" | "completed" | "failed" | "cancelled";
        step: number;
        error_phase?: "saving_session";
        phase?: "connecting" | "waiting_for_cloud" | "waiting_for_worker" | "saving_session";
        step_path?: number[];
        diagnostics?: ({
          screenshot?: string;
          selector?: string;
          screenshot_omitted?: boolean;
          workflow_id: string;
          path: number[];
          action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
          repeat: number;
          attempt: number;
          started_at: number;
          duration_ms: number;
          state: "completed" | "failed" | "cancelled" | "control";
          error_code?: string;
        })[];
        diagnostics_dropped?: number;
        error: string | null;
        error_code?: string;
        cleanup_errors?: {
          phase: string;
          code?: string;
          message: string;
        }[];
        variables: Record<string, string>;
      })[];
    }> {
    return this.request('POST', `/api/v1/automation/workflows/${encodeURIComponent(String(id))}/run`, query, undefined);
  }

  /**
   * Schritte atomar mit Versionsprüfung einfügen, ersetzen oder entfernen
   *
   * `PATCH /api/v1/automation/workflows/{id}/steps`
   */
  patchAutomationWorkflowsIdSteps(id: string, body: {
      expected_revision: string;
      edits: ({
        index: number;
        delete_count: number;
        steps: ({
          node_id?: string;
          next_step?: string | null;
          else_step?: string | null;
          route_when?: {
            variable: string;
            operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
            type?: "text" | "number";
          };
          route_value?: string;
          input_format?: "text" | "html";
          editable_selection?: {
            anchor: {
              path: number[];
              offset: number;
              text: number;
            };
            focus: {
              path: number[];
              offset: number;
              text: number;
            };
          };
          editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
          editor_selections?: {
            anchor: number;
            head: number;
          }[];
          editor_primary?: number;
          selection_only?: boolean;
          input_mode?: "append" | "replace";
          text_selection?: {
            start: number;
            end: number;
            direction: "forward" | "backward" | "none";
          };
          navigation_mode?: "always" | "if_needed";
          scroll_mode?: "relative" | "absolute";
          tab_reuse?: boolean;
          breakpoint?: boolean;
          position?: {
            x: number;
            y: number;
          };
          action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
          data?: {
            operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
            source_variable?: string;
          };
          global?: {
            operation: "read" | "write" | "delete";
            name: string;
            source_variable?: string;
            expected_revision?: number;
          };
          page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
          file?: {
            operation: "read" | "write" | "append";
            format: "txt" | "json" | "csv" | "xlsx";
            name: string;
            source_variable?: string;
            delimiter?: "," | ";" | "\t" | "|";
            sheet?: string;
            overwrite?: boolean;
          };
          service?: {
            kind: "http" | "google_sheets" | "otp" | "imap";
            source_variable?: string;
          };
          network?: {
            operation: "start" | "read" | "stop";
            url_contains?: string;
            phase?: "all" | "request" | "response" | "error";
            include_headers?: boolean;
            include_bodies?: boolean;
            max_events?: number;
          };
          selector?: string;
          element_ref?: string;
          workflow_id?: string;
          else_workflow_id?: string;
          predicate?: {
            variable: string;
            operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
            type?: "text" | "number";
          };
          data_variable?: string;
          item_variable?: string;
          index_variable?: string;
          loop_start?: number;
          max_iterations?: number;
          script_variables?: string[];
          element_index?: number;
          element_random_min?: number;
          element_random_max?: number;
          tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
          tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
          tab_wrap?: boolean;
          scroll_x?: number;
          scroll_y?: number;
          full_page?: boolean;
          screenshot_format?: "png" | "jpeg";
          screenshot_frame_content?: boolean;
          screenshot_output?: "file" | "base64";
          screenshot_quality?: number;
          screenshot_name?: string;
          dialog?: {
            type: "alert" | "confirm" | "prompt" | "beforeunload";
            accept: boolean;
            message?: string;
          };
          drag?: {
            target?: string;
            target_tab?: string;
            target_frames?: string[];
            coordinate_space?: "top";
            offset?: {
              x: number;
              y: number;
            };
            path: {
              x: number;
              y: number;
              t: number;
              tab?: string;
              scroll?: {
                selector?: string;
                frames?: string[];
                x: number;
                y: number;
              }[];
            }[];
          };
          file_chooser?: "select" | "cancel";
          uploads?: {
            id: string;
            name: string;
            size: number;
            sha256: string;
            last_modified?: number;
          }[];
          selection?: {
            value: string;
            index?: number;
          }[];
          pointer_offset?: {
            x: number;
            y: number;
          };
          pointer_x?: number;
          pointer_y?: number;
          wait_ms?: number;
          attribute_name?: string;
          secret_value?: boolean;
          value_missing?: boolean;
          cookie_domain?: string;
          cookie_name?: string;
          cookie_path?: string;
          cookie_mode?: "merge" | "replace";
          cookie_output?: "json" | "netscape" | "header" | "value";
          value?: string;
          save_as?: string;
          repeat?: number;
          retries?: number;
          timeout_ms?: number;
          on_error?: "stop" | "continue";
          condition?: {
            variable: string;
            equals: string;
          };
        })[];
      })[];
    }): Promise<{
      workflow: {
        name: string;
        group?: string;
        description?: string;
        is_template?: boolean;
        steps: ({
          node_id?: string;
          next_step?: string | null;
          else_step?: string | null;
          route_when?: {
            variable: string;
            operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
            type?: "text" | "number";
          };
          route_value?: string;
          input_format?: "text" | "html";
          editable_selection?: {
            anchor: {
              path: number[];
              offset: number;
              text: number;
            };
            focus: {
              path: number[];
              offset: number;
              text: number;
            };
          };
          editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
          editor_selections?: {
            anchor: number;
            head: number;
          }[];
          editor_primary?: number;
          selection_only?: boolean;
          input_mode?: "append" | "replace";
          text_selection?: {
            start: number;
            end: number;
            direction: "forward" | "backward" | "none";
          };
          navigation_mode?: "always" | "if_needed";
          scroll_mode?: "relative" | "absolute";
          tab_reuse?: boolean;
          breakpoint?: boolean;
          position?: {
            x: number;
            y: number;
          };
          action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
          data?: {
            operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
            source_variable?: string;
          };
          global?: {
            operation: "read" | "write" | "delete";
            name: string;
            source_variable?: string;
            expected_revision?: number;
          };
          page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
          file?: {
            operation: "read" | "write" | "append";
            format: "txt" | "json" | "csv" | "xlsx";
            name: string;
            source_variable?: string;
            delimiter?: "," | ";" | "\t" | "|";
            sheet?: string;
            overwrite?: boolean;
          };
          service?: {
            kind: "http" | "google_sheets" | "otp" | "imap";
            source_variable?: string;
          };
          network?: {
            operation: "start" | "read" | "stop";
            url_contains?: string;
            phase?: "all" | "request" | "response" | "error";
            include_headers?: boolean;
            include_bodies?: boolean;
            max_events?: number;
          };
          selector?: string;
          element_ref?: string;
          workflow_id?: string;
          else_workflow_id?: string;
          predicate?: {
            variable: string;
            operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
            type?: "text" | "number";
          };
          data_variable?: string;
          item_variable?: string;
          index_variable?: string;
          loop_start?: number;
          max_iterations?: number;
          script_variables?: string[];
          element_index?: number;
          element_random_min?: number;
          element_random_max?: number;
          tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
          tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
          tab_wrap?: boolean;
          scroll_x?: number;
          scroll_y?: number;
          full_page?: boolean;
          screenshot_format?: "png" | "jpeg";
          screenshot_frame_content?: boolean;
          screenshot_output?: "file" | "base64";
          screenshot_quality?: number;
          screenshot_name?: string;
          dialog?: {
            type: "alert" | "confirm" | "prompt" | "beforeunload";
            accept: boolean;
            message?: string;
          };
          drag?: {
            target?: string;
            target_tab?: string;
            target_frames?: string[];
            coordinate_space?: "top";
            offset?: {
              x: number;
              y: number;
            };
            path: {
              x: number;
              y: number;
              t: number;
              tab?: string;
              scroll?: {
                selector?: string;
                frames?: string[];
                x: number;
                y: number;
              }[];
            }[];
          };
          file_chooser?: "select" | "cancel";
          uploads?: {
            id: string;
            name: string;
            size: number;
            sha256: string;
            last_modified?: number;
          }[];
          selection?: {
            value: string;
            index?: number;
          }[];
          pointer_offset?: {
            x: number;
            y: number;
          };
          pointer_x?: number;
          pointer_y?: number;
          wait_ms?: number;
          attribute_name?: string;
          secret_value?: boolean;
          value_missing?: boolean;
          cookie_domain?: string;
          cookie_name?: string;
          cookie_path?: string;
          cookie_mode?: "merge" | "replace";
          cookie_output?: "json" | "netscape" | "header" | "value";
          value?: string;
          save_as?: string;
          repeat?: number;
          retries?: number;
          timeout_ms?: number;
          on_error?: "stop" | "continue";
          condition?: {
            variable: string;
            equals: string;
          };
        })[];
        profile_ids: string[];
        concurrency: number;
        priority?: "low" | "normal" | "high";
        close_after: boolean;
        headless?: boolean;
        browser?: {
          provider: "zenrows";
          persist_cookies?: boolean;
          persist_tabs?: boolean;
          persist_local_storage?: boolean;
          persist_indexed_db?: boolean;
          persist_history?: boolean;
          session_ttl: number;
          proxy_country?: string;
        };
        delay_ms: number;
        input_timing?: {
          key_min_ms: number;
          key_max_ms: number;
          step_jitter_ms: number;
          mouse_min_ms?: number;
          mouse_max_ms?: number;
        };
        schedule: {
          next_at: number;
          interval_minutes: number;
          time_zone?: string;
          remaining_runs?: number;
          end_at?: number;
          revision?: string;
          calendar?: {
            frequency: "daily" | "weekly" | "monthly" | "yearly";
            start_date: string;
            time: string;
            weekdays?: number[];
            month?: number;
            month_day?: -1 | number;
          };
        } | null;
        id: string;
      };
      revision: string;
    }> {
    return this.request('PATCH', `/api/v1/automation/workflows/${encodeURIComponent(String(id))}/steps`, undefined, body);
  }

  /**
   * Gespeicherte Ablaufversionen auflisten
   *
   * `GET /api/v1/automation/workflows/{id}/versions`
   */
  getAutomationWorkflowsIdVersions(id: string): Promise<{
      items: {
        id: string;
        created_at: number;
        name: string;
        steps: number;
        content_hash: string;
        bytes: number;
      }[];
    }> {
    return this.request('GET', `/api/v1/automation/workflows/${encodeURIComponent(String(id))}/versions`, undefined, undefined);
  }

  /**
   * Gespeicherte Ablaufversion lesen
   *
   * `GET /api/v1/automation/workflows/{id}/versions/{versionId}`
   */
  getAutomationWorkflowsIdVersionsVersionid(id: string, versionId: string): Promise<{
      name: string;
      group?: string;
      description?: string;
      is_template?: boolean;
      steps: ({
        node_id?: string;
        next_step?: string | null;
        else_step?: string | null;
        route_when?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        route_value?: string;
        input_format?: "text" | "html";
        editable_selection?: {
          anchor: {
            path: number[];
            offset: number;
            text: number;
          };
          focus: {
            path: number[];
            offset: number;
            text: number;
          };
        };
        editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
        editor_selections?: {
          anchor: number;
          head: number;
        }[];
        editor_primary?: number;
        selection_only?: boolean;
        input_mode?: "append" | "replace";
        text_selection?: {
          start: number;
          end: number;
          direction: "forward" | "backward" | "none";
        };
        navigation_mode?: "always" | "if_needed";
        scroll_mode?: "relative" | "absolute";
        tab_reuse?: boolean;
        breakpoint?: boolean;
        position?: {
          x: number;
          y: number;
        };
        action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
        data?: {
          operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
          source_variable?: string;
        };
        global?: {
          operation: "read" | "write" | "delete";
          name: string;
          source_variable?: string;
          expected_revision?: number;
        };
        page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
        file?: {
          operation: "read" | "write" | "append";
          format: "txt" | "json" | "csv" | "xlsx";
          name: string;
          source_variable?: string;
          delimiter?: "," | ";" | "\t" | "|";
          sheet?: string;
          overwrite?: boolean;
        };
        service?: {
          kind: "http" | "google_sheets" | "otp" | "imap";
          source_variable?: string;
        };
        network?: {
          operation: "start" | "read" | "stop";
          url_contains?: string;
          phase?: "all" | "request" | "response" | "error";
          include_headers?: boolean;
          include_bodies?: boolean;
          max_events?: number;
        };
        selector?: string;
        element_ref?: string;
        workflow_id?: string;
        else_workflow_id?: string;
        predicate?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        data_variable?: string;
        item_variable?: string;
        index_variable?: string;
        loop_start?: number;
        max_iterations?: number;
        script_variables?: string[];
        element_index?: number;
        element_random_min?: number;
        element_random_max?: number;
        tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
        tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
        tab_wrap?: boolean;
        scroll_x?: number;
        scroll_y?: number;
        full_page?: boolean;
        screenshot_format?: "png" | "jpeg";
        screenshot_frame_content?: boolean;
        screenshot_output?: "file" | "base64";
        screenshot_quality?: number;
        screenshot_name?: string;
        dialog?: {
          type: "alert" | "confirm" | "prompt" | "beforeunload";
          accept: boolean;
          message?: string;
        };
        drag?: {
          target?: string;
          target_tab?: string;
          target_frames?: string[];
          coordinate_space?: "top";
          offset?: {
            x: number;
            y: number;
          };
          path: {
            x: number;
            y: number;
            t: number;
            tab?: string;
            scroll?: {
              selector?: string;
              frames?: string[];
              x: number;
              y: number;
            }[];
          }[];
        };
        file_chooser?: "select" | "cancel";
        uploads?: {
          id: string;
          name: string;
          size: number;
          sha256: string;
          last_modified?: number;
        }[];
        selection?: {
          value: string;
          index?: number;
        }[];
        pointer_offset?: {
          x: number;
          y: number;
        };
        pointer_x?: number;
        pointer_y?: number;
        wait_ms?: number;
        attribute_name?: string;
        secret_value?: boolean;
        value_missing?: boolean;
        cookie_domain?: string;
        cookie_name?: string;
        cookie_path?: string;
        cookie_mode?: "merge" | "replace";
        cookie_output?: "json" | "netscape" | "header" | "value";
        value?: string;
        save_as?: string;
        repeat?: number;
        retries?: number;
        timeout_ms?: number;
        on_error?: "stop" | "continue";
        condition?: {
          variable: string;
          equals: string;
        };
      })[];
      profile_ids: string[];
      concurrency: number;
      priority?: "low" | "normal" | "high";
      close_after: boolean;
      headless?: boolean;
      browser?: {
        provider: "zenrows";
        persist_cookies?: boolean;
        persist_tabs?: boolean;
        persist_local_storage?: boolean;
        persist_indexed_db?: boolean;
        persist_history?: boolean;
        session_ttl: number;
        proxy_country?: string;
      };
      delay_ms: number;
      input_timing?: {
        key_min_ms: number;
        key_max_ms: number;
        step_jitter_ms: number;
        mouse_min_ms?: number;
        mouse_max_ms?: number;
      };
      schedule: {
        next_at: number;
        interval_minutes: number;
        time_zone?: string;
        remaining_runs?: number;
        end_at?: number;
        revision?: string;
        calendar?: {
          frequency: "daily" | "weekly" | "monthly" | "yearly";
          start_date: string;
          time: string;
          weekdays?: number[];
          month?: number;
          month_day?: -1 | number;
        };
      } | null;
      id: string;
    }> {
    return this.request('GET', `/api/v1/automation/workflows/${encodeURIComponent(String(id))}/versions/${encodeURIComponent(String(versionId))}`, undefined, undefined);
  }

  /**
   * Ablaufversion mit Versionsprüfung wiederherstellen und Zeitplan deaktivieren
   *
   * `POST /api/v1/automation/workflows/{id}/versions/{versionId}/restore`
   */
  postAutomationWorkflowsIdVersionsVersionidRestore(id: string, versionId: string, body: {
      expected_revision: string;
    }, query?: {
      operation_id?: string;
    }): Promise<{
      name: string;
      group?: string;
      description?: string;
      is_template?: boolean;
      steps: ({
        node_id?: string;
        next_step?: string | null;
        else_step?: string | null;
        route_when?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        route_value?: string;
        input_format?: "text" | "html";
        editable_selection?: {
          anchor: {
            path: number[];
            offset: number;
            text: number;
          };
          focus: {
            path: number[];
            offset: number;
            text: number;
          };
        };
        editor?: "codemirror5" | "codemirror6" | "monaco" | "ace" | "quill" | "tinymce";
        editor_selections?: {
          anchor: number;
          head: number;
        }[];
        editor_primary?: number;
        selection_only?: boolean;
        input_mode?: "append" | "replace";
        text_selection?: {
          start: number;
          end: number;
          direction: "forward" | "backward" | "none";
        };
        navigation_mode?: "always" | "if_needed";
        scroll_mode?: "relative" | "absolute";
        tab_reuse?: boolean;
        breakpoint?: boolean;
        position?: {
          x: number;
          y: number;
        };
        action: "navigate" | "click" | "drag" | "upload" | "dialog" | "type" | "key" | "wait" | "manual_wait" | "wait_selector" | "extract" | "page_data" | "tab_open" | "tab_switch" | "tab_close" | "frame_enter" | "frame_parent" | "frame_top" | "reload" | "hover" | "double_click" | "right_click" | "scroll" | "select" | "attribute" | "screenshot" | "cookies_get" | "cookies_set" | "cookies_delete" | "focus" | "exists" | "attribute_set" | "mouse_move" | "wheel" | "history_back" | "history_forward" | "tab_list" | "tab_activate" | "script" | "workflow_call" | "branch" | "loop_count" | "loop_data" | "loop_elements" | "element_capture" | "element_release" | "loop_while" | "loop_break" | "loop_continue" | "variable_set" | "global" | "data_transform" | "file" | "service" | "network";
        data?: {
          operation: "csv_parse" | "csv_stringify" | "table_cell" | "table_set" | "table_row" | "table_column" | "table_append" | "table_slice" | "json_parse" | "json_get" | "json_keys" | "list_length" | "list_join" | "list_append" | "list_random" | "text_split" | "text_replace" | "regex_extract" | "regex_replace" | "text_trim" | "text_lower" | "text_upper" | "number_add" | "number_subtract" | "number_multiply" | "number_divide" | "number_remainder" | "url_parse" | "url_parameter" | "random_integer" | "random_text";
          source_variable?: string;
        };
        global?: {
          operation: "read" | "write" | "delete";
          name: string;
          source_variable?: string;
          expected_revision?: number;
        };
        page_data?: "url" | "title" | "text" | "html" | "links" | "images" | "form_values" | "element_count";
        file?: {
          operation: "read" | "write" | "append";
          format: "txt" | "json" | "csv" | "xlsx";
          name: string;
          source_variable?: string;
          delimiter?: "," | ";" | "\t" | "|";
          sheet?: string;
          overwrite?: boolean;
        };
        service?: {
          kind: "http" | "google_sheets" | "otp" | "imap";
          source_variable?: string;
        };
        network?: {
          operation: "start" | "read" | "stop";
          url_contains?: string;
          phase?: "all" | "request" | "response" | "error";
          include_headers?: boolean;
          include_bodies?: boolean;
          max_events?: number;
        };
        selector?: string;
        element_ref?: string;
        workflow_id?: string;
        else_workflow_id?: string;
        predicate?: {
          variable: string;
          operator: "exists" | "not_exists" | "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with" | "less" | "less_equal" | "greater" | "greater_equal" | "one_of" | "not_one_of";
          type?: "text" | "number";
        };
        data_variable?: string;
        item_variable?: string;
        index_variable?: string;
        loop_start?: number;
        max_iterations?: number;
        script_variables?: string[];
        element_index?: number;
        element_random_min?: number;
        element_random_max?: number;
        tab_match?: "id" | "url" | "title" | "next" | "previous" | "index";
        tab_compare?: "equals" | "not_equals" | "contains" | "not_contains" | "starts_with" | "ends_with";
        tab_wrap?: boolean;
        scroll_x?: number;
        scroll_y?: number;
        full_page?: boolean;
        screenshot_format?: "png" | "jpeg";
        screenshot_frame_content?: boolean;
        screenshot_output?: "file" | "base64";
        screenshot_quality?: number;
        screenshot_name?: string;
        dialog?: {
          type: "alert" | "confirm" | "prompt" | "beforeunload";
          accept: boolean;
          message?: string;
        };
        drag?: {
          target?: string;
          target_tab?: string;
          target_frames?: string[];
          coordinate_space?: "top";
          offset?: {
            x: number;
            y: number;
          };
          path: {
            x: number;
            y: number;
            t: number;
            tab?: string;
            scroll?: {
              selector?: string;
              frames?: string[];
              x: number;
              y: number;
            }[];
          }[];
        };
        file_chooser?: "select" | "cancel";
        uploads?: {
          id: string;
          name: string;
          size: number;
          sha256: string;
          last_modified?: number;
        }[];
        selection?: {
          value: string;
          index?: number;
        }[];
        pointer_offset?: {
          x: number;
          y: number;
        };
        pointer_x?: number;
        pointer_y?: number;
        wait_ms?: number;
        attribute_name?: string;
        secret_value?: boolean;
        value_missing?: boolean;
        cookie_domain?: string;
        cookie_name?: string;
        cookie_path?: string;
        cookie_mode?: "merge" | "replace";
        cookie_output?: "json" | "netscape" | "header" | "value";
        value?: string;
        save_as?: string;
        repeat?: number;
        retries?: number;
        timeout_ms?: number;
        on_error?: "stop" | "continue";
        condition?: {
          variable: string;
          equals: string;
        };
      })[];
      profile_ids: string[];
      concurrency: number;
      priority?: "low" | "normal" | "high";
      close_after: boolean;
      headless?: boolean;
      browser?: {
        provider: "zenrows";
        persist_cookies?: boolean;
        persist_tabs?: boolean;
        persist_local_storage?: boolean;
        persist_indexed_db?: boolean;
        persist_history?: boolean;
        session_ttl: number;
        proxy_country?: string;
      };
      delay_ms: number;
      input_timing?: {
        key_min_ms: number;
        key_max_ms: number;
        step_jitter_ms: number;
        mouse_min_ms?: number;
        mouse_max_ms?: number;
      };
      schedule: {
        next_at: number;
        interval_minutes: number;
        time_zone?: string;
        remaining_runs?: number;
        end_at?: number;
        revision?: string;
        calendar?: {
          frequency: "daily" | "weekly" | "monthly" | "yearly";
          start_date: string;
          time: string;
          weekdays?: number[];
          month?: number;
          month_day?: -1 | number;
        };
      } | null;
      id: string;
    }> {
    return this.request('POST', `/api/v1/automation/workflows/${encodeURIComponent(String(id))}/versions/${encodeURIComponent(String(versionId))}/restore`, query, body);
  }

  /**
   * Datenbanksicherungen (täglich, vor Migrationen, vor Massenänderungen)
   *
   * `GET /api/v1/backups`
   */
  getBackups(): Promise<{
      items: ({
        id: string;
        kind: string;
        file_name: string;
        path: string;
        size_bytes: number;
        created_at: number;
        note: null | string;
        exists: boolean;
      })[];
      pending_restore: {
        backup_id: string;
        file: string;
        created_at: number;
        requested_at: number;
      } | null;
    }> {
    return this.request('GET', `/api/v1/backups`, undefined, undefined);
  }

  /**
   * Datenbank jetzt sichern (VACUUM INTO)
   *
   * `POST /api/v1/backups/db`
   */
  postBackupsDb(): Promise<{
      id: string;
      kind: string;
      file_name: string;
      path: string;
      size_bytes: number;
      created_at: number;
      note: null | string;
      exists: boolean;
    }> {
    return this.request('POST', `/api/v1/backups/db`, undefined, undefined);
  }

  /**
   * Einstellungen und Stand des verschlüsselten Vollbackups (.adbbackup) und der Prüfung
   *
   * `GET /api/v1/backups/full`
   */
  getBackupsFull(): Promise<{
      schedule: string;
      target_dir: null | string;
      include_cookies: boolean;
      password_stored: boolean;
      running: boolean;
      last_run: {
        at: number;
        ok: boolean;
        complete?: boolean;
        trigger: string;
        path: string | null;
        size_bytes: number | null;
        profiles: number | null;
        warnings: number;
        shared_warnings?: number;
        profile_warnings?: number;
        pruned: number;
        error: string | null;
      } | null;
      last_success_at: null | number;
      next_due_at: null | number;
      last_verify: {
        at: number;
        ok: boolean;
        skipped?: boolean;
        db: {
          file: null | string;
          ok: null | boolean;
          profiles: null | number;
          error: null | string;
        };
        full: {
          file: null | string;
          ok: null | boolean;
          profiles: null | number;
          error: null | string;
        };
      } | null;
      last_verify_ok_at: null | number;
    }> {
    return this.request('GET', `/api/v1/backups/full`, undefined, undefined);
  }

  /**
   * Vollbackup jetzt erstellen: alle Profile portabel, Proxys, Gruppen, Tags, Erweiterungsbibliothek und RPA-Abläufe; verschlüsselt, geprüft und erst dann in den Zielordner verschoben
   *
   * `POST /api/v1/backups/full`
   */
  postBackupsFull(body: {
      target_dir?: string;
      password?: string;
    }): Promise<{
      path: string;
      size_bytes: number;
      sha256: string;
      proxies: number;
      groups: number;
      tags: number;
      extensions: number;
      extension_sets: number;
      workflows: number;
      complete?: boolean;
      pruned: number;
      warnings: string[];
      profiles: ({
        id: string;
        no: number;
        name: string;
        cookies: null | number;
        files: number;
        warnings: string[];
      })[];
    }> {
    return this.request('POST', `/api/v1/backups/full`, undefined, body);
  }

  /**
   * Zeitplan, Zielordner und gespeichertes Passwort für Vollbackups festlegen (Passwort liegt dann im Tresor)
   *
   * `PUT /api/v1/backups/full/settings`
   */
  putBackupsFullSettings(body: {
      schedule?: "off" | "daily" | "weekly";
      target_dir?: string | null;
      include_cookies?: boolean;
      password?: string;
      clear_password?: boolean;
    }): Promise<{
      schedule: string;
      target_dir: null | string;
      include_cookies: boolean;
      password_stored: boolean;
      running: boolean;
      last_run: {
        at: number;
        ok: boolean;
        complete?: boolean;
        trigger: string;
        path: string | null;
        size_bytes: number | null;
        profiles: number | null;
        warnings: number;
        shared_warnings?: number;
        profile_warnings?: number;
        pruned: number;
        error: string | null;
      } | null;
      last_success_at: null | number;
      next_due_at: null | number;
      last_verify: {
        at: number;
        ok: boolean;
        skipped?: boolean;
        db: {
          file: null | string;
          ok: null | boolean;
          profiles: null | number;
          error: null | string;
        };
        full: {
          file: null | string;
          ok: null | boolean;
          profiles: null | number;
          error: null | string;
        };
      } | null;
      last_verify_ok_at: null | number;
    }> {
    return this.request('PUT', `/api/v1/backups/full/settings`, undefined, body);
  }

  /**
   * Vorgemerkte Wiederherstellung verwerfen
   *
   * `DELETE /api/v1/backups/restore-pending`
   */
  deleteBackupsRestorePending(): Promise<{
      pending_restore: {
        backup_id: string;
        file: string;
        created_at: number;
        requested_at: number;
      } | null;
    }> {
    return this.request('DELETE', `/api/v1/backups/restore-pending`, undefined, undefined);
  }

  /**
   * Sicherungen prüfen: neueste Datenbanksicherung (integrity_check an einer Kopie) und neuestes Vollbackup entschlüsseln und Prüfsummen vergleichen, ohne etwas einzuspielen
   *
   * `POST /api/v1/backups/verify`
   */
  postBackupsVerify(body: {
      password?: string;
    }): Promise<{
      at: number;
      ok: boolean;
      skipped?: boolean;
      db: {
        file: null | string;
        ok: null | boolean;
        profiles: null | number;
        error: null | string;
      };
      full: {
        file: null | string;
        ok: null | boolean;
        profiles: null | number;
        error: null | string;
      };
    }> {
    return this.request('POST', `/api/v1/backups/verify`, undefined, body);
  }

  /**
   * Sicherung löschen
   *
   * `DELETE /api/v1/backups/{id}`
   */
  deleteBackupsId(id: string): Promise<{
      id: string;
      removed: boolean;
    }> {
    return this.request('DELETE', `/api/v1/backups/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Wiederherstellung vormerken: Die Sicherung wird geprüft und beim nächsten Core-Start eingespielt; der aktuelle Stand wird vorher gesichert
   *
   * `POST /api/v1/backups/{id}/restore`
   */
  postBackupsIdRestore(id: string): Promise<{
      pending_restore: {
        backup_id: string;
        file: string;
        created_at: number;
        requested_at: number;
      } | null;
      restart_required: boolean;
    }> {
    return this.request('POST', `/api/v1/backups/${encodeURIComponent(String(id))}/restore`, undefined, undefined);
  }

  /**
   * Eigene gespeicherte Profilaufträge
   *
   * `GET /api/v1/batch-operations`
   */
  getBatchOperations(): Promise<{
      items: ({
        id: string;
        active: boolean;
        cancelled: boolean;
        total: number;
        recovered: boolean;
        operation: string;
        updated_at: number;
        items: ({
          index: number;
          id: string | null;
          state: "queued" | "running" | "completed" | "failed" | "cancelled" | "interrupted";
          error: string | null;
        })[];
      })[];
    }> {
    return this.request('GET', `/api/v1/batch-operations`, undefined, undefined);
  }

  /**
   * Fortschritt eines eigenen Profilauftrags
   *
   * `GET /api/v1/batch-operations/{id}`
   */
  getBatchOperationsId(id: string): Promise<{
      id: string;
      active: boolean;
      cancelled: boolean;
      total: number;
      recovered: boolean;
      operation: string;
      updated_at: number;
      items: ({
        index: number;
        id: string | null;
        state: "queued" | "running" | "completed" | "failed" | "cancelled" | "interrupted";
        error: string | null;
      })[];
    }> {
    return this.request('GET', `/api/v1/batch-operations/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Noch nicht begonnene Profilaktionen abbrechen
   *
   * `POST /api/v1/batch-operations/{id}/cancel`
   */
  postBatchOperationsIdCancel(id: string): Promise<{
      id: string;
      active: boolean;
      cancelled: boolean;
      total: number;
      recovered: boolean;
      operation: string;
      updated_at: number;
      items: ({
        index: number;
        id: string | null;
        state: "queued" | "running" | "completed" | "failed" | "cancelled" | "interrupted";
        error: string | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/batch-operations/${encodeURIComponent(String(id))}/cancel`, undefined, undefined);
  }

  /**
   * Eigene Auftragsparameter zur geprüften Wiederaufnahme
   *
   * `GET /api/v1/batch-operations/{id}/request`
   */
  getBatchOperationsIdRequest(id: string): Promise<{
      action: string;
      body: Record<string, unknown>;
    }> {
    return this.request('GET', `/api/v1/batch-operations/${encodeURIComponent(String(id))}/request`, undefined, undefined);
  }

  /**
   * Lesezeichen aus Zeilen („Ordner::Name::URL“, „Name::URL“, „URL“) oder HTML-Lesezeichendatei lesen
   *
   * `POST /api/v1/bookmarks/parse`
   */
  postBookmarksParse(body: {
      text: string;
    }): Promise<{
      format: string;
      items: ({
        title: string;
        url: string;
        folder: null | string;
      })[];
      errors: {
        line: number;
        message: string;
      }[];
    }> {
    return this.request('POST', `/api/v1/bookmarks/parse`, undefined, body);
  }

  /**
   * Cookie-Formate umwandeln und prüfen, ohne ein Profil zu ändern
   *
   * `POST /api/v1/cookies/convert`
   */
  postCookiesConvert(body: {
      cookies: unknown;
      from?: "auto" | "json" | "netscape" | "header" | "storage_state" | "base64";
      to: "json" | "netscape" | "header";
      domain?: string;
      skip_expired?: boolean;
    }): Promise<{
      detected: string;
      encoding: string;
      count: number;
      expired: number;
      errors: ({
        index: number;
        name: null | string;
        code: string;
        message: string;
      })[];
      output: string;
    }> {
    return this.request('POST', `/api/v1/cookies/convert`, undefined, body);
  }

  /**
   * Aktuelle Bildschirme des Managers mit Arbeitsbereichen in geräteunabhängigen Pixeln und Skalierung abrufen
   *
   * `GET /api/v1/displays`
   */
  getDisplays(): Promise<{
      items: {
        id: number;
        label: string;
        primary: boolean;
        work_area: {
          x: number;
          y: number;
          width: number;
          height: number;
        };
        scale_factor: number;
      }[];
    }> {
    return this.request('GET', `/api/v1/displays`, undefined, undefined);
  }

  /**
   * Eigenen verschlüsselten Entwurf lesen
   *
   * `GET /api/v1/editor-drafts/{kind}/{id}`
   */
  getEditorDraftsKindId(kind: "profile" | "group" | "proxy-import" | "workflow" | "recording", id: string): Promise<{
      scope: string;
      draft: {
        revision: number;
        updated_at: number;
        value: Record<string, unknown>;
      } | null;
    }> {
    return this.request('GET', `/api/v1/editor-drafts/${encodeURIComponent(String(kind))}/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Eigenen Entwurf mit Versionsprüfung sichern
   *
   * `PUT /api/v1/editor-drafts/{kind}/{id}`
   */
  putEditorDraftsKindId(kind: "profile" | "group" | "proxy-import" | "workflow" | "recording", id: string, body: {
      scope: string;
      revision: number;
      value: Record<string, unknown>;
    }): Promise<{
      revision: number;
      updated_at: number;
      value: Record<string, unknown>;
    }> {
    return this.request('PUT', `/api/v1/editor-drafts/${encodeURIComponent(String(kind))}/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Eigenen Entwurf mit Versionsprüfung verwerfen
   *
   * `DELETE /api/v1/editor-drafts/{kind}/{id}`
   */
  deleteEditorDraftsKindId(kind: "profile" | "group" | "proxy-import" | "workflow" | "recording", id: string, query: {
      scope: string;
      revision: number;
    }): Promise<{
      removed: boolean;
    }> {
    return this.request('DELETE', `/api/v1/editor-drafts/${encodeURIComponent(String(kind))}/${encodeURIComponent(String(id))}`, query, undefined);
  }

  /**
   * Verpasste Ereignisse der letzten Stunde nachholen
   *
   * `GET /api/v1/events/history`
   */
  getEventsHistory(query?: {
      after?: string;
      limit?: number;
    }): Promise<{
      items: {
        id: string;
        type: string;
        at: number;
        data: unknown;
      }[];
      last_event_id: string;
      gap: boolean;
      more: boolean;
    }> {
    return this.request('GET', `/api/v1/events/history`, query, undefined);
  }

  /**
   * Gruppen und Profile für eine Erweiterungszuweisung
   *
   * `GET /api/v1/extension-assignments`
   */
  getExtensionAssignments(query: {
      engine: "chromium" | "firefox";
    }): Promise<{
      revision: string;
      groups: {
        id: string;
        name: string;
        profile_count: number;
        selected: boolean;
        profiles: {
          id: string;
          name: string;
          selected: boolean;
        }[];
      }[];
    }> {
    return this.request('GET', `/api/v1/extension-assignments`, query, undefined);
  }

  /**
   * Standard-Erweiterungen und Einrichtungsvorlagen anzeigen
   *
   * `GET /api/v1/extension-defaults`
   */
  getExtensionDefaults(query?: {
      engine?: "chromium" | "firefox";
    }): Promise<{
      items: ({
        extension_id: string;
        name: string;
        engine: "chromium" | "firefox";
        enabled: boolean;
        use_template: boolean;
        template: {
          revision: number;
          version_id: string;
          version: string;
          created_at: number;
          source_profile_id: string | null;
          source_name: string | null;
        } | null;
      })[];
    }> {
    return this.request('GET', `/api/v1/extension-defaults`, query, undefined);
  }

  /**
   * Standard einer Erweiterung für neue Profile ändern
   *
   * `PUT /api/v1/extension-defaults/{id}`
   */
  putExtensionDefaultsId(id: string, body: {
      enabled: boolean;
      use_template: boolean;
    }): Promise<{
      extension_id: string;
      name: string;
      engine: "chromium" | "firefox";
      enabled: boolean;
      use_template: boolean;
      template: {
        revision: number;
        version_id: string;
        version: string;
        created_at: number;
        source_profile_id: string | null;
        source_name: string | null;
      } | null;
    }> {
    return this.request('PUT', `/api/v1/extension-defaults/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Einrichtung aus einem vorhandenen Profil übernehmen
   *
   * `POST /api/v1/extension-defaults/{id}/capture`
   */
  postExtensionDefaultsIdCapture(id: string, body: {
      profile_id: string;
    }): Promise<{
      extension_id: string;
      name: string;
      engine: "chromium" | "firefox";
      enabled: boolean;
      use_template: boolean;
      template: {
        revision: number;
        version_id: string;
        version: string;
        created_at: number;
        source_profile_id: string | null;
        source_name: string | null;
      } | null;
    }> {
    return this.request('POST', `/api/v1/extension-defaults/${encodeURIComponent(String(id))}/capture`, undefined, body);
  }

  /**
   * Getrenntes Browserfenster zum Einrichten einer Erweiterung öffnen
   *
   * `POST /api/v1/extension-defaults/{id}/setup`
   */
  postExtensionDefaultsIdSetup(id: string): Promise<{
      id: string;
    }> {
    return this.request('POST', `/api/v1/extension-defaults/${encodeURIComponent(String(id))}/setup`, undefined, undefined);
  }

  /**
   * Einrichtungsfenster ohne Übernahme schließen
   *
   * `DELETE /api/v1/extension-defaults/{id}/setup/{setupId}`
   */
  deleteExtensionDefaultsIdSetupSetupid(id: string, setupId: string): Promise<{
      ok: boolean;
    }> {
    return this.request('DELETE', `/api/v1/extension-defaults/${encodeURIComponent(String(id))}/setup/${encodeURIComponent(String(setupId))}`, undefined, undefined);
  }

  /**
   * Einrichtung aus dem getrennten Browserfenster speichern
   *
   * `POST /api/v1/extension-defaults/{id}/setup/{setupId}/capture`
   */
  postExtensionDefaultsIdSetupSetupidCapture(id: string, setupId: string): Promise<{
      extension_id: string;
      name: string;
      engine: "chromium" | "firefox";
      enabled: boolean;
      use_template: boolean;
      template: {
        revision: number;
        version_id: string;
        version: string;
        created_at: number;
        source_profile_id: string | null;
        source_name: string | null;
      } | null;
    }> {
    return this.request('POST', `/api/v1/extension-defaults/${encodeURIComponent(String(id))}/setup/${encodeURIComponent(String(setupId))}/capture`, undefined, undefined);
  }

  /**
   * Verfügbare Quellprofile für eine Einrichtungsvorlage anzeigen
   *
   * `GET /api/v1/extension-defaults/{id}/sources`
   */
  getExtensionDefaultsIdSources(id: string): Promise<{
      items: ({
        id: string;
        name: string;
        display_no: null | number;
        runtime_state: string;
      })[];
    }> {
    return this.request('GET', `/api/v1/extension-defaults/${encodeURIComponent(String(id))}/sources`, undefined, undefined);
  }

  /**
   * Gespeicherte Einrichtungsvorlage entfernen
   *
   * `DELETE /api/v1/extension-defaults/{id}/template`
   */
  deleteExtensionDefaultsIdTemplate(id: string): Promise<{
      extension_id: string;
      name: string;
      engine: "chromium" | "firefox";
      enabled: boolean;
      use_template: boolean;
      template: {
        revision: number;
        version_id: string;
        version: string;
        created_at: number;
        source_profile_id: string | null;
        source_name: string | null;
      } | null;
    }> {
    return this.request('DELETE', `/api/v1/extension-defaults/${encodeURIComponent(String(id))}/template`, undefined, undefined);
  }

  /**
   * Erweiterungssätze
   *
   * `GET /api/v1/extension-sets`
   */
  getExtensionSets(query?: {
      engine?: "chromium" | "firefox";
    }): Promise<{
      items: ({
        id: string;
        name: string;
        engine: string;
        items: ({
          extension_id: string;
          name: string;
          enabled: boolean;
          pinned_version_id: null | string;
          version: null | string;
        })[];
        profile_count: number;
        created_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/extension-sets`, query, undefined);
  }

  /**
   * Erweiterungssatz anlegen (höchstens 20 Erweiterungen)
   *
   * `POST /api/v1/extension-sets`
   */
  postExtensionSets(body: {
      name: string;
      engine: "chromium" | "firefox";
      items?: ({
        extension_id: string;
        enabled?: boolean;
        pinned_version_id?: string | null;
      })[];
    }): Promise<{
      id: string;
      name: string;
      engine: string;
      items: ({
        extension_id: string;
        name: string;
        enabled: boolean;
        pinned_version_id: null | string;
        version: null | string;
      })[];
      profile_count: number;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('POST', `/api/v1/extension-sets`, undefined, body);
  }

  /**
   * Zuweisung von Erweiterungssätzen entfernen
   *
   * `POST /api/v1/extension-sets/unassign`
   */
  postExtensionSetsUnassign(body: {
      profile_ids?: string[];
      group_id?: string;
      tag_id?: string;
      all?: boolean;
    }): Promise<{
      assigned: number;
      skipped: number;
      skipped_engine?: number;
      skipped_group_default?: number;
    }> {
    return this.request('POST', `/api/v1/extension-sets/unassign`, undefined, body);
  }

  /**
   * Erweiterungssatz ändern
   *
   * `PATCH /api/v1/extension-sets/{id}`
   */
  patchExtensionSetsId(id: string, body: {
      name?: string;
      items?: ({
        extension_id: string;
        enabled?: boolean;
        pinned_version_id?: string | null;
      })[];
    }): Promise<{
      id: string;
      name: string;
      engine: string;
      items: ({
        extension_id: string;
        name: string;
        enabled: boolean;
        pinned_version_id: null | string;
        version: null | string;
      })[];
      profile_count: number;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('PATCH', `/api/v1/extension-sets/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Erweiterungssatz löschen; Profile verlieren die Zuweisung
   *
   * `DELETE /api/v1/extension-sets/{id}`
   */
  deleteExtensionSetsId(id: string): Promise<{
      id: string;
      removed: boolean;
    }> {
    return this.request('DELETE', `/api/v1/extension-sets/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Satz Profilen zuweisen: Auswahl, Gruppe, Tag oder alle (nur Profile desselben Kerns)
   *
   * `POST /api/v1/extension-sets/{id}/assign`
   */
  postExtensionSetsIdAssign(id: string, body: {
      profile_ids?: string[];
      group_id?: string;
      tag_id?: string;
      all?: boolean;
    }): Promise<{
      assigned: number;
      skipped: number;
      skipped_engine?: number;
      skipped_group_default?: number;
    }> {
    return this.request('POST', `/api/v1/extension-sets/${encodeURIComponent(String(id))}/assign`, undefined, body);
  }

  /**
   * Erweiterungsbibliothek (Chromium und Firefox getrennt)
   *
   * `GET /api/v1/extensions`
   */
  getExtensions(query?: {
      engine?: "chromium" | "firefox";
    }): Promise<{
      items: ({
        id: string;
        name: string;
        engine: string;
        source_type: string;
        source_url: null | string;
        extension_id: null | string;
        update_mode: string;
        version: null | string;
        manifest_version: null | number;
        description: null | string;
        fingerprint_risk: boolean;
        icon_data_url: null | string;
        groups: {
          id: string;
          name: string;
        }[];
        assigned_profile_count: number;
        versions: {
          id: string;
          version: string;
          sha256: string;
          size_bytes: number;
          added_at: number;
          approval: unknown;
        }[];
        set_count: number;
        created_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/extensions`, query, undefined);
  }

  /**
   * Erweiterung hinzufügen: Store-Adresse (Chrome Web Store, addons.mozilla.org), CRX/ZIP/XPI-Datei oder entpackter Ordner
   *
   * `POST /api/v1/extensions`
   */
  postExtensions(body: {
      source: "store_url" | "file" | "unpacked";
      url?: string;
      file_name?: string;
      content_base64?: string;
      path?: string;
    }): Promise<{
      id: string;
      name: string;
      engine: string;
      source_type: string;
      source_url: null | string;
      extension_id: null | string;
      update_mode: string;
      version: null | string;
      manifest_version: null | number;
      description: null | string;
      fingerprint_risk: boolean;
      icon_data_url: null | string;
      groups: {
        id: string;
        name: string;
      }[];
      assigned_profile_count: number;
      versions: {
        id: string;
        version: string;
        sha256: string;
        size_bytes: number;
        added_at: number;
        approval: unknown;
      }[];
      set_count: number;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('POST', `/api/v1/extensions`, undefined, body);
  }

  /**
   * Aktuelle Erweiterungsrichtlinie abrufen
   *
   * `GET /api/v1/extensions/policy`
   */
  getExtensionsPolicy(): Promise<{
      managed: boolean;
    }> {
    return this.request('GET', `/api/v1/extensions/policy`, undefined, undefined);
  }

  /**
   * Verwaltete Erweiterungsrichtlinie ein- oder ausschalten
   *
   * `PUT /api/v1/extensions/policy`
   */
  putExtensionsPolicy(body: {
      managed: boolean;
    }): Promise<{
      managed: boolean;
    }> {
    return this.request('PUT', `/api/v1/extensions/policy`, undefined, body);
  }

  /**
   * Store-Versionen und Veröffentlichungsdaten ohne Paketdownload abrufen
   *
   * `GET /api/v1/extensions/store-metadata`
   */
  getExtensionsStoreMetadata(query?: {
      engine?: "chromium" | "firefox";
    }): Promise<{
      items: ({
        engine: "chromium" | "firefox";
        extension_id: string;
        url: string;
        version: string;
        updated_at: number;
        checked_at: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/extensions/store-metadata`, query, undefined);
  }

  /**
   * Erweiterungsversion erneut auf Sicherheits- und Manifestmerkmale prüfen
   *
   * `POST /api/v1/extensions/versions/{id}/reinspect`
   */
  postExtensionsVersionsIdReinspect(id: string): Promise<{
      status: "pending" | "approved" | "revoked";
      tree_sha256: string;
      package_sha256: string;
      permissions: string[];
      reviewed_at: number | null;
    }> {
    return this.request('POST', `/api/v1/extensions/versions/${encodeURIComponent(String(id))}/reinspect`, undefined, undefined);
  }

  /**
   * Erweiterungsversion freigeben oder Freigabe widerrufen
   *
   * `POST /api/v1/extensions/versions/{id}/review`
   */
  postExtensionsVersionsIdReview(id: string, body: {
      decision: "approved" | "revoked";
      tree_sha256: string;
    }): Promise<{
      status: "pending" | "approved" | "revoked";
      tree_sha256: string;
      package_sha256: string;
      permissions: string[];
      reviewed_at: number | null;
    }> {
    return this.request('POST', `/api/v1/extensions/versions/${encodeURIComponent(String(id))}/review`, undefined, body);
  }

  /**
   * Name oder Update-Modus (automatisch, manuell, gesperrt) ändern
   *
   * `PATCH /api/v1/extensions/{id}`
   */
  patchExtensionsId(id: string, body: {
      name?: string;
      update_mode?: "auto" | "manual" | "locked";
    }): Promise<{
      id: string;
      name: string;
      engine: string;
      source_type: string;
      source_url: null | string;
      extension_id: null | string;
      update_mode: string;
      version: null | string;
      manifest_version: null | number;
      description: null | string;
      fingerprint_risk: boolean;
      icon_data_url: null | string;
      groups: {
        id: string;
        name: string;
      }[];
      assigned_profile_count: number;
      versions: {
        id: string;
        version: string;
        sha256: string;
        size_bytes: number;
        added_at: number;
        approval: unknown;
      }[];
      set_count: number;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('PATCH', `/api/v1/extensions/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Erweiterung aus Bibliothek und Sätzen entfernen (nicht bei laufenden Profilen)
   *
   * `DELETE /api/v1/extensions/{id}`
   */
  deleteExtensionsId(id: string): Promise<{
      id: string;
      removed: boolean;
    }> {
    return this.request('DELETE', `/api/v1/extensions/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Dauerhafte Gruppenzuordnung einer Erweiterung
   *
   * `GET /api/v1/extensions/{id}/groups`
   */
  getExtensionsIdGroups(id: string): Promise<{
      revision: string;
      groups: {
        id: string;
        name: string;
        profile_count: number;
        selected: boolean;
        profiles: {
          id: string;
          name: string;
          selected: boolean;
        }[];
      }[];
    }> {
    return this.request('GET', `/api/v1/extensions/${encodeURIComponent(String(id))}/groups`, undefined, undefined);
  }

  /**
   * Gruppenzuordnung atomar ändern; gilt auch für neue Profile und beim nächsten Start
   *
   * `PUT /api/v1/extensions/{id}/groups`
   */
  putExtensionsIdGroups(id: string, body: {
      group_ids: string[];
      profile_ids?: string[];
      revision: string;
    }): Promise<{
      revision: string;
      groups: {
        id: string;
        name: string;
        profile_count: number;
        selected: boolean;
        profiles: {
          id: string;
          name: string;
          selected: boolean;
        }[];
      }[];
    }> {
    return this.request('PUT', `/api/v1/extensions/${encodeURIComponent(String(id))}/groups`, undefined, body);
  }

  /**
   * Profile, die eine Erweiterung verwenden, mit dem Zeitpunkt der Zuweisung
   *
   * `GET /api/v1/extensions/{id}/profiles`
   */
  getExtensionsIdProfiles(id: string): Promise<{
      items: {
        id: string;
        name: string;
        display_no: number;
        group_id: string;
        group_name: string;
        added_at: number;
      }[];
    }> {
    return this.request('GET', `/api/v1/extensions/${encodeURIComponent(String(id))}/profiles`, undefined, undefined);
  }

  /**
   * Neue Version aus dem Store laden
   *
   * `POST /api/v1/extensions/{id}/update`
   */
  postExtensionsIdUpdate(id: string): Promise<{
      updated: boolean;
      version: null | string;
    }> {
    return this.request('POST', `/api/v1/extensions/${encodeURIComponent(String(id))}/update`, undefined, undefined);
  }

  /**
   * Erlaubte Fingerprint-Felder und Werte für Kern und Betriebssystem auflisten
   *
   * `GET /api/v1/fingerprint/options`
   */
  getFingerprintOptions(query?: {
      engine?: "chromium" | "firefox";
      os?: "windows" | "macos" | "linux" | "android" | "ios";
      engine_version?: string;
    }): Promise<{
      reference: number;
      engine: string;
      os: string;
      fields: ({
        name: string;
        type: string;
        engines: string[];
        values: unknown[] | null;
        minimum: null | number;
        maximum: null | number;
        default: string;
        example: unknown;
        requires: null | string;
        description: string;
      })[];
      net: {
        name: string;
        values: unknown[];
        default: unknown;
        description: string;
      }[];
      screens: {
        value: string;
        width: number;
        height: number;
        pixel_ratio: number;
        fits_host: boolean;
      }[];
      webgl: ({
        vendor: null | string;
        unmasked_vendor: string;
        unmasked_renderer: string;
        matches_host: boolean;
      })[];
      hardware_concurrency: {
        value: number;
        fits_host: boolean;
      }[];
      device_memory: {
        value: number;
        fits_host: boolean;
      }[];
      fonts: string[];
      host: {
        cores: number;
        memory_gb: number;
        gpu_vendor: null | string;
        screen: {
          width: number;
          height: number;
        } | null;
      };
    }> {
    return this.request('GET', `/api/v1/fingerprint/options`, query, undefined);
  }

  /**
   * Fingerprint-Entwurf erzeugen und prüfen, ohne ein Profil zu speichern
   *
   * `POST /api/v1/fingerprint/preview`
   */
  postFingerprintPreview(body: {
      engine: "chromium" | "firefox";
      os: "windows" | "macos" | "linux" | "android" | "ios";
      engine_version?: string;
      engine_auto_update?: boolean;
      os_version?: string | null;
      user_agent?: string | null;
      fingerprint_overrides: {
        hardware_concurrency?: unknown;
        device_memory?: unknown;
        screen?: unknown;
        fonts?: unknown;
        webgl?: unknown;
        webgl_config?: unknown;
        webgpu?: unknown;
        canvas?: unknown;
        webgl_image?: unknown;
        audio?: unknown;
        client_rects?: unknown;
        media_devices?: unknown;
        media_devices_num?: unknown;
        speech_switch?: unknown;
        battery?: unknown;
        gpu?: unknown;
        languages_auto?: unknown;
        languages?: unknown;
        timezone_auto?: unknown;
        timezone?: unknown;
        location?: unknown;
        location_switch?: unknown;
        latitude?: unknown;
        longitude?: unknown;
        accuracy?: unknown;
        do_not_track?: unknown;
        device_name_switch?: unknown;
        device_name?: unknown;
        mac_address_config?: unknown;
      };
      seeds?: {
        identity: number;
        canvas: number;
        webgl: number;
        audio: number;
        clientRects: number;
      };
    }): Promise<{
      fingerprint: {
        reference: number;
        media_devices: {
          mode: "real" | "mask" | "custom";
          seed: number;
          counts: {
            audioinput: number;
            videoinput: number;
            audiooutput: number;
          } | null;
        };
        speech: {
          mode: "real" | "mask";
          seed: number;
        };
        device_identity: {
          name: null | string;
          mac: null | string;
        };
        webgpu: {
          mode: "match" | "real" | "off";
        };
        fonts: {
          mode: "auto" | "real" | "custom";
          families: string[] | null;
        };
        hardware_concurrency: {
          mode: "auto" | "real" | "custom";
          value: number;
        };
        device_memory: {
          mode: "auto" | "real" | "custom";
          value: number;
        };
        screen: {
          mode: "auto" | "real" | "custom";
          value: {
            width: number;
            height: number;
            avail_width: number;
            avail_height: number;
            color_depth: number;
            pixel_ratio: number;
          } | null;
        };
        webgl: {
          mode: "auto" | "real" | "custom";
          value: {
            vendor: string;
            renderer: string;
            architecture?: string | null;
            webgpu?: {
              vendor: string;
              device: string;
              description: string;
            };
          } | null;
        };
        noise: {
          canvas: number;
          webgl: number;
          audio: number;
          client_rects: number;
        };
      };
      issues: ({
        field: string;
        code: string;
        severity: "error" | "warning";
        message: string;
      })[];
      host: {
        windows_version?: "10" | "11" | null;
        cores: number;
        memory_gb: number;
        gpu_vendor: null | string;
        gpu_name: null | string;
        screen: {
          width: number;
          height: number;
        } | null;
      };
      seeds: {
        identity: number;
        canvas: number;
        webgl: number;
        audio: number;
        clientRects: number;
      };
      user_agent: null | string;
      kernel_version: null | string;
    }> {
    return this.request('POST', `/api/v1/fingerprint/preview`, undefined, body);
  }

  /**
   * Zustand der lokalen IP-Geo-Datenbank
   *
   * `GET /api/v1/geo`
   */
  getGeo(): Promise<{
      source: string;
      loaded: boolean;
      database_type: null | string;
      city: {
        file: string;
        present: boolean;
        size_bytes: null | number;
        modified_at: null | number;
      };
      asn: {
        file: string;
        present: boolean;
        size_bytes: null | number;
        modified_at: null | number;
      };
      attribution: string;
      timezone_table: string;
    }> {
    return this.request('GET', `/api/v1/geo`, undefined, undefined);
  }

  /**
   * Land für eine IP-Adresse über die lokale IP-Geo-Datenbank nachschlagen
   *
   * `POST /api/v1/geo/lookup`
   */
  postGeoLookup(body: {
      ip: string;
    }): Promise<{
      country: null | string;
    }> {
    return this.request('POST', `/api/v1/geo/lookup`, undefined, body);
  }

  /**
   * IP-Geo-Datenbank (DB-IP Lite, CC BY 4.0) herunterladen oder aktualisieren
   *
   * `POST /api/v1/geo/update`
   */
  postGeoUpdate(): Promise<{
      source: string;
      loaded: boolean;
      database_type: null | string;
      city: {
        file: string;
        present: boolean;
        size_bytes: null | number;
        modified_at: null | number;
      };
      asn: {
        file: string;
        present: boolean;
        size_bytes: null | number;
        modified_at: null | number;
      };
      attribution: string;
      timezone_table: string;
    }> {
    return this.request('POST', `/api/v1/geo/update`, undefined, undefined);
  }

  /**
   * Gruppen mit Profilanzahl
   *
   * `GET /api/v1/groups`
   */
  getGroups(): Promise<{
      items: ({
        accounts_enabled: boolean;
        account_count: number;
        automatic_name?: boolean;
        browser_defaults: {
          browser_options?: {
            block_images?: boolean;
            block_video?: boolean;
            block_audio?: boolean;
            block_notifications?: boolean;
            block_password_view?: boolean;
            block_password_save?: boolean;
            block_extension_pages?: boolean;
            block_translation?: boolean;
            block_devtools?: boolean;
            local_network?: {
              blocked: boolean;
              allowed_ports: string;
            };
            taskbar_icon?: string | null;
            ui_language?: string | null;
            tls_cipher_blocklist?: string | null;
            secure_dns?: {
              mode: "off";
            } | {
              mode: "secure";
              server: string;
            };
          };
          startup?: {
            mode: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
            urls: string[];
          };
          launch_args?: {
            chromium?: string[];
            firefox?: string[];
          };
          extension_sets?: {
            chromium?: string | null;
            firefox?: string | null;
          };
          bookmarks?: ({
            title: string;
            url: string;
            folder: string | null;
          })[];
        };
        id: string;
        name: string;
        remark: null | string;
        color: null | string;
        sort_order: number;
        is_default: boolean;
        pinned: boolean;
        compat_group_id: null | string;
        profile_count: number;
        created_at: number;
        updated_at: number;
        row_version: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/groups`, undefined, undefined);
  }

  /**
   * Gruppe anlegen
   *
   * `POST /api/v1/groups`
   */
  postGroups(body: {
      accounts_enabled?: boolean;
      automatic_name?: boolean;
      browser_defaults?: {
        browser_options?: {
          block_images?: boolean;
          block_video?: boolean;
          block_audio?: boolean;
          block_notifications?: boolean;
          block_password_view?: boolean;
          block_password_save?: boolean;
          block_extension_pages?: boolean;
          block_translation?: boolean;
          block_devtools?: boolean;
          local_network?: {
            blocked: boolean;
            allowed_ports: string;
          };
          taskbar_icon?: string | null;
          ui_language?: string | null;
          tls_cipher_blocklist?: string | null;
          secure_dns?: {
            mode: "off";
          } | {
            mode: "secure";
            server: string;
          };
        };
        startup?: {
          mode: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
          urls: string[];
        };
        launch_args?: {
          chromium?: string[];
          firefox?: string[];
        };
        extension_sets?: {
          chromium?: string | null;
          firefox?: string | null;
        };
        bookmarks?: ({
          title: string;
          url: string;
          folder: string | null;
        })[];
      };
      name?: string;
      remark?: string | null;
      color?: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string | null;
      sort_order?: number;
      pinned?: boolean;
    }, query?: {
      operation_id?: string;
    }): Promise<{
      accounts_enabled: boolean;
      account_count: number;
      automatic_name?: boolean;
      browser_defaults: {
        browser_options?: {
          block_images?: boolean;
          block_video?: boolean;
          block_audio?: boolean;
          block_notifications?: boolean;
          block_password_view?: boolean;
          block_password_save?: boolean;
          block_extension_pages?: boolean;
          block_translation?: boolean;
          block_devtools?: boolean;
          local_network?: {
            blocked: boolean;
            allowed_ports: string;
          };
          taskbar_icon?: string | null;
          ui_language?: string | null;
          tls_cipher_blocklist?: string | null;
          secure_dns?: {
            mode: "off";
          } | {
            mode: "secure";
            server: string;
          };
        };
        startup?: {
          mode: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
          urls: string[];
        };
        launch_args?: {
          chromium?: string[];
          firefox?: string[];
        };
        extension_sets?: {
          chromium?: string | null;
          firefox?: string | null;
        };
        bookmarks?: ({
          title: string;
          url: string;
          folder: string | null;
        })[];
      };
      id: string;
      name: string;
      remark: null | string;
      color: null | string;
      sort_order: number;
      is_default: boolean;
      pinned: boolean;
      compat_group_id: null | string;
      profile_count: number;
      created_at: number;
      updated_at: number;
      row_version: number;
    }> {
    return this.request('POST', `/api/v1/groups`, query, body);
  }

  /**
   * Reihenfolge aller Gruppen speichern
   *
   * `PUT /api/v1/groups/order`
   */
  putGroupsOrder(body: {
      ids: string[];
    }): Promise<{
      items: ({
        accounts_enabled: boolean;
        account_count: number;
        automatic_name?: boolean;
        browser_defaults: {
          browser_options?: {
            block_images?: boolean;
            block_video?: boolean;
            block_audio?: boolean;
            block_notifications?: boolean;
            block_password_view?: boolean;
            block_password_save?: boolean;
            block_extension_pages?: boolean;
            block_translation?: boolean;
            block_devtools?: boolean;
            local_network?: {
              blocked: boolean;
              allowed_ports: string;
            };
            taskbar_icon?: string | null;
            ui_language?: string | null;
            tls_cipher_blocklist?: string | null;
            secure_dns?: {
              mode: "off";
            } | {
              mode: "secure";
              server: string;
            };
          };
          startup?: {
            mode: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
            urls: string[];
          };
          launch_args?: {
            chromium?: string[];
            firefox?: string[];
          };
          extension_sets?: {
            chromium?: string | null;
            firefox?: string | null;
          };
          bookmarks?: ({
            title: string;
            url: string;
            folder: string | null;
          })[];
        };
        id: string;
        name: string;
        remark: null | string;
        color: null | string;
        sort_order: number;
        is_default: boolean;
        pinned: boolean;
        compat_group_id: null | string;
        profile_count: number;
        created_at: number;
        updated_at: number;
        row_version: number;
      })[];
    }> {
    return this.request('PUT', `/api/v1/groups/order`, undefined, body);
  }

  /**
   * Gruppe abrufen
   *
   * `GET /api/v1/groups/{id}`
   */
  getGroupsId(id: string): Promise<{
      accounts_enabled: boolean;
      account_count: number;
      automatic_name?: boolean;
      browser_defaults: {
        browser_options?: {
          block_images?: boolean;
          block_video?: boolean;
          block_audio?: boolean;
          block_notifications?: boolean;
          block_password_view?: boolean;
          block_password_save?: boolean;
          block_extension_pages?: boolean;
          block_translation?: boolean;
          block_devtools?: boolean;
          local_network?: {
            blocked: boolean;
            allowed_ports: string;
          };
          taskbar_icon?: string | null;
          ui_language?: string | null;
          tls_cipher_blocklist?: string | null;
          secure_dns?: {
            mode: "off";
          } | {
            mode: "secure";
            server: string;
          };
        };
        startup?: {
          mode: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
          urls: string[];
        };
        launch_args?: {
          chromium?: string[];
          firefox?: string[];
        };
        extension_sets?: {
          chromium?: string | null;
          firefox?: string | null;
        };
        bookmarks?: ({
          title: string;
          url: string;
          folder: string | null;
        })[];
      };
      id: string;
      name: string;
      remark: null | string;
      color: null | string;
      sort_order: number;
      is_default: boolean;
      pinned: boolean;
      compat_group_id: null | string;
      profile_count: number;
      created_at: number;
      updated_at: number;
      row_version: number;
    }> {
    return this.request('GET', `/api/v1/groups/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Gruppe ändern
   *
   * `PATCH /api/v1/groups/{id}`
   */
  patchGroupsId(id: string, body: {
      accounts_enabled?: boolean;
      automatic_name?: boolean;
      browser_defaults?: {
        browser_options?: {
          block_images?: boolean;
          block_video?: boolean;
          block_audio?: boolean;
          block_notifications?: boolean;
          block_password_view?: boolean;
          block_password_save?: boolean;
          block_extension_pages?: boolean;
          block_translation?: boolean;
          block_devtools?: boolean;
          local_network?: {
            blocked: boolean;
            allowed_ports: string;
          };
          taskbar_icon?: string | null;
          ui_language?: string | null;
          tls_cipher_blocklist?: string | null;
          secure_dns?: {
            mode: "off";
          } | {
            mode: "secure";
            server: string;
          };
        };
        startup?: {
          mode: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
          urls: string[];
        };
        launch_args?: {
          chromium?: string[];
          firefox?: string[];
        };
        extension_sets?: {
          chromium?: string | null;
          firefox?: string | null;
        };
        bookmarks?: ({
          title: string;
          url: string;
          folder: string | null;
        })[];
      };
      name?: string;
      remark?: string | null;
      color?: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string | null;
      sort_order?: number;
      pinned?: boolean;
      expected_version?: number;
      row_version?: number;
    }, query?: {
      operation_id?: string;
    }): Promise<{
      accounts_enabled: boolean;
      account_count: number;
      automatic_name?: boolean;
      browser_defaults: {
        browser_options?: {
          block_images?: boolean;
          block_video?: boolean;
          block_audio?: boolean;
          block_notifications?: boolean;
          block_password_view?: boolean;
          block_password_save?: boolean;
          block_extension_pages?: boolean;
          block_translation?: boolean;
          block_devtools?: boolean;
          local_network?: {
            blocked: boolean;
            allowed_ports: string;
          };
          taskbar_icon?: string | null;
          ui_language?: string | null;
          tls_cipher_blocklist?: string | null;
          secure_dns?: {
            mode: "off";
          } | {
            mode: "secure";
            server: string;
          };
        };
        startup?: {
          mode: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
          urls: string[];
        };
        launch_args?: {
          chromium?: string[];
          firefox?: string[];
        };
        extension_sets?: {
          chromium?: string | null;
          firefox?: string | null;
        };
        bookmarks?: ({
          title: string;
          url: string;
          folder: string | null;
        })[];
      };
      id: string;
      name: string;
      remark: null | string;
      color: null | string;
      sort_order: number;
      is_default: boolean;
      pinned: boolean;
      compat_group_id: null | string;
      profile_count: number;
      created_at: number;
      updated_at: number;
      row_version: number;
    }> {
    return this.request('PATCH', `/api/v1/groups/${encodeURIComponent(String(id))}`, query, body);
  }

  /**
   * Gruppe löschen; Profile werden verschoben oder in den Papierkorb gelegt, nie endgültig gelöscht
   *
   * `DELETE /api/v1/groups/{id}`
   */
  deleteGroupsId(id: string, query?: {
      mode?: "move_to_default" | "move_to_group" | "trash_profiles";
      target_group_id?: string;
    }): Promise<{
      moved: number;
      trashed: number;
    }> {
    return this.request('DELETE', `/api/v1/groups/${encodeURIComponent(String(id))}`, query, undefined);
  }

  /**
   * Gemeinsame Konten einer Gruppe ohne Geheimnisse
   *
   * `GET /api/v1/groups/{id}/accounts`
   */
  getGroupsIdAccounts(id: string): Promise<{
      items: ({
        id: string;
        group_id: string;
        name: string;
        platform_url: string;
        username: string | null;
        password_set: boolean;
        totp_set: boolean;
        notes: string | null;
        created_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/groups/${encodeURIComponent(String(id))}/accounts`, undefined, undefined);
  }

  /**
   * Gemeinsames Gruppenkonto anlegen
   *
   * `POST /api/v1/groups/{id}/accounts`
   */
  postGroupsIdAccounts(id: string, body: {
      name: string;
      platform_url: string;
      username?: string | null;
      password?: string | null;
      totp_secret?: string | null;
      notes?: string | null;
    }): Promise<{
      id: string;
      group_id: string;
      name: string;
      platform_url: string;
      username: string | null;
      password_set: boolean;
      totp_set: boolean;
      notes: string | null;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('POST', `/api/v1/groups/${encodeURIComponent(String(id))}/accounts`, undefined, body);
  }

  /**
   * Bestätigte Browser-Passwörter in den gewählten Gruppentresor importieren
   *
   * `POST /api/v1/groups/{id}/accounts/browser-import`
   */
  postGroupsIdAccountsBrowserImport(id: string, body: {
      csv: string;
      preview_digest: string;
      confirmed: true;
    }): Promise<{
      created: number;
      skipped: number;
    }> {
    return this.request('POST', `/api/v1/groups/${encodeURIComponent(String(id))}/accounts/browser-import`, undefined, body);
  }

  /**
   * Browser-Passwort-CSV ohne Geheimnisse vorprüfen
   *
   * `POST /api/v1/groups/{id}/accounts/browser-import/preview`
   */
  postGroupsIdAccountsBrowserImportPreview(id: string, body: {
      csv: string;
    }): Promise<{
      digest: string;
      items: ({
        name: string;
        platform_url: string;
        username: string | null;
      })[];
      total: number;
      duplicate_count: number;
      warnings: string[];
    }> {
    return this.request('POST', `/api/v1/groups/${encodeURIComponent(String(id))}/accounts/browser-import/preview`, undefined, body);
  }

  /**
   * Gruppenkonten einschließlich Passwörtern und TOTP-Schlüsseln exportieren (mit Passwort AES-256-GCM + Argon2id verschlüsselt)
   *
   * `POST /api/v1/groups/{id}/accounts/export`
   */
  postGroupsIdAccountsExport(id: string, body: {
      password?: string;
    }): Promise<{
      format: "adbr-group-accounts";
      version: 1;
      items: ({
        name: string;
        platform_url: string;
        username?: string | null;
        password?: string | null;
        totp_secret?: string | null;
        notes?: string | null;
      })[];
    } | {
      format: "adbr-group-accounts-encrypted";
      version: 1;
      alg: "aes-256-gcm";
      kdf: {
        kdf: "argon2id13";
        salt_b64: string;
        mem_kib: 65536;
        ops: number;
      };
      nonce_b64: string;
      ciphertext_b64: string;
    }> {
    return this.request('POST', `/api/v1/groups/${encodeURIComponent(String(id))}/accounts/export`, undefined, body);
  }

  /**
   * Gruppenkonten importieren (Klartext oder AES-256-GCM + Argon2id verschlüsselt); bestehende Namen mit identischer Adresse und Benutzer bleiben erhalten
   *
   * `POST /api/v1/groups/{id}/accounts/import`
   */
  postGroupsIdAccountsImport(id: string, body: {
      items: ({
        name: string;
        platform_url: string;
        username?: string | null;
        password?: string | null;
        totp_secret?: string | null;
        notes?: string | null;
      })[];
    } | {
      encrypted: {
        format: "adbr-group-accounts-encrypted";
        version: 1;
        alg: "aes-256-gcm";
        kdf: {
          kdf: "argon2id13";
          salt_b64: string;
          mem_kib: 65536;
          ops: number;
        };
        nonce_b64: string;
        ciphertext_b64: string;
      };
      password: string;
    }): Promise<{
      created: number;
      skipped: number;
    }> {
    return this.request('POST', `/api/v1/groups/${encodeURIComponent(String(id))}/accounts/import`, undefined, body);
  }

  /**
   * Gemeinsames Gruppenkonto ändern
   *
   * `PATCH /api/v1/groups/{id}/accounts/{accountId}`
   */
  patchGroupsIdAccountsAccountid(id: string, accountId: string, body: {
      name?: string;
      platform_url?: string;
      username?: string | null;
      password?: string | null;
      totp_secret?: string | null;
      notes?: string | null;
    }): Promise<{
      id: string;
      group_id: string;
      name: string;
      platform_url: string;
      username: string | null;
      password_set: boolean;
      totp_set: boolean;
      notes: string | null;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('PATCH', `/api/v1/groups/${encodeURIComponent(String(id))}/accounts/${encodeURIComponent(String(accountId))}`, undefined, body);
  }

  /**
   * Gemeinsames Gruppenkonto und seine Geheimnisse entfernen
   *
   * `DELETE /api/v1/groups/{id}/accounts/{accountId}`
   */
  deleteGroupsIdAccountsAccountid(id: string, accountId: string): Promise<void> {
    return this.request('DELETE', `/api/v1/groups/${encodeURIComponent(String(id))}/accounts/${encodeURIComponent(String(accountId))}`, undefined, undefined);
  }

  /**
   * Gruppenkonto-Passwort protokolliert abrufen
   *
   * `GET /api/v1/groups/{id}/accounts/{accountId}/password`
   */
  getGroupsIdAccountsAccountidPassword(id: string, accountId: string): Promise<{
      password: string;
    }> {
    return this.request('GET', `/api/v1/groups/${encodeURIComponent(String(id))}/accounts/${encodeURIComponent(String(accountId))}/password`, undefined, undefined);
  }

  /**
   * 2FA-Code eines Gruppenkontos abrufen
   *
   * `GET /api/v1/groups/{id}/accounts/{accountId}/totp`
   */
  getGroupsIdAccountsAccountidTotp(id: string, accountId: string): Promise<{
      code: string;
      remaining_s: number;
    }> {
    return this.request('GET', `/api/v1/groups/${encodeURIComponent(String(id))}/accounts/${encodeURIComponent(String(accountId))}/totp`, undefined, undefined);
  }

  /**
   * Lokale Freigabe der Browser-Tresorerweiterung
   *
   * `GET /api/v1/groups/{id}/browser-vault`
   */
  getGroupsIdBrowserVault(id: string): Promise<{
      enabled: boolean;
    }> {
    return this.request('GET', `/api/v1/groups/${encodeURIComponent(String(id))}/browser-vault`, undefined, undefined);
  }

  /**
   * Browser-Tresorerweiterung für diese Gruppe auf diesem Gerät freigeben
   *
   * `PUT /api/v1/groups/{id}/browser-vault`
   */
  putGroupsIdBrowserVault(id: string, body: {
      enabled: boolean;
    }): Promise<{
      enabled: boolean;
    }> {
    return this.request('PUT', `/api/v1/groups/${encodeURIComponent(String(id))}/browser-vault`, undefined, body);
  }

  /**
   * Fortschritt und Ergebnis eines Migrationsauftrags abrufen
   *
   * `GET /api/v1/import/competitor/jobs/{jobId}`
   */
  getImportCompetitorJobsJobid(jobId: string, query?: {
      include_items?: boolean;
      items_limit?: number;
      items_offset?: number;
    }): Promise<{
      job_id: string;
      provider: "adspower" | "dolphin_anty" | "gologin" | "octo_browser" | "multilogin_x" | "morelogin" | "undetectable" | "nstbrowser" | "incogniton" | "ixbrowser";
      state: "queued" | "fetching" | "running" | "completed" | "cancelled" | "failed";
      phase: "connecting" | "fetching_profiles" | "importing" | "finished" | "cancelled" | "failed";
      started_at: number;
      updated_at: number;
      finished_at: null | number;
      cancel_requested: boolean;
      total: number;
      processed: number;
      imported: number;
      skipped: number;
      failed: number;
      summary: {
        groups_created: number;
        groups_reused: number;
        tags_created: number;
        proxies_created: number;
        proxies_reused: number;
        proxies_left_out: number;
        cookies_imported: number;
        accounts_imported: number;
      };
      error: {
        code: string;
        message: string;
      } | null;
      items: ({
        external_id: string;
        name: string;
        status: "imported" | "skipped" | "failed";
        profile_id: null | string;
        profile_no: null | number;
        display_no?: number;
        cookies_queued: number;
        warning: {
          code: string;
          message: string;
        } | null;
        error: {
          code: string;
          message: string;
        } | null;
      })[];
      items_total: number;
      items_truncated: boolean;
    }> {
    return this.request('GET', `/api/v1/import/competitor/jobs/${encodeURIComponent(String(jobId))}`, query, undefined);
  }

  /**
   * Laufenden Migrationsauftrag kooperativ abbrechen
   *
   * `POST /api/v1/import/competitor/jobs/{jobId}/cancel`
   */
  postImportCompetitorJobsJobidCancel(jobId: string): Promise<{
      job_id: string;
      provider: "adspower" | "dolphin_anty" | "gologin" | "octo_browser" | "multilogin_x" | "morelogin" | "undetectable" | "nstbrowser" | "incogniton" | "ixbrowser";
      state: "queued" | "fetching" | "running" | "completed" | "cancelled" | "failed";
      phase: "connecting" | "fetching_profiles" | "importing" | "finished" | "cancelled" | "failed";
      started_at: number;
      updated_at: number;
      finished_at: null | number;
      cancel_requested: boolean;
      total: number;
      processed: number;
      imported: number;
      skipped: number;
      failed: number;
      summary: {
        groups_created: number;
        groups_reused: number;
        tags_created: number;
        proxies_created: number;
        proxies_reused: number;
        proxies_left_out: number;
        cookies_imported: number;
        accounts_imported: number;
      };
      error: {
        code: string;
        message: string;
      } | null;
      items: ({
        external_id: string;
        name: string;
        status: "imported" | "skipped" | "failed";
        profile_id: null | string;
        profile_no: null | number;
        display_no?: number;
        cookies_queued: number;
        warning: {
          code: string;
          message: string;
        } | null;
        error: {
          code: string;
          message: string;
        } | null;
      })[];
      items_total: number;
      items_truncated: boolean;
    }> {
    return this.request('POST', `/api/v1/import/competitor/jobs/${encodeURIComponent(String(jobId))}/cancel`, undefined, undefined);
  }

  /**
   * 1-Klick-Anbieter-Migration prüfen (AdsPower, Dolphin Anty, GoLogin, Octo Browser, Multilogin X, MoreLogin, Undetectable, Nstbrowser, Incogniton, ixBrowser)
   *
   * `POST /api/v1/import/competitor/preview`
   */
  postImportCompetitorPreview(body: {
      provider: "adspower" | "dolphin_anty" | "gologin" | "octo_browser" | "multilogin_x" | "morelogin" | "undetectable" | "nstbrowser" | "incogniton" | "ixbrowser";
      api_token?: string;
      connection_mode?: "cloud" | "local";
      base_url?: string;
      preview_page?: number;
      preview_limit?: number;
      check_cookies?: boolean;
    }): Promise<{
      provider: "adspower" | "dolphin_anty" | "gologin" | "octo_browser" | "multilogin_x" | "morelogin" | "undetectable" | "nstbrowser" | "incogniton" | "ixbrowser";
      connection_mode: "cloud" | "local";
      total_profiles: number;
      groups_count: number;
      tags_count: number;
      proxies_count: number;
      cookies_available_count: number;
      conflicts_count: number;
      groups: {
        name: string;
        profile_count: number;
        exists_in_tabgecko: boolean;
      }[];
      tags: string[];
      quota: {
        limit: null | number;
        current: number;
        remaining: null | number;
        exceeds_quota: boolean;
      };
      preview_page: number;
      preview_limit: number;
      total_pages: number;
      items: ({
        external_id: string;
        name: string;
        group: null | string;
        tags: string[];
        engine: string;
        os: string;
        has_proxy: boolean;
        proxy_summary: null | string;
        proxy_error: null | string;
        has_cookies: boolean;
        cookie_count: null | number;
        has_notes: boolean;
        conflict: {
          reason: "external_id" | "name";
          existing_profile_id: string;
          existing_name: string;
        } | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/import/competitor/preview`, undefined, body);
  }

  /**
   * 1-Klick-Anbieter-Migration starten (asynchroner Auftrag mit Fortschritt und Abbruch)
   *
   * `POST /api/v1/import/competitor/run`
   */
  postImportCompetitorRun(body: {
      provider: "adspower" | "dolphin_anty" | "gologin" | "octo_browser" | "multilogin_x" | "morelogin" | "undetectable" | "nstbrowser" | "incogniton" | "ixbrowser";
      api_token?: string;
      connection_mode?: "cloud" | "local";
      base_url?: string;
      profile_ids?: string[];
      group_names?: string[];
      options?: {
        import_cookies?: boolean;
        import_proxies?: boolean;
        save_proxies_to_pool?: boolean;
        proxy_group_id?: string | null;
        import_groups?: boolean;
        import_tags?: boolean;
        import_notes?: boolean;
        import_accounts?: boolean;
        conflict_mode?: "skip" | "rename";
        target_group_id?: string | null;
      };
    }): Promise<{
      job_id: string;
      provider: "adspower" | "dolphin_anty" | "gologin" | "octo_browser" | "multilogin_x" | "morelogin" | "undetectable" | "nstbrowser" | "incogniton" | "ixbrowser";
      state: "queued" | "fetching" | "running" | "completed" | "cancelled" | "failed";
      phase: "connecting" | "fetching_profiles" | "importing" | "finished" | "cancelled" | "failed";
      started_at: number;
      updated_at: number;
      finished_at: null | number;
      cancel_requested: boolean;
      total: number;
      processed: number;
      imported: number;
      skipped: number;
      failed: number;
      summary: {
        groups_created: number;
        groups_reused: number;
        tags_created: number;
        proxies_created: number;
        proxies_reused: number;
        proxies_left_out: number;
        cookies_imported: number;
        accounts_imported: number;
      };
      error: {
        code: string;
        message: string;
      } | null;
      items: ({
        external_id: string;
        name: string;
        status: "imported" | "skipped" | "failed";
        profile_id: null | string;
        profile_no: null | number;
        display_no?: number;
        cookies_queued: number;
        warning: {
          code: string;
          message: string;
        } | null;
        error: {
          code: string;
          message: string;
        } | null;
      })[];
      items_total: number;
      items_truncated: boolean;
    }> {
    return this.request('POST', `/api/v1/import/competitor/run`, undefined, body);
  }

  /**
   * Rückfragen und Bestätigungen von KI-Zugängen auflisten
   *
   * `GET /api/v1/input-requests`
   */
  getInputRequests(query?: {
      open?: boolean;
    }): Promise<{
      items: ({
        id: string;
        kind: "question" | "confirmation" | "element";
        status: "open" | "answered" | "declined" | "expired";
        profile_id: string;
        profile_name: string;
        requester: string;
        question: string;
        details: string | null;
        choices: string[];
        allow_text: boolean;
        answer: string | null;
        created_at: number;
        expires_at: number;
        resolved_at: number | null;
      })[];
    }> {
    return this.request('GET', `/api/v1/input-requests`, query, undefined);
  }

  /**
   * Rückfrage beantworten oder ablehnen
   *
   * `POST /api/v1/input-requests/{id}/answer`
   */
  postInputRequestsIdAnswer(id: string, body: {
      answer: string | null;
    }): Promise<{
      id: string;
      kind: "question" | "confirmation" | "element";
      status: "open" | "answered" | "declined" | "expired";
      profile_id: string;
      profile_name: string;
      requester: string;
      question: string;
      details: string | null;
      choices: string[];
      allow_text: boolean;
      answer: string | null;
      created_at: number;
      expires_at: number;
      resolved_at: number | null;
    }> {
    return this.request('POST', `/api/v1/input-requests/${encodeURIComponent(String(id))}/answer`, undefined, body);
  }

  /**
   * Installierte Browserkerne
   *
   * `GET /api/v1/kernels`
   */
  getKernels(): Promise<{
      items: ({
        id: string;
        engine: string;
        channel?: "stable" | "beta";
        version: string;
        revision: string;
        build: string;
        major: number;
        path: string;
        source: string;
        fingerprint: boolean;
        features: string[];
        state: string;
        installed_at: null | number;
        last_used_at: null | number;
      })[];
    }> {
    return this.request('GET', `/api/v1/kernels`, undefined, undefined);
  }

  /**
   * Gefundene, noch nicht registrierte Browser-Installationen auf diesem Rechner
   *
   * `GET /api/v1/kernels/candidates`
   */
  getKernelsCandidates(): Promise<{
      items: string[];
    }> {
    return this.request('GET', `/api/v1/kernels/candidates`, undefined, undefined);
  }

  /**
   * Kern-Paket (ZIP aus kern-chromium mit build-info.json) in die Datenwurzel installieren; eigene Kerne unterstützen den Fingerprint
   *
   * `POST /api/v1/kernels/install`
   */
  postKernelsInstall(body: {
      path: string;
    }): Promise<{
      id: string;
      engine: string;
      channel?: "stable" | "beta";
      version: string;
      revision: string;
      build: string;
      major: number;
      path: string;
      source: string;
      fingerprint: boolean;
      features: string[];
      state: string;
      installed_at: null | number;
      last_used_at: null | number;
    }> {
    return this.request('POST', `/api/v1/kernels/install`, undefined, body);
  }

  /**
   * Lokal installierten Browserkern registrieren (Version wird erkannt)
   *
   * `POST /api/v1/kernels/local`
   */
  postKernelsLocal(body: {
      engine: "chromium" | "firefox";
      path: string;
    }): Promise<{
      id: string;
      engine: string;
      channel?: "stable" | "beta";
      version: string;
      revision: string;
      build: string;
      major: number;
      path: string;
      source: string;
      fingerprint: boolean;
      features: string[];
      state: string;
      installed_at: null | number;
      last_used_at: null | number;
    }> {
    return this.request('POST', `/api/v1/kernels/local`, undefined, body);
  }

  /**
   * Veraltete, von keinem Profil verwendete verwaltete Browserkerne aufräumen
   *
   * `POST /api/v1/kernels/prune`
   */
  postKernelsPrune(body: {
      engine?: "chromium" | "firefox";
      keep_rollback?: number;
      dry_run?: boolean;
    }): Promise<{
      removed: {
        id: string;
        engine: string;
        channel: string;
        build: string;
        freed_bytes: number;
      }[];
      kept: {
        id: string;
        engine: string;
        channel: string;
        build: string;
        reason: string;
      }[];
      skipped: {
        id: string;
        build: string;
        reason: string;
      }[];
      freed_bytes: number;
    }> {
    return this.request('POST', `/api/v1/kernels/prune`, undefined, body);
  }

  /**
   * Status und signierte verfügbare Kernel-Updates
   *
   * `GET /api/v1/kernels/updates`
   */
  getKernelsUpdates(): Promise<{
      downloads: ({
        id: string;
        engine: "chromium" | "firefox";
        major: null | number;
        build: null | string;
        state: string;
        error: null | string;
        kernel_id: null | string;
        installation_performed?: boolean;
        downloaded?: number;
        total?: number;
      })[];
      auto_check: boolean;
      auto_download: boolean;
      feed: string;
      checked_at: null | number;
      expires_at: null | number;
      error: null | string;
      busy: boolean;
      stage: string;
      downloaded: number;
      total: number;
      catalog: ({
        engine: string;
        channel: "stable" | "beta";
        version: string;
        platform: string;
      })[];
      profile_majors?: ({
        engine: "chromium" | "firefox";
        major: number;
        count: number;
      })[];
      available: ({
        engine: string;
        channel: "stable" | "beta";
        version: string;
        revision: string;
        platform: string;
        arch: string;
        url: string;
        size: number;
        sha256: string;
        build: string;
        major_released: null | string;
        installed: boolean;
        installable: boolean;
      })[];
    }> {
    return this.request('GET', `/api/v1/kernels/updates`, undefined, undefined);
  }

  /**
   * Fehlende Chromium- und Firefox-Kerne im Hintergrund installieren
   *
   * `POST /api/v1/kernels/updates/bootstrap`
   */
  postKernelsUpdatesBootstrap(): Promise<{
      downloads: ({
        id: string;
        engine: "chromium" | "firefox";
        major: null | number;
        build: null | string;
        state: string;
        error: null | string;
        kernel_id: null | string;
        installation_performed?: boolean;
        downloaded?: number;
        total?: number;
      })[];
      auto_check: boolean;
      auto_download: boolean;
      feed: string;
      checked_at: null | number;
      expires_at: null | number;
      error: null | string;
      busy: boolean;
      stage: string;
      downloaded: number;
      total: number;
      catalog: ({
        engine: string;
        channel: "stable" | "beta";
        version: string;
        platform: string;
      })[];
      profile_majors?: ({
        engine: "chromium" | "firefox";
        major: number;
        count: number;
      })[];
      available: ({
        engine: string;
        channel: "stable" | "beta";
        version: string;
        revision: string;
        platform: string;
        arch: string;
        url: string;
        size: number;
        sha256: string;
        build: string;
        major_released: null | string;
        installed: boolean;
        installable: boolean;
      })[];
    }> {
    return this.request('POST', `/api/v1/kernels/updates/bootstrap`, undefined, undefined);
  }

  /**
   * Signiertes Kernel-Manifest laden und prüfen
   *
   * `POST /api/v1/kernels/updates/check`
   */
  postKernelsUpdatesCheck(): Promise<{
      downloads: ({
        id: string;
        engine: "chromium" | "firefox";
        major: null | number;
        build: null | string;
        state: string;
        error: null | string;
        kernel_id: null | string;
        installation_performed?: boolean;
        downloaded?: number;
        total?: number;
      })[];
      auto_check: boolean;
      auto_download: boolean;
      feed: string;
      checked_at: null | number;
      expires_at: null | number;
      error: null | string;
      busy: boolean;
      stage: string;
      downloaded: number;
      total: number;
      catalog: ({
        engine: string;
        channel: "stable" | "beta";
        version: string;
        platform: string;
      })[];
      profile_majors?: ({
        engine: "chromium" | "firefox";
        major: number;
        count: number;
      })[];
      available: ({
        engine: string;
        channel: "stable" | "beta";
        version: string;
        revision: string;
        platform: string;
        arch: string;
        url: string;
        size: number;
        sha256: string;
        build: string;
        major_released: null | string;
        installed: boolean;
        installable: boolean;
      })[];
    }> {
    return this.request('POST', `/api/v1/kernels/updates/check`, undefined, undefined);
  }

  /**
   * Signierten Kernel herunterladen, prüfen und installieren
   *
   * `POST /api/v1/kernels/updates/install`
   */
  postKernelsUpdatesInstall(body: {
      build: string;
      engine?: "chromium" | "firefox";
    }): Promise<{
      id: string;
      engine: string;
      channel?: "stable" | "beta";
      version: string;
      revision: string;
      build: string;
      major: number;
      path: string;
      source: string;
      fingerprint: boolean;
      features: string[];
      state: string;
      installed_at: null | number;
      last_used_at: null | number;
    }> {
    return this.request('POST', `/api/v1/kernels/updates/install`, undefined, body);
  }

  /**
   * Browserkern in die Downloadwarteschlange aufnehmen
   *
   * `POST /api/v1/kernels/updates/provision`
   */
  postKernelsUpdatesProvision(body: {
      engine: "chromium" | "firefox";
      major?: number;
      build?: string;
    }): Promise<{
      id: string;
      engine: "chromium" | "firefox";
      major: null | number;
      build: null | string;
      state: string;
      error: null | string;
      kernel_id: null | string;
      installation_performed?: boolean;
      downloaded?: number;
      total?: number;
    }> {
    return this.request('POST', `/api/v1/kernels/updates/provision`, undefined, body);
  }

  /**
   * Automatische Prüfung auf Kernel-Updates einstellen
   *
   * `PUT /api/v1/kernels/updates/settings`
   */
  putKernelsUpdatesSettings(body: {
      auto_check?: boolean;
      auto_download?: boolean;
    }): Promise<{
      downloads: ({
        id: string;
        engine: "chromium" | "firefox";
        major: null | number;
        build: null | string;
        state: string;
        error: null | string;
        kernel_id: null | string;
        installation_performed?: boolean;
        downloaded?: number;
        total?: number;
      })[];
      auto_check: boolean;
      auto_download: boolean;
      feed: string;
      checked_at: null | number;
      expires_at: null | number;
      error: null | string;
      busy: boolean;
      stage: string;
      downloaded: number;
      total: number;
      catalog: ({
        engine: string;
        channel: "stable" | "beta";
        version: string;
        platform: string;
      })[];
      profile_majors?: ({
        engine: "chromium" | "firefox";
        major: number;
        count: number;
      })[];
      available: ({
        engine: string;
        channel: "stable" | "beta";
        version: string;
        revision: string;
        platform: string;
        arch: string;
        url: string;
        size: number;
        sha256: string;
        build: string;
        major_released: null | string;
        installed: boolean;
        installable: boolean;
      })[];
    }> {
    return this.request('PUT', `/api/v1/kernels/updates/settings`, undefined, body);
  }

  /**
   * Kern entfernen (lokal registrierte Kerne: nur die Registrierung; installierte Kern-Pakete: auch die Dateien)
   *
   * `DELETE /api/v1/kernels/{id}`
   */
  deleteKernelsId(id: string): Promise<{
      id: string;
      removed: boolean;
    }> {
    return this.request('DELETE', `/api/v1/kernels/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Gespeicherte IMAP-Postfächer auflisten, ohne Passwörter
   *
   * `GET /api/v1/mailboxes`
   */
  getMailboxes(): Promise<{
      items: ({
        id: string;
        name: string;
        host: string;
        port: number;
        security: "tls" | "starttls";
        username: string;
        auth: "password" | "oauth2";
        created_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/mailboxes`, undefined, undefined);
  }

  /**
   * IMAP-Postfach speichern
   *
   * `POST /api/v1/mailboxes`
   */
  postMailboxes(body: {
      name: string;
      host: string;
      username: string;
      secret: string;
      port?: number;
      security?: "tls" | "starttls";
      auth?: "password" | "oauth2";
    }): Promise<{
      id: string;
      name: string;
      host: string;
      port: number;
      security: "tls" | "starttls";
      username: string;
      auth: "password" | "oauth2";
      created_at: number;
      updated_at: number;
    }> {
    return this.request('POST', `/api/v1/mailboxes`, undefined, body);
  }

  /**
   * IMAP-Postfach ändern
   *
   * `PATCH /api/v1/mailboxes/{id}`
   */
  patchMailboxesId(id: string, body: {
      name?: string;
      host?: string;
      username?: string;
      secret?: string;
      port?: number;
      security?: "tls" | "starttls";
      auth?: "password" | "oauth2";
    }): Promise<{
      id: string;
      name: string;
      host: string;
      port: number;
      security: "tls" | "starttls";
      username: string;
      auth: "password" | "oauth2";
      created_at: number;
      updated_at: number;
    }> {
    return this.request('PATCH', `/api/v1/mailboxes/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * IMAP-Postfach löschen
   *
   * `DELETE /api/v1/mailboxes/{id}`
   */
  deleteMailboxesId(id: string): Promise<{
      id: string;
      deleted: true;
    }> {
    return this.request('DELETE', `/api/v1/mailboxes/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * E-Mails, Bestätigungscode oder Bestätigungslink aus einem Postfach lesen
   *
   * `POST /api/v1/mailboxes/{id}/messages`
   */
  postMailboxesIdMessages(id: string, body: {
      folder?: string;
      from?: string;
      to?: string;
      subject?: string;
      since?: number;
      unseen_only?: boolean;
      mark_seen?: boolean;
      limit?: number;
      extract?: "messages" | "code" | "link";
      digits?: number;
      link_contains?: string;
      wait_ms?: number;
    }): Promise<{
      code: string | null;
      link: string | null;
      messages: ({
        uid: number;
        from: string;
        to: string;
        subject: string;
        received_at: number | null;
        text: string;
        links: string[];
      })[];
    }> {
    return this.request('POST', `/api/v1/mailboxes/${encodeURIComponent(String(id))}/messages`, undefined, body);
  }

  /**
   * Unbekannte Profilordner: Ordner im Profilbereich ohne Datenbankeintrag (z. B. nach Wiederherstellung einer älteren Datenbanksicherung)
   *
   * `GET /api/v1/maintenance/orphans`
   */
  getMaintenanceOrphans(): Promise<{
      items: ({
        folder_key: string;
        modified_at: number;
        size_bytes: number;
        has_mirror: boolean;
        profile: {
          id: string | null;
          no: number | null;
          name: string | null;
          group: string | null;
          engine: string | null;
          engine_version: string | null;
          updated_at: number | null;
        } | null;
      })[];
    }> {
    return this.request('GET', `/api/v1/maintenance/orphans`, undefined, undefined);
  }

  /**
   * Unbekannte Profilordner endgültig löschen (confirm_count muss der Anzahl entsprechen)
   *
   * `POST /api/v1/maintenance/orphans/delete`
   */
  postMaintenanceOrphansDelete(body: {
      folder_keys: string[];
      confirm_count: number;
    }): Promise<{
      results: ({
        folder_key: string;
        ok: boolean;
        id: null | string;
        no: null | number;
        warnings: string[];
        error: null | string;
      })[];
    }> {
    return this.request('POST', `/api/v1/maintenance/orphans/delete`, undefined, body);
  }

  /**
   * Unbekannte Profilordner über profile.json wieder als Profile aufnehmen (Nr. und Kurz-ID bleiben, wenn frei; Geheimnisse müssen neu gesetzt werden)
   *
   * `POST /api/v1/maintenance/orphans/import`
   */
  postMaintenanceOrphansImport(body: {
      folder_keys: string[];
    }): Promise<{
      results: ({
        folder_key: string;
        ok: boolean;
        id: null | string;
        no: null | number;
        warnings: string[];
        error: null | string;
      })[];
    }> {
    return this.request('POST', `/api/v1/maintenance/orphans/import`, undefined, body);
  }

  /**
   * Benannte Vorlagen für neue Profile („Mehrere erstellen“, quick-create mit template_id)
   *
   * `GET /api/v1/profile-templates`
   */
  getProfileTemplates(): Promise<{
      items: ({
        id: string;
        name: string;
        name_pattern: null | string;
        template: Record<string, unknown>;
        sort_order: number;
        created_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/profile-templates`, undefined, undefined);
  }

  /**
   * Vorlage anlegen (Felder wie beim Anlegen eines Profils, ohne Name, Proxy und Konten)
   *
   * `POST /api/v1/profile-templates`
   */
  postProfileTemplates(body: {
      name: string;
      name_pattern?: string | null;
      template: {
        rpa_pending?: boolean;
        extension_defaults?: boolean;
        extension_default_exclusions?: string[];
        notes?: string | null;
        group_id?: string | null;
        group_name?: string;
        tag_ids?: string[];
        tags?: string[];
        status_id?: string | null;
        pinned?: boolean;
        color?: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string | null;
        engine?: "chromium" | "firefox";
        engine_version?: string;
        engine_auto_update?: boolean;
        os?: "windows" | "macos" | "linux" | "android" | "ios";
        os_version?: string | null;
        user_agent?: string | null;
        fingerprint_overrides?: {
          hardware_concurrency?: unknown;
          device_memory?: unknown;
          screen?: unknown;
          fonts?: unknown;
          webgl?: unknown;
          webgl_config?: unknown;
          webgpu?: unknown;
          canvas?: unknown;
          webgl_image?: unknown;
          audio?: unknown;
          client_rects?: unknown;
          media_devices?: unknown;
          media_devices_num?: unknown;
          speech_switch?: unknown;
          battery?: unknown;
          gpu?: unknown;
          languages_auto?: unknown;
          languages?: unknown;
          timezone_auto?: unknown;
          timezone?: unknown;
          location?: unknown;
          location_switch?: unknown;
          latitude?: unknown;
          longitude?: unknown;
          accuracy?: unknown;
          do_not_track?: unknown;
          device_name_switch?: unknown;
          device_name?: unknown;
          mac_address_config?: unknown;
        };
        ip_checker?: string | null;
        browser_options?: {
          block_images?: boolean;
          block_video?: boolean;
          block_audio?: boolean;
          block_notifications?: boolean;
          block_password_view?: boolean;
          block_password_save?: boolean;
          block_extension_pages?: boolean;
          block_translation?: boolean;
          block_devtools?: boolean;
          save_passkeys?: boolean;
          local_network?: {
            blocked: boolean;
            allowed_ports: string;
          };
          taskbar_icon?: string | null;
          ui_language?: string | null;
          tls_cipher_blocklist?: string | null;
          secure_dns?: {
            mode: "off";
          } | {
            mode: "secure";
            server: string;
          };
        };
        net?: {
          webrtc_mode?: unknown;
          loopback_protection?: unknown;
        };
        start_mode?: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
        start_urls?: string[];
        open_account_pages?: boolean;
        homepage?: string | null;
        launch_args?: string[];
        extension_set_id?: string | null;
        storage_options?: {
          cookies?: boolean;
          local_storage?: boolean;
          indexed_db?: boolean;
          service_workers?: boolean;
          history?: boolean;
          passwords?: boolean;
          bookmarks?: boolean;
          extensions?: boolean;
          extension_data?: boolean;
          cache?: boolean;
          [key: string]: boolean | undefined;
        };
        clear_on_close?: {
          cookies?: boolean;
          local_storage?: boolean;
          indexed_db?: boolean;
          service_workers?: boolean;
          history?: boolean;
          passwords?: boolean;
          bookmarks?: boolean;
          extensions?: boolean;
          extension_data?: boolean;
          cache?: boolean;
          [key: string]: boolean | undefined;
        };
        cache_dir_override?: string | null;
        camera_video?: string | null;
        fingerprint_seeds?: {
          identity: number;
          canvas: number;
          webgl: number;
          audio: number;
          clientRects: number;
        };
      };
    }, query?: {
      operation_id?: string;
    }): Promise<{
      id: string;
      name: string;
      name_pattern: null | string;
      template: Record<string, unknown>;
      sort_order: number;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('POST', `/api/v1/profile-templates`, query, body);
  }

  /**
   * Vorlage aus den Einstellungen eines Profils erzeugen (ohne Name, Notiz, Fingerabdruck, Proxy, Konten)
   *
   * `POST /api/v1/profile-templates/from-profile`
   */
  postProfileTemplatesFromProfile(body: {
      profile_id: string;
      name: string;
    }): Promise<{
      id: string;
      name: string;
      name_pattern: null | string;
      template: Record<string, unknown>;
      sort_order: number;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('POST', `/api/v1/profile-templates/from-profile`, undefined, body);
  }

  /**
   * Reihenfolge aller Vorlagen speichern
   *
   * `PUT /api/v1/profile-templates/order`
   */
  putProfileTemplatesOrder(body: {
      ids: string[];
    }): Promise<{
      items: ({
        id: string;
        name: string;
        name_pattern: null | string;
        template: Record<string, unknown>;
        sort_order: number;
        created_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('PUT', `/api/v1/profile-templates/order`, undefined, body);
  }

  /**
   * Vorlage ändern
   *
   * `PUT /api/v1/profile-templates/{id}`
   */
  putProfileTemplatesId(id: string, body: {
      name?: string;
      name_pattern?: string | null;
      template?: {
        rpa_pending?: boolean;
        extension_defaults?: boolean;
        extension_default_exclusions?: string[];
        notes?: string | null;
        group_id?: string | null;
        group_name?: string;
        tag_ids?: string[];
        tags?: string[];
        status_id?: string | null;
        pinned?: boolean;
        color?: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string | null;
        engine?: "chromium" | "firefox";
        engine_version?: string;
        engine_auto_update?: boolean;
        os?: "windows" | "macos" | "linux" | "android" | "ios";
        os_version?: string | null;
        user_agent?: string | null;
        fingerprint_overrides?: {
          hardware_concurrency?: unknown;
          device_memory?: unknown;
          screen?: unknown;
          fonts?: unknown;
          webgl?: unknown;
          webgl_config?: unknown;
          webgpu?: unknown;
          canvas?: unknown;
          webgl_image?: unknown;
          audio?: unknown;
          client_rects?: unknown;
          media_devices?: unknown;
          media_devices_num?: unknown;
          speech_switch?: unknown;
          battery?: unknown;
          gpu?: unknown;
          languages_auto?: unknown;
          languages?: unknown;
          timezone_auto?: unknown;
          timezone?: unknown;
          location?: unknown;
          location_switch?: unknown;
          latitude?: unknown;
          longitude?: unknown;
          accuracy?: unknown;
          do_not_track?: unknown;
          device_name_switch?: unknown;
          device_name?: unknown;
          mac_address_config?: unknown;
        };
        ip_checker?: string | null;
        browser_options?: {
          block_images?: boolean;
          block_video?: boolean;
          block_audio?: boolean;
          block_notifications?: boolean;
          block_password_view?: boolean;
          block_password_save?: boolean;
          block_extension_pages?: boolean;
          block_translation?: boolean;
          block_devtools?: boolean;
          save_passkeys?: boolean;
          local_network?: {
            blocked: boolean;
            allowed_ports: string;
          };
          taskbar_icon?: string | null;
          ui_language?: string | null;
          tls_cipher_blocklist?: string | null;
          secure_dns?: {
            mode: "off";
          } | {
            mode: "secure";
            server: string;
          };
        };
        net?: {
          webrtc_mode?: unknown;
          loopback_protection?: unknown;
        };
        start_mode?: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
        start_urls?: string[];
        open_account_pages?: boolean;
        homepage?: string | null;
        launch_args?: string[];
        extension_set_id?: string | null;
        storage_options?: {
          cookies?: boolean;
          local_storage?: boolean;
          indexed_db?: boolean;
          service_workers?: boolean;
          history?: boolean;
          passwords?: boolean;
          bookmarks?: boolean;
          extensions?: boolean;
          extension_data?: boolean;
          cache?: boolean;
          [key: string]: boolean | undefined;
        };
        clear_on_close?: {
          cookies?: boolean;
          local_storage?: boolean;
          indexed_db?: boolean;
          service_workers?: boolean;
          history?: boolean;
          passwords?: boolean;
          bookmarks?: boolean;
          extensions?: boolean;
          extension_data?: boolean;
          cache?: boolean;
          [key: string]: boolean | undefined;
        };
        cache_dir_override?: string | null;
        camera_video?: string | null;
        fingerprint_seeds?: {
          identity: number;
          canvas: number;
          webgl: number;
          audio: number;
          clientRects: number;
        };
      };
    }): Promise<{
      id: string;
      name: string;
      name_pattern: null | string;
      template: Record<string, unknown>;
      sort_order: number;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('PUT', `/api/v1/profile-templates/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Vorlage löschen
   *
   * `DELETE /api/v1/profile-templates/{id}`
   */
  deleteProfileTemplatesId(id: string): Promise<{
      id: string;
      removed: boolean;
    }> {
    return this.request('DELETE', `/api/v1/profile-templates/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Gespeicherte Profilansichten auflisten
   *
   * `GET /api/v1/profile-views`
   */
  getProfileViews(): Promise<{
      items: {
        id: string;
        name: string;
        created_at: number;
        updated_at: number;
      }[];
    }> {
    return this.request('GET', `/api/v1/profile-views`, undefined, undefined);
  }

  /**
   * Gespeicherte Profilansicht anlegen
   *
   * `POST /api/v1/profile-views`
   */
  postProfileViews(body: {
      name: string;
      query: {
        include_pending_rpa?: boolean;
        search?: string;
        ids?: string[];
        group_id?: string;
        tag_ids?: string[];
        tag_mode?: "any" | "all";
        exclude_tag_ids?: string[];
        status_id?: string;
        engine?: "chromium" | "firefox";
        os?: "windows" | "macos" | "linux" | "android" | "ios";
        runtime_state?: "stopped" | "starting" | "running" | "stopping" | "crashed" | "locked";
        pinned?: boolean;
        proxy_id?: string;
        sort?: "no" | "display_no" | "custom_no" | "name" | "created_at" | "updated_at" | "last_opened_at";
        order?: "asc" | "desc";
        pinned_first?: boolean;
      };
    }): Promise<{
      id: string;
      revision: number;
      updated_at: number;
      value: {
        id: string;
        name: string;
        query: {
          include_pending_rpa?: boolean;
          search?: string;
          ids?: string[];
          group_id?: string;
          tag_ids?: string[];
          tag_mode?: "any" | "all";
          exclude_tag_ids?: string[];
          status_id?: string;
          engine?: "chromium" | "firefox";
          os?: "windows" | "macos" | "linux" | "android" | "ios";
          runtime_state?: "stopped" | "starting" | "running" | "stopping" | "crashed" | "locked";
          pinned?: boolean;
          proxy_id?: string;
          sort?: "no" | "display_no" | "custom_no" | "name" | "created_at" | "updated_at" | "last_opened_at";
          order?: "asc" | "desc";
          pinned_first?: boolean;
        };
        created_at: number;
        updated_at: number;
      };
    }> {
    return this.request('POST', `/api/v1/profile-views`, undefined, body);
  }

  /**
   * Gespeicherte Profilansicht lesen
   *
   * `GET /api/v1/profile-views/{id}`
   */
  getProfileViewsId(id: string): Promise<{
      id: string;
      revision: number;
      updated_at: number;
      value: {
        id: string;
        name: string;
        query: {
          include_pending_rpa?: boolean;
          search?: string;
          ids?: string[];
          group_id?: string;
          tag_ids?: string[];
          tag_mode?: "any" | "all";
          exclude_tag_ids?: string[];
          status_id?: string;
          engine?: "chromium" | "firefox";
          os?: "windows" | "macos" | "linux" | "android" | "ios";
          runtime_state?: "stopped" | "starting" | "running" | "stopping" | "crashed" | "locked";
          pinned?: boolean;
          proxy_id?: string;
          sort?: "no" | "display_no" | "custom_no" | "name" | "created_at" | "updated_at" | "last_opened_at";
          order?: "asc" | "desc";
          pinned_first?: boolean;
        };
        created_at: number;
        updated_at: number;
      };
    }> {
    return this.request('GET', `/api/v1/profile-views/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Gespeicherte Profilansicht mit Versionsprüfung sichern
   *
   * `PUT /api/v1/profile-views/{id}`
   */
  putProfileViewsId(id: string, body: {
      name: string;
      query: {
        include_pending_rpa?: boolean;
        search?: string;
        ids?: string[];
        group_id?: string;
        tag_ids?: string[];
        tag_mode?: "any" | "all";
        exclude_tag_ids?: string[];
        status_id?: string;
        engine?: "chromium" | "firefox";
        os?: "windows" | "macos" | "linux" | "android" | "ios";
        runtime_state?: "stopped" | "starting" | "running" | "stopping" | "crashed" | "locked";
        pinned?: boolean;
        proxy_id?: string;
        sort?: "no" | "display_no" | "custom_no" | "name" | "created_at" | "updated_at" | "last_opened_at";
        order?: "asc" | "desc";
        pinned_first?: boolean;
      };
      revision: number;
    }): Promise<{
      id: string;
      revision: number;
      updated_at: number;
      value: {
        id: string;
        name: string;
        query: {
          include_pending_rpa?: boolean;
          search?: string;
          ids?: string[];
          group_id?: string;
          tag_ids?: string[];
          tag_mode?: "any" | "all";
          exclude_tag_ids?: string[];
          status_id?: string;
          engine?: "chromium" | "firefox";
          os?: "windows" | "macos" | "linux" | "android" | "ios";
          runtime_state?: "stopped" | "starting" | "running" | "stopping" | "crashed" | "locked";
          pinned?: boolean;
          proxy_id?: string;
          sort?: "no" | "display_no" | "custom_no" | "name" | "created_at" | "updated_at" | "last_opened_at";
          order?: "asc" | "desc";
          pinned_first?: boolean;
        };
        created_at: number;
        updated_at: number;
      };
    }> {
    return this.request('PUT', `/api/v1/profile-views/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Gespeicherte Profilansicht löschen
   *
   * `DELETE /api/v1/profile-views/{id}`
   */
  deleteProfileViewsId(id: string, query?: {
      revision?: number;
    }): Promise<{
      removed: true;
    }> {
    return this.request('DELETE', `/api/v1/profile-views/${encodeURIComponent(String(id))}`, query, undefined);
  }

  /**
   * Profile suchen, filtern, sortieren und seitenweise abrufen
   *
   * `GET /api/v1/profiles`
   */
  getProfiles(query?: {
      include_summary?: boolean;
      include_pending_rpa?: boolean;
      page?: number;
      limit?: number;
      cursor?: string;
      search?: string;
      ids?: string;
      group_id?: string;
      tag_ids?: string;
      tag_mode?: "any" | "all";
      exclude_tag_ids?: string;
      status_id?: string;
      engine?: "chromium" | "firefox";
      os?: "windows" | "macos" | "linux" | "android" | "ios";
      runtime_state?: "stopped" | "starting" | "running" | "stopping" | "crashed" | "locked";
      pinned?: boolean;
      proxy_id?: string;
      proxy_ids?: string;
      sort?: "no" | "display_no" | "custom_no" | "name" | "created_at" | "updated_at" | "last_opened_at";
      order?: "asc" | "desc";
      pinned_first?: boolean;
      first_nos?: string;
    }): Promise<{
      summary?: {
        total: number;
        groups: Record<string, number>;
      };
      items: ({
        id: string;
        no: number;
        compat_user_id: string;
        display_no: number;
        automatic_name?: boolean;
        custom_no: null | string;
        folder_key: string;
        name: string;
        notes: null | string;
        group: {
          id: string;
          name: string;
        } | null;
        tags: {
          id: string;
          name: string;
          color: string;
        }[];
        status: {
          id: string;
          name: string;
          color: string;
        } | null;
        pinned: boolean;
        color: null | string;
        engine: string;
        engine_version: string;
        engine_auto_update: boolean;
        engine_build_last_used: null | string;
        os: string;
        os_version: null | string;
        user_agent: null | string;
        fingerprint: {
          id: string;
          schema: number;
          overrides: Record<string, unknown>;
          seeds: {
            identity: number;
            canvas: number;
            webgl: number;
            audio: number;
            clientRects: number;
          };
        };
        proxy: {
          mode: string;
          proxy_id: null | string;
          group_id?: null | string;
          group_name?: null | string;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
          inline: {
            protocol: string;
            host: string | null;
            port: number | null;
            username: string | null;
            password_set: boolean;
            ssh_key_set: boolean;
            ssh_host_key?: string | null;
            credentials_redacted?: boolean;
            credentialsRedacted?: boolean;
          } | null;
        };
        ip_checker: null | string;
        browser_options: {
          block_images?: boolean;
          block_video?: boolean;
          block_audio?: boolean;
          block_notifications?: boolean;
          block_password_view?: boolean;
          block_password_save?: boolean;
          block_extension_pages?: boolean;
          block_translation?: boolean;
          block_devtools?: boolean;
          save_passkeys?: boolean;
          local_network?: {
            blocked: boolean;
            allowed_ports: string;
          };
          taskbar_icon?: string | null;
          ui_language?: string | null;
          tls_cipher_blocklist?: string | null;
          secure_dns?: {
            mode: "off";
          } | {
            mode: "secure";
            server: string;
          };
        };
        net: Record<string, unknown>;
        start_mode: string;
        start_urls: string[];
        open_account_pages: boolean;
        homepage: null | string;
        launch_args: string[];
        extension_set_id: null | string;
        storage_options: Record<string, boolean>;
        clear_on_close: Record<string, boolean>;
        cache_dir_override: null | string;
        camera_video: null | string;
        source: null | string;
        imported_from: null | string;
        runtime_state: string;
        accounts_count: number;
        created_at: number;
        created_by: string;
        updated_at: number;
        updated_by: string;
        last_opened_at: null | number;
        last_closed_at: null | number;
        last_exit_ip: null | string;
        last_exit_country: null | string;
        last_proxy_check: {
          ok: boolean;
          checked_at: number;
          error_class: null | string;
          error_code: null | string;
          protocol_detected: null | string;
          ipv4: null | string;
          ipv6: null | string;
          country: null | string;
          region: null | string;
          city: null | string;
          postal_code: null | string;
          latitude: null | number;
          longitude: null | number;
          accuracy_km: null | number;
          timezone: null | string;
          utc_offset: null | string;
          languages: string[];
          asn: null | number;
          as_org: null | string;
          latency_ms: {
            tcp: null | number;
            handshake: null | number;
            first_byte: null | number;
          };
          geo_source: null | string;
          duplicate_profiles: number;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
        } | null;
        row_version: number;
      })[];
      total: number;
      page: number;
      limit: number;
      next_cursor: null | string;
    }> {
    return this.request('GET', `/api/v1/profiles`, query, undefined);
  }

  /**
   * Profil anlegen
   *
   * `POST /api/v1/profiles`
   */
  postProfiles(body: {
      rpa_pending?: boolean;
      extension_defaults?: boolean;
      extension_default_exclusions?: string[];
      name?: string;
      notes?: string | null;
      group_id?: string | null;
      group_name?: string;
      tag_ids?: string[];
      tags?: string[];
      status_id?: string | null;
      pinned?: boolean;
      color?: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string | null;
      custom_no?: string | null;
      engine?: "chromium" | "firefox";
      engine_version?: string;
      engine_auto_update?: boolean;
      os?: "windows" | "macos" | "linux" | "android" | "ios";
      os_version?: string | null;
      user_agent?: string | null;
      fingerprint_overrides?: {
        hardware_concurrency?: unknown;
        device_memory?: unknown;
        screen?: unknown;
        fonts?: unknown;
        webgl?: unknown;
        webgl_config?: unknown;
        webgpu?: unknown;
        canvas?: unknown;
        webgl_image?: unknown;
        audio?: unknown;
        client_rects?: unknown;
        media_devices?: unknown;
        media_devices_num?: unknown;
        speech_switch?: unknown;
        battery?: unknown;
        gpu?: unknown;
        languages_auto?: unknown;
        languages?: unknown;
        timezone_auto?: unknown;
        timezone?: unknown;
        location?: unknown;
        location_switch?: unknown;
        latitude?: unknown;
        longitude?: unknown;
        accuracy?: unknown;
        do_not_track?: unknown;
        device_name_switch?: unknown;
        device_name?: unknown;
        mac_address_config?: unknown;
      };
      proxy?: {
        ssh_private_key?: string | null;
        ssh_key_passphrase?: string | null;
        mode: "none" | "ref" | "inline";
        proxy_id?: string | null;
        proxy_group_id?: string | null;
        ssh_host_key?: string | null;
        protocol?: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
        host?: string;
        port?: number;
        username?: string | null;
        password?: string | null;
      };
      ip_checker?: string | null;
      browser_options?: {
        block_images?: boolean;
        block_video?: boolean;
        block_audio?: boolean;
        block_notifications?: boolean;
        block_password_view?: boolean;
        block_password_save?: boolean;
        block_extension_pages?: boolean;
        block_translation?: boolean;
        block_devtools?: boolean;
        save_passkeys?: boolean;
        local_network?: {
          blocked: boolean;
          allowed_ports: string;
        };
        taskbar_icon?: string | null;
        ui_language?: string | null;
        tls_cipher_blocklist?: string | null;
        secure_dns?: {
          mode: "off";
        } | {
          mode: "secure";
          server: string;
        };
      };
      net?: {
        webrtc_mode?: unknown;
        loopback_protection?: unknown;
      };
      start_mode?: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
      start_urls?: string[];
      open_account_pages?: boolean;
      homepage?: string | null;
      launch_args?: string[];
      extension_set_id?: string | null;
      storage_options?: {
        cookies?: boolean;
        local_storage?: boolean;
        indexed_db?: boolean;
        service_workers?: boolean;
        history?: boolean;
        passwords?: boolean;
        bookmarks?: boolean;
        extensions?: boolean;
        extension_data?: boolean;
        cache?: boolean;
        [key: string]: boolean | undefined;
      };
      clear_on_close?: {
        cookies?: boolean;
        local_storage?: boolean;
        indexed_db?: boolean;
        service_workers?: boolean;
        history?: boolean;
        passwords?: boolean;
        bookmarks?: boolean;
        extensions?: boolean;
        extension_data?: boolean;
        cache?: boolean;
        [key: string]: boolean | undefined;
      };
      cache_dir_override?: string | null;
      camera_video?: string | null;
      fingerprint_seeds?: {
        identity: number;
        canvas: number;
        webgl: number;
        audio: number;
        clientRects: number;
      };
      accounts?: ({
        platform_url: string;
        username?: string | null;
        password?: string | null;
        totp_secret?: string | null;
        notes?: string | null;
        sort_order?: number;
      })[];
      imported_from?: string | null;
      operation_id?: string;
      retry_failed?: boolean;
    }): Promise<{
      id: string;
      no: number;
      compat_user_id: string;
      display_no: number;
      automatic_name?: boolean;
      custom_no: null | string;
      folder_key: string;
      name: string;
      notes: null | string;
      group: {
        id: string;
        name: string;
      } | null;
      tags: {
        id: string;
        name: string;
        color: string;
      }[];
      status: {
        id: string;
        name: string;
        color: string;
      } | null;
      pinned: boolean;
      color: null | string;
      engine: string;
      engine_version: string;
      engine_auto_update: boolean;
      engine_build_last_used: null | string;
      os: string;
      os_version: null | string;
      user_agent: null | string;
      fingerprint: {
        id: string;
        schema: number;
        overrides: Record<string, unknown>;
        seeds: {
          identity: number;
          canvas: number;
          webgl: number;
          audio: number;
          clientRects: number;
        };
      };
      proxy: {
        mode: string;
        proxy_id: null | string;
        group_id?: null | string;
        group_name?: null | string;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
        inline: {
          protocol: string;
          host: string | null;
          port: number | null;
          username: string | null;
          password_set: boolean;
          ssh_key_set: boolean;
          ssh_host_key?: string | null;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
        } | null;
      };
      ip_checker: null | string;
      browser_options: {
        block_images?: boolean;
        block_video?: boolean;
        block_audio?: boolean;
        block_notifications?: boolean;
        block_password_view?: boolean;
        block_password_save?: boolean;
        block_extension_pages?: boolean;
        block_translation?: boolean;
        block_devtools?: boolean;
        save_passkeys?: boolean;
        local_network?: {
          blocked: boolean;
          allowed_ports: string;
        };
        taskbar_icon?: string | null;
        ui_language?: string | null;
        tls_cipher_blocklist?: string | null;
        secure_dns?: {
          mode: "off";
        } | {
          mode: "secure";
          server: string;
        };
      };
      net: Record<string, unknown>;
      start_mode: string;
      start_urls: string[];
      open_account_pages: boolean;
      homepage: null | string;
      launch_args: string[];
      extension_set_id: null | string;
      storage_options: Record<string, boolean>;
      clear_on_close: Record<string, boolean>;
      cache_dir_override: null | string;
      camera_video: null | string;
      source: null | string;
      imported_from: null | string;
      runtime_state: string;
      accounts_count: number;
      created_at: number;
      created_by: string;
      updated_at: number;
      updated_by: string;
      last_opened_at: null | number;
      last_closed_at: null | number;
      last_exit_ip: null | string;
      last_exit_country: null | string;
      last_proxy_check: {
        ok: boolean;
        checked_at: number;
        error_class: null | string;
        error_code: null | string;
        protocol_detected: null | string;
        ipv4: null | string;
        ipv6: null | string;
        country: null | string;
        region: null | string;
        city: null | string;
        postal_code: null | string;
        latitude: null | number;
        longitude: null | number;
        accuracy_km: null | number;
        timezone: null | string;
        utc_offset: null | string;
        languages: string[];
        asn: null | number;
        as_org: null | string;
        latency_ms: {
          tcp: null | number;
          handshake: null | number;
          first_byte: null | number;
        };
        geo_source: null | string;
        duplicate_profiles: number;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
      } | null;
      row_version: number;
    }> {
    return this.request('POST', `/api/v1/profiles`, undefined, body);
  }

  /**
   * Mehrere Profile anlegen; Ergebnis je Eintrag
   *
   * `POST /api/v1/profiles/batch`
   */
  postProfilesBatch(body: {
      operation_id?: string;
      retry_failed?: boolean;
      profiles: ({
        rpa_pending?: boolean;
        extension_defaults?: boolean;
        extension_default_exclusions?: string[];
        name?: string;
        notes?: string | null;
        group_id?: string | null;
        group_name?: string;
        tag_ids?: string[];
        tags?: string[];
        status_id?: string | null;
        pinned?: boolean;
        color?: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string | null;
        custom_no?: string | null;
        engine?: "chromium" | "firefox";
        engine_version?: string;
        engine_auto_update?: boolean;
        os?: "windows" | "macos" | "linux" | "android" | "ios";
        os_version?: string | null;
        user_agent?: string | null;
        fingerprint_overrides?: {
          hardware_concurrency?: unknown;
          device_memory?: unknown;
          screen?: unknown;
          fonts?: unknown;
          webgl?: unknown;
          webgl_config?: unknown;
          webgpu?: unknown;
          canvas?: unknown;
          webgl_image?: unknown;
          audio?: unknown;
          client_rects?: unknown;
          media_devices?: unknown;
          media_devices_num?: unknown;
          speech_switch?: unknown;
          battery?: unknown;
          gpu?: unknown;
          languages_auto?: unknown;
          languages?: unknown;
          timezone_auto?: unknown;
          timezone?: unknown;
          location?: unknown;
          location_switch?: unknown;
          latitude?: unknown;
          longitude?: unknown;
          accuracy?: unknown;
          do_not_track?: unknown;
          device_name_switch?: unknown;
          device_name?: unknown;
          mac_address_config?: unknown;
        };
        proxy?: {
          ssh_private_key?: string | null;
          ssh_key_passphrase?: string | null;
          mode: "none" | "ref" | "inline";
          proxy_id?: string | null;
          proxy_group_id?: string | null;
          ssh_host_key?: string | null;
          protocol?: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
          host?: string;
          port?: number;
          username?: string | null;
          password?: string | null;
        };
        ip_checker?: string | null;
        browser_options?: {
          block_images?: boolean;
          block_video?: boolean;
          block_audio?: boolean;
          block_notifications?: boolean;
          block_password_view?: boolean;
          block_password_save?: boolean;
          block_extension_pages?: boolean;
          block_translation?: boolean;
          block_devtools?: boolean;
          save_passkeys?: boolean;
          local_network?: {
            blocked: boolean;
            allowed_ports: string;
          };
          taskbar_icon?: string | null;
          ui_language?: string | null;
          tls_cipher_blocklist?: string | null;
          secure_dns?: {
            mode: "off";
          } | {
            mode: "secure";
            server: string;
          };
        };
        net?: {
          webrtc_mode?: unknown;
          loopback_protection?: unknown;
        };
        start_mode?: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
        start_urls?: string[];
        open_account_pages?: boolean;
        homepage?: string | null;
        launch_args?: string[];
        extension_set_id?: string | null;
        storage_options?: {
          cookies?: boolean;
          local_storage?: boolean;
          indexed_db?: boolean;
          service_workers?: boolean;
          history?: boolean;
          passwords?: boolean;
          bookmarks?: boolean;
          extensions?: boolean;
          extension_data?: boolean;
          cache?: boolean;
          [key: string]: boolean | undefined;
        };
        clear_on_close?: {
          cookies?: boolean;
          local_storage?: boolean;
          indexed_db?: boolean;
          service_workers?: boolean;
          history?: boolean;
          passwords?: boolean;
          bookmarks?: boolean;
          extensions?: boolean;
          extension_data?: boolean;
          cache?: boolean;
          [key: string]: boolean | undefined;
        };
        cache_dir_override?: string | null;
        camera_video?: string | null;
        fingerprint_seeds?: {
          identity: number;
          canvas: number;
          webgl: number;
          audio: number;
          clientRects: number;
        };
        accounts?: ({
          platform_url: string;
          username?: string | null;
          password?: string | null;
          totp_secret?: string | null;
          notes?: string | null;
          sort_order?: number;
        })[];
        imported_from?: string | null;
      })[];
      balance_gpu?: boolean;
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/profiles/batch`, undefined, body);
  }

  /**
   * Mehrere Profile bearbeiten; nur angegebene Felder werden geändert
   *
   * `PATCH /api/v1/profiles/batch`
   */
  patchProfilesBatch(body: {
      ids: string[];
      patch: {
        name?: string;
        notes?: string | null;
        group_id?: string | null;
        group_name?: string;
        tag_ids?: string[];
        tags?: string[];
        status_id?: string | null;
        pinned?: boolean;
        color?: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string | null;
        custom_no?: string | null;
        engine?: "chromium" | "firefox";
        engine_version?: string;
        engine_auto_update?: boolean;
        os?: "windows" | "macos" | "linux" | "android" | "ios";
        os_version?: string | null;
        user_agent?: string | null;
        fingerprint_overrides?: {
          hardware_concurrency?: unknown;
          device_memory?: unknown;
          screen?: unknown;
          fonts?: unknown;
          webgl?: unknown;
          webgl_config?: unknown;
          webgpu?: unknown;
          canvas?: unknown;
          webgl_image?: unknown;
          audio?: unknown;
          client_rects?: unknown;
          media_devices?: unknown;
          media_devices_num?: unknown;
          speech_switch?: unknown;
          battery?: unknown;
          gpu?: unknown;
          languages_auto?: unknown;
          languages?: unknown;
          timezone_auto?: unknown;
          timezone?: unknown;
          location?: unknown;
          location_switch?: unknown;
          latitude?: unknown;
          longitude?: unknown;
          accuracy?: unknown;
          do_not_track?: unknown;
          device_name_switch?: unknown;
          device_name?: unknown;
          mac_address_config?: unknown;
        };
        proxy?: {
          ssh_private_key?: string | null;
          ssh_key_passphrase?: string | null;
          mode: "none" | "ref" | "inline";
          proxy_id?: string | null;
          proxy_group_id?: string | null;
          ssh_host_key?: string | null;
          protocol?: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
          host?: string;
          port?: number;
          username?: string | null;
          password?: string | null;
        };
        ip_checker?: string | null;
        browser_options?: {
          block_images?: boolean;
          block_video?: boolean;
          block_audio?: boolean;
          block_notifications?: boolean;
          block_password_view?: boolean;
          block_password_save?: boolean;
          block_extension_pages?: boolean;
          block_translation?: boolean;
          block_devtools?: boolean;
          save_passkeys?: boolean;
          local_network?: {
            blocked: boolean;
            allowed_ports: string;
          };
          taskbar_icon?: string | null;
          ui_language?: string | null;
          tls_cipher_blocklist?: string | null;
          secure_dns?: {
            mode: "off";
          } | {
            mode: "secure";
            server: string;
          };
        };
        net?: {
          webrtc_mode?: unknown;
          loopback_protection?: unknown;
        };
        start_mode?: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
        start_urls?: string[];
        open_account_pages?: boolean;
        homepage?: string | null;
        launch_args?: string[];
        extension_set_id?: string | null;
        storage_options?: {
          cookies?: boolean;
          local_storage?: boolean;
          indexed_db?: boolean;
          service_workers?: boolean;
          history?: boolean;
          passwords?: boolean;
          bookmarks?: boolean;
          extensions?: boolean;
          extension_data?: boolean;
          cache?: boolean;
          [key: string]: boolean | undefined;
        };
        clear_on_close?: {
          cookies?: boolean;
          local_storage?: boolean;
          indexed_db?: boolean;
          service_workers?: boolean;
          history?: boolean;
          passwords?: boolean;
          bookmarks?: boolean;
          extensions?: boolean;
          extension_data?: boolean;
          cache?: boolean;
          [key: string]: boolean | undefined;
        };
        cache_dir_override?: string | null;
        camera_video?: string | null;
        accounts?: ({
          platform_url: string;
          username?: string | null;
          password?: string | null;
          totp_secret?: string | null;
          notes?: string | null;
          sort_order?: number;
          id?: string;
        })[];
        replace_fingerprint_overrides?: boolean;
        local_network_allowed_ports?: string;
        regenerate_fingerprint?: boolean;
        notes_append?: string;
        custom_no_sequence?: {
          mode: "increment" | "decrement" | "constant" | "random";
          start?: number;
          step?: number;
          prefix?: string;
          pad?: number;
        };
      };
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('PATCH', `/api/v1/profiles/batch`, undefined, body);
  }

  /**
   * Profile einer Gruppe zuordnen
   *
   * `POST /api/v1/profiles/batch/assign-group`
   */
  postProfilesBatchAssignGroup(body: {
      ids: string[];
      group_id: string;
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/profiles/batch/assign-group`, undefined, body);
  }

  /**
   * Proxys zuweisen: ein Proxy für alle, der Reihe nach oder zufällig, optional nur unbenutzte
   *
   * `POST /api/v1/profiles/batch/assign-proxy`
   */
  postProfilesBatchAssignProxy(body: {
      ids: string[];
      mode: "one" | "sequential" | "random";
      proxy_ids?: string[];
      only_unused?: boolean;
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/profiles/batch/assign-proxy`, undefined, body);
  }

  /**
   * Tags hinzufügen, entfernen oder ersetzen
   *
   * `POST /api/v1/profiles/batch/assign-tags`
   */
  postProfilesBatchAssignTags(body: {
      ids: string[];
      tag_ids: string[];
      mode: "add" | "remove" | "replace";
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/profiles/batch/assign-tags`, undefined, body);
  }

  /**
   * Lesezeichen für mehrere Profile hinzufügen, ersetzen oder leeren
   *
   * `POST /api/v1/profiles/batch/bookmarks`
   */
  postProfilesBatchBookmarks(body: {
      ids: string[];
      mode: "add" | "replace" | "clear";
      bookmarks?: ({
        title: string;
        url: string;
        folder?: string | null;
      })[];
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/profiles/batch/bookmarks`, undefined, body);
  }

  /**
   * Mehrere Profile in einem Vorgang klonen
   *
   * `POST /api/v1/profiles/batch/clone`
   */
  postProfilesBatchClone(body: {
      ids: string[];
      count?: number;
      name_pattern?: string;
      fingerprint?: "new" | "same";
      cookies?: boolean;
      proxy?: boolean;
      accounts?: boolean;
      storage?: boolean;
      group_id?: string | null;
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/profiles/batch/clone`, undefined, body);
  }

  /**
   * Dieselben Cookies in mehrere Profile importieren: je Profil vorgemerkt und im Hintergrund über den Browser eingespielt (laufende Profile sofort)
   *
   * `POST /api/v1/profiles/batch/cookies`
   */
  postProfilesBatchCookies(body: {
      ids: string[];
      cookies: unknown;
      format?: "auto" | "json" | "netscape" | "header" | "storage_state" | "base64";
      domain?: string;
      mode?: "merge" | "replace";
      ignore_errors?: boolean;
      skip_expired?: boolean;
    }): Promise<{
      format: string;
      received: number;
      results: ({
        id: string;
        no: null | number;
        ok: boolean;
        queued: number;
        error: null | string;
      })[];
    }> {
    return this.request('POST', `/api/v1/profiles/batch/cookies`, undefined, body);
  }

  /**
   * Cookies mehrerer Profile einschließlich vorgemerkter Importe löschen
   *
   * `POST /api/v1/profiles/batch/cookies/clear`
   */
  postProfilesBatchCookiesClear(body: {
      ids: string[];
    }): Promise<{
      succeeded: number;
      failed: number;
      results: ({
        id: string;
        ok: boolean;
        access: null | string;
        error: {
          code: string;
          message: string;
        } | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/profiles/batch/cookies/clear`, undefined, body);
  }

  /**
   * Cookies mehrerer Profile lesen (höchstens 100) und als ZIP mit einer Datei je Profil zurückgeben
   *
   * `POST /api/v1/profiles/batch/cookies/export`
   */
  postProfilesBatchCookiesExport(body: {
      ids: string[];
      format?: "json" | "netscape" | "header";
    }): Promise<{
      file_name: string;
      content_base64: string;
      results: ({
        id: string;
        no: null | number;
        count: null | number;
        error: null | string;
      })[];
    }> {
    return this.request('POST', `/api/v1/profiles/batch/cookies/export`, undefined, body);
  }

  /**
   * Mehrere Profile in den Papierkorb legen; Ergebnis je Profil
   *
   * `POST /api/v1/profiles/batch/delete`
   */
  postProfilesBatchDelete(body: {
      operation_id?: string;
      retry_failed?: boolean;
      ids: string[];
      permanent?: boolean;
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/profiles/batch/delete`, undefined, body);
  }

  /**
   * Profil über die fortlaufende Nummer abrufen
   *
   * `GET /api/v1/profiles/by-no/{no}`
   */
  getProfilesByNoNo(no: number): Promise<{
      id: string;
      no: number;
      compat_user_id: string;
      display_no: number;
      automatic_name?: boolean;
      custom_no: null | string;
      folder_key: string;
      name: string;
      notes: null | string;
      group: {
        id: string;
        name: string;
      } | null;
      tags: {
        id: string;
        name: string;
        color: string;
      }[];
      status: {
        id: string;
        name: string;
        color: string;
      } | null;
      pinned: boolean;
      color: null | string;
      engine: string;
      engine_version: string;
      engine_auto_update: boolean;
      engine_build_last_used: null | string;
      os: string;
      os_version: null | string;
      user_agent: null | string;
      fingerprint: {
        id: string;
        schema: number;
        overrides: Record<string, unknown>;
        seeds: {
          identity: number;
          canvas: number;
          webgl: number;
          audio: number;
          clientRects: number;
        };
      };
      proxy: {
        mode: string;
        proxy_id: null | string;
        group_id?: null | string;
        group_name?: null | string;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
        inline: {
          protocol: string;
          host: string | null;
          port: number | null;
          username: string | null;
          password_set: boolean;
          ssh_key_set: boolean;
          ssh_host_key?: string | null;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
        } | null;
      };
      ip_checker: null | string;
      browser_options: {
        block_images?: boolean;
        block_video?: boolean;
        block_audio?: boolean;
        block_notifications?: boolean;
        block_password_view?: boolean;
        block_password_save?: boolean;
        block_extension_pages?: boolean;
        block_translation?: boolean;
        block_devtools?: boolean;
        save_passkeys?: boolean;
        local_network?: {
          blocked: boolean;
          allowed_ports: string;
        };
        taskbar_icon?: string | null;
        ui_language?: string | null;
        tls_cipher_blocklist?: string | null;
        secure_dns?: {
          mode: "off";
        } | {
          mode: "secure";
          server: string;
        };
      };
      net: Record<string, unknown>;
      start_mode: string;
      start_urls: string[];
      open_account_pages: boolean;
      homepage: null | string;
      launch_args: string[];
      extension_set_id: null | string;
      storage_options: Record<string, boolean>;
      clear_on_close: Record<string, boolean>;
      cache_dir_override: null | string;
      camera_video: null | string;
      source: null | string;
      imported_from: null | string;
      runtime_state: string;
      accounts_count: number;
      created_at: number;
      created_by: string;
      updated_at: number;
      updated_by: string;
      last_opened_at: null | number;
      last_closed_at: null | number;
      last_exit_ip: null | string;
      last_exit_country: null | string;
      last_proxy_check: {
        ok: boolean;
        checked_at: number;
        error_class: null | string;
        error_code: null | string;
        protocol_detected: null | string;
        ipv4: null | string;
        ipv6: null | string;
        country: null | string;
        region: null | string;
        city: null | string;
        postal_code: null | string;
        latitude: null | number;
        longitude: null | number;
        accuracy_km: null | number;
        timezone: null | string;
        utc_offset: null | string;
        languages: string[];
        asn: null | number;
        as_org: null | string;
        latency_ms: {
          tcp: null | number;
          handshake: null | number;
          first_byte: null | number;
        };
        geo_source: null | string;
        duplicate_profiles: number;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
      } | null;
      row_version: number;
    }> {
    return this.request('GET', `/api/v1/profiles/by-no/${encodeURIComponent(String(no))}`, undefined, undefined);
  }

  /**
   * Profile als XLSX, CSV oder TXT exportieren (wieder importierbar, Spalten id/no für Aktualisierung); Passwörter nur mit secrets:read
   *
   * `POST /api/v1/profiles/export`
   */
  postProfilesExport(body: {
      offset?: number;
      limit?: number;
      ids?: string[];
      all?: boolean;
      format: "xlsx" | "csv" | "txt";
      include_secrets?: boolean;
    }): Promise<{
      total?: number;
      next_offset?: null | number;
      file_name: string;
      mime: string;
      count: number;
      content_base64: string;
    }> {
    return this.request('POST', `/api/v1/profiles/export`, undefined, body);
  }

  /**
   * Profile aus Datei anlegen oder über die Spalte id aktualisieren; Ergebnis je Zeile
   *
   * `POST /api/v1/profiles/import`
   */
  postProfilesImport(body: {
      offset?: number;
      limit?: number;
      file_name: string;
      content_base64: string;
      sheet?: string;
      mapping?: Record<string, "id" | "no" | "external_id" | "ip" | "name" | "custom_no" | "group" | "tags" | "status" | "notes" | "engine" | "engine_version" | "os" | "ua" | "resolution" | "platform" | "username" | "password" | "totp_secret" | "account_notes" | "cookie" | "proxytype" | "proxy" | "proxy_url" | "proxy_id" | "ip_checker" | "countrycode" | "regioncode" | "citycode" | "start_urls" | "extensions_set" | null>;
      duplicate_check?: "none" | "account" | "account_password" | "cookie";
      ignore_cookie_errors?: boolean;
      exclude_lines?: number[];
      defaults?: {
        group_id?: string | null;
        engine?: "chromium" | "firefox";
        engine_version?: string;
        os?: "windows" | "macos" | "linux" | "android" | "ios";
        tag_ids?: string[];
        tags?: string[];
        storage_options?: Record<string, boolean>;
      };
    }): Promise<{
      total?: number;
      next_offset?: null | number;
      created: number;
      updated: number;
      skipped: number;
      failed: number;
      results: ({
        line: number;
        status: string;
        id: null | string;
        no: null | number;
        error: {
          code: string;
          message: string;
        } | null;
        warnings: {
          code: string;
          message: string;
        }[];
        cookies: null | string;
      })[];
    }> {
    return this.request('POST', `/api/v1/profiles/import`, undefined, body);
  }

  /**
   * Profil-Import prüfen (CSV, XLSX, TXT): Spaltenerkennung, Vorschau je Zeile
   *
   * `POST /api/v1/profiles/import/preview`
   */
  postProfilesImportPreview(body: {
      offset?: number;
      limit?: number;
      file_name: string;
      content_base64: string;
      sheet?: string;
      mapping?: Record<string, "id" | "no" | "external_id" | "ip" | "name" | "custom_no" | "group" | "tags" | "status" | "notes" | "engine" | "engine_version" | "os" | "ua" | "resolution" | "platform" | "username" | "password" | "totp_secret" | "account_notes" | "cookie" | "proxytype" | "proxy" | "proxy_url" | "proxy_id" | "ip_checker" | "countrycode" | "regioncode" | "citycode" | "start_urls" | "extensions_set" | null>;
      duplicate_check?: "none" | "account" | "account_password" | "cookie";
      ignore_cookie_errors?: boolean;
      exclude_lines?: number[];
      defaults?: {
        group_id?: string | null;
        engine?: "chromium" | "firefox";
        engine_version?: string;
        os?: "windows" | "macos" | "linux" | "android" | "ios";
        tag_ids?: string[];
        tags?: string[];
        storage_options?: Record<string, boolean>;
      };
    }): Promise<{
      total?: number;
      next_offset?: null | number;
      kind: string;
      sheets: string[];
      sheet: string;
      fields: string[];
      columns: ({
        index: number;
        header: string;
        field: null | string;
      })[];
      extra_accounts: number;
      counts: {
        create: number;
        update: number;
        invalid: number;
        duplicate: number;
        excluded: number;
      };
      rows: ({
        line: number;
        action: string;
        status: string;
        issues: {
          code: string;
          message: string;
        }[];
        warnings: {
          code: string;
          message: string;
        }[];
        profile_id: null | string;
        name: string;
        group: null | string;
        tags: string[];
        engine: null | string;
        extension_set: null | string;
        proxy: null | string;
        accounts: number;
        first_account: null | string;
        cookies: number;
      })[];
    }> {
    return this.request('POST', `/api/v1/profiles/import/preview`, undefined, body);
  }

  /**
   * Import-Vorlage mit allen Spalten (XLSX mit Blatt „Zusatzkonten“, CSV oder TXT)
   *
   * `GET /api/v1/profiles/import/template`
   */
  getProfilesImportTemplate(query?: {
      format?: "xlsx" | "csv" | "txt";
    }): Promise<{
      file_name: string;
      mime: string;
      content_base64: string;
    }> {
    return this.request('GET', `/api/v1/profiles/import/template`, query, undefined);
  }

  /**
   * Profile als verschlüsseltes .adbprofile-Paket exportieren (Argon2id + XChaCha20-Poly1305): Einstellungen, Konten, Proxy, Cookies neutral, Browserdaten ohne Cache; unterstützte Windows-DPAPI-Schlüssel werden im Paket übertragen und beim Import neu geschützt, App-Bound-Daten werden ausgelassen
   *
   * `POST /api/v1/profiles/package/export`
   */
  postProfilesPackageExport(body: {
      ids: string[];
      password: string;
      target_path: string;
      include_cookies?: boolean;
      include_browser_data?: boolean;
    }): Promise<{
      path: string;
      size_bytes: number;
      sha256: string;
      profiles: ({
        id: string;
        no: number;
        name: string;
        cookies: null | number;
        files: number;
        warnings: string[];
        notices?: string[];
      })[];
    }> {
    return this.request('POST', `/api/v1/profiles/package/export`, undefined, body);
  }

  /**
   * Profile aus einem .adbprofile-Paket oder .adbbackup-Vollbackup importieren: neue ID und Nr., Fingerprint-Seeds erhalten, Cookies über den Browser eingespielt; on_conflict: new (Standard), skip oder replace (vorhandenes Profil in den Papierkorb)
   *
   * `POST /api/v1/profiles/package/import`
   */
  postProfilesPackageImport(body: {
      path: string;
      password: string;
      on_conflict?: "new" | "skip" | "replace";
      decisions?: Record<string, "new" | "skip" | "replace">;
    }): Promise<{
      kind: string;
      results: ({
        source_no: number;
        source_display_no?: number;
        source_name: string;
        status: string;
        id: null | string;
        no: null | number;
        display_no?: number;
        warnings: string[];
        error: null | string;
      })[];
      restored: {
        proxies: number;
        groups: number;
        tags: number;
        extensions: number;
        extension_sets: number;
        workflows: number;
        warnings: string[];
      } | null;
    }> {
    return this.request('POST', `/api/v1/profiles/package/import`, undefined, body);
  }

  /**
   * Inhalt eines .adbprofile-Pakets oder .adbbackup-Vollbackups anzeigen und bereits vorhandene Profile erkennen (ohne etwas einzuspielen)
   *
   * `POST /api/v1/profiles/package/preview`
   */
  postProfilesPackagePreview(body: {
      path: string;
      password: string;
    }): Promise<{
      kind: string;
      created_at: string;
      workflows: number;
      profiles: ({
        id: string;
        no: number;
        display_no?: number;
        name: string;
        existing: {
          id: string;
          no: number;
          display_no?: number;
          name: string;
        } | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/profiles/package/preview`, undefined, body);
  }

  /**
   * Mehrere Profile nach Anzahl anlegen: Namensschema mit {NR}, {N}, {DATUM}, {LOGIN}, {ZUFALL:6}; eigener Fingerprint je Profil
   *
   * `POST /api/v1/profiles/quick-create`
   */
  postProfilesQuickCreate(body: {
      operation_id?: string;
      retry_failed?: boolean;
      count: number;
      balance_gpu?: boolean;
      name_pattern?: string;
      template_id?: string;
      template?: {
        rpa_pending?: boolean;
        extension_defaults?: boolean;
        extension_default_exclusions?: string[];
        notes?: string | null;
        group_id?: string | null;
        group_name?: string;
        tag_ids?: string[];
        tags?: string[];
        status_id?: string | null;
        pinned?: boolean;
        color?: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string | null;
        custom_no?: string | null;
        engine?: "chromium" | "firefox";
        engine_version?: string;
        engine_auto_update?: boolean;
        os?: "windows" | "macos" | "linux" | "android" | "ios";
        os_version?: string | null;
        user_agent?: string | null;
        fingerprint_overrides?: {
          hardware_concurrency?: unknown;
          device_memory?: unknown;
          screen?: unknown;
          fonts?: unknown;
          webgl?: unknown;
          webgl_config?: unknown;
          webgpu?: unknown;
          canvas?: unknown;
          webgl_image?: unknown;
          audio?: unknown;
          client_rects?: unknown;
          media_devices?: unknown;
          media_devices_num?: unknown;
          speech_switch?: unknown;
          battery?: unknown;
          gpu?: unknown;
          languages_auto?: unknown;
          languages?: unknown;
          timezone_auto?: unknown;
          timezone?: unknown;
          location?: unknown;
          location_switch?: unknown;
          latitude?: unknown;
          longitude?: unknown;
          accuracy?: unknown;
          do_not_track?: unknown;
          device_name_switch?: unknown;
          device_name?: unknown;
          mac_address_config?: unknown;
        };
        proxy?: {
          ssh_private_key?: string | null;
          ssh_key_passphrase?: string | null;
          mode: "none" | "ref" | "inline";
          proxy_id?: string | null;
          proxy_group_id?: string | null;
          ssh_host_key?: string | null;
          protocol?: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
          host?: string;
          port?: number;
          username?: string | null;
          password?: string | null;
        };
        ip_checker?: string | null;
        browser_options?: {
          block_images?: boolean;
          block_video?: boolean;
          block_audio?: boolean;
          block_notifications?: boolean;
          block_password_view?: boolean;
          block_password_save?: boolean;
          block_extension_pages?: boolean;
          block_translation?: boolean;
          block_devtools?: boolean;
          save_passkeys?: boolean;
          local_network?: {
            blocked: boolean;
            allowed_ports: string;
          };
          taskbar_icon?: string | null;
          ui_language?: string | null;
          tls_cipher_blocklist?: string | null;
          secure_dns?: {
            mode: "off";
          } | {
            mode: "secure";
            server: string;
          };
        };
        net?: {
          webrtc_mode?: unknown;
          loopback_protection?: unknown;
        };
        start_mode?: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
        start_urls?: string[];
        open_account_pages?: boolean;
        homepage?: string | null;
        launch_args?: string[];
        extension_set_id?: string | null;
        storage_options?: {
          cookies?: boolean;
          local_storage?: boolean;
          indexed_db?: boolean;
          service_workers?: boolean;
          history?: boolean;
          passwords?: boolean;
          bookmarks?: boolean;
          extensions?: boolean;
          extension_data?: boolean;
          cache?: boolean;
          [key: string]: boolean | undefined;
        };
        clear_on_close?: {
          cookies?: boolean;
          local_storage?: boolean;
          indexed_db?: boolean;
          service_workers?: boolean;
          history?: boolean;
          passwords?: boolean;
          bookmarks?: boolean;
          extensions?: boolean;
          extension_data?: boolean;
          cache?: boolean;
          [key: string]: boolean | undefined;
        };
        cache_dir_override?: string | null;
        camera_video?: string | null;
        fingerprint_seeds?: {
          identity: number;
          canvas: number;
          webgl: number;
          audio: number;
          clientRects: number;
        };
        accounts?: ({
          platform_url: string;
          username?: string | null;
          password?: string | null;
          totp_secret?: string | null;
          notes?: string | null;
          sort_order?: number;
        })[];
        imported_from?: string | null;
      };
      proxy?: {
        mode: "none" | "one" | "sequential" | "random" | "group";
        proxy_ids?: string[];
        proxy_group_id?: string;
        only_unused?: boolean;
      };
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/profiles/quick-create`, undefined, body);
  }

  /**
   * Proxy-Datenverbrauch je Profil: heute, 7 Tage, 30 Tage
   *
   * `GET /api/v1/profiles/traffic`
   */
  getProfilesTraffic(query?: {
      id?: string;
      days?: number;
    }): Promise<{
      items: {
        id: string;
        today: {
          up: number;
          down: number;
        };
        week: {
          up: number;
          down: number;
        };
        month: {
          up: number;
          down: number;
        };
      }[];
      days?: {
        day: string;
        up: number;
        down: number;
      }[];
    }> {
    return this.request('GET', `/api/v1/profiles/traffic`, query, undefined);
  }

  /**
   * Profil mit Konten (Passwörter maskiert) abrufen
   *
   * `GET /api/v1/profiles/{id}`
   */
  getProfilesId(id: string): Promise<{
      id: string;
      no: number;
      compat_user_id: string;
      display_no: number;
      automatic_name?: boolean;
      custom_no: null | string;
      folder_key: string;
      name: string;
      notes: null | string;
      group: {
        id: string;
        name: string;
      } | null;
      tags: {
        id: string;
        name: string;
        color: string;
      }[];
      status: {
        id: string;
        name: string;
        color: string;
      } | null;
      pinned: boolean;
      color: null | string;
      engine: string;
      engine_version: string;
      engine_auto_update: boolean;
      engine_build_last_used: null | string;
      os: string;
      os_version: null | string;
      user_agent: null | string;
      fingerprint: {
        id: string;
        schema: number;
        overrides: Record<string, unknown>;
        seeds: {
          identity: number;
          canvas: number;
          webgl: number;
          audio: number;
          clientRects: number;
        };
      };
      proxy: {
        mode: string;
        proxy_id: null | string;
        group_id?: null | string;
        group_name?: null | string;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
        inline: {
          protocol: string;
          host: string | null;
          port: number | null;
          username: string | null;
          password_set: boolean;
          ssh_key_set: boolean;
          ssh_host_key?: string | null;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
        } | null;
      };
      ip_checker: null | string;
      browser_options: {
        block_images?: boolean;
        block_video?: boolean;
        block_audio?: boolean;
        block_notifications?: boolean;
        block_password_view?: boolean;
        block_password_save?: boolean;
        block_extension_pages?: boolean;
        block_translation?: boolean;
        block_devtools?: boolean;
        save_passkeys?: boolean;
        local_network?: {
          blocked: boolean;
          allowed_ports: string;
        };
        taskbar_icon?: string | null;
        ui_language?: string | null;
        tls_cipher_blocklist?: string | null;
        secure_dns?: {
          mode: "off";
        } | {
          mode: "secure";
          server: string;
        };
      };
      net: Record<string, unknown>;
      start_mode: string;
      start_urls: string[];
      open_account_pages: boolean;
      homepage: null | string;
      launch_args: string[];
      extension_set_id: null | string;
      storage_options: Record<string, boolean>;
      clear_on_close: Record<string, boolean>;
      cache_dir_override: null | string;
      camera_video: null | string;
      source: null | string;
      imported_from: null | string;
      runtime_state: string;
      accounts_count: number;
      created_at: number;
      created_by: string;
      updated_at: number;
      updated_by: string;
      last_opened_at: null | number;
      last_closed_at: null | number;
      last_exit_ip: null | string;
      last_exit_country: null | string;
      last_proxy_check: {
        ok: boolean;
        checked_at: number;
        error_class: null | string;
        error_code: null | string;
        protocol_detected: null | string;
        ipv4: null | string;
        ipv6: null | string;
        country: null | string;
        region: null | string;
        city: null | string;
        postal_code: null | string;
        latitude: null | number;
        longitude: null | number;
        accuracy_km: null | number;
        timezone: null | string;
        utc_offset: null | string;
        languages: string[];
        asn: null | number;
        as_org: null | string;
        latency_ms: {
          tcp: null | number;
          handshake: null | number;
          first_byte: null | number;
        };
        geo_source: null | string;
        duplicate_profiles: number;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
      } | null;
      row_version: number;
    } & {
      accounts: ({
        id: string;
        profile_id: string;
        platform_url: string;
        username: null | string;
        password_set: boolean;
        totp_set: boolean;
        notes: null | string;
        sort_order: number;
        created_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Profil bearbeiten; Kern und Betriebssystem sind nach der Anlage fest
   *
   * `PATCH /api/v1/profiles/{id}`
   */
  patchProfilesId(id: string, body: {
      name?: string;
      notes?: string | null;
      group_id?: string | null;
      group_name?: string;
      tag_ids?: string[];
      tags?: string[];
      status_id?: string | null;
      pinned?: boolean;
      color?: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string | null;
      custom_no?: string | null;
      engine?: "chromium" | "firefox";
      engine_version?: string;
      engine_auto_update?: boolean;
      os?: "windows" | "macos" | "linux" | "android" | "ios";
      os_version?: string | null;
      user_agent?: string | null;
      fingerprint_overrides?: {
        hardware_concurrency?: unknown;
        device_memory?: unknown;
        screen?: unknown;
        fonts?: unknown;
        webgl?: unknown;
        webgl_config?: unknown;
        webgpu?: unknown;
        canvas?: unknown;
        webgl_image?: unknown;
        audio?: unknown;
        client_rects?: unknown;
        media_devices?: unknown;
        media_devices_num?: unknown;
        speech_switch?: unknown;
        battery?: unknown;
        gpu?: unknown;
        languages_auto?: unknown;
        languages?: unknown;
        timezone_auto?: unknown;
        timezone?: unknown;
        location?: unknown;
        location_switch?: unknown;
        latitude?: unknown;
        longitude?: unknown;
        accuracy?: unknown;
        do_not_track?: unknown;
        device_name_switch?: unknown;
        device_name?: unknown;
        mac_address_config?: unknown;
      };
      proxy?: {
        ssh_private_key?: string | null;
        ssh_key_passphrase?: string | null;
        mode: "none" | "ref" | "inline";
        proxy_id?: string | null;
        proxy_group_id?: string | null;
        ssh_host_key?: string | null;
        protocol?: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
        host?: string;
        port?: number;
        username?: string | null;
        password?: string | null;
      };
      ip_checker?: string | null;
      browser_options?: {
        block_images?: boolean;
        block_video?: boolean;
        block_audio?: boolean;
        block_notifications?: boolean;
        block_password_view?: boolean;
        block_password_save?: boolean;
        block_extension_pages?: boolean;
        block_translation?: boolean;
        block_devtools?: boolean;
        save_passkeys?: boolean;
        local_network?: {
          blocked: boolean;
          allowed_ports: string;
        };
        taskbar_icon?: string | null;
        ui_language?: string | null;
        tls_cipher_blocklist?: string | null;
        secure_dns?: {
          mode: "off";
        } | {
          mode: "secure";
          server: string;
        };
      };
      net?: {
        webrtc_mode?: unknown;
        loopback_protection?: unknown;
      };
      start_mode?: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
      start_urls?: string[];
      open_account_pages?: boolean;
      homepage?: string | null;
      launch_args?: string[];
      extension_set_id?: string | null;
      storage_options?: {
        cookies?: boolean;
        local_storage?: boolean;
        indexed_db?: boolean;
        service_workers?: boolean;
        history?: boolean;
        passwords?: boolean;
        bookmarks?: boolean;
        extensions?: boolean;
        extension_data?: boolean;
        cache?: boolean;
        [key: string]: boolean | undefined;
      };
      clear_on_close?: {
        cookies?: boolean;
        local_storage?: boolean;
        indexed_db?: boolean;
        service_workers?: boolean;
        history?: boolean;
        passwords?: boolean;
        bookmarks?: boolean;
        extensions?: boolean;
        extension_data?: boolean;
        cache?: boolean;
        [key: string]: boolean | undefined;
      };
      cache_dir_override?: string | null;
      camera_video?: string | null;
      accounts?: ({
        platform_url: string;
        username?: string | null;
        password?: string | null;
        totp_secret?: string | null;
        notes?: string | null;
        sort_order?: number;
        id?: string;
      })[];
      fingerprint_seeds?: {
        identity: number;
        canvas: number;
        webgl: number;
        audio: number;
        clientRects: number;
      };
      row_version?: number;
      regenerate_fingerprint?: boolean;
    }, query?: {
      operation_id?: string;
    }): Promise<{
      id: string;
      no: number;
      compat_user_id: string;
      display_no: number;
      automatic_name?: boolean;
      custom_no: null | string;
      folder_key: string;
      name: string;
      notes: null | string;
      group: {
        id: string;
        name: string;
      } | null;
      tags: {
        id: string;
        name: string;
        color: string;
      }[];
      status: {
        id: string;
        name: string;
        color: string;
      } | null;
      pinned: boolean;
      color: null | string;
      engine: string;
      engine_version: string;
      engine_auto_update: boolean;
      engine_build_last_used: null | string;
      os: string;
      os_version: null | string;
      user_agent: null | string;
      fingerprint: {
        id: string;
        schema: number;
        overrides: Record<string, unknown>;
        seeds: {
          identity: number;
          canvas: number;
          webgl: number;
          audio: number;
          clientRects: number;
        };
      };
      proxy: {
        mode: string;
        proxy_id: null | string;
        group_id?: null | string;
        group_name?: null | string;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
        inline: {
          protocol: string;
          host: string | null;
          port: number | null;
          username: string | null;
          password_set: boolean;
          ssh_key_set: boolean;
          ssh_host_key?: string | null;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
        } | null;
      };
      ip_checker: null | string;
      browser_options: {
        block_images?: boolean;
        block_video?: boolean;
        block_audio?: boolean;
        block_notifications?: boolean;
        block_password_view?: boolean;
        block_password_save?: boolean;
        block_extension_pages?: boolean;
        block_translation?: boolean;
        block_devtools?: boolean;
        save_passkeys?: boolean;
        local_network?: {
          blocked: boolean;
          allowed_ports: string;
        };
        taskbar_icon?: string | null;
        ui_language?: string | null;
        tls_cipher_blocklist?: string | null;
        secure_dns?: {
          mode: "off";
        } | {
          mode: "secure";
          server: string;
        };
      };
      net: Record<string, unknown>;
      start_mode: string;
      start_urls: string[];
      open_account_pages: boolean;
      homepage: null | string;
      launch_args: string[];
      extension_set_id: null | string;
      storage_options: Record<string, boolean>;
      clear_on_close: Record<string, boolean>;
      cache_dir_override: null | string;
      camera_video: null | string;
      source: null | string;
      imported_from: null | string;
      runtime_state: string;
      accounts_count: number;
      created_at: number;
      created_by: string;
      updated_at: number;
      updated_by: string;
      last_opened_at: null | number;
      last_closed_at: null | number;
      last_exit_ip: null | string;
      last_exit_country: null | string;
      last_proxy_check: {
        ok: boolean;
        checked_at: number;
        error_class: null | string;
        error_code: null | string;
        protocol_detected: null | string;
        ipv4: null | string;
        ipv6: null | string;
        country: null | string;
        region: null | string;
        city: null | string;
        postal_code: null | string;
        latitude: null | number;
        longitude: null | number;
        accuracy_km: null | number;
        timezone: null | string;
        utc_offset: null | string;
        languages: string[];
        asn: null | number;
        as_org: null | string;
        latency_ms: {
          tcp: null | number;
          handshake: null | number;
          first_byte: null | number;
        };
        geo_source: null | string;
        duplicate_profiles: number;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
      } | null;
      row_version: number;
    }> {
    return this.request('PATCH', `/api/v1/profiles/${encodeURIComponent(String(id))}`, query, body);
  }

  /**
   * Profil in den Papierkorb legen; permanent=true löscht sofort endgültig (zusätzlich trash:manage)
   *
   * `DELETE /api/v1/profiles/{id}`
   */
  deleteProfilesId(id: string, query?: {
      permanent?: boolean;
    }): Promise<{
      id: string;
      state: string;
    }> {
    return this.request('DELETE', `/api/v1/profiles/${encodeURIComponent(String(id))}`, query, undefined);
  }

  /**
   * Plattformkonten eines Profils (Passwörter maskiert)
   *
   * `GET /api/v1/profiles/{id}/accounts`
   */
  getProfilesIdAccounts(id: string): Promise<{
      items: ({
        id: string;
        profile_id: string;
        platform_url: string;
        username: null | string;
        password_set: boolean;
        totp_set: boolean;
        notes: null | string;
        sort_order: number;
        created_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/accounts`, undefined, undefined);
  }

  /**
   * Plattformkonto anlegen
   *
   * `POST /api/v1/profiles/{id}/accounts`
   */
  postProfilesIdAccounts(id: string, body: {
      platform_url: string;
      username?: string | null;
      password?: string | null;
      totp_secret?: string | null;
      notes?: string | null;
      sort_order?: number;
    }): Promise<{
      id: string;
      profile_id: string;
      platform_url: string;
      username: null | string;
      password_set: boolean;
      totp_set: boolean;
      notes: null | string;
      sort_order: number;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/accounts`, undefined, body);
  }

  /**
   * Plattformkonto ändern; password/totp_secret null entfernt den Wert
   *
   * `PATCH /api/v1/profiles/{id}/accounts/{accountId}`
   */
  patchProfilesIdAccountsAccountid(id: string, accountId: string, body: {
      platform_url?: string;
      username?: string | null;
      password?: string | null;
      totp_secret?: string | null;
      notes?: string | null;
      sort_order?: number;
    }): Promise<{
      id: string;
      profile_id: string;
      platform_url: string;
      username: null | string;
      password_set: boolean;
      totp_set: boolean;
      notes: null | string;
      sort_order: number;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('PATCH', `/api/v1/profiles/${encodeURIComponent(String(id))}/accounts/${encodeURIComponent(String(accountId))}`, undefined, body);
  }

  /**
   * Plattformkonto löschen
   *
   * `DELETE /api/v1/profiles/{id}/accounts/{accountId}`
   */
  deleteProfilesIdAccountsAccountid(id: string, accountId: string): Promise<void> {
    return this.request('DELETE', `/api/v1/profiles/${encodeURIComponent(String(id))}/accounts/${encodeURIComponent(String(accountId))}`, undefined, undefined);
  }

  /**
   * Passwort im Klartext abrufen (wird protokolliert)
   *
   * `GET /api/v1/profiles/{id}/accounts/{accountId}/password`
   */
  getProfilesIdAccountsAccountidPassword(id: string, accountId: string): Promise<{
      password: string;
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/accounts/${encodeURIComponent(String(accountId))}/password`, undefined, undefined);
  }

  /**
   * Aktuellen 2FA-Code erzeugen
   *
   * `GET /api/v1/profiles/{id}/accounts/{accountId}/totp`
   */
  getProfilesIdAccountsAccountidTotp(id: string, accountId: string): Promise<{
      code: string;
      remaining_s: number;
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/accounts/${encodeURIComponent(String(accountId))}/totp`, undefined, undefined);
  }

  /**
   * Verwaltete Lesezeichen eines Profils
   *
   * `GET /api/v1/profiles/{id}/bookmarks`
   */
  getProfilesIdBookmarks(id: string): Promise<{
      items: ({
        title: string;
        url: string;
        folder: null | string;
      })[];
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/bookmarks`, undefined, undefined);
  }

  /**
   * Lesezeichen ersetzen; wirksam beim nächsten Start (eigene Lesezeichen im Browser bleiben erhalten)
   *
   * `PUT /api/v1/profiles/{id}/bookmarks`
   */
  putProfilesIdBookmarks(id: string, body: {
      bookmarks: ({
        title: string;
        url: string;
        folder?: string | null;
      })[];
    }, query?: {
      operation_id?: string;
    }): Promise<{
      items: ({
        title: string;
        url: string;
        folder: null | string;
      })[];
    }> {
    return this.request('PUT', `/api/v1/profiles/${encodeURIComponent(String(id))}/bookmarks`, query, body);
  }

  /**
   * Ausgewählte Anmeldefelder ausdrücklich im Gruppentresor speichern
   *
   * `POST /api/v1/profiles/{id}/browser-accounts/capture`
   */
  postProfilesIdBrowserAccountsCapture(id: string, body: {
      ticket: string;
      username_field: string | null;
      password_field: string;
      name: string;
      account_id?: string;
    }): Promise<{
      id: string;
      group_id: string;
      name: string;
      platform_url: string;
      username: string | null;
      password_set: boolean;
      totp_set: boolean;
      notes: string | null;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/browser-accounts/capture`, undefined, body);
  }

  /**
   * Ausgewählte Anmeldefelder mit einem passenden Gruppenkonto ausfüllen
   *
   * `POST /api/v1/profiles/{id}/browser-accounts/fill`
   */
  postProfilesIdBrowserAccountsFill(id: string, body: {
      ticket: string;
      username_field: string | null;
      password_field: string;
      account_id: string;
    }): Promise<{
      filled: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/browser-accounts/fill`, undefined, body);
  }

  /**
   * Anmeldefelder ohne Werte erfassen; Auswahl zwei Minuten gültig
   *
   * `POST /api/v1/profiles/{id}/browser-accounts/inspect`
   */
  postProfilesIdBrowserAccountsInspect(id: string, body: {
      target_id: string;
      origin: string;
      frame_id?: string;
      top_origin?: string;
    }): Promise<{
      ticket: string;
      origin: string;
      top_origin: string;
      frame_id: string;
      group_id: string;
      expires_at: number;
      fields: {
        id: string;
        label: string;
        type: string;
        autocomplete: string;
      }[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/browser-accounts/inspect`, undefined, body);
  }

  /**
   * Geöffnete HTTP-/HTTPS-Tabs für Gruppenkonten
   *
   * `GET /api/v1/profiles/{id}/browser-accounts/tabs`
   */
  getProfilesIdBrowserAccountsTabs(id: string): Promise<{
      items: {
        id: string;
        title: string;
        origin: string;
      }[];
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/browser-accounts/tabs`, undefined, undefined);
  }

  /**
   * HTTP-/HTTPS-Dokumente des ausgewählten Tabs
   *
   * `GET /api/v1/profiles/{id}/browser-accounts/tabs/{target}/frames`
   */
  getProfilesIdBrowserAccountsTabsTargetFrames(id: string, target: string): Promise<{
      top_origin: string;
      items: ({
        id: string;
        parent_id: string | null;
        origin: string;
        depth: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/browser-accounts/tabs/${encodeURIComponent(String(target))}/frames`, undefined, undefined);
  }

  /**
   * Temporäre Feldauswahl schließen
   *
   * `DELETE /api/v1/profiles/{id}/browser-accounts/{ticket}`
   */
  deleteProfilesIdBrowserAccountsTicket(id: string, ticket: string): Promise<void> {
    return this.request('DELETE', `/api/v1/profiles/${encodeURIComponent(String(id))}/browser-accounts/${encodeURIComponent(String(ticket))}`, undefined, undefined);
  }

  /**
   * Browserdaten eines gestoppten Profils löschen
   *
   * `POST /api/v1/profiles/{id}/cache/clear`
   */
  postProfilesIdCacheClear(id: string, body: {
      types: ("cookies" | "local_storage" | "indexed_db" | "service_workers" | "history" | "passwords" | "bookmarks" | "extensions" | "extension_data" | "cache")[];
      preserve_shader_cache?: boolean;
    }): Promise<{
      removed: string[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/cache/clear`, undefined, body);
  }

  /**
   * Profil klonen: neue ID und Nr.; Fingerprint neu (Standard) oder gleich; Cookies, Proxy, Konten und Browserdaten nur auf Wunsch
   *
   * `POST /api/v1/profiles/{id}/clone`
   */
  postProfilesIdClone(id: string, body: {
      count?: number;
      name_pattern?: string;
      fingerprint?: "new" | "same";
      cookies?: boolean;
      proxy?: boolean;
      accounts?: boolean;
      storage?: boolean;
      group_id?: string | null;
    }, query?: {
      operation_id?: string;
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/clone`, query, body);
  }

  /**
   * Status einer wartenden Cloud-Sitzungsübernahme lesen
   *
   * `GET /api/v1/profiles/{id}/cloud-session`
   */
  getProfilesIdCloudSession(id: string): Promise<{
      pending: false;
    } | {
      pending: true;
      tabs: number;
      history: number;
      documents: number;
      local_storage: number;
      indexed_db: number;
      bytes: number;
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/cloud-session`, undefined, undefined);
  }

  /**
   * Wartende Cloud-Sitzungsübernahme verwerfen
   *
   * `DELETE /api/v1/profiles/{id}/cloud-session`
   */
  deleteProfilesIdCloudSession(id: string): Promise<{
      ok: true;
    }> {
    return this.request('DELETE', `/api/v1/profiles/${encodeURIComponent(String(id))}/cloud-session`, undefined, undefined);
  }

  /**
   * Cookies eines Profils lesen (laufend über CDP, sonst über eine unsichtbare Wartungssitzung des Kerns)
   *
   * `GET /api/v1/profiles/{id}/cookies`
   */
  getProfilesIdCookies(id: string, query?: {
      format?: "json" | "netscape" | "header";
    }): Promise<{
      format: string;
      count: number;
      cookies: ({
        firefox?: {
          partition_key: string;
          partitioned: boolean;
          user_context_id: number;
        };
        name: string;
        value: string;
        domain: string;
        host_only: boolean;
        path: string;
        expires: null | number;
        http_only: boolean;
        secure: boolean;
        same_site: string;
        session: boolean;
        partition_key: {
          top_level_site: string;
          has_cross_site_ancestor: boolean;
        } | null;
        priority: null | string;
        source_scheme: null | string;
        source_port: null | number;
        creation: null | number;
        last_access: null | number;
      })[];
      content: string;
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/cookies`, query, undefined);
  }

  /**
   * Cookies importieren (JSON, Netscape, Name=Wert, Base64, storageState); Einspielen über den Browser, nie per Datei
   *
   * `PUT /api/v1/profiles/{id}/cookies`
   */
  putProfilesIdCookies(id: string, body: {
      cookies: unknown;
      format?: "auto" | "json" | "netscape" | "header" | "storage_state" | "base64";
      domain?: string;
      mode?: "merge" | "replace";
      ignore_errors?: boolean;
      skip_expired?: boolean;
    }, query?: {
      operation_id?: string;
    }): Promise<{
      format: string;
      encoding: string;
      received: number;
      imported: number;
      skipped_expired: number;
      errors: ({
        index: number;
        name: null | string;
        code: string;
        message: string;
      })[];
      state: string;
      access: null | string;
      failed: {
        name: string;
        domain: string;
        message: string;
      }[];
      held_for_start: number;
      pending_reason: null | string;
    }> {
    return this.request('PUT', `/api/v1/profiles/${encodeURIComponent(String(id))}/cookies`, query, body);
  }

  /**
   * Alle Cookies eines Profils löschen, auch noch nicht eingespielte Importe
   *
   * `DELETE /api/v1/profiles/{id}/cookies`
   */
  deleteProfilesIdCookies(id: string, query?: {
      operation_id?: string;
    }): Promise<{
      cleared: boolean;
      access: string;
    }> {
    return this.request('DELETE', `/api/v1/profiles/${encodeURIComponent(String(id))}/cookies`, query, undefined);
  }

  /**
   * Ausgewählte Cookies einschließlich vorgemerkter Kopien löschen
   *
   * `POST /api/v1/profiles/{id}/cookies/remove`
   */
  postProfilesIdCookiesRemove(id: string, body: {
      cookies: ({
        firefox?: {
          partition_key: string;
          partitioned: boolean;
          user_context_id: number;
        };
        name: string;
        value: string;
        domain: string;
        host_only: boolean;
        path: string;
        expires: null | number;
        http_only: boolean;
        secure: boolean;
        same_site: string;
        session: boolean;
        partition_key: {
          top_level_site: string;
          has_cross_site_ancestor: boolean;
        } | null;
        priority: null | string;
        source_scheme: null | string;
        source_port: null | number;
        creation: null | number;
        last_access: null | number;
      })[];
    }): Promise<{
      removed: number;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/cookies/remove`, undefined, body);
  }

  /**
   * Downloads eines Profils seit dem letzten Programmstart auflisten, neueste zuerst
   *
   * `GET /api/v1/profiles/{id}/downloads`
   */
  getProfilesIdDownloads(id: string): Promise<{
      tracking: boolean;
      items: ({
        id: string;
        profile_id: string;
        url: string;
        filename: string;
        state: "in_progress" | "completed" | "canceled";
        received_bytes: number | null;
        total_bytes: number | null;
        path: string | null;
        started_at: number;
        finished_at: number | null;
      })[];
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/downloads`, undefined, undefined);
  }

  /**
   * Inhalt eines abgeschlossenen Downloads abrufen
   *
   * `GET /api/v1/profiles/{id}/downloads/{downloadId}/content`
   */
  getProfilesIdDownloadsDownloadidContent(id: string, downloadId: string): Promise<ArrayBuffer> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/downloads/${encodeURIComponent(String(downloadId))}/content`, undefined, undefined, true);
  }

  /**
   * Zustand der Verschlüsselung ruhender Profildaten
   *
   * `GET /api/v1/profiles/{id}/encryption`
   */
  getProfilesIdEncryption(id: string): Promise<{
      enabled: boolean;
      phase: string;
      error: string | null;
      busy: boolean;
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/encryption`, undefined, undefined);
  }

  /**
   * Verschlüsselung ruhender Profildaten ändern
   *
   * `PUT /api/v1/profiles/{id}/encryption`
   */
  putProfilesIdEncryption(id: string, body: {
      enabled: boolean;
    }, query?: {
      operation_id?: string;
    }): Promise<{
      enabled: boolean;
      phase: string;
      error: string | null;
      busy: boolean;
    }> {
    return this.request('PUT', `/api/v1/profiles/${encodeURIComponent(String(id))}/encryption`, query, body);
  }

  /**
   * Profilschlüssel erneuern und ruhende Dateien ohne Klartextkopie neu verschlüsseln
   *
   * `POST /api/v1/profiles/{id}/encryption/rotate`
   */
  postProfilesIdEncryptionRotate(id: string, body: {
      confirm: true;
    }, query?: {
      operation_id?: string;
    }): Promise<{
      enabled: boolean;
      phase: string;
      error: string | null;
      busy: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/encryption/rotate`, query, body);
  }

  /**
   * Bereitschaft einer laufenden Profilsitzung für externe Weblinks
   *
   * `GET /api/v1/profiles/{id}/external-links`
   */
  getProfilesIdExternalLinks(id: string, query: {
      session_id: string;
    }): Promise<{
      available: boolean;
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/external-links`, query, undefined);
  }

  /**
   * Weblink in einer bestehenden Profilsitzung öffnen
   *
   * `POST /api/v1/profiles/{id}/external-links`
   */
  postProfilesIdExternalLinks(id: string, body: {
      session_id: string;
      url: string;
    }): Promise<{
      opened: true;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/external-links`, undefined, body);
  }

  /**
   * Aufgelöster Fingerprint eines Profils (Werte, die der Kern beim Start erhält) mit Konsistenzprüfung
   *
   * `GET /api/v1/profiles/{id}/fingerprint`
   */
  getProfilesIdFingerprint(id: string): Promise<{
      fingerprint: {
        reference: number;
        media_devices: {
          mode: "real" | "mask" | "custom";
          seed: number;
          counts: {
            audioinput: number;
            videoinput: number;
            audiooutput: number;
          } | null;
        };
        speech: {
          mode: "real" | "mask";
          seed: number;
        };
        device_identity: {
          name: null | string;
          mac: null | string;
        };
        webgpu: {
          mode: "match" | "real" | "off";
        };
        fonts: {
          mode: "auto" | "real" | "custom";
          families: string[] | null;
        };
        hardware_concurrency: {
          mode: "auto" | "real" | "custom";
          value: number;
        };
        device_memory: {
          mode: "auto" | "real" | "custom";
          value: number;
        };
        screen: {
          mode: "auto" | "real" | "custom";
          value: {
            width: number;
            height: number;
            avail_width: number;
            avail_height: number;
            color_depth: number;
            pixel_ratio: number;
          } | null;
        };
        webgl: {
          mode: "auto" | "real" | "custom";
          value: {
            vendor: string;
            renderer: string;
            architecture?: string | null;
            webgpu?: {
              vendor: string;
              device: string;
              description: string;
            };
          } | null;
        };
        noise: {
          canvas: number;
          webgl: number;
          audio: number;
          client_rects: number;
        };
      };
      issues: ({
        field: string;
        code: string;
        severity: "error" | "warning";
        message: string;
      })[];
      host: {
        windows_version?: "10" | "11" | null;
        cores: number;
        memory_gb: number;
        gpu_vendor: null | string;
        gpu_name: null | string;
        screen: {
          width: number;
          height: number;
        } | null;
      };
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/fingerprint`, undefined, undefined);
  }

  /**
   * Fingerprint mit geänderten Überschreibungen prüfen, ohne zu speichern
   *
   * `POST /api/v1/profiles/{id}/fingerprint/preview`
   */
  postProfilesIdFingerprintPreview(id: string, body: {
      fingerprint_overrides: {
        hardware_concurrency?: unknown;
        device_memory?: unknown;
        screen?: unknown;
        fonts?: unknown;
        webgl?: unknown;
        webgl_config?: unknown;
        webgpu?: unknown;
        canvas?: unknown;
        webgl_image?: unknown;
        audio?: unknown;
        client_rects?: unknown;
        media_devices?: unknown;
        media_devices_num?: unknown;
        speech_switch?: unknown;
        battery?: unknown;
        gpu?: unknown;
        languages_auto?: unknown;
        languages?: unknown;
        timezone_auto?: unknown;
        timezone?: unknown;
        location?: unknown;
        location_switch?: unknown;
        latitude?: unknown;
        longitude?: unknown;
        accuracy?: unknown;
        do_not_track?: unknown;
        device_name_switch?: unknown;
        device_name?: unknown;
        mac_address_config?: unknown;
      };
    }): Promise<{
      fingerprint: {
        reference: number;
        media_devices: {
          mode: "real" | "mask" | "custom";
          seed: number;
          counts: {
            audioinput: number;
            videoinput: number;
            audiooutput: number;
          } | null;
        };
        speech: {
          mode: "real" | "mask";
          seed: number;
        };
        device_identity: {
          name: null | string;
          mac: null | string;
        };
        webgpu: {
          mode: "match" | "real" | "off";
        };
        fonts: {
          mode: "auto" | "real" | "custom";
          families: string[] | null;
        };
        hardware_concurrency: {
          mode: "auto" | "real" | "custom";
          value: number;
        };
        device_memory: {
          mode: "auto" | "real" | "custom";
          value: number;
        };
        screen: {
          mode: "auto" | "real" | "custom";
          value: {
            width: number;
            height: number;
            avail_width: number;
            avail_height: number;
            color_depth: number;
            pixel_ratio: number;
          } | null;
        };
        webgl: {
          mode: "auto" | "real" | "custom";
          value: {
            vendor: string;
            renderer: string;
            architecture?: string | null;
            webgpu?: {
              vendor: string;
              device: string;
              description: string;
            };
          } | null;
        };
        noise: {
          canvas: number;
          webgl: number;
          audio: number;
          client_rects: number;
        };
      };
      issues: ({
        field: string;
        code: string;
        severity: "error" | "warning";
        message: string;
      })[];
      host: {
        windows_version?: "10" | "11" | null;
        cores: number;
        memory_gb: number;
        gpu_vendor: null | string;
        gpu_name: null | string;
        screen: {
          width: number;
          height: number;
        } | null;
      };
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/fingerprint/preview`, undefined, body);
  }

  /**
   * Fingerprint im laufenden Profil lokal messen und mit der Startkonfiguration vergleichen
   *
   * `POST /api/v1/profiles/{id}/fingerprint/report`
   */
  postProfilesIdFingerprintReport(id: string): Promise<{
      profile_id: string;
      session_id: string;
      measured_at: number;
      kernel: string;
      passed: number;
      failed: number;
      skipped: number;
      checks: ({
        id: string;
        label: string;
        status: "pass" | "fail" | "skip";
        expected: string;
        actual: string;
      })[];
      limitations: string[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/fingerprint/report`, undefined, undefined);
  }

  /**
   * Für ein Profil freigegebene Gruppenkonten
   *
   * `GET /api/v1/profiles/{id}/group-accounts`
   */
  getProfilesIdGroupAccounts(id: string): Promise<{
      group_id: string | null;
      items: ({
        id: string;
        group_id: string;
        name: string;
        platform_url: string;
        username: string | null;
        password_set: boolean;
        totp_set: boolean;
        notes: string | null;
        created_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/group-accounts`, undefined, undefined);
  }

  /**
   * Passwort eines aktuell freigegebenen Gruppenkontos abrufen
   *
   * `GET /api/v1/profiles/{id}/group-accounts/{accountId}/password`
   */
  getProfilesIdGroupAccountsAccountidPassword(id: string, accountId: string): Promise<{
      password: string;
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/group-accounts/${encodeURIComponent(String(accountId))}/password`, undefined, undefined);
  }

  /**
   * 2FA-Code eines aktuell freigegebenen Gruppenkontos abrufen
   *
   * `GET /api/v1/profiles/{id}/group-accounts/{accountId}/totp`
   */
  getProfilesIdGroupAccountsAccountidTotp(id: string, accountId: string): Promise<{
      code: string;
      remaining_s: number;
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/group-accounts/${encodeURIComponent(String(accountId))}/totp`, undefined, undefined);
  }

  /**
   * Profil sofort hart beenden
   *
   * `POST /api/v1/profiles/{id}/kill`
   */
  postProfilesIdKill(id: string): Promise<{
      profile_id: string;
      state: string;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/kill`, undefined, undefined);
  }

  /**
   * Gültige Live-Links eines Profils auflisten
   *
   * `GET /api/v1/profiles/{id}/live-links`
   */
  getProfilesIdLiveLinks(id: string): Promise<{
      items: {
        id: string;
        control: boolean;
        remote: boolean;
        viewers: number;
        created_at: number;
        expires_at: number;
      }[];
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/live-links`, undefined, undefined);
  }

  /**
   * Ablaufenden Link zur Live-Ansicht eines Profils erstellen
   *
   * `POST /api/v1/profiles/{id}/live-links`
   */
  postProfilesIdLiveLinks(id: string, body: {
      control?: boolean;
      expires_in_seconds?: number;
      remote?: boolean;
    }): Promise<{
      id: string;
      control: boolean;
      remote: boolean;
      viewers: number;
      created_at: number;
      expires_at: number;
      url: string;
      remote_url: string | null;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/live-links`, undefined, body);
  }

  /**
   * Live-Link sofort beenden
   *
   * `DELETE /api/v1/profiles/{id}/live-links/{linkId}`
   */
  deleteProfilesIdLiveLinksLinkid(id: string, linkId: string): Promise<{
      id: string;
      deleted: true;
    }> {
    return this.request('DELETE', `/api/v1/profiles/${encodeURIComponent(String(id))}/live-links/${encodeURIComponent(String(linkId))}`, undefined, undefined);
  }

  /**
   * Local-Storage-Einträge für eine explizite Origin setzen oder ersetzen
   *
   * `PUT /api/v1/profiles/{id}/local-storage`
   */
  putProfilesIdLocalStorage(id: string, body: {
      origin: string;
      entries: Record<string, string>;
      mode?: "merge" | "replace";
    }): Promise<{
      origin: string;
      written: number;
      mode: "merge" | "replace";
    }> {
    return this.request('PUT', `/api/v1/profiles/${encodeURIComponent(String(id))}/local-storage`, undefined, body);
  }

  /**
   * Local Storage für explizite Origins leeren
   *
   * `DELETE /api/v1/profiles/{id}/local-storage`
   */
  deleteProfilesIdLocalStorage(id: string, body: {
      origins: string[];
    }): Promise<{
      cleared: string[];
    }> {
    return this.request('DELETE', `/api/v1/profiles/${encodeURIComponent(String(id))}/local-storage`, undefined, body);
  }

  /**
   * Local Storage für explizite Origins ohne Abruf der Webseiten exportieren
   *
   * `POST /api/v1/profiles/{id}/local-storage/export`
   */
  postProfilesIdLocalStorageExport(id: string, body: {
      origins: string[];
    }): Promise<{
      origins: {
        origin: string;
        localStorage: {
          name: string;
          value: string;
        }[];
      }[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/local-storage/export`, undefined, body);
  }

  /**
   * Prüfen, ob ein Profil auf einer Webseite noch angemeldet ist
   *
   * `POST /api/v1/profiles/{id}/login-check`
   */
  postProfilesIdLoginCheck(id: string, body: {
      url: string;
      logged_in?: {
        url_contains?: string;
        text?: string;
        selector?: string;
      };
      logged_out?: {
        url_contains?: string;
        text?: string;
        selector?: string;
      };
      timeout_ms?: number;
      start_if_needed?: boolean;
    }): Promise<{
      state: "logged_in" | "logged_out" | "unknown";
      reason: string;
      final_url: string;
      title: string;
      checked_at: number;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/login-check`, undefined, body);
  }

  /**
   * Tab in den Vordergrund holen
   *
   * `POST /api/v1/profiles/{id}/page/activate`
   */
  postProfilesIdPageActivate(id: string, body: {
      target_id?: string;
    }): Promise<{
      target_id?: string;
      activated?: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/activate`, undefined, body);
  }

  /**
   * Rückfrage an den Nutzer stellen und auf die Antwort warten
   *
   * `POST /api/v1/profiles/{id}/page/ask-user`
   */
  postProfilesIdPageAskUser(id: string, body: {
      question?: string;
      details?: string;
      choices?: string[];
      allow_text?: boolean;
      request_id?: string;
      timeout_ms?: number;
    }): Promise<{
      request_id: string;
      status: "pending" | "answered" | "declined" | "expired";
      answer: null | string;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/ask-user`, undefined, body);
  }

  /**
   * Mehrere Seitenaktionen nacheinander ausführen
   *
   * `POST /api/v1/profiles/{id}/page/batch`
   */
  postProfilesIdPageBatch(id: string, body: {
      target_id?: string;
      actions: ({
        action: "navigate" | "click" | "click_at" | "type" | "fill_form" | "press" | "select" | "hover" | "scroll" | "wait" | "snapshot" | "markdown" | "text" | "screenshot" | "evaluate";
        target_id?: string;
        url?: string;
        selector?: string;
        ref?: string;
        x?: number;
        y?: number;
        button?: "left" | "right" | "middle";
        click_count?: number;
        modifiers?: ("Alt" | "Control" | "Meta" | "Shift")[];
        text?: string | string[];
        clear?: boolean;
        fields?: ({
          selector?: string;
          ref?: string;
          value: string | boolean | string[];
          clear?: boolean;
        })[];
        key?: string;
        values?: string[];
        frames?: string[];
        state?: "visible" | "hidden" | "attached" | "detached";
        duration_ms?: number;
        timeout_ms?: number;
        interactive_only?: boolean;
        max_elements?: number;
        max_chars?: number;
        main_only?: boolean;
        include_links?: boolean;
        format?: "text" | "markdown" | "png" | "jpeg";
        full_page?: boolean;
        quality?: number;
        expression?: string;
        wrap_untrusted?: boolean;
        humanized?: boolean;
        save_to_workspace?: boolean | string;
        file_path?: string;
      })[];
      stop_on_error?: boolean;
      wrap_untrusted?: boolean;
      humanized?: boolean;
      timeout_ms?: number;
    }): Promise<{
      target_id: string;
      ok: boolean;
      completed_steps: number;
      failed_steps: number;
      total_steps: number;
      stopped_early?: boolean;
      timed_out?: boolean;
      duration_ms?: number;
      manual_review_required?: boolean;
      results: Record<string, unknown>[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/batch`, undefined, body);
  }

  /**
   * Element im Tab anklicken
   *
   * `POST /api/v1/profiles/{id}/page/click`
   */
  postProfilesIdPageClick(id: string, body: {
      target_id?: string;
      selector?: string;
      ref?: string;
      humanized?: boolean;
    }): Promise<{
      target_id?: string;
      clicked?: string | boolean;
      selector?: string;
      ref?: string;
      humanized?: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/click`, undefined, body);
  }

  /**
   * Koordinaten im Tab anklicken
   *
   * `POST /api/v1/profiles/{id}/page/click-at`
   */
  postProfilesIdPageClickAt(id: string, body: {
      target_id?: string;
      x: number;
      y: number;
      button?: "left" | "right" | "middle";
      click_count?: number;
      modifiers?: ("Alt" | "Control" | "Meta" | "Shift")[];
      humanized?: boolean;
    }): Promise<{
      target_id: string;
      x: number;
      y: number;
      button: "left" | "right" | "middle";
      click_count: number;
      modifiers?: string[];
      humanized?: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/click-at`, undefined, body);
  }

  /**
   * Tab schließen
   *
   * `POST /api/v1/profiles/{id}/page/close`
   */
  postProfilesIdPageClose(id: string, body: {
      target_id: string;
    }): Promise<{
      target_id: string;
      closed: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/close`, undefined, body);
  }

  /**
   * Konsolenmeldungen des Tabs lesen
   *
   * `POST /api/v1/profiles/{id}/page/console-messages`
   */
  postProfilesIdPageConsoleMessages(id: string, body: {
      target_id?: string;
      level?: "all" | "log" | "info" | "warn" | "error" | "debug";
      limit?: number;
      clear?: boolean;
    }): Promise<{
      profile_id: string;
      target_id: string;
      collector_installed?: boolean;
      count: number;
      total?: number;
      total_buffered?: number;
      messages: Record<string, unknown>[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/console-messages`, undefined, body);
  }

  /**
   * Element im Tab doppelt anklicken
   *
   * `POST /api/v1/profiles/{id}/page/double-click`
   */
  postProfilesIdPageDoubleClick(id: string, body: {
      target_id?: string;
      frames?: string[];
      selector?: string;
      ref?: string;
    }): Promise<{
      target_id?: string;
      clicked?: boolean;
      selector?: string;
      ref?: string;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/double-click`, undefined, body);
  }

  /**
   * Element auf ein anderes Element ziehen
   *
   * `POST /api/v1/profiles/{id}/page/drag`
   */
  postProfilesIdPageDrag(id: string, body: {
      target_id?: string;
      frames?: string[];
      selector: string;
      target_selector: string;
      duration_ms?: number;
    }): Promise<{
      target_id?: string;
      dragged?: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/drag`, undefined, body);
  }

  /**
   * JavaScript-Ausdruck im Tab auswerten
   *
   * `POST /api/v1/profiles/{id}/page/evaluate`
   */
  postProfilesIdPageEvaluate(id: string, body: {
      target_id?: string;
      expression: string;
    }): Promise<{
      value?: unknown;
      undefined?: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/evaluate`, undefined, body);
  }

  /**
   * Daten eines Tabs nach Feldern und CSS-Selektoren auslesen
   *
   * `POST /api/v1/profiles/{id}/page/extract`
   */
  postProfilesIdPageExtract(id: string, body: {
      target_id?: string;
      fields?: Record<string, string | {
          selector?: string;
          attribute?: string;
          type?: "text" | "number" | "integer" | "boolean" | "url" | "html" | "date";
          multiple?: boolean;
          pattern?: string;
          required?: boolean;
          fields?: Record<string, unknown>;
        }>;
      root?: string;
      multiple?: boolean;
      limit?: number;
      include?: ("json_ld" | "meta" | "tables")[];
    }): Promise<{
      url: string;
      title: string;
      count: number;
      data: unknown;
      missing: string[];
      json_ld?: unknown[];
      meta?: Record<string, unknown>;
      tables?: unknown[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/extract`, undefined, body);
  }

  /**
   * Mehrere Formularfelder ausfüllen
   *
   * `POST /api/v1/profiles/{id}/page/fill-form`
   */
  postProfilesIdPageFillForm(id: string, body: {
      target_id?: string;
      fields: ({
        selector?: string;
        ref?: string;
        value: string | boolean | string[];
        clear?: boolean;
      })[];
    }): Promise<{
      target_id: string;
      filled: number;
      results: Record<string, unknown>[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/fill-form`, undefined, body);
  }

  /**
   * Text oder Elemente im Tab finden
   *
   * `POST /api/v1/profiles/{id}/page/find`
   */
  postProfilesIdPageFind(id: string, body: {
      target_id?: string;
      text?: string;
      role?: string;
      label?: string;
      placeholder?: string;
      selector?: string;
      limit?: number;
    }): Promise<{
      target_id: string;
      count?: number;
      matches: Record<string, unknown>[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/find`, undefined, body);
  }

  /**
   * JavaScript-Dialog annehmen oder abbrechen
   *
   * `POST /api/v1/profiles/{id}/page/handle-dialog`
   */
  postProfilesIdPageHandleDialog(id: string, body: {
      target_id?: string;
      accept: boolean;
      prompt_text?: string;
    }): Promise<{
      target_id?: string;
      handled?: boolean;
      accepted?: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/handle-dialog`, undefined, body);
  }

  /**
   * Im Tab vor, zurück oder neu laden
   *
   * `POST /api/v1/profiles/{id}/page/history`
   */
  postProfilesIdPageHistory(id: string, body: {
      target_id?: string;
      direction: "back" | "forward" | "reload";
    }): Promise<{
      target_id?: string;
      direction?: string;
      url?: string;
      title?: string;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/history`, undefined, body);
  }

  /**
   * Maus über ein Element bewegen
   *
   * `POST /api/v1/profiles/{id}/page/hover`
   */
  postProfilesIdPageHover(id: string, body: {
      target_id?: string;
      frames?: string[];
      selector?: string;
      ref?: string;
    }): Promise<{
      target_id?: string;
      hovered?: boolean;
      selector?: string;
      ref?: string;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/hover`, undefined, body);
  }

  /**
   * HTML des Tabs oder eines Elements lesen
   *
   * `POST /api/v1/profiles/{id}/page/html`
   */
  postProfilesIdPageHtml(id: string, body: {
      target_id?: string;
      selector?: string;
      max_chars?: number;
      wrap_untrusted?: boolean;
    }): Promise<{
      target_id: string;
      selector?: string;
      html: string;
      truncated: boolean;
      untrusted_wrapped?: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/html`, undefined, body);
  }

  /**
   * Element in einem Frame anklicken
   *
   * `POST /api/v1/profiles/{id}/page/iframe-click`
   */
  postProfilesIdPageIframeClick(id: string, body: {
      target_id?: string;
      frames?: string[];
      iframe_selector: string;
      selector: string;
    }): Promise<{
      target_id?: string;
      clicked?: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/iframe-click`, undefined, body);
  }

  /**
   * Offene Tabs auflisten
   *
   * `POST /api/v1/profiles/{id}/page/list`
   */
  postProfilesIdPageList(id: string, body: Record<string, never>): Promise<{
      tabs: {
        target_id: string;
        id?: string;
        type?: string;
        title?: string;
        url: string;
      }[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/list`, undefined, body);
  }

  /**
   * Gespeicherten Login im Tab ausfüllen und absenden
   *
   * `POST /api/v1/profiles/{id}/page/login`
   */
  postProfilesIdPageLogin(id: string, body: {
      target_id?: string;
      account_id?: string;
      submit?: boolean;
      timeout_ms?: number;
    }): Promise<{
      target_id: string;
      origin?: string;
      account_id: string;
      account_name?: string;
      username?: null | string;
      steps: ("username" | "password")[];
      submitted: boolean;
      password_field_visible: boolean;
      totp_available: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/login`, undefined, body);
  }

  /**
   * Passende gespeicherte Logins für den Tab auflisten
   *
   * `POST /api/v1/profiles/{id}/page/login-accounts`
   */
  postProfilesIdPageLoginAccounts(id: string, body: {
      target_id?: string;
    }): Promise<{
      target_id: string;
      origin: string;
      accounts: ({
        id: string;
        source: "profile" | "group";
        group_id?: null | string;
        name: string;
        platform_url: string;
        username?: null | string;
        password_set: boolean;
        totp_set: boolean;
      })[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/login-accounts`, undefined, body);
  }

  /**
   * Profil sichtbar zur manuellen Prüfung öffnen
   *
   * `POST /api/v1/profiles/{id}/page/manual-review`
   */
  postProfilesIdPageManualReview(id: string, body: {
      target_id?: string;
      url?: string;
    }): Promise<{
      profile_id: string;
      paused?: boolean;
      target_id?: null | string;
      url?: null | string;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/manual-review`, undefined, body);
  }

  /**
   * Tab-Inhalt als Markdown lesen
   *
   * `POST /api/v1/profiles/{id}/page/markdown`
   */
  postProfilesIdPageMarkdown(id: string, body: {
      target_id?: string;
      selector?: string;
      main_only?: boolean;
      include_links?: boolean;
      max_chars?: number;
      wrap_untrusted?: boolean;
      save_to_workspace?: boolean | string;
      file_path?: string;
    }): Promise<unknown> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/markdown`, undefined, body);
  }

  /**
   * Tab zu einer Adresse navigieren und auf das Laden warten
   *
   * `POST /api/v1/profiles/{id}/page/navigate`
   */
  postProfilesIdPageNavigate(id: string, body: {
      target_id?: string;
      url: string;
      timeout_ms?: number;
    }): Promise<{
      url: string;
      title: string;
      status?: number;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/navigate`, undefined, body);
  }

  /**
   * Netzwerkverkehr des Tabs als HAR-Datei aufzeichnen
   *
   * `POST /api/v1/profiles/{id}/page/network-record`
   */
  postProfilesIdPageNetworkRecord(id: string, body: {
      target_id?: string;
      action: "start" | "status" | "stop";
      url_contains?: string;
      include_bodies?: boolean;
      include_secrets?: boolean;
      max_entries?: number;
      save_to_workspace?: string;
    }): Promise<{
      recordings?: Record<string, unknown>[];
      target_id?: string;
      recording?: boolean;
      started_at?: number;
      entries?: number;
      dropped?: number;
      include_bodies?: boolean;
      hidden?: number;
      bytes?: number;
      saved_path?: string;
      har?: Record<string, unknown>;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/network-record`, undefined, body);
  }

  /**
   * Netzwerkanfragen des Tabs auflisten
   *
   * `POST /api/v1/profiles/{id}/page/network-requests`
   */
  postProfilesIdPageNetworkRequests(id: string, body: {
      target_id?: string;
      url_filter?: string;
      resource_type?: string;
      limit?: number;
      clear?: boolean;
    }): Promise<{
      profile_id: string;
      target_id: string;
      collector_installed?: boolean;
      count: number;
      total?: number;
      total_buffered?: number;
      requests: Record<string, unknown>[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/network-requests`, undefined, body);
  }

  /**
   * Neuen Tab mit einer Adresse öffnen
   *
   * `POST /api/v1/profiles/{id}/page/open`
   */
  postProfilesIdPageOpen(id: string, body: {
      url: string;
    }): Promise<{
      target_id: string;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/open`, undefined, body);
  }

  /**
   * Tab als PDF ausgeben
   *
   * `POST /api/v1/profiles/{id}/page/pdf`
   */
  postProfilesIdPagePdf(id: string, body: {
      target_id?: string;
      landscape?: boolean;
      print_background?: boolean;
      scale?: number;
      paper_width_in?: number;
      paper_height_in?: number;
      page_ranges?: string;
      save_to_workspace?: string;
    }): Promise<unknown> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/pdf`, undefined, body);
  }

  /**
   * Element im sichtbaren Browser vom Nutzer anklicken lassen
   *
   * `POST /api/v1/profiles/{id}/page/pick-element`
   */
  postProfilesIdPagePickElement(id: string, body: {
      target_id?: string;
      instruction?: string;
      timeout_ms?: number;
    }): Promise<{
      target_id: string;
      selector: string;
      frames: string[];
      tag: string;
      text: string;
      attributes?: Record<string, unknown>;
      rect?: {
        x?: number;
        y?: number;
        width?: number;
        height?: number;
      };
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/pick-element`, undefined, body);
  }

  /**
   * Taste oder Tastenkombination drücken
   *
   * `POST /api/v1/profiles/{id}/page/press-key`
   */
  postProfilesIdPagePressKey(id: string, body: {
      target_id?: string;
      key: string;
    }): Promise<{
      target_id?: string;
      key?: string;
      pressed?: string | boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/press-key`, undefined, body);
  }

  /**
   * Fenstergröße des Tabs ändern
   *
   * `POST /api/v1/profiles/{id}/page/resize`
   */
  postProfilesIdPageResize(id: string, body: {
      target_id?: string;
      width: number;
      height: number;
    }): Promise<{
      target_id: string;
      width: number;
      height: number;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/resize`, undefined, body);
  }

  /**
   * Seitenaktionen nach der manuellen Prüfung fortsetzen
   *
   * `POST /api/v1/profiles/{id}/page/resume`
   */
  postProfilesIdPageResume(id: string, body: {
      headless?: boolean;
    }): Promise<{
      profile_id: string;
      resumed?: boolean;
      paused?: boolean;
      target_id?: null | string;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/resume`, undefined, body);
  }

  /**
   * Status der manuellen Prüfung abfragen
   *
   * `POST /api/v1/profiles/{id}/page/review-status`
   */
  postProfilesIdPageReviewStatus(id: string, body: Record<string, never>): Promise<{
      profile_id: string;
      paused: boolean;
      review?: unknown;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/review-status`, undefined, body);
  }

  /**
   * Bildschirmfoto von Tab, ganzer Seite oder Element aufnehmen
   *
   * `POST /api/v1/profiles/{id}/page/screenshot`
   */
  postProfilesIdPageScreenshot(id: string, body: {
      target_id?: string;
      frames?: string[];
      full_page?: boolean;
      selector?: string;
      format?: "png" | "jpeg";
      quality?: number;
    }): Promise<{
      mime_type?: string;
      bytes?: number;
      data?: string;
      format?: string;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/screenshot`, undefined, body);
  }

  /**
   * Tab oder Element scrollen
   *
   * `POST /api/v1/profiles/{id}/page/scroll`
   */
  postProfilesIdPageScroll(id: string, body: {
      target_id?: string;
      selector?: string;
      ref?: string;
      x?: number;
      y?: number;
      humanized?: boolean;
    }): Promise<{
      x: number;
      y: number;
      humanized?: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/scroll`, undefined, body);
  }

  /**
   * Wert in einer Auswahlliste setzen
   *
   * `POST /api/v1/profiles/{id}/page/select`
   */
  postProfilesIdPageSelect(id: string, body: {
      target_id?: string;
      selector?: string;
      ref?: string;
      values: string[];
    }): Promise<{
      target_id?: string;
      values?: string[];
      selected?: string[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/select`, undefined, body);
  }

  /**
   * Kompakten Seitenaufbau mit Elementkennungen lesen
   *
   * `POST /api/v1/profiles/{id}/page/snapshot`
   */
  postProfilesIdPageSnapshot(id: string, body: {
      target_id?: string;
      interactive_only?: boolean;
      max_elements?: number;
      max_chars?: number;
      wrap_untrusted?: boolean;
      save_to_workspace?: boolean | string;
      file_path?: string;
    }): Promise<unknown> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/snapshot`, undefined, body);
  }

  /**
   * Sichtbaren Text eines Tabs lesen
   *
   * `POST /api/v1/profiles/{id}/page/text`
   */
  postProfilesIdPageText(id: string, body: {
      target_id?: string;
      format?: "text" | "markdown";
      selector?: string;
      main_only?: boolean;
      include_links?: boolean;
      max_chars?: number;
      wrap_untrusted?: boolean;
      save_to_workspace?: boolean | string;
      file_path?: string;
    }): Promise<unknown> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/text`, undefined, body);
  }

  /**
   * Text in ein Feld tippen
   *
   * `POST /api/v1/profiles/{id}/page/type`
   */
  postProfilesIdPageType(id: string, body: {
      target_id?: string;
      text: string;
      selector?: string;
      ref?: string;
      clear?: boolean;
      humanized?: boolean;
    }): Promise<{
      target_id?: string;
      typed?: number | boolean;
      value?: string;
      selector?: string;
      ref?: string;
      humanized?: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/type`, undefined, body);
  }

  /**
   * Hinterlegte Dateien in ein Dateifeld einsetzen
   *
   * `POST /api/v1/profiles/{id}/page/upload`
   */
  postProfilesIdPageUpload(id: string, body: {
      target_id?: string;
      frames?: string[];
      selector: string;
      uploads: {
        id: string;
        name: string;
        size: number;
        sha256: string;
        last_modified?: number;
      }[];
    }): Promise<{
      target_id?: string;
      uploaded?: number;
      files?: string[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/upload`, undefined, body);
  }

  /**
   * Auf Element oder Text warten
   *
   * `POST /api/v1/profiles/{id}/page/wait-for`
   */
  postProfilesIdPageWaitFor(id: string, body: {
      target_id?: string;
      selector?: string;
      text?: string[];
      state?: "visible" | "hidden" | "attached" | "detached";
      timeout_ms?: number;
    }): Promise<{
      matched?: boolean;
      selector?: string;
      text?: string;
      elapsed_ms?: number;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/wait-for`, undefined, body);
  }

  /**
   * Auf das Ende eines Downloads warten
   *
   * `POST /api/v1/profiles/{id}/page/wait-for-download`
   */
  postProfilesIdPageWaitForDownload(id: string, body: {
      download_id?: string;
      timeout_ms?: number;
      save_to_workspace?: string;
    }): Promise<{
      id: string;
      profile_id: string;
      url?: string;
      filename: string;
      state: "in_progress" | "completed" | "canceled";
      received_bytes?: null | number;
      total_bytes?: null | number;
      path?: null | string;
      started_at?: number;
      finished_at?: null | number;
      saved_path?: string;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/page/wait-for-download`, undefined, body);
  }

  /**
   * Offene Tabs (target_id, type, title, url) eines laufenden Profils abrufen
   *
   * `GET /api/v1/profiles/{id}/pages`
   */
  getProfilesIdPages(id: string): Promise<{
      profile_id: string;
      items: {
        target_id: string;
        type: string;
        title: string;
        url: string;
      }[];
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/pages`, undefined, undefined);
  }

  /**
   * Im Profil gespeicherte Passkeys ohne privaten Schlüssel
   *
   * `GET /api/v1/profiles/{id}/passkeys`
   */
  getProfilesIdPasskeys(id: string): Promise<{
      items: ({
        id: string;
        site: string;
        user_name: string | null;
        user_display_name: string | null;
        created_at: number;
        last_used_at: number | null;
      })[];
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/passkeys`, undefined, undefined);
  }

  /**
   * Gespeicherten Passkey aus dem Profil löschen
   *
   * `DELETE /api/v1/profiles/{id}/passkeys/{passkeyId}`
   */
  deleteProfilesIdPasskeysPasskeyid(id: string, passkeyId: string): Promise<void> {
    return this.request('DELETE', `/api/v1/profiles/${encodeURIComponent(String(id))}/passkeys/${encodeURIComponent(String(passkeyId))}`, undefined, undefined);
  }

  /**
   * Gespeicherte Profilverbindung ohne Browserstart prüfen; Ausgangs-IP und Land bei unveränderter Konfiguration speichern
   *
   * `POST /api/v1/profiles/{id}/proxy/test`
   */
  postProfilesIdProxyTest(id: string, body: {
      protocol?: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
    } | null, query?: {
      ip_checker?: string;
      detect_protocol?: boolean;
    }): Promise<{
      ok: boolean;
      checked_at: number;
      error_class: null | string;
      error_code: null | string;
      protocol_detected: null | string;
      ipv4: null | string;
      ipv6: null | string;
      country: null | string;
      region: null | string;
      city: null | string;
      postal_code: null | string;
      latitude: null | number;
      longitude: null | number;
      accuracy_km: null | number;
      timezone: null | string;
      utc_offset: null | string;
      languages: string[];
      asn: null | number;
      as_org: null | string;
      latency_ms: {
        tcp: null | number;
        handshake: null | number;
        first_byte: null | number;
      };
      geo_source: null | string;
      duplicate_profiles: number;
      credentials_redacted?: boolean;
      credentialsRedacted?: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/proxy/test`, query, body);
  }

  /**
   * Profil neu starten (laufende Sitzung beenden und anschließend neu öffnen)
   *
   * `POST /api/v1/profiles/{id}/restart`
   */
  postProfilesIdRestart(id: string, body: {
      headless?: boolean;
      headless_lightweight?: boolean;
      swiftshader_webgl?: boolean;
      profile_preset?: "default" | "automation_lean";
      renderer_process_limit?: number;
      process_priority?: "normal" | "below_normal" | "idle";
      fast_stop?: boolean;
      stop_grace_ms?: number;
      automation?: boolean;
      control_standby?: boolean;
      info_page_language?: "de" | "en";
      skip_proxy_check?: boolean;
      allow_country_change?: boolean;
      proxy_check_timeout_ms?: number;
      stop_on_disconnect?: boolean;
      disconnect_grace_seconds?: number;
      enable_live_proxy_switch?: boolean;
      urls?: string[];
      launch_args?: string[];
      force?: boolean;
    }): Promise<{
      profile_id: string;
      profile_no: number;
      display_no?: number;
      session_id: string;
      pid: number;
      debug_port: number;
      ws_endpoint: string;
      http: string;
      webdriver: null | string;
      kernel: {
        engine: string;
        version: string;
        build: string;
        source: string;
      };
      relay_port: null | number;
      exit_ip: null | string;
      proxy_country: null | string;
      passkeys_unavailable?: true;
      proxy_recovery?: "group" | "renewed";
      timezone: null | string;
      languages: string[];
      started_at: number;
      timings?: {
        request_id: null | string;
        profile_id: string;
        pid: null | number;
        outcome: "started" | "failed" | "cancelled";
        total_ms: number;
        phases: {
          api_request?: number;
          waiting_for_data?: number;
          waiting_for_capacity?: number;
          queued?: number;
          checking_account?: number;
          preparing_profile?: number;
          unlocking_profile?: number;
          preparing_browser?: number;
          maintenance_session?: number;
          checking_connection?: number;
          authorizing_start?: number;
          launching_browser?: number;
          waiting_for_window?: number;
          connecting_debugger?: number;
          finalizing_start?: number;
          cleanup?: number;
          response?: number;
        };
        breakdown?: {
          relay_setup_ms: number;
          proxy_check_ms: number;
          profile_prepare_ms: number;
          process_spawn_ms: number;
          cdp_ready_ms: number;
        };
        failed_phase?: string;
        error_code?: string;
      };
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/restart`, undefined, body);
  }

  /**
   * Laufzeitstatus eines Profils
   *
   * `GET /api/v1/profiles/{id}/runtime`
   */
  getProfilesIdRuntime(id: string): Promise<{
      profile_id: string;
      state: string;
      phase: "syncing_extensions";
      start_phase: null | string;
      start_request_id: null | string;
      start_cancel_requested: boolean;
      running: boolean;
      session: {
        profile_id: string;
        profile_no: number;
        display_no?: number;
        session_id: string;
        pid: number;
        debug_port: number;
        ws_endpoint: string;
        http: string;
        webdriver: null | string;
        kernel: {
          engine: string;
          version: string;
          build: string;
          source: string;
        };
        relay_port: null | number;
        exit_ip: null | string;
        proxy_country: null | string;
        passkeys_unavailable?: true;
        proxy_recovery?: "group" | "renewed";
        timezone: null | string;
        languages: string[];
        started_at: number;
      } | null;
      relay: {
        up: number;
        down: number;
        connections: number;
        failures: number;
      } | null;
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/runtime`, undefined, undefined);
  }

  /**
   * Upstream-Proxy eines laufenden Profils ohne Browser-Neustart im RAM umschalten
   *
   * `POST /api/v1/profiles/{id}/runtime/proxy`
   */
  postProfilesIdRuntimeProxy(id: string, body: {
      mode: "ref";
      proxy_id: string;
      persist?: boolean;
      close_connections?: boolean;
      clear_state?: boolean;
      reset_tabs?: boolean;
    } | {
      mode: "inline";
      protocol: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h";
      host: string;
      port: number;
      username?: string | null;
      password?: string | null;
      persist?: boolean;
      close_connections?: boolean;
      clear_state?: boolean;
      reset_tabs?: boolean;
    } | {
      mode: "none";
      persist?: boolean;
      close_connections?: boolean;
      clear_state?: boolean;
      reset_tabs?: boolean;
    }): Promise<{
      profile_id: string;
      mode: "ref" | "inline" | "none";
      proxy_id: null | string;
      relay_port: number;
      persisted: boolean;
      closed_connections: number;
      state_cleared: boolean;
      duration_ms: number;
      switched_at: number;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/runtime/proxy`, undefined, body);
  }

  /**
   * Gespeicherten Proxy des Profils prüfen und ohne Browser-Neustart in der laufenden Sitzung übernehmen; bei Proxygruppen einen anderen Proxy der Gruppe
   *
   * `POST /api/v1/profiles/{id}/runtime/proxy/apply`
   */
  postProfilesIdRuntimeProxyApply(id: string, body: {
      allow_country_change?: boolean;
    }): Promise<{
      profile_id: string;
      proxy_id: null | string;
      exit_ip: null | string;
      proxy_country: null | string;
      previous_country: null | string;
      closed_connections: number;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/runtime/proxy/apply`, undefined, body);
  }

  /**
   * Text mit einzelnen Tastendrücken in das aktive Feld des geöffneten Profils eintippen
   *
   * `POST /api/v1/profiles/{id}/runtime/type`
   */
  postProfilesIdRuntimeType(id: string, body: {
      text: string;
      speed?: "slow" | "normal" | "fast";
    }): Promise<{
      typed: number;
      duration_ms: number;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/runtime/type`, undefined, body);
  }

  /**
   * Laufendes Eintippen im geöffneten Profil abbrechen
   *
   * `DELETE /api/v1/profiles/{id}/runtime/type`
   */
  deleteProfilesIdRuntimeType(id: string): Promise<{
      cancelled: boolean;
    }> {
    return this.request('DELETE', `/api/v1/profiles/${encodeURIComponent(String(id))}/runtime/type`, undefined, undefined);
  }

  /**
   * Aktuellen 2FA-Code des zur Seite passenden Kontos in das Codefeld des geöffneten Profils eintippen
   *
   * `POST /api/v1/profiles/{id}/runtime/type-code`
   */
  postProfilesIdRuntimeTypeCode(id: string, body: {
      account_id?: string;
    }): Promise<{
      account_id: string;
      account: string;
      typed: number;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/runtime/type-code`, undefined, body);
  }

  /**
   * Session Storage geöffneter Tabs für explizite Origins exportieren
   *
   * `POST /api/v1/profiles/{id}/session-storage/export`
   */
  postProfilesIdSessionStorageExport(id: string, body: {
      origins: string[];
    }): Promise<{
      tabs: {
        target_id: string;
        origin: string;
        sessionStorage: {
          name: string;
          value: string;
        }[];
      }[];
      skipped_tabs: ({
        target_id: string;
        reason: "unavailable" | "origin_changed" | "storage_unavailable";
      })[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/session-storage/export`, undefined, body);
  }

  /**
   * Lokale Snapshots eines Profils (gerätegebunden, ohne Cache)
   *
   * `GET /api/v1/profiles/{id}/snapshots`
   */
  getProfilesIdSnapshots(id: string): Promise<{
      items: {
        id: string;
        profile_id: string;
        reason: string;
        file_name: string;
        size_bytes: number;
        engine_build: string;
        created_at: number;
        exists: boolean;
      }[];
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/snapshots`, undefined, undefined);
  }

  /**
   * Snapshot jetzt anlegen (Profil muss geschlossen sein)
   *
   * `POST /api/v1/profiles/{id}/snapshots`
   */
  postProfilesIdSnapshots(id: string, query?: {
      operation_id?: string;
    }): Promise<{
      id: string;
      profile_id: string;
      reason: string;
      file_name: string;
      size_bytes: number;
      engine_build: string;
      created_at: number;
      exists: boolean;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/snapshots`, query, undefined);
  }

  /**
   * Snapshot löschen
   *
   * `DELETE /api/v1/profiles/{id}/snapshots/{snapshotId}`
   */
  deleteProfilesIdSnapshotsSnapshotid(id: string, snapshotId: string, query?: {
      operation_id?: string;
    }): Promise<{
      id: string;
      removed: boolean;
    }> {
    return this.request('DELETE', `/api/v1/profiles/${encodeURIComponent(String(id))}/snapshots/${encodeURIComponent(String(snapshotId))}`, query, undefined);
  }

  /**
   * Snapshot wiederherstellen; vorher wird der aktuelle Stand gesichert, engine_build_last_used wird auf den Build des Snapshots gesetzt
   *
   * `POST /api/v1/profiles/{id}/snapshots/{snapshotId}/restore`
   */
  postProfilesIdSnapshotsSnapshotidRestore(id: string, snapshotId: string, query?: {
      operation_id?: string;
    }): Promise<{
      restored: {
        id: string;
        profile_id: string;
        reason: string;
        file_name: string;
        size_bytes: number;
        engine_build: string;
        created_at: number;
        exists: boolean;
      };
      safety: {
        id: string;
        profile_id: string;
        reason: string;
        file_name: string;
        size_bytes: number;
        engine_build: string;
        created_at: number;
        exists: boolean;
      };
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/snapshots/${encodeURIComponent(String(snapshotId))}/restore`, query, undefined);
  }

  /**
   * Profil starten: Relay, Proxy-Prüfung, Kern-Start; optional ohne API-Steuerung
   *
   * `POST /api/v1/profiles/{id}/start`
   */
  postProfilesIdStart(id: string, body: {
      headless?: boolean;
      headless_lightweight?: boolean;
      swiftshader_webgl?: boolean;
      profile_preset?: "default" | "automation_lean";
      renderer_process_limit?: number;
      process_priority?: "normal" | "below_normal" | "idle";
      fast_stop?: boolean;
      stop_grace_ms?: number;
      automation?: boolean;
      control_standby?: boolean;
      info_page_language?: "de" | "en";
      skip_proxy_check?: boolean;
      allow_country_change?: boolean;
      proxy_check_timeout_ms?: number;
      stop_on_disconnect?: boolean;
      disconnect_grace_seconds?: number;
      enable_live_proxy_switch?: boolean;
      urls?: string[];
      launch_args?: string[];
    }): Promise<{
      profile_id: string;
      profile_no: number;
      display_no?: number;
      session_id: string;
      pid: number;
      debug_port: number;
      ws_endpoint: string;
      http: string;
      webdriver: null | string;
      kernel: {
        engine: string;
        version: string;
        build: string;
        source: string;
      };
      relay_port: null | number;
      exit_ip: null | string;
      proxy_country: null | string;
      passkeys_unavailable?: true;
      proxy_recovery?: "group" | "renewed";
      timezone: null | string;
      languages: string[];
      started_at: number;
      timings?: {
        request_id: null | string;
        profile_id: string;
        pid: null | number;
        outcome: "started" | "failed" | "cancelled";
        total_ms: number;
        phases: {
          api_request?: number;
          waiting_for_data?: number;
          waiting_for_capacity?: number;
          queued?: number;
          checking_account?: number;
          preparing_profile?: number;
          unlocking_profile?: number;
          preparing_browser?: number;
          maintenance_session?: number;
          checking_connection?: number;
          authorizing_start?: number;
          launching_browser?: number;
          waiting_for_window?: number;
          connecting_debugger?: number;
          finalizing_start?: number;
          cleanup?: number;
          response?: number;
        };
        breakdown?: {
          relay_setup_ms: number;
          proxy_check_ms: number;
          profile_prepare_ms: number;
          process_spawn_ms: number;
          cdp_ready_ms: number;
        };
        failed_phase?: string;
        error_code?: string;
      };
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/start`, undefined, body);
  }

  /**
   * Profil regulär beenden (API oder Fensterverwaltung, nach Zeitlimit hart)
   *
   * `POST /api/v1/profiles/{id}/stop`
   */
  postProfilesIdStop(id: string, body: {
      fast_stop?: boolean;
      stop_grace_ms?: number;
    }): Promise<{
      profile_id: string;
      state: string;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/stop`, undefined, body);
  }

  /**
   * Playwright-kompatibles storageState (Cookies und optional Local Storage) exportieren
   *
   * `GET /api/v1/profiles/{id}/storage-state`
   */
  getProfilesIdStorageState(id: string, query?: {
      origins?: string;
    }): Promise<{
      cookies: ({
        name: string;
        value: string;
        domain: string;
        path: string;
        expires: number;
        httpOnly: boolean;
        secure: boolean;
        sameSite: "Strict" | "Lax" | "None";
      })[];
      origins: {
        origin: string;
        localStorage: {
          name: string;
          value: string;
        }[];
      }[];
    }> {
    return this.request('GET', `/api/v1/profiles/${encodeURIComponent(String(id))}/storage-state`, query, undefined);
  }

  /**
   * Playwright-kompatibles storageState (Cookies und Local Storage) importieren
   *
   * `PUT /api/v1/profiles/{id}/storage-state`
   */
  putProfilesIdStorageState(id: string, body: {
      cookies: ({
        name: string;
        value: string;
        domain: string;
        path: string;
        expires: number;
        httpOnly: boolean;
        secure: boolean;
        sameSite: "Strict" | "Lax" | "None";
      })[];
      origins?: {
        origin: string;
        localStorage: {
          name: string;
          value: string;
        }[];
      }[];
    }, query?: {
      mode?: "merge" | "replace";
      skip_expired?: boolean;
    }): Promise<{
      profile_id: string;
      mode: "merge" | "replace";
      cookies_received: number;
      cookies_imported: number;
      cookies_skipped_expired: number;
      cookies_state: string;
      origins_imported: number;
      local_storage_entries: number;
    }> {
    return this.request('PUT', `/api/v1/profiles/${encodeURIComponent(String(id))}/storage-state`, query, body);
  }

  /**
   * Webadresse mit Browser, Proxy und Cookies des Profils abrufen, ohne sichtbaren Tab
   *
   * `POST /api/v1/profiles/{id}/web-request`
   */
  postProfilesIdWebRequest(id: string, body: {
      url: string;
      method?: "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE";
      headers?: Record<string, string>;
      body?: string;
      body_base64?: string;
      follow_redirects?: boolean;
      max_bytes?: number;
      timeout_ms?: number;
      start_if_needed?: boolean;
    }): Promise<{
      url: string;
      status: number;
      status_text: string;
      headers: Record<string, string>;
      mime_type: string | null;
      encoding: "utf8" | "base64";
      body: string;
      bytes: number;
      truncated: boolean;
      redirects: {
        url: string;
        status: number;
      }[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/web-request`, undefined, body);
  }

  /**
   * Website-Speicher geöffneter Tabs und Frames mit Partitionenzuordnung exportieren
   *
   * `POST /api/v1/profiles/{id}/website-storage/export`
   */
  postProfilesIdWebsiteStorageExport(id: string, body: {
      origins: string[];
      kinds: ("local" | "session" | "indexeddb")[];
    }): Promise<{
      format: "adbr-website-storage-v1";
      documents: ({
        target_id: string;
        frame_id: string;
        parent_frame_id: string | null;
        top_level_origin: string | null;
        ancestor_origins: string[];
        origin: string;
        storage_key: string | null;
        data: Record<string, unknown>;
      })[];
      skipped_documents: ({
        target_id: string;
        frame_id: string | null;
        reason: string;
        value_type?: string;
      })[];
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/website-storage/export`, undefined, body);
  }

  /**
   * Eine neue IndexedDB-Datenbank aus einem Website-Speicherexport in ein geöffnetes Dokument importieren
   *
   * `POST /api/v1/profiles/{id}/website-storage/indexeddb/import`
   */
  postProfilesIdWebsiteStorageIndexeddbImport(id: string, body: {
      data: unknown;
      document_index: number;
      database_index: number;
      target_id: string;
      frame_id: string;
    }, query?: {
      operation_id?: string;
    }): Promise<{
      status: "imported" | "conflict" | "aborted" | "rejected" | "unknown";
      reason: string | null;
      records?: number;
    }> {
    return this.request('POST', `/api/v1/profiles/${encodeURIComponent(String(id))}/website-storage/indexeddb/import`, query, body);
  }

  /**
   * Proxys auflisten (Passwörter maskiert)
   *
   * `GET /api/v1/proxies`
   */
  getProxies(query?: {
      group_id?: string;
      check_status?: "unverified" | "passed" | "failed";
      sort?: "dsn" | "name" | "created_at" | "last_check_at" | "profile_count" | "group";
      order?: "asc" | "desc";
      search?: string;
      protocol?: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
      tag?: string;
      unused?: boolean;
      trash?: boolean;
      page?: number;
      limit?: number;
    }): Promise<{
      items: ({
        group_id: null | string;
        ssh_key_set: boolean;
        id: string;
        compat_proxy_id: null | string;
        name: null | string;
        protocol: string;
        host: null | string;
        port: null | number;
        username: null | string;
        password_set: boolean;
        change_ip_url: null | string;
        change_ip_cooldown_s: null | number;
        provider: null | string;
        provider_params: Record<string, string>;
        ip_checker: null | string;
        remark: null | string;
        tags: string[];
        last_check: {
          ok: boolean;
          checked_at: number;
          error_class: null | string;
          error_code: null | string;
          protocol_detected: null | string;
          ipv4: null | string;
          ipv6: null | string;
          country: null | string;
          region: null | string;
          city: null | string;
          postal_code: null | string;
          latitude: null | number;
          longitude: null | number;
          accuracy_km: null | number;
          timezone: null | string;
          utc_offset: null | string;
          languages: string[];
          asn: null | number;
          as_org: null | string;
          latency_ms: {
            tcp: null | number;
            handshake: null | number;
            first_byte: null | number;
          };
          geo_source: null | string;
          duplicate_profiles: number;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
        } | null;
        last_check_at: null | number;
        profile_count: number;
        created_at: number;
        updated_at: number;
        row_version: number;
        deleted_at: null | number;
        purge_after: null | number;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
      })[];
      total: number;
      page: number;
      limit: number;
    }> {
    return this.request('GET', `/api/v1/proxies`, query, undefined);
  }

  /**
   * Proxy anlegen
   *
   * `POST /api/v1/proxies`
   */
  postProxies(body: {
      group_id?: string | null;
      ssh_private_key?: string | null;
      ssh_key_passphrase?: string | null;
      name?: string | null;
      protocol: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
      host: string;
      port: number;
      username?: string | null;
      password?: string | null;
      change_ip_url?: string | null;
      change_ip_cooldown_s?: number | null;
      provider?: string | null;
      provider_params?: Record<string, string>;
      ip_checker?: string | null;
      remark?: string | null;
      tags?: string[];
    }): Promise<{
      group_id: null | string;
      ssh_key_set: boolean;
      id: string;
      compat_proxy_id: null | string;
      name: null | string;
      protocol: string;
      host: null | string;
      port: null | number;
      username: null | string;
      password_set: boolean;
      change_ip_url: null | string;
      change_ip_cooldown_s: null | number;
      provider: null | string;
      provider_params: Record<string, string>;
      ip_checker: null | string;
      remark: null | string;
      tags: string[];
      last_check: {
        ok: boolean;
        checked_at: number;
        error_class: null | string;
        error_code: null | string;
        protocol_detected: null | string;
        ipv4: null | string;
        ipv6: null | string;
        country: null | string;
        region: null | string;
        city: null | string;
        postal_code: null | string;
        latitude: null | number;
        longitude: null | number;
        accuracy_km: null | number;
        timezone: null | string;
        utc_offset: null | string;
        languages: string[];
        asn: null | number;
        as_org: null | string;
        latency_ms: {
          tcp: null | number;
          handshake: null | number;
          first_byte: null | number;
        };
        geo_source: null | string;
        duplicate_profiles: number;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
      } | null;
      last_check_at: null | number;
      profile_count: number;
      created_at: number;
      updated_at: number;
      row_version: number;
      deleted_at: null | number;
      purge_after: null | number;
      credentials_redacted?: boolean;
      credentialsRedacted?: boolean;
    }> {
    return this.request('POST', `/api/v1/proxies`, undefined, body);
  }

  /**
   * Proxys in den Papierkorb legen; zugeordnete Profile behalten die Zuordnung oder erhalten einen Ersatz
   *
   * `POST /api/v1/proxies/batch/delete`
   */
  postProxiesBatchDelete(body: {
      ids: string[];
      reassign_to?: string;
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/proxies/batch/delete`, undefined, body);
  }

  /**
   * Ausgewählte Proxys einer Gruppe zuordnen
   *
   * `POST /api/v1/proxies/batch/group`
   */
  postProxiesBatchGroup(body: {
      ids: string[];
      group_id: string | null;
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/proxies/batch/group`, undefined, body);
  }

  /**
   * Mehrere Proxys prüfen (höchstens 16 gleichzeitig)
   *
   * `POST /api/v1/proxies/batch/test`
   */
  postProxiesBatchTest(body: {
      ids: string[];
      ip_checker?: string | null;
    }): Promise<{
      results: ({
        id: string;
        ok: boolean;
        check: {
          ok: boolean;
          checked_at: number;
          error_class: null | string;
          error_code: null | string;
          protocol_detected: null | string;
          ipv4: null | string;
          ipv6: null | string;
          country: null | string;
          region: null | string;
          city: null | string;
          postal_code: null | string;
          latitude: null | number;
          longitude: null | number;
          accuracy_km: null | number;
          timezone: null | string;
          utc_offset: null | string;
          languages: string[];
          asn: null | number;
          as_org: null | string;
          latency_ms: {
            tcp: null | number;
            handshake: null | number;
            first_byte: null | number;
          };
          geo_source: null | string;
          duplicate_profiles: number;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
        } | null;
        error: {
          code: string;
          message: string;
        } | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/proxies/batch/test`, undefined, body);
  }

  /**
   * Verfügbare IP-Prüfdienste
   *
   * `GET /api/v1/proxies/checkers`
   */
  getProxiesCheckers(): Promise<{
      items: {
        id: string;
        name: string;
        ipv6: boolean;
      }[];
    }> {
    return this.request('GET', `/api/v1/proxies/checkers`, undefined, undefined);
  }

  /**
   * Proxy-Zeilen importieren; Ergebnis je Zeile, nichts wird still verworfen
   *
   * `POST /api/v1/proxies/import`
   */
  postProxiesImport(body: {
      text: string;
      default_protocol?: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
      columns?: string[];
      tags?: string[];
      group_id?: string | null;
      ip_checker?: string | null;
      skip_duplicates?: boolean;
      accept_ambiguous?: boolean;
    }, query?: {
      operation_id?: string;
    }): Promise<{
      lines: ({
        line: number;
        status: string;
        id: null | string;
        existing_id: null | string;
        error: null | string;
        warnings: string[];
      })[];
      created: number;
      duplicates: number;
      ambiguous: number;
      invalid: number;
    }> {
    return this.request('POST', `/api/v1/proxies/import`, query, body);
  }

  /**
   * Proxy-Zeilen erkennen und als Vorschau zurückgeben (ohne Speichern, ohne Passwörter)
   *
   * `POST /api/v1/proxies/parse`
   */
  postProxiesParse(body: {
      text: string;
      default_protocol?: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
      columns?: string[];
    }): Promise<{
      lines: ({
        line: number;
        status: string;
        error: null | string;
        warnings: string[];
        duplicate_of: null | string;
        proxy: {
          protocol: string;
          protocol_source: string;
          host: string;
          port: number;
          username: null | string;
          password_present: boolean;
          name: null | string;
          remark: null | string;
          change_ip_url: null | string;
          provider: null | string;
          provider_params: Record<string, string>;
          pattern: string;
        } | null;
        alternatives: ({
          protocol: string;
          protocol_source: string;
          host: string;
          port: number;
          username: null | string;
          password_present: boolean;
          name: null | string;
          remark: null | string;
          change_ip_url: null | string;
          provider: null | string;
          provider_params: Record<string, string>;
          pattern: string;
        })[];
      })[];
    }> {
    return this.request('POST', `/api/v1/proxies/parse`, undefined, body);
  }

  /**
   * Proxys aus dem Papierkorb sofort endgültig löschen (nur ohne zugeordnete Profile, auch keine im Papierkorb)
   *
   * `POST /api/v1/proxies/purge`
   */
  postProxiesPurge(body: {
      ids: string[];
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/proxies/purge`, undefined, body);
  }

  /**
   * Proxys aus dem Papierkorb wiederherstellen
   *
   * `POST /api/v1/proxies/restore`
   */
  postProxiesRestore(body: {
      ids: string[];
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/proxies/restore`, undefined, body);
  }

  /**
   * Proxys aus einer Benutzervorlage mit je einer eigenen dauerhaft gespeicherten Session erstellen; Platzhalter {session}, {country}, {index}
   *
   * `POST /api/v1/proxies/sticky`
   */
  postProxiesSticky(body: {
      proxy: {
        group_id?: string | null;
        ssh_private_key?: string | null;
        ssh_key_passphrase?: string | null;
        name?: string | null;
        protocol: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
        host: string;
        port: number;
        username?: string | null;
        password?: string | null;
        change_ip_url?: string | null;
        change_ip_cooldown_s?: number | null;
        provider?: string | null;
        provider_params?: Record<string, string>;
        ip_checker?: string | null;
        remark?: string | null;
        tags?: string[];
      };
      username_template: string;
      count: number;
      country?: string;
      session_prefix?: string;
    }): Promise<{
      items: ({
        group_id: null | string;
        ssh_key_set: boolean;
        id: string;
        compat_proxy_id: null | string;
        name: null | string;
        protocol: string;
        host: null | string;
        port: null | number;
        username: null | string;
        password_set: boolean;
        change_ip_url: null | string;
        change_ip_cooldown_s: null | number;
        provider: null | string;
        provider_params: Record<string, string>;
        ip_checker: null | string;
        remark: null | string;
        tags: string[];
        last_check: {
          ok: boolean;
          checked_at: number;
          error_class: null | string;
          error_code: null | string;
          protocol_detected: null | string;
          ipv4: null | string;
          ipv6: null | string;
          country: null | string;
          region: null | string;
          city: null | string;
          postal_code: null | string;
          latitude: null | number;
          longitude: null | number;
          accuracy_km: null | number;
          timezone: null | string;
          utc_offset: null | string;
          languages: string[];
          asn: null | number;
          as_org: null | string;
          latency_ms: {
            tcp: null | number;
            handshake: null | number;
            first_byte: null | number;
          };
          geo_source: null | string;
          duplicate_profiles: number;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
        } | null;
        last_check_at: null | number;
        profile_count: number;
        created_at: number;
        updated_at: number;
        row_version: number;
        deleted_at: null | number;
        purge_after: null | number;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
      })[];
    }> {
    return this.request('POST', `/api/v1/proxies/sticky`, undefined, body);
  }

  /**
   * Proxy-Angaben oder direkte Verbindung (mode=none) prüfen, ohne zu speichern; Protokoll optional automatisch erkennen
   *
   * `POST /api/v1/proxies/test`
   */
  postProxiesTest(body: {
      mode: "none";
      ip_checker?: string | null;
    } | {
      ssh_private_key?: string | null;
      ssh_key_passphrase?: string | null;
      ip_checker?: string | null;
      protocol?: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
      detect_protocol?: boolean;
      host: string;
      port: number;
      username?: string | null;
      password?: string | null;
      ssh_host_key?: string | null;
    }): Promise<{
      ok: boolean;
      checked_at: number;
      error_class: null | string;
      error_code: null | string;
      protocol_detected: null | string;
      ipv4: null | string;
      ipv6: null | string;
      country: null | string;
      region: null | string;
      city: null | string;
      postal_code: null | string;
      latitude: null | number;
      longitude: null | number;
      accuracy_km: null | number;
      timezone: null | string;
      utc_offset: null | string;
      languages: string[];
      asn: null | number;
      as_org: null | string;
      latency_ms: {
        tcp: null | number;
        handshake: null | number;
        first_byte: null | number;
      };
      geo_source: null | string;
      duplicate_profiles: number;
      credentials_redacted?: boolean;
      credentialsRedacted?: boolean;
    }> {
    return this.request('POST', `/api/v1/proxies/test`, undefined, body);
  }

  /**
   * Datenverbrauch je gespeichertem Proxy: heute, 7 Tage, 30 Tage
   *
   * `GET /api/v1/proxies/traffic`
   */
  getProxiesTraffic(query?: {
      id?: string;
      days?: number;
    }): Promise<{
      items: {
        id: string;
        today: {
          up: number;
          down: number;
        };
        week: {
          up: number;
          down: number;
        };
        month: {
          up: number;
          down: number;
        };
      }[];
      days?: {
        day: string;
        up: number;
        down: number;
      }[];
    }> {
    return this.request('GET', `/api/v1/proxies/traffic`, query, undefined);
  }

  /**
   * Proxy abrufen
   *
   * `GET /api/v1/proxies/{id}`
   */
  getProxiesId(id: string): Promise<{
      group_id: null | string;
      ssh_key_set: boolean;
      id: string;
      compat_proxy_id: null | string;
      name: null | string;
      protocol: string;
      host: null | string;
      port: null | number;
      username: null | string;
      password_set: boolean;
      change_ip_url: null | string;
      change_ip_cooldown_s: null | number;
      provider: null | string;
      provider_params: Record<string, string>;
      ip_checker: null | string;
      remark: null | string;
      tags: string[];
      last_check: {
        ok: boolean;
        checked_at: number;
        error_class: null | string;
        error_code: null | string;
        protocol_detected: null | string;
        ipv4: null | string;
        ipv6: null | string;
        country: null | string;
        region: null | string;
        city: null | string;
        postal_code: null | string;
        latitude: null | number;
        longitude: null | number;
        accuracy_km: null | number;
        timezone: null | string;
        utc_offset: null | string;
        languages: string[];
        asn: null | number;
        as_org: null | string;
        latency_ms: {
          tcp: null | number;
          handshake: null | number;
          first_byte: null | number;
        };
        geo_source: null | string;
        duplicate_profiles: number;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
      } | null;
      last_check_at: null | number;
      profile_count: number;
      created_at: number;
      updated_at: number;
      row_version: number;
      deleted_at: null | number;
      purge_after: null | number;
      credentials_redacted?: boolean;
      credentialsRedacted?: boolean;
    }> {
    return this.request('GET', `/api/v1/proxies/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Proxy ändern; password null entfernt das Passwort
   *
   * `PATCH /api/v1/proxies/{id}`
   */
  patchProxiesId(id: string, body: {
      group_id?: string | null;
      ssh_private_key?: string | null;
      ssh_key_passphrase?: string | null;
      name?: string | null;
      protocol?: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
      host?: string;
      port?: number;
      username?: string | null;
      password?: string | null;
      change_ip_url?: string | null;
      change_ip_cooldown_s?: number | null;
      provider?: string | null;
      provider_params?: Record<string, string>;
      ip_checker?: string | null;
      remark?: string | null;
      tags?: string[];
    }): Promise<{
      group_id: null | string;
      ssh_key_set: boolean;
      id: string;
      compat_proxy_id: null | string;
      name: null | string;
      protocol: string;
      host: null | string;
      port: null | number;
      username: null | string;
      password_set: boolean;
      change_ip_url: null | string;
      change_ip_cooldown_s: null | number;
      provider: null | string;
      provider_params: Record<string, string>;
      ip_checker: null | string;
      remark: null | string;
      tags: string[];
      last_check: {
        ok: boolean;
        checked_at: number;
        error_class: null | string;
        error_code: null | string;
        protocol_detected: null | string;
        ipv4: null | string;
        ipv6: null | string;
        country: null | string;
        region: null | string;
        city: null | string;
        postal_code: null | string;
        latitude: null | number;
        longitude: null | number;
        accuracy_km: null | number;
        timezone: null | string;
        utc_offset: null | string;
        languages: string[];
        asn: null | number;
        as_org: null | string;
        latency_ms: {
          tcp: null | number;
          handshake: null | number;
          first_byte: null | number;
        };
        geo_source: null | string;
        duplicate_profiles: number;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
      } | null;
      last_check_at: null | number;
      profile_count: number;
      created_at: number;
      updated_at: number;
      row_version: number;
      deleted_at: null | number;
      purge_after: null | number;
      credentials_redacted?: boolean;
      credentialsRedacted?: boolean;
    }> {
    return this.request('PATCH', `/api/v1/proxies/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Proxy in den Papierkorb legen
   *
   * `DELETE /api/v1/proxies/{id}`
   */
  deleteProxiesId(id: string, query?: {
      reassign_to?: string;
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('DELETE', `/api/v1/proxies/${encodeURIComponent(String(id))}`, query, undefined);
  }

  /**
   * Change-IP-URL aufrufen; verify=true misst die Ausgangs-IP davor und danach. changed bestätigt den URL-Aufruf, ip_changed den gemessenen Wechsel (null: nicht bestätigt)
   *
   * `POST /api/v1/proxies/{id}/change-ip`
   */
  postProxiesIdChangeIp(id: string, query?: {
      verify?: boolean;
    }): Promise<{
      changed: boolean;
      ip_changed: null | boolean;
      before_ip: null | string;
      after_ip: null | string;
      http_status: number;
      attempts: number;
      next_allowed_at: number;
    }> {
    return this.request('POST', `/api/v1/proxies/${encodeURIComponent(String(id))}/change-ip`, query, undefined);
  }

  /**
   * Proxy-Passwort im Klartext abrufen (wird protokolliert)
   *
   * `GET /api/v1/proxies/{id}/password`
   */
  getProxiesIdPassword(id: string): Promise<{
      password: string;
    }> {
    return this.request('GET', `/api/v1/proxies/${encodeURIComponent(String(id))}/password`, undefined, undefined);
  }

  /**
   * Proxy prüfen: Erreichbarkeit, Exit-IP v4/v6, Standort, Zeitzone, ASN, Latenz; Ergebnis wird gespeichert
   *
   * `POST /api/v1/proxies/{id}/test`
   */
  postProxiesIdTest(id: string, body: {
      protocol?: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
    } | null, query?: {
      ip_checker?: string;
      apply_protocol?: boolean;
      detect_protocol?: boolean;
      persist?: boolean;
    }): Promise<{
      ok: boolean;
      checked_at: number;
      error_class: null | string;
      error_code: null | string;
      protocol_detected: null | string;
      ipv4: null | string;
      ipv6: null | string;
      country: null | string;
      region: null | string;
      city: null | string;
      postal_code: null | string;
      latitude: null | number;
      longitude: null | number;
      accuracy_km: null | number;
      timezone: null | string;
      utc_offset: null | string;
      languages: string[];
      asn: null | number;
      as_org: null | string;
      latency_ms: {
        tcp: null | number;
        handshake: null | number;
        first_byte: null | number;
      };
      geo_source: null | string;
      duplicate_profiles: number;
      credentials_redacted?: boolean;
      credentialsRedacted?: boolean;
    }> {
    return this.request('POST', `/api/v1/proxies/${encodeURIComponent(String(id))}/test`, query, body);
  }

  /**
   * Proxygruppen einschließlich Default auflisten
   *
   * `GET /api/v1/proxy-groups`
   */
  getProxyGroups(): Promise<{
      items: ({
        id: string;
        uid: string;
        name: string;
        proxy_count: number;
        profile_count: number;
        profile_names: string[];
        sort_order: number;
        created_at: null | number;
        updated_at: null | number;
        is_default: boolean;
      })[];
    }> {
    return this.request('GET', `/api/v1/proxy-groups`, undefined, undefined);
  }

  /**
   * Proxygruppe anlegen
   *
   * `POST /api/v1/proxy-groups`
   */
  postProxyGroups(body: {
      name: string;
    }): Promise<{
      id: string;
      uid: string;
      name: string;
      proxy_count: number;
      profile_count: number;
      profile_names: string[];
      sort_order: number;
      created_at: null | number;
      updated_at: null | number;
      is_default: boolean;
    }> {
    return this.request('POST', `/api/v1/proxy-groups`, undefined, body);
  }

  /**
   * Reihenfolge aller Proxygruppen speichern
   *
   * `PUT /api/v1/proxy-groups/order`
   */
  putProxyGroupsOrder(body: {
      ids: string[];
    }): Promise<{
      items: ({
        id: string;
        uid: string;
        name: string;
        proxy_count: number;
        profile_count: number;
        profile_names: string[];
        sort_order: number;
        created_at: null | number;
        updated_at: null | number;
        is_default: boolean;
      })[];
    }> {
    return this.request('PUT', `/api/v1/proxy-groups/order`, undefined, body);
  }

  /**
   * Proxygruppe umbenennen
   *
   * `PATCH /api/v1/proxy-groups/{id}`
   */
  patchProxyGroupsId(id: string, body: {
      name: string;
    }): Promise<{
      id: string;
      uid: string;
      name: string;
      proxy_count: number;
      profile_count: number;
      profile_names: string[];
      sort_order: number;
      created_at: null | number;
      updated_at: null | number;
      is_default: boolean;
    }> {
    return this.request('PATCH', `/api/v1/proxy-groups/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Proxygruppe löschen und enthaltene Proxys nach Default verschieben
   *
   * `DELETE /api/v1/proxy-groups/{id}`
   */
  deleteProxyGroupsId(id: string): Promise<{
      moved: number;
    }> {
    return this.request('DELETE', `/api/v1/proxy-groups/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Alle laufenden Profile
   *
   * `GET /api/v1/runtime`
   */
  getRuntime(): Promise<{
      items: ({
        profile_id: string;
        profile_no: number;
        display_no?: number;
        session_id: string;
        pid: number;
        debug_port: number;
        ws_endpoint: string;
        http: string;
        webdriver: null | string;
        kernel: {
          engine: string;
          version: string;
          build: string;
          source: string;
        };
        relay_port: null | number;
        exit_ip: null | string;
        proxy_country: null | string;
        passkeys_unavailable?: true;
        proxy_recovery?: "group" | "renewed";
        timezone: null | string;
        languages: string[];
        started_at: number;
      })[];
      starts: ({
        profile_id: string;
        request_id: null | string;
        started_at: number;
        phase: string;
        cancel_requested: boolean;
      })[];
      phases: {
        profile_id: string;
        phase: "syncing_extensions";
      }[];
    }> {
    return this.request('GET', `/api/v1/runtime`, undefined, undefined);
  }

  /**
   * Browserdaten mehrerer gestoppter Profile löschen
   *
   * `POST /api/v1/runtime/batch/cache/clear`
   */
  postRuntimeBatchCacheClear(body: {
      ids: string[];
      types: ("cookies" | "local_storage" | "indexed_db" | "service_workers" | "history" | "passwords" | "bookmarks" | "extensions" | "extension_data" | "cache")[];
      preserve_shader_cache?: boolean;
    }): Promise<{
      succeeded: number;
      failed: number;
      results: ({
        id: string;
        ok: boolean;
        removed: string[];
        error: {
          code: string;
          message: string;
        } | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/runtime/batch/cache/clear`, undefined, body);
  }

  /**
   * Mehrere Profile neu starten
   *
   * `POST /api/v1/runtime/batch/restart`
   */
  postRuntimeBatchRestart(body: {
      operation_id?: string;
      retry_failed?: boolean;
      ids: string[];
      force?: boolean;
      automation?: boolean;
      headless?: boolean;
      headless_lightweight?: boolean;
      swiftshader_webgl?: boolean;
      profile_preset?: "default" | "automation_lean";
      renderer_process_limit?: number;
      process_priority?: "normal" | "below_normal" | "idle";
      info_page_language?: "de" | "en";
      skip_proxy_check?: boolean;
      allow_country_change?: boolean;
      proxy_check_timeout_ms?: number;
      enable_live_proxy_switch?: boolean;
      fast_stop?: boolean;
      stop_grace_ms?: number;
    }): Promise<{
      succeeded: number;
      failed: number;
      results: ({
        id: string;
        ok: boolean;
        changed?: boolean;
        error: {
          code: string;
          message: string;
          expected_country?: string;
          actual_country?: string;
        } | null;
        session: {
          profile_id: string;
          profile_no: number;
          display_no?: number;
          session_id: string;
          pid: number;
          debug_port: number;
          ws_endpoint: string;
          http: string;
          webdriver: null | string;
          kernel: {
            engine: string;
            version: string;
            build: string;
            source: string;
          };
          relay_port: null | number;
          exit_ip: null | string;
          proxy_country: null | string;
          passkeys_unavailable?: true;
          proxy_recovery?: "group" | "renewed";
          timezone: null | string;
          languages: string[];
          started_at: number;
          timings?: {
            request_id: null | string;
            profile_id: string;
            pid: null | number;
            outcome: "started" | "failed" | "cancelled";
            total_ms: number;
            phases: {
              api_request?: number;
              waiting_for_data?: number;
              waiting_for_capacity?: number;
              queued?: number;
              checking_account?: number;
              preparing_profile?: number;
              unlocking_profile?: number;
              preparing_browser?: number;
              maintenance_session?: number;
              checking_connection?: number;
              authorizing_start?: number;
              launching_browser?: number;
              waiting_for_window?: number;
              connecting_debugger?: number;
              finalizing_start?: number;
              cleanup?: number;
              response?: number;
            };
            breakdown?: {
              relay_setup_ms: number;
              proxy_check_ms: number;
              profile_prepare_ms: number;
              process_spawn_ms: number;
              cdp_ready_ms: number;
            };
            failed_phase?: string;
            error_code?: string;
          };
        } | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/runtime/batch/restart`, undefined, body);
  }

  /**
   * Mehrere Profile starten (Warteschlange, Parallelität laut Einstellung)
   *
   * `POST /api/v1/runtime/batch/start`
   */
  postRuntimeBatchStart(body: {
      operation_id?: string;
      retry_failed?: boolean;
      ids: string[];
      automation?: boolean;
      headless?: boolean;
      headless_lightweight?: boolean;
      swiftshader_webgl?: boolean;
      profile_preset?: "default" | "automation_lean";
      renderer_process_limit?: number;
      process_priority?: "normal" | "below_normal" | "idle";
      info_page_language?: "de" | "en";
      skip_proxy_check?: boolean;
      allow_country_change?: boolean;
      proxy_check_timeout_ms?: number;
      enable_live_proxy_switch?: boolean;
      fast_stop?: boolean;
      stop_grace_ms?: number;
    }): Promise<{
      succeeded: number;
      failed: number;
      results: ({
        id: string;
        ok: boolean;
        changed?: boolean;
        error: {
          code: string;
          message: string;
          expected_country?: string;
          actual_country?: string;
        } | null;
        session: {
          profile_id: string;
          profile_no: number;
          display_no?: number;
          session_id: string;
          pid: number;
          debug_port: number;
          ws_endpoint: string;
          http: string;
          webdriver: null | string;
          kernel: {
            engine: string;
            version: string;
            build: string;
            source: string;
          };
          relay_port: null | number;
          exit_ip: null | string;
          proxy_country: null | string;
          passkeys_unavailable?: true;
          proxy_recovery?: "group" | "renewed";
          timezone: null | string;
          languages: string[];
          started_at: number;
          timings?: {
            request_id: null | string;
            profile_id: string;
            pid: null | number;
            outcome: "started" | "failed" | "cancelled";
            total_ms: number;
            phases: {
              api_request?: number;
              waiting_for_data?: number;
              waiting_for_capacity?: number;
              queued?: number;
              checking_account?: number;
              preparing_profile?: number;
              unlocking_profile?: number;
              preparing_browser?: number;
              maintenance_session?: number;
              checking_connection?: number;
              authorizing_start?: number;
              launching_browser?: number;
              waiting_for_window?: number;
              connecting_debugger?: number;
              finalizing_start?: number;
              cleanup?: number;
              response?: number;
            };
            breakdown?: {
              relay_setup_ms: number;
              proxy_check_ms: number;
              profile_prepare_ms: number;
              process_spawn_ms: number;
              cdp_ready_ms: number;
            };
            failed_phase?: string;
            error_code?: string;
          };
        } | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/runtime/batch/start`, undefined, body);
  }

  /**
   * Mehrere Profile beenden
   *
   * `POST /api/v1/runtime/batch/stop`
   */
  postRuntimeBatchStop(body: {
      operation_id?: string;
      retry_failed?: boolean;
      ids: string[];
      force?: boolean;
    }): Promise<{
      succeeded: number;
      failed: number;
      results: ({
        id: string;
        ok: boolean;
        changed?: boolean;
        error: {
          code: string;
          message: string;
          expected_country?: string;
          actual_country?: string;
        } | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/runtime/batch/stop`, undefined, body);
  }

  /**
   * Aktive temporäre Browser-Sitzungen des aktuellen Tokens auflisten
   *
   * `GET /api/v1/runtime/once`
   */
  getRuntimeOnce(): Promise<{
      items: ({
        id: string;
        profile_id: string;
        owner: string;
        expires_at: number;
        auto_close: number;
        error: string | null;
      })[];
    }> {
    return this.request('GET', `/api/v1/runtime/once`, undefined, undefined);
  }

  /**
   * Temporären Browser starten; Daten nach Ablauf oder Schließen entfernen
   *
   * `POST /api/v1/runtime/once`
   */
  postRuntimeOnce(body: {
      profile?: {
        rpa_pending?: boolean;
        extension_defaults?: boolean;
        extension_default_exclusions?: string[];
        name?: string;
        notes?: string | null;
        group_id?: string | null;
        group_name?: string;
        tag_ids?: string[];
        tags?: string[];
        status_id?: string | null;
        pinned?: boolean;
        color?: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string | null;
        custom_no?: string | null;
        engine?: "chromium" | "firefox";
        engine_version?: string;
        engine_auto_update?: boolean;
        os?: "windows" | "macos" | "linux" | "android" | "ios";
        os_version?: string | null;
        user_agent?: string | null;
        fingerprint_overrides?: {
          hardware_concurrency?: unknown;
          device_memory?: unknown;
          screen?: unknown;
          fonts?: unknown;
          webgl?: unknown;
          webgl_config?: unknown;
          webgpu?: unknown;
          canvas?: unknown;
          webgl_image?: unknown;
          audio?: unknown;
          client_rects?: unknown;
          media_devices?: unknown;
          media_devices_num?: unknown;
          speech_switch?: unknown;
          battery?: unknown;
          gpu?: unknown;
          languages_auto?: unknown;
          languages?: unknown;
          timezone_auto?: unknown;
          timezone?: unknown;
          location?: unknown;
          location_switch?: unknown;
          latitude?: unknown;
          longitude?: unknown;
          accuracy?: unknown;
          do_not_track?: unknown;
          device_name_switch?: unknown;
          device_name?: unknown;
          mac_address_config?: unknown;
        };
        proxy?: {
          ssh_private_key?: string | null;
          ssh_key_passphrase?: string | null;
          mode: "none" | "ref" | "inline";
          proxy_id?: string | null;
          proxy_group_id?: string | null;
          ssh_host_key?: string | null;
          protocol?: "http" | "https" | "socks4" | "socks4a" | "socks5" | "socks5h" | "ssh";
          host?: string;
          port?: number;
          username?: string | null;
          password?: string | null;
        };
        ip_checker?: string | null;
        browser_options?: {
          block_images?: boolean;
          block_video?: boolean;
          block_audio?: boolean;
          block_notifications?: boolean;
          block_password_view?: boolean;
          block_password_save?: boolean;
          block_extension_pages?: boolean;
          block_translation?: boolean;
          block_devtools?: boolean;
          save_passkeys?: boolean;
          local_network?: {
            blocked: boolean;
            allowed_ports: string;
          };
          taskbar_icon?: string | null;
          ui_language?: string | null;
          tls_cipher_blocklist?: string | null;
          secure_dns?: {
            mode: "off";
          } | {
            mode: "secure";
            server: string;
          };
        };
        net?: {
          webrtc_mode?: unknown;
          loopback_protection?: unknown;
        };
        start_mode?: "new_tab" | "last_tabs" | "urls" | "last_and_urls";
        start_urls?: string[];
        open_account_pages?: boolean;
        homepage?: string | null;
        launch_args?: string[];
        extension_set_id?: string | null;
        storage_options?: {
          cookies?: boolean;
          local_storage?: boolean;
          indexed_db?: boolean;
          service_workers?: boolean;
          history?: boolean;
          passwords?: boolean;
          bookmarks?: boolean;
          extensions?: boolean;
          extension_data?: boolean;
          cache?: boolean;
          [key: string]: boolean | undefined;
        };
        clear_on_close?: {
          cookies?: boolean;
          local_storage?: boolean;
          indexed_db?: boolean;
          service_workers?: boolean;
          history?: boolean;
          passwords?: boolean;
          bookmarks?: boolean;
          extensions?: boolean;
          extension_data?: boolean;
          cache?: boolean;
          [key: string]: boolean | undefined;
        };
        fingerprint_seeds?: {
          identity: number;
          canvas: number;
          webgl: number;
          audio: number;
          clientRects: number;
        };
        accounts?: ({
          platform_url: string;
          username?: string | null;
          password?: string | null;
          totp_secret?: string | null;
          notes?: string | null;
          sort_order?: number;
        })[];
        imported_from?: string | null;
      };
      duration_seconds?: number;
      auto_close?: boolean;
      headless?: boolean;
      swiftshader_webgl?: boolean;
      urls?: string[];
      cookies?: unknown;
      cookies_format?: "auto" | "json" | "netscape" | "header" | "storage_state" | "base64";
      stop_on_disconnect?: boolean;
      disconnect_grace_seconds?: number;
      enable_live_proxy_switch?: boolean;
      skip_proxy_check?: boolean;
    }): Promise<{
      profile_id: string;
      profile_no: number;
      display_no: number;
      session_id: string;
      pid: number;
      debug_port: number;
      ws_endpoint: string;
      http: string;
      webdriver: null | string;
      kernel: {
        engine: string;
        version: string;
        build: string;
        source: string;
      };
      relay_port: null | number;
      exit_ip: null | string;
      proxy_country: null | string;
      passkeys_unavailable?: true;
      proxy_recovery?: "group" | "renewed";
      timezone: null | string;
      languages: string[];
      started_at: number;
      timings?: {
        request_id: null | string;
        profile_id: string;
        pid: null | number;
        outcome: "started" | "failed" | "cancelled";
        total_ms: number;
        phases: {
          api_request?: number;
          waiting_for_data?: number;
          waiting_for_capacity?: number;
          queued?: number;
          checking_account?: number;
          preparing_profile?: number;
          unlocking_profile?: number;
          preparing_browser?: number;
          maintenance_session?: number;
          checking_connection?: number;
          authorizing_start?: number;
          launching_browser?: number;
          waiting_for_window?: number;
          connecting_debugger?: number;
          finalizing_start?: number;
          cleanup?: number;
          response?: number;
        };
        breakdown?: {
          relay_setup_ms: number;
          proxy_check_ms: number;
          profile_prepare_ms: number;
          process_spawn_ms: number;
          cdp_ready_ms: number;
        };
        failed_phase?: string;
        error_code?: string;
      };
      id: string;
      expires_at: number;
      headless?: boolean;
    }> {
    return this.request('POST', `/api/v1/runtime/once`, undefined, body);
  }

  /**
   * Temporäre Browser-Sitzung sofort beenden und Daten entfernen
   *
   * `DELETE /api/v1/runtime/once/{id}`
   */
  deleteRuntimeOnceId(id: string): Promise<{
      ok: true;
    }> {
    return this.request('DELETE', `/api/v1/runtime/once/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Temporäre Browser-Sitzung atomar in ein reguläres persistentes Profil umwandeln
   *
   * `POST /api/v1/runtime/once/{id}/promote`
   */
  postRuntimeOnceIdPromote(id: string, body: {
      name?: string;
      group_id?: string | null;
      tags?: string[];
      notes?: string | null;
      keep_running?: boolean;
    }): Promise<{
      promoted: true;
      once_id: string;
      profile: {
        id: string;
        no: number;
        compat_user_id: string;
        display_no: number;
        automatic_name?: boolean;
        custom_no: null | string;
        folder_key: string;
        name: string;
        notes: null | string;
        group: {
          id: string;
          name: string;
        } | null;
        tags: {
          id: string;
          name: string;
          color: string;
        }[];
        status: {
          id: string;
          name: string;
          color: string;
        } | null;
        pinned: boolean;
        color: null | string;
        engine: string;
        engine_version: string;
        engine_auto_update: boolean;
        engine_build_last_used: null | string;
        os: string;
        os_version: null | string;
        user_agent: null | string;
        fingerprint: {
          id: string;
          schema: number;
          overrides: Record<string, unknown>;
          seeds: {
            identity: number;
            canvas: number;
            webgl: number;
            audio: number;
            clientRects: number;
          };
        };
        proxy: {
          mode: string;
          proxy_id: null | string;
          group_id?: null | string;
          group_name?: null | string;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
          inline: {
            protocol: string;
            host: string | null;
            port: number | null;
            username: string | null;
            password_set: boolean;
            ssh_key_set: boolean;
            ssh_host_key?: string | null;
            credentials_redacted?: boolean;
            credentialsRedacted?: boolean;
          } | null;
        };
        ip_checker: null | string;
        browser_options: {
          block_images?: boolean;
          block_video?: boolean;
          block_audio?: boolean;
          block_notifications?: boolean;
          block_password_view?: boolean;
          block_password_save?: boolean;
          block_extension_pages?: boolean;
          block_translation?: boolean;
          block_devtools?: boolean;
          save_passkeys?: boolean;
          local_network?: {
            blocked: boolean;
            allowed_ports: string;
          };
          taskbar_icon?: string | null;
          ui_language?: string | null;
          tls_cipher_blocklist?: string | null;
          secure_dns?: {
            mode: "off";
          } | {
            mode: "secure";
            server: string;
          };
        };
        net: Record<string, unknown>;
        start_mode: string;
        start_urls: string[];
        open_account_pages: boolean;
        homepage: null | string;
        launch_args: string[];
        extension_set_id: null | string;
        storage_options: Record<string, boolean>;
        clear_on_close: Record<string, boolean>;
        cache_dir_override: null | string;
        camera_video: null | string;
        source: null | string;
        imported_from: null | string;
        runtime_state: string;
        accounts_count: number;
        created_at: number;
        created_by: string;
        updated_at: number;
        updated_by: string;
        last_opened_at: null | number;
        last_closed_at: null | number;
        last_exit_ip: null | string;
        last_exit_country: null | string;
        last_proxy_check: {
          ok: boolean;
          checked_at: number;
          error_class: null | string;
          error_code: null | string;
          protocol_detected: null | string;
          ipv4: null | string;
          ipv6: null | string;
          country: null | string;
          region: null | string;
          city: null | string;
          postal_code: null | string;
          latitude: null | number;
          longitude: null | number;
          accuracy_km: null | number;
          timezone: null | string;
          utc_offset: null | string;
          languages: string[];
          asn: null | number;
          as_org: null | string;
          latency_ms: {
            tcp: null | number;
            handshake: null | number;
            first_byte: null | number;
          };
          geo_source: null | string;
          duplicate_profiles: number;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
        } | null;
        row_version: number;
      };
      running: boolean;
    }> {
    return this.request('POST', `/api/v1/runtime/once/${encodeURIComponent(String(id))}/promote`, undefined, body);
  }

  /**
   * Alle laufenden Profile beenden
   *
   * `POST /api/v1/runtime/stop-all`
   */
  postRuntimeStopAll(body: {
      force?: boolean;
    }): Promise<{
      stopped: number;
      failed: number;
      results: ({
        id: string;
        ok: boolean;
        changed?: boolean;
        error: {
          code: string;
          message: string;
          expected_country?: string;
          actual_country?: string;
        } | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/runtime/stop-all`, undefined, body);
  }

  /**
   * Profile, Gruppen und Abläufe gemeinsam suchen
   *
   * `GET /api/v1/search`
   */
  getSearch(query: {
      q: string;
      limit?: number;
    }): Promise<{
      query: string;
      items: ({
        type: "profile";
        id: string;
        label: string;
        no: number;
        group: string | null;
        group_is_default?: boolean;
        group_automatic_name?: boolean;
      } | {
        type: "group";
        id: string;
        label: string;
        is_default: boolean;
        automatic_name: boolean;
      } | {
        type: "workflow";
        id: string;
        label: string;
        group: string | null;
      })[];
    }> {
    return this.request('GET', `/api/v1/search`, query, undefined);
  }

  /**
   * Aufbewahrung des Audit-Logs
   *
   * `GET /api/v1/settings/audit`
   */
  getSettingsAudit(): Promise<{
      retention_days: number;
      entries: number;
      oldest_ts: null | number;
    }> {
    return this.request('GET', `/api/v1/settings/audit`, undefined, undefined);
  }

  /**
   * Aufbewahrung des Audit-Logs ändern (30–1.095 Tage)
   *
   * `PUT /api/v1/settings/audit`
   */
  putSettingsAudit(body: {
      retention_days: number;
    }): Promise<{
      retention_days: number;
    }> {
    return this.request('PUT', `/api/v1/settings/audit`, undefined, body);
  }

  /**
   * Automatisches Leeren des Caches von Profilen, die N Tage nicht geöffnet wurden (0 = aus)
   *
   * `GET /api/v1/settings/cache`
   */
  getSettingsCache(): Promise<{
      auto_clear_days: number;
    }> {
    return this.request('GET', `/api/v1/settings/cache`, undefined, undefined);
  }

  /**
   * Automatisches Cache-Leeren einstellen (0 = aus, sonst 7–365 Tage ohne Öffnen)
   *
   * `PUT /api/v1/settings/cache`
   */
  putSettingsCache(body: {
      auto_clear_days: number;
    }): Promise<{
      auto_clear_days: number;
    }> {
    return this.request('PUT', `/api/v1/settings/cache`, undefined, body);
  }

  /**
   * Einstellungen der Kompatibilitäts-Schnittstellen (AdsPower, Dolphin Anty, GoLogin)
   *
   * `GET /api/v1/settings/compat`
   */
  getSettingsCompat(): Promise<{
      enabled: boolean;
      port: number;
      require_token: true;
      rate_limit: number;
      running: boolean;
      active_port: null | number;
      dolphin: {
        enabled: boolean;
        port: number;
        require_token: true;
        rate_limit: number;
        running: boolean;
        active_port: null | number;
      };
      gologin: {
        enabled: boolean;
        port: number;
        require_token: true;
        rate_limit: number;
        running: boolean;
        active_port: null | number;
      };
    }> {
    return this.request('GET', `/api/v1/settings/compat`, undefined, undefined);
  }

  /**
   * Aufbewahrung der Protokolldateien von Programm und Browser-Kernen
   *
   * `GET /api/v1/settings/logs`
   */
  getSettingsLogs(): Promise<{
      retention_days: number;
      kernel_retention_days: number;
    }> {
    return this.request('GET', `/api/v1/settings/logs`, undefined, undefined);
  }

  /**
   * Aufbewahrung der Protokolldateien ändern (1–365 Tage); ältere Dateien entfernt der tägliche Aufräumlauf
   *
   * `PUT /api/v1/settings/logs`
   */
  putSettingsLogs(body: {
      retention_days?: number;
      kernel_retention_days?: number;
    }): Promise<{
      retention_days: number;
      kernel_retention_days: number;
    }> {
    return this.request('PUT', `/api/v1/settings/logs`, undefined, body);
  }

  /**
   * Einstellungen für den Profilstart
   *
   * `GET /api/v1/settings/runtime`
   */
  getSettingsRuntime(): Promise<{
      hardware_acceleration: null | boolean;
      download_directory: null | string;
      info_page: boolean;
      max_parallel_starts: number;
      stop_timeout_ms: number;
      proxy_check_timeout_ms: number;
      country_guard: "ask" | "block" | "off";
      proxy_recovery: boolean;
      typing_speed: "slow" | "normal" | "fast";
      max_running: number;
      load_guard: boolean;
      background_priority: boolean;
      sync_standby: boolean;
      taskbar_badge_style: "default" | "circle-ring" | "cutout-circle" | "squircle-bottom" | "tile-cutout";
    }> {
    return this.request('GET', `/api/v1/settings/runtime`, undefined, undefined);
  }

  /**
   * Einstellungen für den Profilstart ändern
   *
   * `PUT /api/v1/settings/runtime`
   */
  putSettingsRuntime(body: {
      hardware_acceleration?: null | boolean;
      download_directory?: null | string;
      info_page?: boolean;
      max_parallel_starts?: number;
      stop_timeout_ms?: number;
      proxy_check_timeout_ms?: number;
      country_guard?: "ask" | "block" | "off";
      proxy_recovery?: boolean;
      typing_speed?: "slow" | "normal" | "fast";
      max_running?: number;
      load_guard?: boolean;
      background_priority?: boolean;
      sync_standby?: boolean;
      taskbar_badge_style?: "default" | "circle-ring" | "cutout-circle" | "squircle-bottom" | "tile-cutout";
    }): Promise<{
      hardware_acceleration: null | boolean;
      download_directory: null | string;
      info_page: boolean;
      max_parallel_starts: number;
      stop_timeout_ms: number;
      proxy_check_timeout_ms: number;
      country_guard: "ask" | "block" | "off";
      proxy_recovery: boolean;
      typing_speed: "slow" | "normal" | "fast";
      max_running: number;
      load_guard: boolean;
      background_priority: boolean;
      sync_standby: boolean;
      taskbar_badge_style: "default" | "circle-ring" | "cutout-circle" | "squircle-bottom" | "tile-cutout";
    }> {
    return this.request('PUT', `/api/v1/settings/runtime`, undefined, body);
  }

  /**
   * Snapshot-Einstellungen
   *
   * `GET /api/v1/settings/snapshots`
   */
  getSettingsSnapshots(): Promise<{
      on_close: boolean;
      per_profile: number;
    }> {
    return this.request('GET', `/api/v1/settings/snapshots`, undefined, undefined);
  }

  /**
   * Snapshot beim Schließen ein-/ausschalten und Anzahl je Profil (1–20) festlegen
   *
   * `PUT /api/v1/settings/snapshots`
   */
  putSettingsSnapshots(body: {
      on_close?: boolean;
      per_profile?: number;
    }): Promise<{
      on_close: boolean;
      per_profile: number;
    }> {
    return this.request('PUT', `/api/v1/settings/snapshots`, undefined, body);
  }

  /**
   * Einstellungen des Papierkorbs
   *
   * `GET /api/v1/settings/trash`
   */
  getSettingsTrash(): Promise<{
      retention_days: number;
      purge_interval_hours: number;
      purge_paused: boolean;
      purge_paused_due: number;
      next_purge_run_at: null | number;
    }> {
    return this.request('GET', `/api/v1/settings/trash`, undefined, undefined);
  }

  /**
   * Aufbewahrungsfrist ändern (0–365 Tage); wirkt rückwirkend auf alle Einträge
   *
   * `PUT /api/v1/settings/trash`
   */
  putSettingsTrash(body: {
      retention_days: number;
      confirm_shorten?: boolean;
      confirm_immediate?: boolean;
    }): Promise<{
      retention_days: number;
      affected: number;
      proxies_affected?: number;
      purge_not_before: null | number;
    }> {
    return this.request('PUT', `/api/v1/settings/trash`, undefined, body);
  }

  /**
   * Frei definierbare Status
   *
   * `GET /api/v1/statuses`
   */
  getStatuses(): Promise<{
      items: {
        id: string;
        name: string;
        color: string;
        sort_order: number;
        is_system: boolean;
        profile_count: number;
        created_at: number;
      }[];
    }> {
    return this.request('GET', `/api/v1/statuses`, undefined, undefined);
  }

  /**
   * Status anlegen
   *
   * `POST /api/v1/statuses`
   */
  postStatuses(body: {
      name: string;
      color: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string;
      sort_order?: number;
    }): Promise<{
      id: string;
      name: string;
      color: string;
      sort_order: number;
      is_system: boolean;
      profile_count: number;
      created_at: number;
    }> {
    return this.request('POST', `/api/v1/statuses`, undefined, body);
  }

  /**
   * Status ändern
   *
   * `PATCH /api/v1/statuses/{id}`
   */
  patchStatusesId(id: string, body: {
      name?: string;
      color?: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string;
      sort_order?: number;
    }): Promise<{
      id: string;
      name: string;
      color: string;
      sort_order: number;
      is_system: boolean;
      profile_count: number;
      created_at: number;
    }> {
    return this.request('PATCH', `/api/v1/statuses/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Status löschen
   *
   * `DELETE /api/v1/statuses/{id}`
   */
  deleteStatusesId(id: string): Promise<void> {
    return this.request('DELETE', `/api/v1/statuses/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Zielordner für das Verschieben der Datenwurzel prüfen (lokal, leer, beschreibbar, genug Platz); das Verschieben selbst startet die Manager-App bei beendetem Core
   *
   * `POST /api/v1/storage/move/check`
   */
  postStorageMoveCheck(body: {
      target: string;
    }): Promise<{
      size_bytes: number;
      required_bytes: number;
      free_bytes: number;
      running_profiles: number;
    }> {
    return this.request('POST', `/api/v1/storage/move/check`, undefined, body);
  }

  /**
   * Alte Datenwurzel nach dem Verschieben (bleibt bis zur Bestätigung erhalten)
   *
   * `GET /api/v1/storage/previous-root`
   */
  getStoragePreviousRoot(): Promise<{
      previous: {
        path: string;
        exists: boolean;
        size_bytes: number;
      } | null;
    }> {
    return this.request('GET', `/api/v1/storage/previous-root`, undefined, undefined);
  }

  /**
   * Alte Datenwurzel löschen (path muss der gemeldeten alten Datenwurzel entsprechen)
   *
   * `POST /api/v1/storage/previous-root/delete`
   */
  postStoragePreviousRootDelete(body: {
      path: string;
    }): Promise<{
      removed: boolean;
    }> {
    return this.request('POST', `/api/v1/storage/previous-root/delete`, undefined, body);
  }

  /**
   * Redigierten Diagnoseexport ohne Geheimnisse oder lokale Pfade abrufen
   *
   * `GET /api/v1/system/diagnostics`
   */
  getSystemDiagnostics(): Promise<{
      generated_at: number;
      app_version: string;
      api_version: number;
      db_version: number;
      mode: string;
      reason: string | null;
      warnings: string[];
      disk: string;
      disk_free_bytes: number | null;
      vault_state: string;
      active_profiles: number;
      active_workflows: number;
      active_jobs: boolean;
      pending_cloud_sessions: number;
      saved_profile_views: number;
      saved_workflows: number;
      saved_groups: number;
      pending_restore: boolean;
    }> {
    return this.request('GET', `/api/v1/system/diagnostics`, undefined, undefined);
  }

  /**
   * Speicherverbrauch nach Bereichen (Profile, Kerne, Snapshots, Papierkorb, Protokolle, Datenbank) abrufen
   *
   * `GET /api/v1/system/disk`
   */
  getSystemDisk(): Promise<{
      profiles_bytes: number;
      kernels_bytes: number;
      snapshots_bytes: number;
      trash_bytes: number;
      logs_bytes: number;
      db_bytes: number;
      extensions_bytes: number;
      exports_bytes: number;
      total_bytes: number;
      free_bytes: number | null;
    }> {
    return this.request('GET', `/api/v1/system/disk`, undefined, undefined);
  }

  /**
   * Auslastung von Rechner, Core und laufenden Profilen der letzten zehn Minuten abrufen
   *
   * `GET /api/v1/system/load`
   */
  getSystemLoad(): Promise<{
      latest: {
        ts: string;
        system_cpu_pct: number;
        free_memory_mb: number;
        core_cpu_pct: number;
        core_rss_mb: number;
        event_loop: {
          p50_ms: number;
          p99_ms: number;
          max_ms: number;
          utilization: number;
        };
        running: number;
        starting: number;
        kernels: {
          processes: number;
          cpu_pct: number;
          read_kb_s: number;
          write_kb_s: number;
        };
        busiest_profiles: {
          profile_id: string;
          cpu_pct: number;
          processes: number;
        }[];
        cdp_messages_s: number;
        audit_rows_s: number;
        compat: {
          requests: number;
          errors: number;
          p95_ms: number;
          max_ms: number;
        };
        starts: {
          count: number;
          devtools_p95_ms: number;
          total_p95_ms: number;
          waited_p95_ms: number;
        };
      } | null;
      recent: {
        ts: string;
        system_cpu_pct: number;
        free_memory_mb: number;
        core_cpu_pct: number;
        core_rss_mb: number;
        event_loop: {
          p50_ms: number;
          p99_ms: number;
          max_ms: number;
          utilization: number;
        };
        running: number;
        starting: number;
        kernels: {
          processes: number;
          cpu_pct: number;
          read_kb_s: number;
          write_kb_s: number;
        };
        busiest_profiles: {
          profile_id: string;
          cpu_pct: number;
          processes: number;
        }[];
        cdp_messages_s: number;
        audit_rows_s: number;
        compat: {
          requests: number;
          errors: number;
          p95_ms: number;
          max_ms: number;
        };
        starts: {
          count: number;
          devtools_p95_ms: number;
          total_p95_ms: number;
          waited_p95_ms: number;
        };
      }[];
    }> {
    return this.request('GET', `/api/v1/system/load`, undefined, undefined);
  }

  /**
   * Vorhandene technische Protokolldateien auflisten
   *
   * `GET /api/v1/system/logs`
   */
  getSystemLogs(): Promise<{
      items: ({
        stream: "core" | "api" | "jobs" | "kernel" | "relay";
        file: string;
        size: number;
        modified_at: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/system/logs`, undefined, undefined);
  }

  /**
   * Bereinigten Auszug einer technischen Protokolldatei lesen (maximal 256 KiB und 1.000 Zeilen)
   *
   * `GET /api/v1/system/logs/{stream}/{file}`
   */
  getSystemLogsStreamFile(stream: "core" | "api" | "jobs" | "kernel" | "relay", file: string): Promise<{
      stream: "core" | "api" | "jobs" | "kernel" | "relay";
      file: string;
      size: number;
      modified_at: number;
      text: string;
      lines: number;
      truncated: boolean;
    }> {
    return this.request('GET', `/api/v1/system/logs/${encodeURIComponent(String(stream))}/${encodeURIComponent(String(file))}`, undefined, undefined);
  }

  /**
   * Zustand des Core
   *
   * `GET /api/v1/system/status`
   */
  getSystemStatus(): Promise<{
      mode: string;
      reason: string | null;
      warnings: string[];
      data_root: string;
      store_id: string;
      disk: string;
      disk_free_bytes: number | null;
      db_version: number;
      vault: {
        state: string;
        reason: string | null;
      };
      api: {
        url: string;
        port: number;
      };
    }> {
    return this.request('GET', `/api/v1/system/status`, undefined, undefined);
  }

  /**
   * Tags mit Profilanzahl
   *
   * `GET /api/v1/tags`
   */
  getTags(): Promise<{
      items: {
        id: string;
        name: string;
        color: string;
        profile_count: number;
        created_at: number;
        updated_at: number;
      }[];
    }> {
    return this.request('GET', `/api/v1/tags`, undefined, undefined);
  }

  /**
   * Tag anlegen
   *
   * `POST /api/v1/tags`
   */
  postTags(body: {
      name: string;
      color?: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string | null;
    }): Promise<{
      id: string;
      name: string;
      color: string;
      profile_count: number;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('POST', `/api/v1/tags`, undefined, body);
  }

  /**
   * Tag ändern
   *
   * `PATCH /api/v1/tags/{id}`
   */
  patchTagsId(id: string, body: {
      name?: string;
      color?: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string | null;
    }): Promise<{
      id: string;
      name: string;
      color: string;
      profile_count: number;
      created_at: number;
      updated_at: number;
    }> {
    return this.request('PATCH', `/api/v1/tags/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Tag löschen; Zuordnungen werden entfernt
   *
   * `DELETE /api/v1/tags/{id}`
   */
  deleteTagsId(id: string): Promise<void> {
    return this.request('DELETE', `/api/v1/tags/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Team- und Synchronisierungsstatus
   *
   * `GET /api/v1/team`
   */
  getTeam(query?: {
      profile_ids?: string;
      compact?: "1" | "true" | boolean;
    }): Promise<{
      connected: boolean;
      local_connection: boolean;
      cloud_team_id: string | null;
      profile_sync: {
        running: boolean;
        last_synced: number;
        error: string | null;
        awaiting_device_keys?: boolean;
        download_total: number;
        download_completed: number;
        initial_sync_pending: boolean;
        groups_synced: boolean;
        metadata_hydrated?: boolean;
      };
      key_sync: {
        running: boolean;
        checked: number;
        updated: number;
        last_synced: number;
        error: string | null;
      };
      hosting: boolean;
      server_url: string | null;
      links: ({
        profile_id: string;
        remote_id: string;
        version: number;
        error: string | null;
        warning?: string | null;
        notice?: string | null;
        scope?: "profile" | "cookies" | "browser";
        dirty?: boolean;
        archive_pending?: boolean;
        auto_blocked?: boolean;
        auto_sync?: boolean;
        selection_pending?: boolean;
        storage_full?: boolean;
        sync_pending?: boolean;
        sync_waiting?: string | null;
        synced_seq?: number;
        synced_stamp?: string;
      })[];
      links_total?: number;
      archive_pending_count?: number;
      group_sync: ({
        group_id: string;
        remote_group_id: string;
        mode: "cookies" | "browser";
      })[];
      pending_shares: ({
        id: string;
        kind: "member" | "access";
        remote_id: string;
        profile_id: string | null;
        member_id: string | null;
        member_ids?: string[] | null;
        group_id?: string | null;
        state: "pending" | "running" | "completed" | "failed";
        attempts: number;
        created_at: number;
        updated_at: number;
        next_attempt_at: number;
        expires_at: number;
        completed_at: number | null;
        result: unknown;
        error: {
          code: string;
          message: string;
        } | null;
        request_id: string | null;
        requested_by: string;
      })[];
      busy: string[];
      cross_team_transfers: ({
        profile_id: string;
        target_team: string;
        mode: "transfer" | "share";
        completed: boolean;
        needs_password: boolean;
      })[];
      transfers: ({
        profile_id: string;
        closing_session_id?: string;
        phase: "checking" | "preparing" | "uploading" | "downloading" | "applying";
        started_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/team`, query, undefined);
  }

  /**
   * Automatischen vollständigen Profilabgleich für dieses Konto einstellen
   *
   * `PUT /api/v1/team/automatic-profile-sync`
   */
  putTeamAutomaticProfileSync(body: {
      enabled: boolean;
    }): Promise<{
      connected: boolean;
      local_connection: boolean;
      cloud_team_id: string | null;
      profile_sync: {
        running: boolean;
        last_synced: number;
        error: string | null;
        awaiting_device_keys?: boolean;
        download_total: number;
        download_completed: number;
        initial_sync_pending: boolean;
        groups_synced: boolean;
        metadata_hydrated?: boolean;
      };
      key_sync: {
        running: boolean;
        checked: number;
        updated: number;
        last_synced: number;
        error: string | null;
      };
      hosting: boolean;
      server_url: string | null;
      links: ({
        profile_id: string;
        remote_id: string;
        version: number;
        error: string | null;
        warning?: string | null;
        notice?: string | null;
        scope?: "profile" | "cookies" | "browser";
        dirty?: boolean;
        archive_pending?: boolean;
        auto_blocked?: boolean;
        auto_sync?: boolean;
        selection_pending?: boolean;
        storage_full?: boolean;
        sync_pending?: boolean;
        sync_waiting?: string | null;
        synced_seq?: number;
        synced_stamp?: string;
      })[];
      links_total?: number;
      archive_pending_count?: number;
      group_sync: ({
        group_id: string;
        remote_group_id: string;
        mode: "cookies" | "browser";
      })[];
      pending_shares: ({
        id: string;
        kind: "member" | "access";
        remote_id: string;
        profile_id: string | null;
        member_id: string | null;
        member_ids?: string[] | null;
        group_id?: string | null;
        state: "pending" | "running" | "completed" | "failed";
        attempts: number;
        created_at: number;
        updated_at: number;
        next_attempt_at: number;
        expires_at: number;
        completed_at: number | null;
        result: unknown;
        error: {
          code: string;
          message: string;
        } | null;
        request_id: string | null;
        requested_by: string;
      })[];
      busy: string[];
      cross_team_transfers: ({
        profile_id: string;
        target_team: string;
        mode: "transfer" | "share";
        completed: boolean;
        needs_password: boolean;
      })[];
      transfers: ({
        profile_id: string;
        closing_session_id?: string;
        phase: "checking" | "preparing" | "uploading" | "downloading" | "applying";
        started_at: number;
        updated_at: number;
      })[];
      automatic_profile_sync: boolean;
      proxy_pools: {
        synced: boolean;
        revision: number;
        last_synced_at: number | null;
        credentials_redacted: boolean;
        conflicts: number;
      };
      extension_templates: {
        synced: boolean;
        revision: number;
        last_synced_at: number | null;
        count: number;
        conflicts: number;
      };
    }> {
    return this.request('PUT', `/api/v1/team/automatic-profile-sync`, undefined, body);
  }

  /**
   * Cloud-Abgleich mit dem angemeldeten Kontoteam verbinden
   *
   * `POST /api/v1/team/cloud/connect`
   */
  postTeamCloudConnect(): Promise<{
      connected: boolean;
      local_connection: boolean;
      cloud_team_id: string | null;
      profile_sync: {
        running: boolean;
        last_synced: number;
        error: string | null;
        awaiting_device_keys?: boolean;
        download_total: number;
        download_completed: number;
        initial_sync_pending: boolean;
        groups_synced: boolean;
        metadata_hydrated?: boolean;
      };
      key_sync: {
        running: boolean;
        checked: number;
        updated: number;
        last_synced: number;
        error: string | null;
      };
      hosting: boolean;
      server_url: string | null;
      links: ({
        profile_id: string;
        remote_id: string;
        version: number;
        error: string | null;
        warning?: string | null;
        notice?: string | null;
        scope?: "profile" | "cookies" | "browser";
        dirty?: boolean;
        archive_pending?: boolean;
        auto_blocked?: boolean;
        auto_sync?: boolean;
        selection_pending?: boolean;
        storage_full?: boolean;
        sync_pending?: boolean;
        sync_waiting?: string | null;
        synced_seq?: number;
        synced_stamp?: string;
      })[];
      links_total?: number;
      archive_pending_count?: number;
      group_sync: ({
        group_id: string;
        remote_group_id: string;
        mode: "cookies" | "browser";
      })[];
      pending_shares: ({
        id: string;
        kind: "member" | "access";
        remote_id: string;
        profile_id: string | null;
        member_id: string | null;
        member_ids?: string[] | null;
        group_id?: string | null;
        state: "pending" | "running" | "completed" | "failed";
        attempts: number;
        created_at: number;
        updated_at: number;
        next_attempt_at: number;
        expires_at: number;
        completed_at: number | null;
        result: unknown;
        error: {
          code: string;
          message: string;
        } | null;
        request_id: string | null;
        requested_by: string;
      })[];
      busy: string[];
      cross_team_transfers: ({
        profile_id: string;
        target_team: string;
        mode: "transfer" | "share";
        completed: boolean;
        needs_password: boolean;
      })[];
      transfers: ({
        profile_id: string;
        closing_session_id?: string;
        phase: "checking" | "preparing" | "uploading" | "downloading" | "applying";
        started_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('POST', `/api/v1/team/cloud/connect`, undefined, undefined);
  }

  /**
   * Aktuelle Synchronisierungskonflikte anzeigen
   *
   * `GET /api/v1/team/conflicts`
   */
  getTeamConflicts(): Promise<{
      items: ({
        id: string;
        kind: "group" | "trash";
        name: string;
        token: string;
        local: string;
        cloud: string;
        can_keep_local: boolean;
        differences?: ({
          path: string;
          local: string | null;
          cloud: string | null;
        })[];
      })[];
    }> {
    return this.request('GET', `/api/v1/team/conflicts`, undefined, undefined);
  }

  /**
   * Angezeigten Synchronisierungskonflikt auflösen
   *
   * `POST /api/v1/team/conflicts/resolve`
   */
  postTeamConflictsResolve(body: {
      token: string;
      choice: "local" | "cloud" | "merge";
      selections?: Record<string, "local" | "cloud">;
    }): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/team/conflicts/resolve`, undefined, body);
  }

  /**
   * Team-Zugang auf diesem Gerät trennen
   *
   * `POST /api/v1/team/disconnect`
   */
  postTeamDisconnect(): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/team/disconnect`, undefined, undefined);
  }

  /**
   * Synchronisierte Team-Erweiterungsvorlagen abrufen
   *
   * `GET /api/v1/team/extension-templates`
   */
  getTeamExtensionTemplates(): Promise<{
      synced: boolean;
      revision: number;
      last_synced_at: number | null;
      items: ({
        id: string;
        name: string;
        engine: "chromium" | "firefox";
        extension_id: string;
        local_extension_id: string | null;
        source: "store_url" | "chrome_web_store" | "firefox_addons" | "file" | "unpacked" | "custom";
        store_url: string | null;
        version: string | null;
        has_template_payload: boolean;
        group_ids: string[];
        applied_groups: string[];
        enabled: boolean;
        use_template: boolean;
        sort_order: number;
        revision: number;
        updated_at: number;
        deleted_at: number | null;
      })[];
      conflicts: ({
        id: string;
        name: string | null;
        local_revision: number;
        remote_revision: number;
        reason: string;
      })[];
    }> {
    return this.request('GET', `/api/v1/team/extension-templates`, undefined, undefined);
  }

  /**
   * Team-Erweiterungsvorlage erstellen und synchronisieren
   *
   * `POST /api/v1/team/extension-templates`
   */
  postTeamExtensionTemplates(body: {
      id?: string;
      name: string;
      engine?: "chromium" | "firefox";
      extension_id: string;
      source?: "store_url" | "chrome_web_store" | "firefox_addons" | "file" | "unpacked" | "custom";
      store_url?: string | null;
      version?: string | null;
      template_payload?: Record<string, unknown> | null;
      group_ids?: string[];
      enabled?: boolean;
      use_template?: boolean;
      sort_order?: number;
      sync_now?: boolean;
    }): Promise<{
      item: {
        id: string;
        name: string;
        engine: "chromium" | "firefox";
        extension_id: string;
        local_extension_id: string | null;
        source: "store_url" | "chrome_web_store" | "firefox_addons" | "file" | "unpacked" | "custom";
        store_url: string | null;
        version: string | null;
        has_template_payload: boolean;
        group_ids: string[];
        applied_groups: string[];
        enabled: boolean;
        use_template: boolean;
        sort_order: number;
        revision: number;
        updated_at: number;
        deleted_at: number | null;
      };
      sync?: {
        items: ({
          id: string;
          name: string;
          engine: "chromium" | "firefox";
          extension_id: string;
          local_extension_id: string | null;
          source: "store_url" | "chrome_web_store" | "firefox_addons" | "file" | "unpacked" | "custom";
          store_url: string | null;
          version: string | null;
          has_template_payload: boolean;
          group_ids: string[];
          applied_groups: string[];
          enabled: boolean;
          use_template: boolean;
          sort_order: number;
          revision: number;
          updated_at: number;
          deleted_at: number | null;
        })[];
        conflicts: ({
          id: string;
          name: string | null;
          local_revision: number;
          remote_revision: number;
          reason: string;
        })[];
        revision: number;
        pulled: number;
        pushed: number;
      };
    }> {
    return this.request('POST', `/api/v1/team/extension-templates`, undefined, body);
  }

  /**
   * Team-Erweiterungsvorlagen mit dem Server synchronisieren
   *
   * `POST /api/v1/team/extension-templates/sync`
   */
  postTeamExtensionTemplatesSync(body: {
      mode?: "both" | "pull" | "push";
      conflict_strategy?: "reject" | "last_write_wins";
      force_full?: boolean;
    }): Promise<{
      items: ({
        id: string;
        name: string;
        engine: "chromium" | "firefox";
        extension_id: string;
        local_extension_id: string | null;
        source: "store_url" | "chrome_web_store" | "firefox_addons" | "file" | "unpacked" | "custom";
        store_url: string | null;
        version: string | null;
        has_template_payload: boolean;
        group_ids: string[];
        applied_groups: string[];
        enabled: boolean;
        use_template: boolean;
        sort_order: number;
        revision: number;
        updated_at: number;
        deleted_at: number | null;
      })[];
      conflicts: ({
        id: string;
        name: string | null;
        local_revision: number;
        remote_revision: number;
        reason: string;
      })[];
      revision: number;
      pulled: number;
      pushed: number;
    }> {
    return this.request('POST', `/api/v1/team/extension-templates/sync`, undefined, body);
  }

  /**
   * Team-Erweiterungsvorlage aktualisieren und synchronisieren
   *
   * `PUT /api/v1/team/extension-templates/{id}`
   */
  putTeamExtensionTemplatesId(id: string, body: {
      name?: string;
      engine?: "chromium" | "firefox";
      extension_id?: string;
      source?: "store_url" | "chrome_web_store" | "firefox_addons" | "file" | "unpacked" | "custom";
      store_url?: string | null;
      version?: string | null;
      template_payload?: Record<string, unknown> | null;
      group_ids?: string[];
      enabled?: boolean;
      use_template?: boolean;
      sort_order?: number;
      sync_now?: boolean;
    }): Promise<{
      item: {
        id: string;
        name: string;
        engine: "chromium" | "firefox";
        extension_id: string;
        local_extension_id: string | null;
        source: "store_url" | "chrome_web_store" | "firefox_addons" | "file" | "unpacked" | "custom";
        store_url: string | null;
        version: string | null;
        has_template_payload: boolean;
        group_ids: string[];
        applied_groups: string[];
        enabled: boolean;
        use_template: boolean;
        sort_order: number;
        revision: number;
        updated_at: number;
        deleted_at: number | null;
      };
      sync?: {
        items: ({
          id: string;
          name: string;
          engine: "chromium" | "firefox";
          extension_id: string;
          local_extension_id: string | null;
          source: "store_url" | "chrome_web_store" | "firefox_addons" | "file" | "unpacked" | "custom";
          store_url: string | null;
          version: string | null;
          has_template_payload: boolean;
          group_ids: string[];
          applied_groups: string[];
          enabled: boolean;
          use_template: boolean;
          sort_order: number;
          revision: number;
          updated_at: number;
          deleted_at: number | null;
        })[];
        conflicts: ({
          id: string;
          name: string | null;
          local_revision: number;
          remote_revision: number;
          reason: string;
        })[];
        revision: number;
        pulled: number;
        pushed: number;
      };
    }> {
    return this.request('PUT', `/api/v1/team/extension-templates/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Team-Erweiterungsvorlage entfernen und löschen synchronisieren
   *
   * `DELETE /api/v1/team/extension-templates/{id}`
   */
  deleteTeamExtensionTemplatesId(id: string, query?: {
      sync_now?: boolean;
    }): Promise<{
      ok: true;
      sync?: {
        items: ({
          id: string;
          name: string;
          engine: "chromium" | "firefox";
          extension_id: string;
          local_extension_id: string | null;
          source: "store_url" | "chrome_web_store" | "firefox_addons" | "file" | "unpacked" | "custom";
          store_url: string | null;
          version: string | null;
          has_template_payload: boolean;
          group_ids: string[];
          applied_groups: string[];
          enabled: boolean;
          use_template: boolean;
          sort_order: number;
          revision: number;
          updated_at: number;
          deleted_at: number | null;
        })[];
        conflicts: ({
          id: string;
          name: string | null;
          local_revision: number;
          remote_revision: number;
          reason: string;
        })[];
        revision: number;
        pulled: number;
        pushed: number;
      };
    }> {
    return this.request('DELETE', `/api/v1/team/extension-templates/${encodeURIComponent(String(id))}`, query, undefined);
  }

  /**
   * Automatischen Cookie- oder Browserdatenabgleich einer lokalen Gruppe einstellen
   *
   * `PUT /api/v1/team/group-sync/{id}`
   */
  putTeamGroupSyncId(id: string, body: null | {
      remote_group_id: string;
      mode: "cookies" | "browser";
    }): Promise<{
      ok: true;
    }> {
    return this.request('PUT', `/api/v1/team/group-sync/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Zugängliche verschlüsselte Team-Gruppentresore
   *
   * `GET /api/v1/team/group-vaults`
   */
  getTeamGroupVaults(): Promise<{
      items: {
        group_id: string;
        version: number;
        size: number;
        updated_at: number;
        member_id: string;
      }[];
    }> {
    return this.request('GET', `/api/v1/team/group-vaults`, undefined, undefined);
  }

  /**
   * Synchronisierungsstatus verknüpfter Team-Gruppentresore abrufen
   *
   * `GET /api/v1/team/group-vaults/sync`
   */
  getTeamGroupVaultsSync(): Promise<{
      items: Record<string, {
          remote: string;
          version: number;
          revision: number;
          recipients: string[];
          error: string | null;
        }>;
    }> {
    return this.request('GET', `/api/v1/team/group-vaults/sync`, undefined, undefined);
  }

  /**
   * Automatische Synchronisierung eines Team-Gruppentresors deaktivieren
   *
   * `DELETE /api/v1/team/group-vaults/sync/{id}`
   */
  deleteTeamGroupVaultsSyncId(id: string): Promise<{
      ok: true;
    }> {
    return this.request('DELETE', `/api/v1/team/group-vaults/sync/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Team-Gruppentresor in eine lokale Gruppe importieren
   *
   * `POST /api/v1/team/group-vaults/{id}/import`
   */
  postTeamGroupVaultsIdImport(id: string, body: {
      local_group_id: string;
      version: number;
      update_existing: boolean;
      confirm: true;
      auto_sync?: boolean;
    }): Promise<{
      created: number;
      updated: number;
      skipped: number;
      version: number;
    }> {
    return this.request('POST', `/api/v1/team/group-vaults/${encodeURIComponent(String(id))}/import`, undefined, body);
  }

  /**
   * Lokalen Gruppentresor ausdrücklich für die ausgewählten Teamempfänger verschlüsseln
   *
   * `POST /api/v1/team/group-vaults/{id}/publish`
   */
  postTeamGroupVaultsIdPublish(id: string, body: {
      local_group_id: string;
      base_version: number;
      confirm: true;
      auto_sync?: boolean;
      recipient_ids: string[];
    }): Promise<{
      group_id: string;
      version: number;
      size: number;
      updated_at: number;
      member_id: string;
    }> {
    return this.request('POST', `/api/v1/team/group-vaults/${encodeURIComponent(String(id))}/publish`, undefined, body);
  }

  /**
   * Aktuelle Version und Empfänger vor Veröffentlichung eines Gruppentresors
   *
   * `GET /api/v1/team/group-vaults/{id}/recipients`
   */
  getTeamGroupVaultsIdRecipients(id: string): Promise<{
      base_version: number;
      items: ({
        id: string;
        name: string;
        role: "owner" | "admin" | "editor" | "viewer";
        public_key: string;
        principal_id?: string;
      })[];
    }> {
    return this.request('GET', `/api/v1/team/group-vaults/${encodeURIComponent(String(id))}/recipients`, undefined, undefined);
  }

  /**
   * Veröffentlichten Gruppentresor entfernen; lokale Kopien behalten
   *
   * `POST /api/v1/team/group-vaults/{id}/remove`
   */
  postTeamGroupVaultsIdRemove(id: string, body: {
      version: number;
      confirm: true;
    }): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/team/group-vaults/${encodeURIComponent(String(id))}/remove`, undefined, body);
  }

  /**
   * Fortschritt einer Geräteübergabe abrufen
   *
   * `GET /api/v1/team/handovers/{id}`
   */
  getTeamHandoversId(id: string): Promise<{
      requester_name?: string | null;
      target_device_name?: string | null;
      id: string;
      profile_id: string;
      source_session_id: string;
      generation: number;
      requester_id: string;
      target_member_id: string | null;
      mode: "takeover" | "close";
      force: boolean;
      state: "requested" | "awaiting_approval" | "accepted" | "stopping" | "syncing" | "failed" | "reserved" | "completed" | "cancelled";
      final_version: number | null;
      target_session?: {
        id: string;
        profile_id: string;
        member_id: string;
        base_version: number;
        expires_at: number;
        device_id: string | null;
        device_name: string | null;
        purpose: "runtime" | "publish" | null;
        acquired_at: number | null;
        renewed_at: number | null;
        generation: number;
        phase: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
        kernel_started: boolean;
        start_id: string | null;
        last_seen_at: number;
        kernel: {
          engine: string;
          build: string;
        } | null;
        termination: {
          start_id: string;
          tree_empty: boolean;
          end_kind: "clean" | "forced" | "crashed";
          cookies_preserved: boolean;
        } | null;
        final_version: number | null;
        revoked: boolean;
      } | null;
      can_approve?: boolean;
      hard_end?: boolean;
      created_at?: number;
      updated_at?: number;
      error: {
        code: string;
        message: string;
      } | null;
      notices?: string[];
      phase: string;
      server_state?: string;
      target_error?: {
        code: string;
        message: string;
        stage: "preflight" | "download" | "import" | "start" | "ack";
        recovery_required: boolean;
        target_session_id: string;
        generation: number;
        observed_at: number;
      };
      can_cancel: boolean;
      can_retry: boolean;
    }> {
    return this.request('GET', `/api/v1/team/handovers/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Angefragte Geräteübergabe genehmigen oder ablehnen
   *
   * `POST /api/v1/team/handovers/{id}/approve`
   */
  postTeamHandoversIdApprove(id: string, body: {
      approved: boolean;
    }): Promise<{
      requester_name?: string | null;
      target_device_name?: string | null;
      id: string;
      profile_id: string;
      source_session_id: string;
      generation: number;
      requester_id: string;
      target_member_id: string | null;
      mode: "takeover" | "close";
      force: boolean;
      state: "requested" | "awaiting_approval" | "accepted" | "stopping" | "syncing" | "failed" | "reserved" | "completed" | "cancelled";
      final_version: number | null;
      target_session?: {
        id: string;
        profile_id: string;
        member_id: string;
        base_version: number;
        expires_at: number;
        device_id: string | null;
        device_name: string | null;
        purpose: "runtime" | "publish" | null;
        acquired_at: number | null;
        renewed_at: number | null;
        generation: number;
        phase: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
        kernel_started: boolean;
        start_id: string | null;
        last_seen_at: number;
        kernel: {
          engine: string;
          build: string;
        } | null;
        termination: {
          start_id: string;
          tree_empty: boolean;
          end_kind: "clean" | "forced" | "crashed";
          cookies_preserved: boolean;
        } | null;
        final_version: number | null;
        revoked: boolean;
      } | null;
      can_approve?: boolean;
      hard_end?: boolean;
      created_at?: number;
      updated_at?: number;
      error: {
        code: string;
        message: string;
      } | null;
      notices?: string[];
      phase: string;
      server_state?: string;
      target_error?: {
        code: string;
        message: string;
        stage: "preflight" | "download" | "import" | "start" | "ack";
        recovery_required: boolean;
        target_session_id: string;
        generation: number;
        observed_at: number;
      };
      can_cancel: boolean;
      can_retry: boolean;
    }> {
    return this.request('POST', `/api/v1/team/handovers/${encodeURIComponent(String(id))}/approve`, undefined, body);
  }

  /**
   * Geräteübergabe abbrechen
   *
   * `POST /api/v1/team/handovers/{id}/cancel`
   */
  postTeamHandoversIdCancel(id: string): Promise<{
      requester_name?: string | null;
      target_device_name?: string | null;
      id: string;
      profile_id: string;
      source_session_id: string;
      generation: number;
      requester_id: string;
      target_member_id: string | null;
      mode: "takeover" | "close";
      force: boolean;
      state: "requested" | "awaiting_approval" | "accepted" | "stopping" | "syncing" | "failed" | "reserved" | "completed" | "cancelled";
      final_version: number | null;
      target_session?: {
        id: string;
        profile_id: string;
        member_id: string;
        base_version: number;
        expires_at: number;
        device_id: string | null;
        device_name: string | null;
        purpose: "runtime" | "publish" | null;
        acquired_at: number | null;
        renewed_at: number | null;
        generation: number;
        phase: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
        kernel_started: boolean;
        start_id: string | null;
        last_seen_at: number;
        kernel: {
          engine: string;
          build: string;
        } | null;
        termination: {
          start_id: string;
          tree_empty: boolean;
          end_kind: "clean" | "forced" | "crashed";
          cookies_preserved: boolean;
        } | null;
        final_version: number | null;
        revoked: boolean;
      } | null;
      can_approve?: boolean;
      hard_end?: boolean;
      created_at?: number;
      updated_at?: number;
      error: {
        code: string;
        message: string;
      } | null;
      notices?: string[];
      phase: string;
      server_state?: string;
      target_error?: {
        code: string;
        message: string;
        stage: "preflight" | "download" | "import" | "start" | "ack";
        recovery_required: boolean;
        target_session_id: string;
        generation: number;
        observed_at: number;
      };
      can_cancel: boolean;
      can_retry: boolean;
    }> {
    return this.request('POST', `/api/v1/team/handovers/${encodeURIComponent(String(id))}/cancel`, undefined, undefined);
  }

  /**
   * Fehlgeschlagene Zielübernahme mit derselben Reservierung erneut versuchen
   *
   * `POST /api/v1/team/handovers/{id}/retry`
   */
  postTeamHandoversIdRetry(id: string, body: Record<string, never>): Promise<{
      requester_name?: string | null;
      target_device_name?: string | null;
      id: string;
      profile_id: string;
      source_session_id: string;
      generation: number;
      requester_id: string;
      target_member_id: string | null;
      mode: "takeover" | "close";
      force: boolean;
      state: "requested" | "awaiting_approval" | "accepted" | "stopping" | "syncing" | "failed" | "reserved" | "completed" | "cancelled";
      final_version: number | null;
      target_session?: {
        id: string;
        profile_id: string;
        member_id: string;
        base_version: number;
        expires_at: number;
        device_id: string | null;
        device_name: string | null;
        purpose: "runtime" | "publish" | null;
        acquired_at: number | null;
        renewed_at: number | null;
        generation: number;
        phase: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
        kernel_started: boolean;
        start_id: string | null;
        last_seen_at: number;
        kernel: {
          engine: string;
          build: string;
        } | null;
        termination: {
          start_id: string;
          tree_empty: boolean;
          end_kind: "clean" | "forced" | "crashed";
          cookies_preserved: boolean;
        } | null;
        final_version: number | null;
        revoked: boolean;
      } | null;
      can_approve?: boolean;
      hard_end?: boolean;
      created_at?: number;
      updated_at?: number;
      error: {
        code: string;
        message: string;
      } | null;
      notices?: string[];
      phase: string;
      server_state?: string;
      target_error?: {
        code: string;
        message: string;
        stage: "preflight" | "download" | "import" | "start" | "ack";
        recovery_required: boolean;
        target_session_id: string;
        generation: number;
        observed_at: number;
      };
      can_cancel: boolean;
      can_retry: boolean;
    }> {
    return this.request('POST', `/api/v1/team/handovers/${encodeURIComponent(String(id))}/retry`, undefined, body);
  }

  /**
   * Lokalen Teamdienst starten
   *
   * `POST /api/v1/team/host`
   */
  postTeamHost(body: {
      name: string;
    }): Promise<{
      connected: boolean;
      local_connection: boolean;
      cloud_team_id: string | null;
      profile_sync: {
        running: boolean;
        last_synced: number;
        error: string | null;
        awaiting_device_keys?: boolean;
        download_total: number;
        download_completed: number;
        initial_sync_pending: boolean;
        groups_synced: boolean;
        metadata_hydrated?: boolean;
      };
      key_sync: {
        running: boolean;
        checked: number;
        updated: number;
        last_synced: number;
        error: string | null;
      };
      hosting: boolean;
      server_url: string | null;
      links: ({
        profile_id: string;
        remote_id: string;
        version: number;
        error: string | null;
        warning?: string | null;
        notice?: string | null;
        scope?: "profile" | "cookies" | "browser";
        dirty?: boolean;
        archive_pending?: boolean;
        auto_blocked?: boolean;
        auto_sync?: boolean;
        selection_pending?: boolean;
        storage_full?: boolean;
        sync_pending?: boolean;
        sync_waiting?: string | null;
        synced_seq?: number;
        synced_stamp?: string;
      })[];
      links_total?: number;
      archive_pending_count?: number;
      group_sync: ({
        group_id: string;
        remote_group_id: string;
        mode: "cookies" | "browser";
      })[];
      pending_shares: ({
        id: string;
        kind: "member" | "access";
        remote_id: string;
        profile_id: string | null;
        member_id: string | null;
        member_ids?: string[] | null;
        group_id?: string | null;
        state: "pending" | "running" | "completed" | "failed";
        attempts: number;
        created_at: number;
        updated_at: number;
        next_attempt_at: number;
        expires_at: number;
        completed_at: number | null;
        result: unknown;
        error: {
          code: string;
          message: string;
        } | null;
        request_id: string | null;
        requested_by: string;
      })[];
      busy: string[];
      cross_team_transfers: ({
        profile_id: string;
        target_team: string;
        mode: "transfer" | "share";
        completed: boolean;
        needs_password: boolean;
      })[];
      transfers: ({
        profile_id: string;
        closing_session_id?: string;
        phase: "checking" | "preparing" | "uploading" | "downloading" | "applying";
        started_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('POST', `/api/v1/team/host`, undefined, body);
  }

  /**
   * Lokalen Teamdienst stoppen
   *
   * `POST /api/v1/team/host/stop`
   */
  postTeamHostStop(): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/team/host/stop`, undefined, undefined);
  }

  /**
   * Freigabe der lokalen Browserausführung anzeigen
   *
   * `GET /api/v1/team/hosted/config`
   */
  getTeamHostedConfig(): Promise<{
      enabled: boolean;
      profile_ids: string[];
      max_sessions: number;
    }> {
    return this.request('GET', `/api/v1/team/hosted/config`, undefined, undefined);
  }

  /**
   * Lokale Profile zur Browserausführung auf dem Teamhost freigeben
   *
   * `PUT /api/v1/team/hosted/config`
   */
  putTeamHostedConfig(body: {
      enabled: boolean;
      profile_ids: string[];
      max_sessions: number;
    }): Promise<{
      enabled: boolean;
      profile_ids: string[];
      max_sessions: number;
    }> {
    return this.request('PUT', `/api/v1/team/hosted/config`, undefined, body);
  }

  /**
   * Ausführbare Profile und Sitzungen auf dem Teamhost
   *
   * `GET /api/v1/team/hosted/profiles`
   */
  getTeamHostedProfiles(): Promise<{
      enabled: boolean;
      max_sessions: number;
      items: ({
        id: string;
        name: string;
        session: {
          remote_id: string;
          member_id: string;
          member_name: string;
          state: "starting" | "running" | "stopping";
          browser: {
            profile_id: string;
            profile_no: number;
            session_id: string;
            pid: number;
            debug_port: number;
            ws_endpoint: string;
            http: string;
            webdriver: string | null;
            kernel: {
              engine: string;
              version: string;
              build: string;
              source: string;
            };
            relay_port: number | null;
            exit_ip: string | null;
            proxy_country: string | null;
            timezone: string | null;
            languages: string[];
            started_at: number;
          } | null;
        } | null;
      })[];
    }> {
    return this.request('GET', `/api/v1/team/hosted/profiles`, undefined, undefined);
  }

  /**
   * Freigegebenen Browser auf dem lokalen Teamhost starten
   *
   * `POST /api/v1/team/hosted/profiles/{id}/start`
   */
  postTeamHostedProfilesIdStart(id: string): Promise<{
      remote_id: string;
      member_id: string;
      member_name: string;
      state: "starting" | "running" | "stopping";
      browser: {
        profile_id: string;
        profile_no: number;
        session_id: string;
        pid: number;
        debug_port: number;
        ws_endpoint: string;
        http: string;
        webdriver: string | null;
        kernel: {
          engine: string;
          version: string;
          build: string;
          source: string;
        };
        relay_port: number | null;
        exit_ip: string | null;
        proxy_country: string | null;
        timezone: string | null;
        languages: string[];
        started_at: number;
      } | null;
    }> {
    return this.request('POST', `/api/v1/team/hosted/profiles/${encodeURIComponent(String(id))}/start`, undefined, undefined);
  }

  /**
   * Eigene Host-Sitzung beenden
   *
   * `POST /api/v1/team/hosted/profiles/{id}/stop`
   */
  postTeamHostedProfilesIdStop(id: string): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/team/hosted/profiles/${encodeURIComponent(String(id))}/stop`, undefined, undefined);
  }

  /**
   * Team-Mitgliedschaft und Speicherlimit
   *
   * `GET /api/v1/team/info`
   */
  getTeamInfo(): Promise<{
      member: {
        email?: string;
        id: string;
        name: string;
        role: "owner" | "admin" | "editor" | "viewer";
        public_key: string;
        principal_id?: string;
        permissions: ("profiles:read" | "profiles:create" | "profiles:publish" | "profiles:hosted" | "profiles:takeover" | "profiles:delete" | "profiles:history_delete" | "workflows:share" | "members:manage" | "vaults:read" | "vaults:publish" | "vaults:delete")[];
        permission_group_id: string | null;
      };
      quota: number;
      used: number;
      accounting: {
        pending: number;
        error: string | null;
      } | null;
    }> {
    return this.request('GET', `/api/v1/team/info`, undefined, undefined);
  }

  /**
   * Einmalige Team-Einladung erstellen
   *
   * `POST /api/v1/team/invitations`
   */
  postTeamInvitations(body: {
      name: string;
      role: "admin" | "editor" | "viewer";
    }): Promise<{
      invitation_code: string;
      expires_at: number;
    }> {
    return this.request('POST', `/api/v1/team/invitations`, undefined, body);
  }

  /**
   * Lokaler Team-Einladung beitreten
   *
   * `POST /api/v1/team/join`
   */
  postTeamJoin(body: {
      invitation_code: string;
    }): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/team/join`, undefined, body);
  }

  /**
   * Team-Mitglieder
   *
   * `GET /api/v1/team/members`
   */
  getTeamMembers(): Promise<{
      items: ({
        email?: string;
        id: string;
        name: string;
        role: "owner" | "admin" | "editor" | "viewer";
        public_key: string;
        principal_id?: string;
        permissions: ("profiles:read" | "profiles:create" | "profiles:publish" | "profiles:hosted" | "profiles:takeover" | "profiles:delete" | "profiles:history_delete" | "workflows:share" | "members:manage" | "vaults:read" | "vaults:publish" | "vaults:delete")[];
        permission_group_id: string | null;
      })[];
    }> {
    return this.request('GET', `/api/v1/team/members`, undefined, undefined);
  }

  /**
   * Team-Zugang widerrufen
   *
   * `DELETE /api/v1/team/members/{id}`
   */
  deleteTeamMembersId(id: string): Promise<{
      ok: true;
    }> {
    return this.request('DELETE', `/api/v1/team/members/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Berechtigungsgruppe einem Teammitglied zuweisen
   *
   * `PUT /api/v1/team/members/{id}/permission-group`
   */
  putTeamMembersIdPermissionGroup(id: string, body: {
      group_id: null | string;
    }): Promise<{
      group_id: string | null;
    }> {
    return this.request('PUT', `/api/v1/team/members/${encodeURIComponent(String(id))}/permission-group`, undefined, body);
  }

  /**
   * Team-Rolle ändern
   *
   * `PUT /api/v1/team/members/{id}/role`
   */
  putTeamMembersIdRole(id: string, body: {
      role: "admin" | "editor" | "viewer";
    }): Promise<{
      id: string;
      name: string;
      role: "owner" | "admin" | "editor" | "viewer";
      public_key: string;
      principal_id?: string;
    }> {
    return this.request('PUT', `/api/v1/team/members/${encodeURIComponent(String(id))}/role`, undefined, body);
  }

  /**
   * Vorgemerkte Freigaben und Empfängeränderungen
   *
   * `GET /api/v1/team/pending-shares`
   */
  getTeamPendingShares(): Promise<{
      items: ({
        id: string;
        kind: "member" | "access";
        remote_id: string;
        profile_id: string | null;
        member_id: string | null;
        member_ids?: string[] | null;
        group_id?: string | null;
        state: "pending" | "running" | "completed" | "failed";
        attempts: number;
        created_at: number;
        updated_at: number;
        next_attempt_at: number;
        expires_at: number;
        completed_at: number | null;
        result: unknown;
        error: {
          code: string;
          message: string;
        } | null;
        request_id: string | null;
        requested_by: string;
      })[];
    }> {
    return this.request('GET', `/api/v1/team/pending-shares`, undefined, undefined);
  }

  /**
   * Vorgemerkte Freigabe abbrechen
   *
   * `DELETE /api/v1/team/pending-shares/{id}`
   */
  deleteTeamPendingSharesId(id: string): Promise<{
      ok: true;
    }> {
    return this.request('DELETE', `/api/v1/team/pending-shares/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Team-Berechtigungsgruppen auflisten
   *
   * `GET /api/v1/team/permission-groups`
   */
  getTeamPermissionGroups(): Promise<{
      items: ({
        id: string;
        name: string;
        permissions: ("profiles:read" | "profiles:create" | "profiles:publish" | "profiles:hosted" | "profiles:takeover" | "profiles:delete" | "profiles:history_delete" | "workflows:share" | "members:manage" | "vaults:read" | "vaults:publish" | "vaults:delete")[];
        members: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/team/permission-groups`, undefined, undefined);
  }

  /**
   * Team-Berechtigungsgruppe erstellen
   *
   * `POST /api/v1/team/permission-groups`
   */
  postTeamPermissionGroups(body: {
      name: string;
      permissions: ("profiles:read" | "profiles:create" | "profiles:publish" | "profiles:hosted" | "profiles:takeover" | "profiles:delete" | "profiles:history_delete" | "workflows:share" | "members:manage" | "vaults:read" | "vaults:publish" | "vaults:delete")[];
    }): Promise<{
      id: string;
      name: string;
      permissions: ("profiles:read" | "profiles:create" | "profiles:publish" | "profiles:hosted" | "profiles:takeover" | "profiles:delete" | "profiles:history_delete" | "workflows:share" | "members:manage" | "vaults:read" | "vaults:publish" | "vaults:delete")[];
      members: number;
    }> {
    return this.request('POST', `/api/v1/team/permission-groups`, undefined, body);
  }

  /**
   * Team-Berechtigungsgruppe ändern
   *
   * `PUT /api/v1/team/permission-groups/{id}`
   */
  putTeamPermissionGroupsId(id: string, body: {
      name: string;
      permissions: ("profiles:read" | "profiles:create" | "profiles:publish" | "profiles:hosted" | "profiles:takeover" | "profiles:delete" | "profiles:history_delete" | "workflows:share" | "members:manage" | "vaults:read" | "vaults:publish" | "vaults:delete")[];
    }): Promise<{
      id: string;
      name: string;
      permissions: ("profiles:read" | "profiles:create" | "profiles:publish" | "profiles:hosted" | "profiles:takeover" | "profiles:delete" | "profiles:history_delete" | "workflows:share" | "members:manage" | "vaults:read" | "vaults:publish" | "vaults:delete")[];
      members: number;
    }> {
    return this.request('PUT', `/api/v1/team/permission-groups/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Nicht zugewiesene Team-Berechtigungsgruppe löschen
   *
   * `DELETE /api/v1/team/permission-groups/{id}`
   */
  deleteTeamPermissionGroupsId(id: string): Promise<{
      ok: true;
    }> {
    return this.request('DELETE', `/api/v1/team/permission-groups/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Zugängliche Team-Profilgruppen auflisten
   *
   * `GET /api/v1/team/profile-groups`
   */
  getTeamProfileGroups(): Promise<{
      items: ({
        id: string;
        name: string;
        member_ids: string[] | null;
        profiles: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/team/profile-groups`, undefined, undefined);
  }

  /**
   * Team-Profilgruppe erstellen
   *
   * `POST /api/v1/team/profile-groups`
   */
  postTeamProfileGroups(body: {
      name: string;
      member_ids: null | string[];
    }): Promise<{
      id: string;
      name: string;
      member_ids: string[] | null;
      profiles: number;
    }> {
    return this.request('POST', `/api/v1/team/profile-groups`, undefined, body);
  }

  /**
   * Team-Profilgruppe ändern
   *
   * `PUT /api/v1/team/profile-groups/{id}`
   */
  putTeamProfileGroupsId(id: string, body: {
      name: string;
      member_ids: null | string[];
    }): Promise<{
      id: string;
      name: string;
      member_ids: string[] | null;
      profiles: number;
    }> {
    return this.request('PUT', `/api/v1/team/profile-groups/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Nicht verwendete Team-Profilgruppe löschen
   *
   * `DELETE /api/v1/team/profile-groups/{id}`
   */
  deleteTeamProfileGroupsId(id: string): Promise<{
      ok: true;
    }> {
    return this.request('DELETE', `/api/v1/team/profile-groups/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Für dieses Mitglied verschlüsselte Profile
   *
   * `GET /api/v1/team/profiles`
   */
  getTeamProfiles(): Promise<{
      items: ({
        id: string;
        group_id: string | null;
        version: number;
        size: number;
        updated_at: number;
        name: string;
        scope: "profile" | "cookies" | "browser";
        lease?: {
          id?: string;
          generation?: number;
          phase?: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
          kernel_started?: boolean;
          last_seen_at?: number;
          online?: boolean;
          local?: boolean;
          can_resume?: boolean;
          kernel?: {
            engine: string;
            build: string;
          } | null;
          handover?: {
            requester_name?: string | null;
            target_device_name?: string | null;
            id: string;
            profile_id: string;
            source_session_id: string;
            generation: number;
            requester_id: string;
            target_member_id: string | null;
            mode: "takeover" | "close";
            force: boolean;
            state: "requested" | "awaiting_approval" | "accepted" | "stopping" | "syncing" | "failed" | "reserved" | "completed" | "cancelled";
            final_version: number | null;
            target_session?: {
              id: string;
              profile_id: string;
              member_id: string;
              base_version: number;
              expires_at: number;
              device_id: string | null;
              device_name: string | null;
              purpose: "runtime" | "publish" | null;
              acquired_at: number | null;
              renewed_at: number | null;
              generation: number;
              phase: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
              kernel_started: boolean;
              start_id: string | null;
              last_seen_at: number;
              kernel: {
                engine: string;
                build: string;
              } | null;
              termination: {
                start_id: string;
                tree_empty: boolean;
                end_kind: "clean" | "forced" | "crashed";
                cookies_preserved: boolean;
              } | null;
              final_version: number | null;
              revoked: boolean;
            } | null;
            can_approve?: boolean;
            hard_end?: boolean;
            created_at?: number;
            updated_at?: number;
            error?: string | null;
            notices?: string[];
          } | null;
          actions?: {
            takeover?: boolean;
            close?: boolean;
            force?: boolean;
            discard?: boolean;
            request_approval?: boolean;
            stop?: boolean;
          };
          member_id: string;
          member_name: string | null;
          email: string | null;
          device_id: string | null;
          device_name: string | null;
          purpose: "runtime" | "publish" | null;
          acquired_at: number | null;
          renewed_at: number | null;
          expires_at: number;
        } | null;
        hard_end?: boolean;
      })[];
    }> {
    return this.request('GET', `/api/v1/team/profiles`, undefined, undefined);
  }

  /**
   * Team-Freigabe einschließlich aller Serverversionen löschen
   *
   * `DELETE /api/v1/team/profiles/{id}`
   */
  deleteTeamProfilesId(id: string): Promise<{
      ok: true;
      pending_bytes: number;
    }> {
    return this.request('DELETE', `/api/v1/team/profiles/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Empfängerauswahl einer Team-Freigabe
   *
   * `GET /api/v1/team/profiles/{id}/access`
   */
  getTeamProfilesIdAccess(id: string): Promise<{
      member_ids: string[] | null;
      group_id: string | null;
    }> {
    return this.request('GET', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/access`, undefined, undefined);
  }

  /**
   * Zugriff auf eine Team-Freigabe beschränken
   *
   * `PUT /api/v1/team/profiles/{id}/access`
   */
  putTeamProfilesIdAccess(id: string, body: {
      member_ids?: null | string[];
      group_id?: null | string;
      queue_if_locked?: boolean;
    }): Promise<{
      member_ids: string[] | null;
      group_id: string | null;
    }> {
    return this.request('PUT', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/access`, undefined, body);
  }

  /**
   * Ausgewählte Cloud-Daten in das verknüpfte lokale Profil übernehmen
   *
   * `POST /api/v1/team/profiles/{id}/apply`
   */
  postTeamProfilesIdApply(id: string, body: {
      preview_token: string;
      areas: ("cookies" | "browser_data" | "profile_settings" | "credentials")[];
    }): Promise<{
      profile_id: string;
      version: number;
      areas: ("cookies" | "browser_data" | "profile_settings" | "credentials")[];
      partial: boolean;
    }> {
    return this.request('POST', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/apply`, undefined, body);
  }

  /**
   * Ungeklärte Sitzung ausdrücklich verwerfen
   *
   * `POST /api/v1/team/profiles/{id}/discard`
   */
  postTeamProfilesIdDiscard(id: string, body: {
      expected_session_id: string;
      generation: number;
      confirmed: true;
    }): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/discard`, undefined, body);
  }

  /**
   * Freigabe als neues lokales Profil laden
   *
   * `POST /api/v1/team/profiles/{id}/download`
   */
  postTeamProfilesIdDownload(id: string, body: {
      preview_token?: string;
    }): Promise<{
      profile_id: string;
      version: number;
    }> {
    return this.request('POST', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/download`, undefined, body);
  }

  /**
   * Gemeinsames Profil auf anderem Gerät schließen oder hier übernehmen
   *
   * `POST /api/v1/team/profiles/{id}/handover`
   */
  postTeamProfilesIdHandover(id: string, body: {
      mode: "takeover" | "close";
      force?: boolean;
      confirmed?: boolean;
      request_id?: string;
      expected_session_id?: string;
      generation?: number;
    }): Promise<{
      requester_name?: string | null;
      target_device_name?: string | null;
      id: string;
      profile_id: string;
      source_session_id: string;
      generation: number;
      requester_id: string;
      target_member_id: string | null;
      mode: "takeover" | "close";
      force: boolean;
      state: "requested" | "awaiting_approval" | "accepted" | "stopping" | "syncing" | "failed" | "reserved" | "completed" | "cancelled";
      final_version: number | null;
      target_session?: {
        id: string;
        profile_id: string;
        member_id: string;
        base_version: number;
        expires_at: number;
        device_id: string | null;
        device_name: string | null;
        purpose: "runtime" | "publish" | null;
        acquired_at: number | null;
        renewed_at: number | null;
        generation: number;
        phase: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
        kernel_started: boolean;
        start_id: string | null;
        last_seen_at: number;
        kernel: {
          engine: string;
          build: string;
        } | null;
        termination: {
          start_id: string;
          tree_empty: boolean;
          end_kind: "clean" | "forced" | "crashed";
          cookies_preserved: boolean;
        } | null;
        final_version: number | null;
        revoked: boolean;
      } | null;
      can_approve?: boolean;
      hard_end?: boolean;
      created_at?: number;
      updated_at?: number;
      error: {
        code: string;
        message: string;
      } | null;
      notices?: string[];
      phase: string;
      server_state?: string;
      target_error?: {
        code: string;
        message: string;
        stage: "preflight" | "download" | "import" | "start" | "ack";
        recovery_required: boolean;
        target_session_id: string;
        generation: number;
        observed_at: number;
      };
      can_cancel: boolean;
      can_retry: boolean;
    }> {
    return this.request('POST', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/handover`, undefined, body);
  }

  /**
   * Aktuelle Nutzung einer Team-Freigabe auf anderen Geräten
   *
   * `GET /api/v1/team/profiles/{id}/lease`
   */
  getTeamProfilesIdLease(id: string): Promise<{
      profile_id: string;
      lease: {
        id?: string;
        generation?: number;
        phase?: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
        kernel_started?: boolean;
        last_seen_at?: number;
        online?: boolean;
        local?: boolean;
        can_resume?: boolean;
        kernel?: {
          engine: string;
          build: string;
        } | null;
        handover?: {
          requester_name?: string | null;
          target_device_name?: string | null;
          id: string;
          profile_id: string;
          source_session_id: string;
          generation: number;
          requester_id: string;
          target_member_id: string | null;
          mode: "takeover" | "close";
          force: boolean;
          state: "requested" | "awaiting_approval" | "accepted" | "stopping" | "syncing" | "failed" | "reserved" | "completed" | "cancelled";
          final_version: number | null;
          target_session?: {
            id: string;
            profile_id: string;
            member_id: string;
            base_version: number;
            expires_at: number;
            device_id: string | null;
            device_name: string | null;
            purpose: "runtime" | "publish" | null;
            acquired_at: number | null;
            renewed_at: number | null;
            generation: number;
            phase: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
            kernel_started: boolean;
            start_id: string | null;
            last_seen_at: number;
            kernel: {
              engine: string;
              build: string;
            } | null;
            termination: {
              start_id: string;
              tree_empty: boolean;
              end_kind: "clean" | "forced" | "crashed";
              cookies_preserved: boolean;
            } | null;
            final_version: number | null;
            revoked: boolean;
          } | null;
          can_approve?: boolean;
          hard_end?: boolean;
          created_at?: number;
          updated_at?: number;
          error?: string | null;
          notices?: string[];
        } | null;
        actions?: {
          takeover?: boolean;
          close?: boolean;
          force?: boolean;
          discard?: boolean;
          request_approval?: boolean;
          stop?: boolean;
        };
        member_id: string;
        member_name: string | null;
        email: string | null;
        device_id: string | null;
        device_name: string | null;
        purpose: "runtime" | "publish" | null;
        acquired_at: number | null;
        renewed_at: number | null;
        expires_at: number;
      } | null;
    }> {
    return this.request('GET', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/lease`, undefined, undefined);
  }

  /**
   * Geschlossenes Profil verschlüsselt im Team veröffentlichen
   *
   * `POST /api/v1/team/profiles/{id}/publish`
   */
  postTeamProfilesIdPublish(id: string, body: {
      member_ids?: null | string[];
      group_id?: null | string;
      scope?: "profile" | "cookies" | "browser";
      preview_token?: string;
    }): Promise<{
      id: string;
      version: number;
    }> {
    return this.request('POST', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/publish`, undefined, body);
  }

  /**
   * Profil in ein anderes Kontoteam übertragen oder teilen
   *
   * `POST /api/v1/team/profiles/{id}/transfer`
   */
  postTeamProfilesIdTransfer(id: string, body: {
      target_team_id: string;
      mode: "transfer" | "share";
      password: string;
    }): Promise<{
      id: string;
      mode: "transfer" | "share";
    }> {
    return this.request('POST', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/transfer`, undefined, body);
  }

  /**
   * Cookies, Dateien und Einstellungen vor der Übertragung vergleichen
   *
   * `GET /api/v1/team/profiles/{id}/transfer-comparison`
   */
  getTeamProfilesIdTransferComparison(id: string, query: {
      direction: "publish" | "download" | "apply";
      scope?: "profile" | "cookies" | "browser";
    }): Promise<{
      token: string;
      total: number;
      unchanged: number;
      truncated: boolean;
      rows: ({
        area: "cookies" | "browser_data" | "profile_settings" | "credentials";
        key: string;
        change: "local_only" | "cloud_only" | "changed";
        local: string | null;
        cloud: string | null;
        protected: boolean;
      })[];
    }> {
    return this.request('GET', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/transfer-comparison`, query, undefined);
  }

  /**
   * Datenumfang und Versionen vor einer Profilübertragung prüfen
   *
   * `GET /api/v1/team/profiles/{id}/transfer-preview`
   */
  getTeamProfilesIdTransferPreview(id: string, query: {
      direction: "publish" | "download" | "apply";
      scope?: "profile" | "cookies" | "browser";
    }): Promise<{
      direction: "publish" | "download" | "apply";
      scope: "profile" | "cookies" | "browser";
      name: string;
      token: string;
      local_version: number;
      remote_version: number;
      remote_hash: string | null;
      local_state: string;
      local_changed: boolean;
      effect: "new_local" | "new_version" | "new_share" | "selected_local";
      blocked: boolean;
      reason: string | null;
      fields: string[];
    }> {
    return this.request('GET', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/transfer-preview`, query, undefined);
  }

  /**
   * Noch nicht übernommene Teamübertragung abbrechen
   *
   * `POST /api/v1/team/profiles/{id}/transfer/cancel`
   */
  postTeamProfilesIdTransferCancel(id: string): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/transfer/cancel`, undefined, undefined);
  }

  /**
   * Bestätigte Teamübertragung abschließen und lokale Kopie behalten
   *
   * `POST /api/v1/team/profiles/{id}/transfer/keep-local`
   */
  postTeamProfilesIdTransferKeepLocal(id: string): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/transfer/keep-local`, undefined, undefined);
  }

  /**
   * Lokales Profil von der Team-Freigabe lösen
   *
   * `POST /api/v1/team/profiles/{id}/unlink`
   */
  postTeamProfilesIdUnlink(id: string): Promise<{
      ok: true;
    }> {
    return this.request('POST', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/unlink`, undefined, undefined);
  }

  /**
   * Zugängliche Versionen einer Team-Freigabe
   *
   * `GET /api/v1/team/profiles/{id}/versions`
   */
  getTeamProfilesIdVersions(id: string, query?: {
      before?: number;
    }): Promise<{
      items: ({
        id: string;
        group_id: string | null;
        version: number;
        size: number;
        updated_at: number;
        name: string;
        scope: "profile" | "cookies" | "browser";
        lease?: {
          id?: string;
          generation?: number;
          phase?: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
          kernel_started?: boolean;
          last_seen_at?: number;
          online?: boolean;
          local?: boolean;
          can_resume?: boolean;
          kernel?: {
            engine: string;
            build: string;
          } | null;
          handover?: {
            requester_name?: string | null;
            target_device_name?: string | null;
            id: string;
            profile_id: string;
            source_session_id: string;
            generation: number;
            requester_id: string;
            target_member_id: string | null;
            mode: "takeover" | "close";
            force: boolean;
            state: "requested" | "awaiting_approval" | "accepted" | "stopping" | "syncing" | "failed" | "reserved" | "completed" | "cancelled";
            final_version: number | null;
            target_session?: {
              id: string;
              profile_id: string;
              member_id: string;
              base_version: number;
              expires_at: number;
              device_id: string | null;
              device_name: string | null;
              purpose: "runtime" | "publish" | null;
              acquired_at: number | null;
              renewed_at: number | null;
              generation: number;
              phase: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
              kernel_started: boolean;
              start_id: string | null;
              last_seen_at: number;
              kernel: {
                engine: string;
                build: string;
              } | null;
              termination: {
                start_id: string;
                tree_empty: boolean;
                end_kind: "clean" | "forced" | "crashed";
                cookies_preserved: boolean;
              } | null;
              final_version: number | null;
              revoked: boolean;
            } | null;
            can_approve?: boolean;
            hard_end?: boolean;
            created_at?: number;
            updated_at?: number;
            error?: string | null;
            notices?: string[];
          } | null;
          actions?: {
            takeover?: boolean;
            close?: boolean;
            force?: boolean;
            discard?: boolean;
            request_approval?: boolean;
            stop?: boolean;
          };
          member_id: string;
          member_name: string | null;
          email: string | null;
          device_id: string | null;
          device_name: string | null;
          purpose: "runtime" | "publish" | null;
          acquired_at: number | null;
          renewed_at: number | null;
          expires_at: number;
        } | null;
        hard_end?: boolean;
        kernel: string | null;
        synced_by: string | null;
      })[];
      next_before: number | null;
    }> {
    return this.request('GET', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/versions`, query, undefined);
  }

  /**
   * Frühere Cloud-Versionen löschen und aktuellen Stand behalten
   *
   * `DELETE /api/v1/team/profiles/{id}/versions`
   */
  deleteTeamProfilesIdVersions(id: string, query: {
      base_version: number;
    }): Promise<{
      ok: true;
      pending_bytes: number;
    }> {
    return this.request('DELETE', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/versions`, query, undefined);
  }

  /**
   * Alte Serverversion einer Team-Freigabe löschen
   *
   * `DELETE /api/v1/team/profiles/{id}/versions/{version}`
   */
  deleteTeamProfilesIdVersionsVersion(id: string, version: number): Promise<{
      ok: true;
      pending_bytes: number;
    }> {
    return this.request('DELETE', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/versions/${encodeURIComponent(String(version))}`, undefined, undefined);
  }

  /**
   * Frühere Team-Version als unabhängige lokale Kopie laden
   *
   * `POST /api/v1/team/profiles/{id}/versions/{version}/download`
   */
  postTeamProfilesIdVersionsVersionDownload(id: string, version: number): Promise<{
      profile_id: string;
      version: number;
    }> {
    return this.request('POST', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/versions/${encodeURIComponent(String(version))}/download`, undefined, undefined);
  }

  /**
   * Frühere Cloud-Version im bestehenden Profil wiederherstellen
   *
   * `POST /api/v1/team/profiles/{id}/versions/{version}/restore`
   */
  postTeamProfilesIdVersionsVersionRestore(id: string, version: number, body: {
      profile_id: string;
      row_version: number;
    }): Promise<{
      profile_id: string;
      version: number;
      published: boolean;
      error: string | null;
    }> {
    return this.request('POST', `/api/v1/team/profiles/${encodeURIComponent(String(id))}/versions/${encodeURIComponent(String(version))}/restore`, undefined, body);
  }

  /**
   * Synchronisierte Team-Proxy-Pools und Status abrufen
   *
   * `GET /api/v1/team/proxy-pools`
   */
  getTeamProxyPools(): Promise<{
      synced: boolean;
      revision: number;
      last_synced_at: number | null;
      credentials_redacted: boolean;
      credentialsRedacted: boolean;
      conflicts: ({
        id: string;
        name: string | null;
        local_revision: number;
        remote_revision: number;
        reason: string;
        kind: "proxy_group" | "proxy";
        local_id: string | null;
      })[];
      proxy_groups: ({
        id: string;
        uid: string;
        name: string;
        proxy_count: number;
        profile_count: number;
        profile_names: string[];
        sort_order: number;
        created_at: number | null;
        updated_at: number | null;
        is_default: boolean;
      })[];
      proxies: ({
        group_id: null | string;
        ssh_key_set: boolean;
        id: string;
        compat_proxy_id: null | string;
        name: null | string;
        protocol: string;
        host: null | string;
        port: null | number;
        username: null | string;
        password_set: boolean;
        change_ip_url: null | string;
        change_ip_cooldown_s: null | number;
        provider: null | string;
        provider_params: Record<string, string>;
        ip_checker: null | string;
        remark: null | string;
        tags: string[];
        last_check: {
          ok: boolean;
          checked_at: number;
          error_class: null | string;
          error_code: null | string;
          protocol_detected: null | string;
          ipv4: null | string;
          ipv6: null | string;
          country: null | string;
          region: null | string;
          city: null | string;
          postal_code: null | string;
          latitude: null | number;
          longitude: null | number;
          accuracy_km: null | number;
          timezone: null | string;
          utc_offset: null | string;
          languages: string[];
          asn: null | number;
          as_org: null | string;
          latency_ms: {
            tcp: null | number;
            handshake: null | number;
            first_byte: null | number;
          };
          geo_source: null | string;
          duplicate_profiles: number;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
        } | null;
        last_check_at: null | number;
        profile_count: number;
        created_at: number;
        updated_at: number;
        row_version: number;
        deleted_at: null | number;
        purge_after: null | number;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
      })[];
    }> {
    return this.request('GET', `/api/v1/team/proxy-pools`, undefined, undefined);
  }

  /**
   * Team-Proxy-Pools mit dem Server synchronisieren
   *
   * `POST /api/v1/team/proxy-pools/sync`
   */
  postTeamProxyPoolsSync(body: {
      mode?: "both" | "pull" | "push";
      conflict_strategy?: "reject" | "last_write_wins";
      force_full?: boolean;
    }): Promise<{
      credentials_redacted: boolean;
      credentialsRedacted: boolean;
      conflicts: ({
        id: string;
        name: string | null;
        local_revision: number;
        remote_revision: number;
        reason: string;
        kind: "proxy_group" | "proxy";
        local_id: string | null;
      })[];
      proxy_groups: ({
        id: string;
        uid: string;
        name: string;
        proxy_count: number;
        profile_count: number;
        profile_names: string[];
        sort_order: number;
        created_at: number | null;
        updated_at: number | null;
        is_default: boolean;
      })[];
      proxies: ({
        group_id: null | string;
        ssh_key_set: boolean;
        id: string;
        compat_proxy_id: null | string;
        name: null | string;
        protocol: string;
        host: null | string;
        port: null | number;
        username: null | string;
        password_set: boolean;
        change_ip_url: null | string;
        change_ip_cooldown_s: null | number;
        provider: null | string;
        provider_params: Record<string, string>;
        ip_checker: null | string;
        remark: null | string;
        tags: string[];
        last_check: {
          ok: boolean;
          checked_at: number;
          error_class: null | string;
          error_code: null | string;
          protocol_detected: null | string;
          ipv4: null | string;
          ipv6: null | string;
          country: null | string;
          region: null | string;
          city: null | string;
          postal_code: null | string;
          latitude: null | number;
          longitude: null | number;
          accuracy_km: null | number;
          timezone: null | string;
          utc_offset: null | string;
          languages: string[];
          asn: null | number;
          as_org: null | string;
          latency_ms: {
            tcp: null | number;
            handshake: null | number;
            first_byte: null | number;
          };
          geo_source: null | string;
          duplicate_profiles: number;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
        } | null;
        last_check_at: null | number;
        profile_count: number;
        created_at: number;
        updated_at: number;
        row_version: number;
        deleted_at: null | number;
        purge_after: null | number;
        credentials_redacted?: boolean;
        credentialsRedacted?: boolean;
      })[];
      revision: number;
      pulled_groups: number;
      pulled_proxies: number;
      pushed_groups: number;
      pushed_proxies: number;
    }> {
    return this.request('POST', `/api/v1/team/proxy-pools/sync`, undefined, body);
  }

  /**
   * Status des geräteübergreifenden Sitzungsprotokolls
   *
   * `GET /api/v1/team/session-protocol`
   */
  getTeamSessionProtocol(): Promise<{
      version: number;
      strict: boolean;
      restore_blocked: boolean;
      epoch?: string;
    }> {
    return this.request('GET', `/api/v1/team/session-protocol`, undefined, undefined);
  }

  /**
   * Strikte Sitzungsverwaltung für das Team aktivieren
   *
   * `PUT /api/v1/team/session-protocol`
   */
  putTeamSessionProtocol(body: {
      strict: boolean;
    }): Promise<{
      version: number;
      strict: boolean;
      restore_blocked: boolean;
      epoch?: string;
    }> {
    return this.request('PUT', `/api/v1/team/session-protocol`, undefined, body);
  }

  /**
   * Starts nach Wiederherstellung einer Teamdatenbank sperren
   *
   * `POST /api/v1/team/session-restore-barrier`
   */
  postTeamSessionRestoreBarrier(body: {
      blocked: boolean;
    }): Promise<{
      version: number;
      strict: boolean;
      restore_blocked: boolean;
      epoch?: string;
    }> {
    return this.request('POST', `/api/v1/team/session-restore-barrier`, undefined, body);
  }

  /**
   * Geräteübergreifende Profilbelegung gebündelt abrufen
   *
   * `GET /api/v1/team/sessions`
   */
  getTeamSessions(): Promise<{
      supported: boolean;
      strict: boolean;
      observed_at: number;
      items: ({
        profile_id: string;
        remote_id: string;
        forced_snapshot?: boolean;
        recovery_checkpoint_at?: number | null;
        lease: {
          id?: string;
          generation?: number;
          phase?: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
          kernel_started?: boolean;
          last_seen_at?: number;
          online?: boolean;
          local?: boolean;
          can_resume?: boolean;
          kernel?: {
            engine: string;
            build: string;
          } | null;
          handover?: {
            requester_name?: string | null;
            target_device_name?: string | null;
            id: string;
            profile_id: string;
            source_session_id: string;
            generation: number;
            requester_id: string;
            target_member_id: string | null;
            mode: "takeover" | "close";
            force: boolean;
            state: "requested" | "awaiting_approval" | "accepted" | "stopping" | "syncing" | "failed" | "reserved" | "completed" | "cancelled";
            final_version: number | null;
            target_session?: {
              id: string;
              profile_id: string;
              member_id: string;
              base_version: number;
              expires_at: number;
              device_id: string | null;
              device_name: string | null;
              purpose: "runtime" | "publish" | null;
              acquired_at: number | null;
              renewed_at: number | null;
              generation: number;
              phase: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
              kernel_started: boolean;
              start_id: string | null;
              last_seen_at: number;
              kernel: {
                engine: string;
                build: string;
              } | null;
              termination: {
                start_id: string;
                tree_empty: boolean;
                end_kind: "clean" | "forced" | "crashed";
                cookies_preserved: boolean;
              } | null;
              final_version: number | null;
              revoked: boolean;
            } | null;
            can_approve?: boolean;
            hard_end?: boolean;
            created_at?: number;
            updated_at?: number;
            error?: string | null;
            notices?: string[];
          } | null;
          actions?: {
            takeover?: boolean;
            close?: boolean;
            force?: boolean;
            discard?: boolean;
            request_approval?: boolean;
            stop?: boolean;
          };
          member_id: string;
          member_name: string | null;
          email: string | null;
          device_id: string | null;
          device_name: string | null;
          purpose: "runtime" | "publish" | null;
          acquired_at: number | null;
          renewed_at: number | null;
          expires_at: number;
        } | null;
        operation?: {
          requester_name?: string | null;
          target_device_name?: string | null;
          id: string;
          profile_id: string;
          source_session_id: string;
          generation: number;
          requester_id: string;
          target_member_id: string | null;
          mode: "takeover" | "close";
          force: boolean;
          state: "requested" | "awaiting_approval" | "accepted" | "stopping" | "syncing" | "failed" | "reserved" | "completed" | "cancelled";
          final_version: number | null;
          target_session?: {
            id: string;
            profile_id: string;
            member_id: string;
            base_version: number;
            expires_at: number;
            device_id: string | null;
            device_name: string | null;
            purpose: "runtime" | "publish" | null;
            acquired_at: number | null;
            renewed_at: number | null;
            generation: number;
            phase: "preparing" | "reserved" | "running" | "stopping" | "stopped" | "syncing" | "sync_failed" | "recovery_required";
            kernel_started: boolean;
            start_id: string | null;
            last_seen_at: number;
            kernel: {
              engine: string;
              build: string;
            } | null;
            termination: {
              start_id: string;
              tree_empty: boolean;
              end_kind: "clean" | "forced" | "crashed";
              cookies_preserved: boolean;
            } | null;
            final_version: number | null;
            revoked: boolean;
          } | null;
          can_approve?: boolean;
          hard_end?: boolean;
          created_at?: number;
          updated_at?: number;
          error: {
            code: string;
            message: string;
          } | null;
          notices?: string[];
          phase: string;
          server_state?: string;
          target_error?: {
            code: string;
            message: string;
            stage: "preflight" | "download" | "import" | "start" | "ack";
            recovery_required: boolean;
            target_session_id: string;
            generation: number;
            observed_at: number;
          };
          can_cancel: boolean;
          can_retry: boolean;
        };
        error?: string;
      })[];
    }> {
    return this.request('GET', `/api/v1/team/sessions`, undefined, undefined);
  }

  /**
   * Geteilte Profilkennungen
   *
   * `GET /api/v1/team/sharing`
   */
  getTeamSharing(): Promise<{
      ids: string[];
      recipients: {
        member: string;
        profiles: string[];
      }[];
    }> {
    return this.request('GET', `/api/v1/team/sharing`, undefined, undefined);
  }

  /**
   * Profilauswahl eines Mitglieds einschränken
   *
   * `PUT /api/v1/team/sharing`
   */
  putTeamSharing(body: {
      group: boolean;
      id: string;
      member: string;
      version: string;
      future: boolean;
      selected: string[];
      expires: number | null;
    }): Promise<{
      version: string;
      profiles: string[];
      items: ({
        member: string;
        eligible: boolean;
        available: string[];
        selected: string[];
        future: boolean;
        expires: number | null;
      })[];
    }> {
    return this.request('PUT', `/api/v1/team/sharing`, undefined, body);
  }

  /**
   * Profilauswahl eines Teams
   *
   * `GET /api/v1/team/sharing/{kind}/{id}`
   */
  getTeamSharingKindId(kind: "group" | "profile", id: string): Promise<{
      version: string;
      profiles: string[];
      items: ({
        member: string;
        eligible: boolean;
        available: string[];
        selected: string[];
        future: boolean;
        expires: number | null;
      })[];
    }> {
    return this.request('GET', `/api/v1/team/sharing/${encodeURIComponent(String(kind))}/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Automatischen Cloud-Profilabgleich jetzt ausführen
   *
   * `POST /api/v1/team/synchronize`
   */
  postTeamSynchronize(): Promise<{
      connected: boolean;
      local_connection: boolean;
      cloud_team_id: string | null;
      profile_sync: {
        running: boolean;
        last_synced: number;
        error: string | null;
        awaiting_device_keys?: boolean;
        download_total: number;
        download_completed: number;
        initial_sync_pending: boolean;
        groups_synced: boolean;
        metadata_hydrated?: boolean;
      };
      key_sync: {
        running: boolean;
        checked: number;
        updated: number;
        last_synced: number;
        error: string | null;
      };
      hosting: boolean;
      server_url: string | null;
      links: ({
        profile_id: string;
        remote_id: string;
        version: number;
        error: string | null;
        warning?: string | null;
        notice?: string | null;
        scope?: "profile" | "cookies" | "browser";
        dirty?: boolean;
        archive_pending?: boolean;
        auto_blocked?: boolean;
        auto_sync?: boolean;
        selection_pending?: boolean;
        storage_full?: boolean;
        sync_pending?: boolean;
        sync_waiting?: string | null;
        synced_seq?: number;
        synced_stamp?: string;
      })[];
      links_total?: number;
      archive_pending_count?: number;
      group_sync: ({
        group_id: string;
        remote_group_id: string;
        mode: "cookies" | "browser";
      })[];
      pending_shares: ({
        id: string;
        kind: "member" | "access";
        remote_id: string;
        profile_id: string | null;
        member_id: string | null;
        member_ids?: string[] | null;
        group_id?: string | null;
        state: "pending" | "running" | "completed" | "failed";
        attempts: number;
        created_at: number;
        updated_at: number;
        next_attempt_at: number;
        expires_at: number;
        completed_at: number | null;
        result: unknown;
        error: {
          code: string;
          message: string;
        } | null;
        request_id: string | null;
        requested_by: string;
      })[];
      busy: string[];
      cross_team_transfers: ({
        profile_id: string;
        target_team: string;
        mode: "transfer" | "share";
        completed: boolean;
        needs_password: boolean;
      })[];
      transfers: ({
        profile_id: string;
        closing_session_id?: string;
        phase: "checking" | "preparing" | "uploading" | "downloading" | "applying";
        started_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('POST', `/api/v1/team/synchronize`, undefined, undefined);
  }

  /**
   * API-Tokens auflisten (ohne Klartext)
   *
   * `GET /api/v1/tokens`
   */
  getTokens(): Promise<{
      items: ({
        id: string;
        name: string;
        kind: string;
        token_hint: string;
        scopes: string[];
        group_ids: string[] | null;
        created_at: number;
        last_used_at: null | number;
        expires_at: null | number;
        revoked_at: null | number;
        agent_policy: null | {
          allowed_domains: null | string[];
          blocked_domains: string[];
          confirm: ("login" | "upload" | "script" | "sensitive_click" | "delete")[];
        };
      })[];
    }> {
    return this.request('GET', `/api/v1/tokens`, undefined, undefined);
  }

  /**
   * API-Token erzeugen; der Klartext wird nur in dieser Antwort geliefert
   *
   * `POST /api/v1/tokens`
   */
  postTokens(body: {
      name: string;
      kind?: "native" | "mcp" | "compat";
      scope_set?: "full" | "scripts" | "mcp";
      scopes?: ("profiles:read" | "profiles:write" | "profiles:delete" | "runtime:control" | "proxies:read" | "proxies:write" | "secrets:read" | "secrets:totp" | "accounts:fill" | "mail:read" | "cookies:read" | "cookies:write" | "extensions:write" | "kernels:manage" | "trash:manage" | "rpa:run" | "rpa:write" | "sync:control" | "settings:write" | "audit:read" | "team:read" | "admin")[];
      group_ids?: string[] | null;
      expires_at?: number | null;
      agent_policy?: null | {
        allowed_domains: null | string[];
        blocked_domains: string[];
        confirm: ("login" | "upload" | "script" | "sensitive_click" | "delete")[];
      };
    }): Promise<{
      token: string;
      info: {
        id: string;
        name: string;
        kind: string;
        token_hint: string;
        scopes: string[];
        group_ids: string[] | null;
        created_at: number;
        last_used_at: null | number;
        expires_at: null | number;
        revoked_at: null | number;
        agent_policy: null | {
          allowed_domains: null | string[];
          blocked_domains: string[];
          confirm: ("login" | "upload" | "script" | "sensitive_click" | "delete")[];
        };
      };
    }> {
    return this.request('POST', `/api/v1/tokens`, undefined, body);
  }

  /**
   * API-Token aktualisieren (Name, Scopes, Profilgruppen-Zugriff, Ablaufzeit)
   *
   * `PATCH /api/v1/tokens/{id}`
   */
  patchTokensId(id: string, body: {
      name?: string;
      scopes?: ("profiles:read" | "profiles:write" | "profiles:delete" | "runtime:control" | "proxies:read" | "proxies:write" | "secrets:read" | "secrets:totp" | "accounts:fill" | "mail:read" | "cookies:read" | "cookies:write" | "extensions:write" | "kernels:manage" | "trash:manage" | "rpa:run" | "rpa:write" | "sync:control" | "settings:write" | "audit:read" | "team:read" | "admin")[];
      group_ids?: string[] | null;
      expires_at?: number | null;
      agent_policy?: null | {
        allowed_domains: null | string[];
        blocked_domains: string[];
        confirm: ("login" | "upload" | "script" | "sensitive_click" | "delete")[];
      };
    }): Promise<{
      id: string;
      name: string;
      kind: string;
      token_hint: string;
      scopes: string[];
      group_ids: string[] | null;
      created_at: number;
      last_used_at: null | number;
      expires_at: null | number;
      revoked_at: null | number;
      agent_policy: null | {
        allowed_domains: null | string[];
        blocked_domains: string[];
        confirm: ("login" | "upload" | "script" | "sensitive_click" | "delete")[];
      };
    }> {
    return this.request('PATCH', `/api/v1/tokens/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * API-Token widerrufen
   *
   * `DELETE /api/v1/tokens/{id}`
   */
  deleteTokensId(id: string): Promise<{
      id: string;
      name: string;
      kind: string;
      token_hint: string;
      scopes: string[];
      group_ids: string[] | null;
      created_at: number;
      last_used_at: null | number;
      expires_at: null | number;
      revoked_at: null | number;
      agent_policy: null | {
        allowed_domains: null | string[];
        blocked_domains: string[];
        confirm: ("login" | "upload" | "script" | "sensitive_click" | "delete")[];
      };
    }> {
    return this.request('DELETE', `/api/v1/tokens/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Profile im Papierkorb mit Löschzeitpunkt, Ablauf und Restzeit
   *
   * `GET /api/v1/trash`
   */
  getTrash(query?: {
      limit?: number;
      cursor?: string;
      offset?: number;
      search?: string;
      delete_source?: string;
    }): Promise<{
      items: ({
        id: string;
        no: number;
        name: string;
        folder_key: string;
        engine: string;
        engine_version: null | string;
        os: null | string;
        display_no: null | number;
        automatic_name?: boolean;
        notes: null | string;
        created_at: null | number;
        proxy: {
          mode: string;
          address: null | string;
          exit_ip: null | string;
          country: null | string;
          credentials_redacted?: boolean;
          credentialsRedacted?: boolean;
        };
        origin_group: {
          id: null | string;
          name: null | string;
        };
        tags: string[];
        deleted_at: number;
        deleted_by: null | string;
        delete_source: null | string;
        purge_after: null | number;
        size_bytes: null | number;
        state: string;
        remaining_ms: null | number;
        proxy_in_trash: boolean;
        purge_error: null | string;
      })[];
      total: number;
      total_size_bytes: number;
      summary: {
        total: number;
        eligible: number;
        processing: number;
      };
      quota_sync: {
        pending_removals: number;
        synchronizing: boolean;
        retry_after_ms: number;
      };
      retention_days: number;
      next_cursor: null | string;
    }> {
    return this.request('GET', `/api/v1/trash`, query, undefined);
  }

  /**
   * Profilinhalt vorhandener Datenbanksicherungen und entschlüsselbarer Vollbackups im Zielordner prüfen; unprüfbare Dateien separat zählen
   *
   * `POST /api/v1/trash/backup-coverage`
   */
  postTrashBackupCoverage(body: {
      profile_ids: string[];
    } | {
      empty_trash: true;
    }): Promise<{
      db_backups: number;
      full_backups: number;
      unchecked: number;
      profiles: {
        id: string;
        db_backups: number;
        full_backups: number;
      }[];
      oldest_at: null | number;
    }> {
    return this.request('POST', `/api/v1/trash/backup-coverage`, undefined, body);
  }

  /**
   * Papierkorb leeren; bestätigte Anzahl zählt alle löschbaren Profile unabhängig von Filtern.
   *
   * `POST /api/v1/trash/empty`
   */
  postTrashEmpty(body: {
      confirm_count: number;
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
      remaining: {
        total: number;
        eligible: number;
        processing: number;
      };
    }> {
    return this.request('POST', `/api/v1/trash/empty`, undefined, body);
  }

  /**
   * Ausgewählte Profile endgültig löschen
   *
   * `POST /api/v1/trash/purge`
   */
  postTrashPurge(body: {
      profile_ids: string[];
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/trash/purge`, undefined, body);
  }

  /**
   * Profile wiederherstellen (Ursprungsgruppe, Namenskonflikt mit Zusatz)
   *
   * `POST /api/v1/trash/restore`
   */
  postTrashRestore(body: {
      profile_ids: string[];
      restore_proxies?: boolean;
    }): Promise<{
      results: ({
        index: number;
        id: null | string;
        ok: boolean;
        no?: number;
        warnings?: string[];
        error?: {
          code: string;
          message: string;
          details?: Record<string, unknown>;
        };
      })[];
      succeeded: number;
      failed: number;
    }> {
    return this.request('POST', `/api/v1/trash/restore`, undefined, body);
  }

  /**
   * Nach Prüfung der Systemzeit die angehaltene Endlöschung fortsetzen
   *
   * `POST /api/v1/trash/resume-purge`
   */
  postTrashResumePurge(): Promise<{
      retention_days: number;
      purge_interval_hours: number;
      purge_paused: boolean;
      purge_paused_due: number;
      next_purge_run_at: null | number;
    }> {
    return this.request('POST', `/api/v1/trash/resume-purge`, undefined, undefined);
  }

  /**
   * Einen Eintrag endgültig löschen
   *
   * `DELETE /api/v1/trash/{id}`
   */
  deleteTrashId(id: string): Promise<void> {
    return this.request('DELETE', `/api/v1/trash/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Zustand des Tresors
   *
   * `GET /api/v1/vault`
   */
  getVault(): Promise<{
      state: string;
      mode: string;
      auto_lock_minutes: number;
      reason: null | string;
      method: string;
      active_key_id: string;
      rotation_due: boolean;
      recovery_key_set: boolean;
    }> {
    return this.request('GET', `/api/v1/vault`, undefined, undefined);
  }

  /**
   * Bedienaktivität für die automatische Tresorsperre melden
   *
   * `POST /api/v1/vault/activity`
   */
  postVaultActivity(): Promise<{
      recorded: true;
    }> {
    return this.request('POST', `/api/v1/vault/activity`, undefined, undefined);
  }

  /**
   * Tresor sperren, wenn alle Profile und Profilaktionen beendet sind
   *
   * `POST /api/v1/vault/lock`
   */
  postVaultLock(): Promise<{
      state: "locked";
    }> {
    return this.request('POST', `/api/v1/vault/lock`, undefined, undefined);
  }

  /**
   * Nach dem Zurücksetzen des Tresors noch fehlende Geheimnisse (Proxys, Konten, eigene Proxys, Passkeys)
   *
   * `GET /api/v1/vault/missing`
   */
  getVaultMissing(): Promise<{
      group_accounts: {
        id: string;
        group_id: string;
        group_name: string;
        name: string;
      }[];
      reset_at: null | number;
      proxies: {
        id: string;
        label: string;
      }[];
      accounts: ({
        id: string;
        profile_id: string;
        profile_no: number;
        platform_url: string;
        username: null | string;
      })[];
      profiles: {
        id: string;
        no: number;
        name: string;
      }[];
      passkeys: {
        id: string;
        no: number;
        name: string;
        count: number;
      }[];
    }> {
    return this.request('GET', `/api/v1/vault/missing`, undefined, undefined);
  }

  /**
   * Masterpasswort einrichten oder ändern
   *
   * `PUT /api/v1/vault/password`
   */
  putVaultPassword(body: {
      password: string;
      current_password?: string;
      mode?: "password" | "password+dpapi";
    }): Promise<{
      mode: "password" | "password+dpapi";
    }> {
    return this.request('PUT', `/api/v1/vault/password`, undefined, body);
  }

  /**
   * Masterpasswort entfernen und Windows-Entsperrung verwenden
   *
   * `POST /api/v1/vault/password/remove`
   */
  postVaultPasswordRemove(body: {
      current_password: string;
    }): Promise<{
      mode: "dpapi";
    }> {
    return this.request('POST', `/api/v1/vault/password/remove`, undefined, body);
  }

  /**
   * Tresor mit Wiederherstellungsschlüssel für den aktuellen Windows-Benutzer entsperren
   *
   * `POST /api/v1/vault/recover`
   */
  postVaultRecover(body: {
      recovery_key: string;
    }): Promise<{
      state: "unlocked";
    }> {
    return this.request('POST', `/api/v1/vault/recover`, undefined, body);
  }

  /**
   * Wiederherstellungsschlüssel erzeugen; erst nach Bestätigung aktiv
   *
   * `POST /api/v1/vault/recovery-key`
   */
  postVaultRecoveryKey(): Promise<{
      recovery_key: string;
      expires_at: number;
    }> {
    return this.request('POST', `/api/v1/vault/recovery-key`, undefined, undefined);
  }

  /**
   * Wiederherstellungsschlüssel mit den letzten acht Zeichen bestätigen
   *
   * `POST /api/v1/vault/recovery-key/confirm`
   */
  postVaultRecoveryKeyConfirm(body: {
      suffix: string;
    }): Promise<{
      recovery_key_set: true;
    }> {
    return this.request('POST', `/api/v1/vault/recovery-key/confirm`, undefined, body);
  }

  /**
   * Defekten Tresor neu anlegen: nicht mehr lesbare Geheimnisse werden entfernt und als fehlend gemeldet; die alte vault.json bleibt als Kopie erhalten
   *
   * `POST /api/v1/vault/reset`
   */
  postVaultReset(body: {
      confirm: true;
    }): Promise<{
      removed: number;
      proxies: number;
      accounts: number;
      profiles: number;
      passkeys: number;
    }> {
    return this.request('POST', `/api/v1/vault/reset`, undefined, body);
  }

  /**
   * Fehlende Geheimnisse aus einem .adbbackup-Vollbackup oder .adbprofile-Paket wiederherstellen (Proxys über Protokoll/Host/Port/Benutzer, Konten über Plattform und Benutzer)
   *
   * `POST /api/v1/vault/restore-secrets`
   */
  postVaultRestoreSecrets(body: {
      path: string;
      password: string;
    }): Promise<{
      proxies: number;
      accounts: number;
      profiles: number;
      passkeys: number;
    }> {
    return this.request('POST', `/api/v1/vault/restore-secrets`, undefined, body);
  }

  /**
   * Tresorschlüssel erneuern und alle Geheimnisse neu verschlüsseln
   *
   * `POST /api/v1/vault/rotate`
   */
  postVaultRotate(): Promise<{
      rotated: number;
      active_key_id: string;
    }> {
    return this.request('POST', `/api/v1/vault/rotate`, undefined, undefined);
  }

  /**
   * Automatische Sperre nach Inaktivität einstellen; null Minuten deaktiviert sie
   *
   * `PUT /api/v1/vault/settings`
   */
  putVaultSettings(body: {
      auto_lock_minutes: number;
    }): Promise<{
      auto_lock_minutes: number;
    }> {
    return this.request('PUT', `/api/v1/vault/settings`, undefined, body);
  }

  /**
   * Tresor mit Masterpasswort entsperren
   *
   * `POST /api/v1/vault/unlock`
   */
  postVaultUnlock(body: {
      password: string;
    }): Promise<{
      state: "unlocked";
    }> {
    return this.request('POST', `/api/v1/vault/unlock`, undefined, body);
  }

  /**
   * Versionen von App, API und Datenbank
   *
   * `GET /api/v1/version`
   */
  getVersion(): Promise<{
      app_version: string;
      api_version: number;
      db_version: number;
    }> {
    return this.request('GET', `/api/v1/version`, undefined, undefined);
  }

  /**
   * Gespeicherte Web-Änderung an Tag oder Status übernehmen
   *
   * `POST /api/v1/web-workspace/labels/{collection}/{id}`
   */
  postWebWorkspaceLabelsCollectionId(collection: "tags" | "statuses", id: string, body: {
      original: null | {
        name: string;
        color: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string;
        sort_order?: number;
      };
      value: null | {
        name: string;
        color: "darkBlue" | "blue" | "purple" | "red" | "yellow" | "orange" | "green" | "lightGreen" | string;
        sort_order?: number;
      };
    }): Promise<{
      id: string;
      name: string;
      color: string;
      profile_count: number;
      created_at: number;
      updated_at: number;
    } | {
      id: string;
      name: string;
      color: string;
      sort_order: number;
      is_system: boolean;
      profile_count: number;
      created_at: number;
    } | null> {
    return this.request('POST', `/api/v1/web-workspace/labels/${encodeURIComponent(String(collection))}/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Ausgehende Webhooks auflisten (ohne Signaturschlüssel)
   *
   * `GET /api/v1/webhooks`
   */
  getWebhooks(): Promise<{
      items: ({
        id: string;
        name: string;
        url: string;
        events: ("rpa.run.completed" | "rpa.run.failed" | "cookie_robot.completed" | "cookie_robot.failed" | "batch.completed" | "batch.failed" | "profile.started" | "profile.stopped" | "import.competitor.completed" | "transfer.completed" | "profile.crashed" | "profile.manual_review_required" | "profile.input_requested" | "download.completed" | "download.failed")[];
        enabled: boolean;
        secret_hint: string;
        created_at: number;
        updated_at: number;
      })[];
    }> {
    return this.request('GET', `/api/v1/webhooks`, undefined, undefined);
  }

  /**
   * Ausgehenden Webhook anlegen; Signaturschlüssel wird einmalig in dieser Antwort geliefert
   *
   * `POST /api/v1/webhooks`
   */
  postWebhooks(body: {
      name: string;
      url: string;
      events: ("rpa.run.completed" | "rpa.run.failed" | "cookie_robot.completed" | "cookie_robot.failed" | "batch.completed" | "batch.failed" | "profile.started" | "profile.stopped" | "import.competitor.completed" | "transfer.completed" | "profile.crashed" | "profile.manual_review_required" | "profile.input_requested" | "download.completed" | "download.failed")[];
      enabled?: boolean;
    }): Promise<{
      id: string;
      name: string;
      url: string;
      events: ("rpa.run.completed" | "rpa.run.failed" | "cookie_robot.completed" | "cookie_robot.failed" | "batch.completed" | "batch.failed" | "profile.started" | "profile.stopped" | "import.competitor.completed" | "transfer.completed" | "profile.crashed" | "profile.manual_review_required" | "profile.input_requested" | "download.completed" | "download.failed")[];
      enabled: boolean;
      secret_hint: string;
      created_at: number;
      updated_at: number;
      secret: string;
    }> {
    return this.request('POST', `/api/v1/webhooks`, undefined, body);
  }

  /**
   * Ausgehenden Webhook aktualisieren und optional Signaturschlüssel rotieren
   *
   * `PUT /api/v1/webhooks/{id}`
   */
  putWebhooksId(id: string, body: {
      name?: string;
      url?: string;
      events?: ("rpa.run.completed" | "rpa.run.failed" | "cookie_robot.completed" | "cookie_robot.failed" | "batch.completed" | "batch.failed" | "profile.started" | "profile.stopped" | "import.competitor.completed" | "transfer.completed" | "profile.crashed" | "profile.manual_review_required" | "profile.input_requested" | "download.completed" | "download.failed")[];
      enabled?: boolean;
      rotate_secret?: boolean;
    }): Promise<{
      id: string;
      name: string;
      url: string;
      events: ("rpa.run.completed" | "rpa.run.failed" | "cookie_robot.completed" | "cookie_robot.failed" | "batch.completed" | "batch.failed" | "profile.started" | "profile.stopped" | "import.competitor.completed" | "transfer.completed" | "profile.crashed" | "profile.manual_review_required" | "profile.input_requested" | "download.completed" | "download.failed")[];
      enabled: boolean;
      secret_hint: string;
      created_at: number;
      updated_at: number;
      secret?: string;
    }> {
    return this.request('PUT', `/api/v1/webhooks/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Ausgehenden Webhook einschließlich Zustellprotokoll löschen
   *
   * `DELETE /api/v1/webhooks/{id}`
   */
  deleteWebhooksId(id: string): Promise<{
      id: string;
      deleted: true;
    }> {
    return this.request('DELETE', `/api/v1/webhooks/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Letzte Zustellversuche eines Webhooks abrufen
   *
   * `GET /api/v1/webhooks/{id}/deliveries`
   */
  getWebhooksIdDeliveries(id: string, query?: {
      limit?: number;
    }): Promise<{
      items: ({
        id: string;
        webhook_id: string;
        event: string;
        status: "delivered" | "failed";
        http_status: null | number;
        attempts: number;
        duration_ms: number;
        error: null | string;
        created_at: number;
        delivered_at: null | number;
      })[];
    }> {
    return this.request('GET', `/api/v1/webhooks/${encodeURIComponent(String(id))}/deliveries`, query, undefined);
  }

  /**
   * Signierten Test-Ping (webhook.test) synchron an den Webhook senden
   *
   * `POST /api/v1/webhooks/{id}/test`
   */
  postWebhooksIdTest(id: string): Promise<{
      delivery: {
        id: string;
        webhook_id: string;
        event: string;
        status: "delivered" | "failed";
        http_status: null | number;
        attempts: number;
        duration_ms: number;
        error: null | string;
        created_at: number;
        delivered_at: null | number;
      };
    }> {
    return this.request('POST', `/api/v1/webhooks/${encodeURIComponent(String(id))}/test`, undefined, undefined);
  }

  /**
   * Fenster geöffneter Profile anordnen. layout: nach Profilnummer auf die Zonen der aktiven Vorlage des Bildschirms (oder layout_id) verteilen, weitere Fenster auf Bildschirme mit aktiver Vorlage, danach versetzt gestapelt; unter Windows füllt der sichtbare Fensterrahmen die Zone. grid: gleich große Kacheln, cascade: versetzt übereinander in einem Bildschirmbereich (Koordinaten in geräteunabhängigen Pixeln)
   *
   * `POST /api/v1/windows/arrange`
   */
  postWindowsArrange(body: {
      mode: "grid" | "cascade";
      area: {
        x: number;
        y: number;
        width: number;
        height: number;
      };
      profile_ids?: string[];
      columns?: number;
      gap?: number;
    } | {
      mode: "layout";
      display_id?: number;
      layout_id?: string;
      profile_ids?: string[];
    }): Promise<{
      results: ({
        profile_id: string;
        profile_no: null | number;
        display_no?: null | number;
        ok: boolean;
        error: null | string;
        display_id: null | number;
        zone: null | number;
        bounds: {
          x: number;
          y: number;
          width: number;
          height: number;
        } | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/windows/arrange`, undefined, body);
  }

  /**
   * Vorlagen für die Fensteranordnung (Zonen als Anteile der Arbeitsfläche, Abstand und Randabstand in Pixeln) und die je Bildschirm aktive Vorlage abrufen
   *
   * `GET /api/v1/windows/layouts`
   */
  getWindowsLayouts(): Promise<{
      items: ({
        id: string;
        name: string;
        builtin: boolean;
        modified: boolean;
        kind: "zones" | "auto" | "cascade";
        columns: number[];
        rows: number[];
        cells: number[][];
        auto_columns: null | number;
        gap: number;
        margin: number;
      })[];
      active: Record<string, null | string>;
      default_layout_id: string;
    }> {
    return this.request('GET', `/api/v1/windows/layouts`, undefined, undefined);
  }

  /**
   * Eigene Vorlage für die Fensteranordnung anlegen
   *
   * `POST /api/v1/windows/layouts`
   */
  postWindowsLayouts(body: {
      name: string;
      kind: "zones" | "auto" | "cascade";
      columns?: number[];
      rows?: number[];
      cells?: number[][];
      auto_columns?: number | null;
      gap: number;
      margin: number;
    }): Promise<{
      id: string;
      name: string;
      builtin: boolean;
      modified: boolean;
      kind: "zones" | "auto" | "cascade";
      columns: number[];
      rows: number[];
      cells: number[][];
      auto_columns: null | number;
      gap: number;
      margin: number;
    }> {
    return this.request('POST', `/api/v1/windows/layouts`, undefined, body);
  }

  /**
   * Vorlage für einen Bildschirm aktivieren (layout_id null: Bildschirm bei der Anordnung auslassen)
   *
   * `PUT /api/v1/windows/layouts/active`
   */
  putWindowsLayoutsActive(body: {
      display_id: number;
      layout_id: string | null;
    }): Promise<{
      active: Record<string, null | string>;
    }> {
    return this.request('PUT', `/api/v1/windows/layouts/active`, undefined, body);
  }

  /**
   * Vorlage für die Fensteranordnung ändern (mitgelieferte Vorlagen behalten ihre Art)
   *
   * `PUT /api/v1/windows/layouts/{id}`
   */
  putWindowsLayoutsId(id: string, body: {
      name: string;
      kind: "zones" | "auto" | "cascade";
      columns?: number[];
      rows?: number[];
      cells?: number[][];
      auto_columns?: number | null;
      gap: number;
      margin: number;
    }): Promise<{
      id: string;
      name: string;
      builtin: boolean;
      modified: boolean;
      kind: "zones" | "auto" | "cascade";
      columns: number[];
      rows: number[];
      cells: number[][];
      auto_columns: null | number;
      gap: number;
      margin: number;
    }> {
    return this.request('PUT', `/api/v1/windows/layouts/${encodeURIComponent(String(id))}`, undefined, body);
  }

  /**
   * Eigene Vorlage löschen; eine mitgelieferte Vorlage wird auf den Auslieferungszustand zurückgesetzt
   *
   * `DELETE /api/v1/windows/layouts/{id}`
   */
  deleteWindowsLayoutsId(id: string): Promise<{
      layout: {
        id: string;
        name: string;
        builtin: boolean;
        modified: boolean;
        kind: "zones" | "auto" | "cascade";
        columns: number[];
        rows: number[];
        cells: number[][];
        auto_columns: null | number;
        gap: number;
        margin: number;
      } | null;
    }> {
    return this.request('DELETE', `/api/v1/windows/layouts/${encodeURIComponent(String(id))}`, undefined, undefined);
  }

  /**
   * Fenstergröße des Steuerprofils auf ausgewählte Profile übertragen, Positionen erhalten
   *
   * `POST /api/v1/windows/uniform`
   */
  postWindowsUniform(body: {
      source_id: string;
      profile_ids: string[];
    }): Promise<{
      width: number;
      height: number;
      results: ({
        profile_id: string;
        ok: boolean;
        error: string | null;
      })[];
    }> {
    return this.request('POST', `/api/v1/windows/uniform`, undefined, body);
  }

  /**
   * Fenster einzelner oder aller laufenden Profile einblenden, ausblenden, fokussieren oder wiederherstellen
   *
   * `POST /api/v1/windows/visibility`
   */
  postWindowsVisibility(body: {
      action: "show" | "hide" | "focus" | "normal";
      profile_id?: string;
      profile_ids?: string[];
    }): Promise<{
      action: string;
      succeeded: number;
      failed: number;
      results: ({
        profile_id: string;
        display_no: null | number;
        ok: boolean;
        error: null | string;
      })[];
    }> {
    return this.request('POST', `/api/v1/windows/visibility`, undefined, body);
  }

  /**
   * Position und Größe eines Profilfensters setzen oder es minimieren, maximieren bzw. wiederherstellen
   *
   * `POST /api/v1/windows/{id}/bounds`
   */
  postWindowsIdBounds(id: string, body: {
      x: number;
      y: number;
      width: number;
      height: number;
      focus?: boolean;
    } | {
      state: "normal" | "minimized" | "maximized";
      focus?: boolean;
    }): Promise<{
      ok: boolean;
    }> {
    return this.request('POST', `/api/v1/windows/${encodeURIComponent(String(id))}/bounds`, undefined, body);
  }
}

export const AdbrowserClient = TabGeckoClient;
export type AdbrowserClient = TabGeckoClient;
