#nullable enable
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace TabGecko.Sdk
{
    public class TabGeckoException : Exception
    {
        public TabGeckoException(int status, string code, string message, JsonElement? details, string? requestId = null, TimeSpan? retryAfter = null) : base(message)
        {
            Status = status;
            Code = code;
            Details = details;
            RequestId = requestId;
            RetryAfter = retryAfter;
        }

        public int Status { get; }
        public string Code { get; }
        public JsonElement? Details { get; }
        public string? RequestId { get; }
        public TimeSpan? RetryAfter { get; }
    }

    public sealed class ProfilesResource
    {
        private readonly TabGeckoClient _client;
        internal ProfilesResource(TabGeckoClient client) => _client = client;

        public Task<JsonElement> ListAsync(string? search = null, string? groupId = null, long? limit = null, string? cursor = null, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Get, "/api/v1/profiles", TabGeckoClient.Query(("search", search), ("group_id", groupId), ("limit", limit), ("cursor", cursor)), null, cancellationToken);

        public Task<JsonElement> GetAsync(string id, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id)}", null, null, cancellationToken);

        public Task<JsonElement> GetByNoAsync(long no, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Get, $"/api/v1/profiles/by-no/{Uri.EscapeDataString(no.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

        public Task<JsonElement> CreateAsync(object body, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, "/api/v1/profiles", null, body, cancellationToken);

        public Task<JsonElement> UpdateAsync(string id, object body, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Patch, $"/api/v1/profiles/{Uri.EscapeDataString(id)}", null, body, cancellationToken);

        public Task<JsonElement> StartAsync(string id, object? body = null, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id)}/start", null, body ?? new { }, cancellationToken);

        public Task<JsonElement> StopAsync(string id, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id)}/stop", null, new { }, cancellationToken);

        public Task<JsonElement> RestartAsync(string id, object? body = null, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id)}/restart", null, body ?? new { }, cancellationToken);

        public Task<JsonElement> DeleteAsync(string id, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Delete, $"/api/v1/profiles/{Uri.EscapeDataString(id)}", null, null, cancellationToken);

        public Task<JsonElement> SwitchProxyAsync(string id, object body, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id)}/runtime/proxy", null, body, cancellationToken);
    }

    public sealed class RuntimeResource
    {
        private readonly TabGeckoClient _client;
        internal RuntimeResource(TabGeckoClient client) => _client = client;

        public Task<JsonElement> ListAsync(CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Get, "/api/v1/runtime", null, null, cancellationToken);

        public Task<JsonElement> StatusAsync(string id, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id)}/runtime", null, null, cancellationToken);

        public Task<JsonElement> OnceAsync(object? body = null, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, "/api/v1/runtime/once", null, body ?? new { }, cancellationToken);

        public Task<JsonElement> ListOnceAsync(CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Get, "/api/v1/runtime/once", null, null, cancellationToken);

        public Task<JsonElement> StopOnceAsync(string id, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Delete, $"/api/v1/runtime/once/{Uri.EscapeDataString(id)}", null, null, cancellationToken);

        public Task<JsonElement> PromoteOnceAsync(string id, object? body = null, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, $"/api/v1/runtime/once/{Uri.EscapeDataString(id)}/promote", null, body ?? new { }, cancellationToken);

        public Task<JsonElement> StopAllAsync(object? body = null, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, "/api/v1/runtime/stop-all", null, body ?? new { }, cancellationToken);
    }

    public sealed class ProxiesResource
    {
        private readonly TabGeckoClient _client;
        internal ProxiesResource(TabGeckoClient client) => _client = client;

        public Task<JsonElement> ListAsync(string? search = null, long? limit = null, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Get, "/api/v1/proxies", TabGeckoClient.Query(("search", search), ("limit", limit)), null, cancellationToken);

        public Task<JsonElement> GetAsync(string id, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Get, $"/api/v1/proxies/{Uri.EscapeDataString(id)}", null, null, cancellationToken);

        public Task<JsonElement> CreateAsync(object body, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, "/api/v1/proxies", null, body, cancellationToken);

        public Task<JsonElement> UpdateAsync(string id, object body, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Patch, $"/api/v1/proxies/{Uri.EscapeDataString(id)}", null, body, cancellationToken);

        public Task<JsonElement> DeleteAsync(string id, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Delete, $"/api/v1/proxies/{Uri.EscapeDataString(id)}", null, null, cancellationToken);

        public Task<JsonElement> TestAsync(string id, object? body = null, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, $"/api/v1/proxies/{Uri.EscapeDataString(id)}/test", null, body ?? new { }, cancellationToken);

        public Task<JsonElement> ChangeIpAsync(string id, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, $"/api/v1/proxies/{Uri.EscapeDataString(id)}/change-ip", null, null, cancellationToken);
    }

    public sealed class CookiesResource
    {
        private readonly TabGeckoClient _client;
        internal CookiesResource(TabGeckoClient client) => _client = client;

        public Task<JsonElement> GetAsync(string profileId, string? format = null, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(profileId)}/cookies", TabGeckoClient.Query(("format", format)), null, cancellationToken);

        public Task<JsonElement> PutAsync(string profileId, object body, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Put, $"/api/v1/profiles/{Uri.EscapeDataString(profileId)}/cookies", null, body, cancellationToken);

        public Task<JsonElement> ClearAsync(string profileId, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Delete, $"/api/v1/profiles/{Uri.EscapeDataString(profileId)}/cookies", null, null, cancellationToken);
    }

    public sealed class StorageStateResource
    {
        private readonly TabGeckoClient _client;
        internal StorageStateResource(TabGeckoClient client) => _client = client;

        public Task<JsonElement> GetAsync(string profileId, string? origins = null, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(profileId)}/storage-state", TabGeckoClient.Query(("origins", origins)), null, cancellationToken);

        public Task<JsonElement> PutAsync(string profileId, object body, string? mode = null, bool? skipExpired = null, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Put, $"/api/v1/profiles/{Uri.EscapeDataString(profileId)}/storage-state", TabGeckoClient.Query(("mode", mode), ("skip_expired", skipExpired)), body, cancellationToken);
    }

    public sealed class WebhooksResource
    {
        private readonly TabGeckoClient _client;
        internal WebhooksResource(TabGeckoClient client) => _client = client;

        public Task<JsonElement> ListAsync(CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Get, "/api/v1/webhooks", null, null, cancellationToken);

        public Task<JsonElement> CreateAsync(object body, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, "/api/v1/webhooks", null, body, cancellationToken);

        public Task<JsonElement> UpdateAsync(string id, object body, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Put, $"/api/v1/webhooks/{Uri.EscapeDataString(id)}", null, body, cancellationToken);

        public Task<JsonElement> DeleteAsync(string id, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Delete, $"/api/v1/webhooks/{Uri.EscapeDataString(id)}", null, null, cancellationToken);

        public Task<JsonElement> TestAsync(string id, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, $"/api/v1/webhooks/{Uri.EscapeDataString(id)}/test", null, new { }, cancellationToken);

        public Task<JsonElement> DeliveriesAsync(string id, long? limit = null, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Get, $"/api/v1/webhooks/{Uri.EscapeDataString(id)}/deliveries", TabGeckoClient.Query(("limit", limit)), null, cancellationToken);
    }

    public sealed class TokensResource
    {
        private readonly TabGeckoClient _client;
        internal TokensResource(TabGeckoClient client) => _client = client;

        public Task<JsonElement> ListAsync(CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Get, "/api/v1/tokens", null, null, cancellationToken);

        public Task<JsonElement> CreateAsync(object body, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Post, "/api/v1/tokens", null, body, cancellationToken);

        public Task<JsonElement> UpdateAsync(string id, object body, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Patch, $"/api/v1/tokens/{Uri.EscapeDataString(id)}", null, body, cancellationToken);

        public Task<JsonElement> DeleteAsync(string id, CancellationToken cancellationToken = default) =>
            _client.SendInternalAsync(HttpMethod.Delete, $"/api/v1/tokens/{Uri.EscapeDataString(id)}", null, null, cancellationToken);
    }

    public class TabGeckoClient : IDisposable
    {
        private readonly HttpClient _http;
        private readonly bool _ownsHttp;
        private readonly Uri _baseUri;
        private readonly string _token;
        private readonly AuthenticationHeaderValue _auth;
        private readonly int _maxRetries;
        private readonly TimeSpan _retryBaseDelay;
        private readonly TimeSpan _retryMaxDelay;

        public TabGeckoClient(
            string token,
            string baseUrl = "http://127.0.0.1:47300",
            HttpClient? http = null,
            int maxRetries = 3,
            TimeSpan? retryBaseDelay = null,
            TimeSpan? retryMaxDelay = null)
        {
            _ownsHttp = http is null;
            _http = http ?? new HttpClient { Timeout = TimeSpan.FromMinutes(2) };
            _baseUri = new Uri(baseUrl.TrimEnd('/') + "/");
            _token = token;
            _auth = new AuthenticationHeaderValue("Bearer", token);
            _maxRetries = Math.Max(0, maxRetries);
            _retryBaseDelay = retryBaseDelay ?? TimeSpan.FromMilliseconds(250);
            _retryMaxDelay = retryMaxDelay ?? TimeSpan.FromSeconds(30);
            Profiles = new ProfilesResource(this);
            Runtime = new RuntimeResource(this);
            Proxies = new ProxiesResource(this);
            Cookies = new CookiesResource(this);
            StorageState = new StorageStateResource(this);
            Webhooks = new WebhooksResource(this);
            Tokens = new TokensResource(this);
        }

        public ProfilesResource Profiles { get; }
        public RuntimeResource Runtime { get; }
        public ProxiesResource Proxies { get; }
        public CookiesResource Cookies { get; }
        public StorageStateResource StorageState { get; }
        public WebhooksResource Webhooks { get; }
        public TokensResource Tokens { get; }

        public void Dispose()
        {
            if (_ownsHttp) _http.Dispose();
        }

        public IReadOnlyDictionary<string, string> ConnectHeaders() =>
            new Dictionary<string, string> { ["Authorization"] = "Bearer " + _token };

        public string ConnectPlaywrightUrl(
            string profileId,
            bool? headless = null,
            bool? stopOnDisconnect = null,
            int? disconnectGraceSeconds = null,
            bool? skipProxyCheck = null)
        {
            var query = Query(
                ("headless", headless),
                ("stop_on_disconnect", stopOnDisconnect),
                ("disconnect_grace_seconds", disconnectGraceSeconds),
                ("skip_proxy_check", skipProxyCheck));
            return BuildWsUrl($"/api/v1/connect/{Uri.EscapeDataString(profileId)}", query);
        }

        public string ConnectOncePlaywrightUrl(
            bool? headless = null,
            bool? stopOnDisconnect = null,
            int? disconnectGraceSeconds = null,
            bool? skipProxyCheck = null,
            int? durationSeconds = null,
            object? config = null)
        {
            var query = Query(
                ("headless", headless),
                ("stop_on_disconnect", stopOnDisconnect),
                ("disconnect_grace_seconds", disconnectGraceSeconds),
                ("skip_proxy_check", skipProxyCheck),
                ("duration_seconds", durationSeconds),
                ("config", config is null ? null : JsonSerializer.Serialize(config)));
            return BuildWsUrl("/api/v1/connect/once", query);
        }

        private string BuildWsUrl(string path, List<KeyValuePair<string, string>> query)
        {
            var builder = new UriBuilder(new Uri(_baseUri, path.TrimStart('/')));
            builder.Scheme = string.Equals(builder.Scheme, "https", StringComparison.OrdinalIgnoreCase) ? "wss" : "ws";
            if (query.Count > 0)
                builder.Query = string.Join("&", query.Select(p => Uri.EscapeDataString(p.Key) + "=" + Uri.EscapeDataString(p.Value)));
            return builder.Uri.AbsoluteUri;
        }

        protected virtual TabGeckoException CreateException(int status, string code, string message, JsonElement? details, string? requestId, TimeSpan? retryAfter) =>
            new TabGeckoException(status, code, message, details, requestId, retryAfter);

        internal static List<KeyValuePair<string, string>> Query(params (string Name, object? Value)[] values)
        {
            var list = new List<KeyValuePair<string, string>>();
            foreach (var (name, value) in values)
            {
                if (value is null) continue;
                if (value is string s) list.Add(new(name, s));
                else if (value is bool b) list.Add(new(name, b ? "true" : "false"));
                else if (value is IEnumerable items)
                    foreach (var item in items) list.Add(new(name, Convert.ToString(item, CultureInfo.InvariantCulture) ?? ""));
                else list.Add(new(name, Convert.ToString(value, CultureInfo.InvariantCulture) ?? ""));
            }
            return list;
        }

        private static TimeSpan? ParseRetryAfter(HttpResponseMessage response)
        {
            var header = response.Headers.RetryAfter;
            if (header is null) return null;
            if (header.Delta is TimeSpan delta) return delta < TimeSpan.Zero ? TimeSpan.Zero : delta;
            if (header.Date is DateTimeOffset date)
            {
                var diff = date - DateTimeOffset.UtcNow;
                return diff < TimeSpan.Zero ? TimeSpan.Zero : diff;
            }
            return null;
        }

        internal Task<JsonElement> SendInternalAsync(
            HttpMethod method,
            string path,
            List<KeyValuePair<string, string>>? query,
            object? body,
            CancellationToken cancellationToken) =>
            SendAsync(method, path, query, body, cancellationToken);

        private async Task<JsonElement> SendAsync(
            HttpMethod method,
            string path,
            List<KeyValuePair<string, string>>? query,
            object? body,
            CancellationToken cancellationToken) =>
            (await SendCoreAsync(method, path, query, body, false, cancellationToken).ConfigureAwait(false)).Json;

        private async Task<byte[]> SendBinaryAsync(
            HttpMethod method,
            string path,
            List<KeyValuePair<string, string>>? query,
            object? body,
            CancellationToken cancellationToken) =>
            (await SendCoreAsync(method, path, query, body, true, cancellationToken).ConfigureAwait(false)).Content;

        private async Task<(JsonElement Json, byte[] Content)> SendCoreAsync(
            HttpMethod method,
            string path,
            List<KeyValuePair<string, string>>? query,
            object? body,
            bool binary,
            CancellationToken cancellationToken)
        {
            var url = path.TrimStart('/');
            if (query is { Count: > 0 })
                url += "?" + string.Join("&", query.Select(p => Uri.EscapeDataString(p.Key) + "=" + Uri.EscapeDataString(p.Value)));
            var payloadJson = body is null ? null : JsonSerializer.Serialize(body);
            for (var attempt = 0; ; attempt++)
            {
                using var request = new HttpRequestMessage(method, new Uri(_baseUri, url));
                request.Headers.Authorization = _auth;
                if (payloadJson is not null || method == HttpMethod.Post || method == HttpMethod.Put || method == HttpMethod.Patch)
                    request.Content = new StringContent(payloadJson ?? "", Encoding.UTF8, "application/json");
                using var response = await _http.SendAsync(request, cancellationToken).ConfigureAwait(false);
                var retryAfter = response.StatusCode == HttpStatusCode.TooManyRequests ? ParseRetryAfter(response) : null;
                if (response.StatusCode == HttpStatusCode.TooManyRequests && attempt < _maxRetries &&
                    (retryAfter is null || retryAfter <= _retryMaxDelay))
                {
                    var delay = retryAfter ?? TimeSpan.FromMilliseconds(
                        Math.Min(_retryMaxDelay.TotalMilliseconds, _retryBaseDelay.TotalMilliseconds * Math.Pow(2, attempt)));
                    if (delay > TimeSpan.Zero)
                        await Task.Delay(delay, cancellationToken).ConfigureAwait(false);
                    continue;
                }
                if (binary && response.IsSuccessStatusCode)
                    return (default, await response.Content.ReadAsByteArrayAsync(cancellationToken).ConfigureAwait(false));
                var text = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
                JsonElement data = default;
                if (!string.IsNullOrEmpty(text))
                {
                    try
                    {
                        using var document = JsonDocument.Parse(text);
                        data = document.RootElement.Clone();
                    }
                    catch (JsonException) when (!response.IsSuccessStatusCode) { }
                }
                if (!response.IsSuccessStatusCode)
                {
                    var code = "http.error";
                    var message = "HTTP " + (int)response.StatusCode;
                    JsonElement? details = null;
                    string? requestId = response.Headers.TryGetValues("X-Request-Id", out var requestIds) ? requestIds.FirstOrDefault() : null;
                    if (data.ValueKind == JsonValueKind.Object && data.TryGetProperty("request_id", out var requestValue) && requestValue.ValueKind == JsonValueKind.String)
                        requestId = requestValue.GetString() is { Length: > 0 } id ? id : requestId;
                    if (data.ValueKind == JsonValueKind.Object && data.TryGetProperty("error", out var error) && error.ValueKind == JsonValueKind.Object)
                    {
                        if (error.TryGetProperty("code", out var c) && c.ValueKind == JsonValueKind.String) code = c.GetString() ?? code;
                        if (error.TryGetProperty("message", out var m) && m.ValueKind == JsonValueKind.String) message = m.GetString() ?? message;
                        if (error.TryGetProperty("details", out var d)) details = d;
                    }
                    throw CreateException((int)response.StatusCode, code, message, details, requestId, retryAfter);
                }
                return (data, Array.Empty<byte>());
            }
        }

    /// <summary>Serverbestätigten Kontostatus abrufen (<c>GET /api/v1/account/status</c>)</summary>
    public Task<JsonElement> GetAccountStatusAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/account/status", null, null, cancellationToken);

    /// <summary>Zugriffsregeln für MCP-Zugänge lesen (<c>GET /api/v1/agent-policies</c>)</summary>
    public Task<JsonElement> GetAgentPoliciesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/agent-policies", null, null, cancellationToken);

    /// <summary>Zugriffsregeln für einen MCP-Zugang oder als Standard festlegen (<c>PUT /api/v1/agent-policies/{id}</c>)</summary>
    public Task<JsonElement> PutAgentPoliciesIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/agent-policies/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Zugriffsregeln eines MCP-Zugangs entfernen (<c>DELETE /api/v1/agent-policies/{id}</c>)</summary>
    public Task<JsonElement> DeleteAgentPoliciesIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/agent-policies/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Audit-Log mit Filtern, neueste zuerst; Weiterblättern über before_seq (<c>GET /api/v1/audit</c>)</summary>
    public Task<JsonElement> GetAuditAsync(string? category = null, long? from = null, long? to = null, string? action = null, string? source = null, string? actorType = null, string? entityId = null, long? entityNo = null, string? result = null, string? search = null, string? requestId = null, long? beforeSeq = null, long? limit = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/audit", Query(("category", category), ("from", from), ("to", to), ("action", action), ("source", source), ("actor_type", actorType), ("entity_id", entityId), ("entity_no", entityNo), ("result", result), ("search", search), ("request_id", requestId), ("before_seq", beforeSeq), ("limit", limit)), null, cancellationToken);

    /// <summary>Audit-Log als CSV oder JSONL exportieren (Filter wie bei der Liste) (<c>GET /api/v1/audit/export</c>)</summary>
    public Task<JsonElement> GetAuditExportAsync(string format, string? category = null, long? from = null, long? to = null, string? action = null, string? source = null, string? actorType = null, string? entityId = null, long? entityNo = null, string? result = null, string? search = null, string? requestId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/audit/export", Query(("category", category), ("from", from), ("to", to), ("action", action), ("source", source), ("actor_type", actorType), ("entity_id", entityId), ("entity_no", entityNo), ("result", result), ("search", search), ("request_id", requestId), ("format", format)), null, cancellationToken);

    /// <summary>Hash-Kette und Tagesanker prüfen; meldet die erste Abweichung (<c>GET /api/v1/audit/verify</c>)</summary>
    public Task<JsonElement> GetAuditVerifyAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/audit/verify", null, null, cancellationToken);

    /// <summary>Status des ZenRows-API-Schlüssels ohne Schlüsselwert (<c>GET /api/v1/automation/browsers/zenrows</c>)</summary>
    public Task<JsonElement> GetAutomationBrowsersZenrowsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/browsers/zenrows", null, null, cancellationToken);

    /// <summary>ZenRows-API-Schlüssel verschlüsselt speichern oder entfernen (<c>PUT /api/v1/automation/browsers/zenrows</c>)</summary>
    public Task<JsonElement> PutAutomationBrowsersZenrowsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/automation/browsers/zenrows", null, body, cancellationToken);

    /// <summary>Cookie-Roboter ausführen: Profile optional headless öffnen, Zieladressen mit Scrollen und Verweildauer besuchen und Cookies speichern (<c>POST /api/v1/automation/cookie-robot/run</c>)</summary>
    public Task<JsonElement> PostAutomationCookieRobotRunAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/cookie-robot/run", null, body, cancellationToken);

    /// <summary>Zeitpläne des Cookie-Roboters auflisten (<c>GET /api/v1/automation/cookie-robot/schedules</c>)</summary>
    public Task<JsonElement> GetAutomationCookieRobotSchedulesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/cookie-robot/schedules", null, null, cancellationToken);

    /// <summary>Zeitplan für den Cookie-Roboter anlegen (<c>POST /api/v1/automation/cookie-robot/schedules</c>)</summary>
    public Task<JsonElement> PostAutomationCookieRobotSchedulesAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/cookie-robot/schedules", null, body, cancellationToken);

    /// <summary>Zeitplan des Cookie-Roboters ändern, pausieren oder fortsetzen (<c>PATCH /api/v1/automation/cookie-robot/schedules/{id}</c>)</summary>
    public Task<JsonElement> PatchAutomationCookieRobotSchedulesIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/automation/cookie-robot/schedules/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Zeitplan des Cookie-Roboters löschen (<c>DELETE /api/v1/automation/cookie-robot/schedules/{id}</c>)</summary>
    public Task<JsonElement> DeleteAutomationCookieRobotSchedulesIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/automation/cookie-robot/schedules/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>RPA-Dateien auflisten (<c>GET /api/v1/automation/files</c>)</summary>
    public Task<JsonElement> GetAutomationFilesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/files", null, null, cancellationToken);

    /// <summary>Eine RPA-Datei importieren, ohne bestehende Dateien zu ersetzen (<c>POST /api/v1/automation/files</c>)</summary>
    public Task<JsonElement> PostAutomationFilesAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/files", null, body, cancellationToken);

    /// <summary>Eine RPA-Datei exportieren (<c>GET /api/v1/automation/files/content</c>)</summary>
    public Task<JsonElement> GetAutomationFilesContentAsync(string name, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/files/content", Query(("name", name)), null, cancellationToken);

    /// <summary>Globale RPA-Variablen ohne Werte auflisten (<c>GET /api/v1/automation/globals</c>)</summary>
    public Task<JsonElement> GetAutomationGlobalsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/globals", null, null, cancellationToken);

    /// <summary>Globale RPA-Variable lesen (<c>GET /api/v1/automation/globals/{name}</c>)</summary>
    public Task<JsonElement> GetAutomationGlobalsNameAsync(string name, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/globals/{Uri.EscapeDataString(name.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Globale RPA-Variable mit Versionsprüfung speichern (<c>PUT /api/v1/automation/globals/{name}</c>)</summary>
    public Task<JsonElement> PutAutomationGlobalsNameAsync(string name, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/automation/globals/{Uri.EscapeDataString(name.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Globale RPA-Variable mit Versionsprüfung löschen (<c>DELETE /api/v1/automation/globals/{name}</c>)</summary>
    public Task<JsonElement> DeleteAutomationGlobalsNameAsync(string name, long expectedRevision, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/automation/globals/{Uri.EscapeDataString(name.ToString(CultureInfo.InvariantCulture))}", Query(("expected_revision", expectedRevision)), null, cancellationToken);

    /// <summary>Ablaufgruppen mit Anzahl (<c>GET /api/v1/automation/groups</c>)</summary>
    public Task<JsonElement> GetAutomationGroupsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/groups", null, null, cancellationToken);

    /// <summary>Ablaufgruppe umbenennen oder Zuordnung entfernen (<c>PUT /api/v1/automation/groups</c>)</summary>
    public Task<JsonElement> PutAutomationGroupsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/automation/groups", null, body, cancellationToken);

    /// <summary>Alle RPA-Schritte mit Pflichtfeldern, Feldschemas und Beispiel auflisten (<c>GET /api/v1/automation/node-types</c>)</summary>
    public Task<JsonElement> GetAutomationNodeTypesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/node-types", null, null, cancellationToken);

    /// <summary>Ausgewählte Abläufe und Vorlagen als verschlüsseltes Paket exportieren (<c>POST /api/v1/automation/package/export</c>)</summary>
    public Task<JsonElement> PostAutomationPackageExportAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/package/export", null, body, cancellationToken);

    /// <summary>Geprüfte Abläufe als neue Kopien ohne Profile und aktive Zeitpläne importieren (<c>POST /api/v1/automation/package/import</c>)</summary>
    public Task<JsonElement> PostAutomationPackageImportAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/package/import", null, body, cancellationToken);

    /// <summary>Verschlüsseltes Ablaufpaket prüfen und Inhalte ohne Eingabewerte anzeigen (<c>POST /api/v1/automation/package/preview</c>)</summary>
    public Task<JsonElement> PostAutomationPackagePreviewAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/package/preview", null, body, cancellationToken);

    /// <summary>Noch nicht freigegebene RPA-Profile auflisten (<c>GET /api/v1/automation/profiles/pending</c>)</summary>
    public Task<JsonElement> GetAutomationProfilesPendingAsync(long? limit = null, long? offset = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/profiles/pending", Query(("limit", limit), ("offset", offset)), null, cancellationToken);

    /// <summary>Unbenutzte RPA-Vorbereitungen in den Papierkorb verschieben (<c>POST /api/v1/automation/profiles/pending/discard</c>)</summary>
    public Task<JsonElement> PostAutomationProfilesPendingDiscardAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/profiles/pending/discard", null, body, cancellationToken);

    /// <summary>Aktuelle RPA-Aufzeichnung und bearbeitbare Schritte lesen (<c>GET /api/v1/automation/recorder</c>)</summary>
    public Task<JsonElement> GetAutomationRecorderAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/recorder", null, null, cancellationToken);

    /// <summary>Web-Aktionen eines geöffneten Profils aufzeichnen (<c>POST /api/v1/automation/recorder/start</c>)</summary>
    public Task<JsonElement> PostAutomationRecorderStartAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/recorder/start", null, body, cancellationToken);

    /// <summary>RPA-Aufzeichnung pausieren oder fortsetzen (<c>PATCH /api/v1/automation/recorder/{id}</c>)</summary>
    public Task<JsonElement> PatchAutomationRecorderIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/automation/recorder/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Aufzeichnung verwerfen; Browser geöffnet lassen (<c>DELETE /api/v1/automation/recorder/{id}</c>)</summary>
    public Task<JsonElement> DeleteAutomationRecorderIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/automation/recorder/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Aufzeichnung als bearbeitbaren Ablauf speichern (<c>POST /api/v1/automation/recorder/{id}/save</c>)</summary>
    public Task<JsonElement> PostAutomationRecorderIdSaveAsync(string id, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/recorder/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/save", Query(("operation_id", operationId)), null, cancellationToken);

    /// <summary>Aufzeichnung beenden und Schritte behalten (<c>POST /api/v1/automation/recorder/{id}/stop</c>)</summary>
    public Task<JsonElement> PostAutomationRecorderIdStopAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/recorder/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/stop", null, null, cancellationToken);

    /// <summary>RPA-Ressourcenstatus lesen (<c>GET /api/v1/automation/resources</c>)</summary>
    public Task<JsonElement> GetAutomationResourcesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/resources", null, null, cancellationToken);

    /// <summary>RPA-Ausführungen und Ergebnisse (<c>GET /api/v1/automation/runs</c>)</summary>
    public Task<JsonElement> GetAutomationRunsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/runs", null, null, cancellationToken);

    /// <summary>Ausführungsstatus und neue Protokolleinträge ab Cursor lesen (<c>GET /api/v1/automation/runs/{id}</c>)</summary>
    public Task<JsonElement> GetAutomationRunsIdAsync(string id, long? since = null, long? limit = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/runs/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", Query(("since", since), ("limit", limit)), null, cancellationToken);

    /// <summary>RPA-Aufgabe abbrechen (<c>POST /api/v1/automation/runs/{id}/cancel</c>)</summary>
    public Task<JsonElement> PostAutomationRunsIdCancelAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/runs/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/cancel", null, null, cancellationToken);

    /// <summary>Angehaltenen Debug-Testlauf fortsetzen (<c>POST /api/v1/automation/runs/{id}/debug/run</c>)</summary>
    public Task<JsonElement> PostAutomationRunsIdDebugRunAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/runs/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/debug/run", null, body, cancellationToken);

    /// <summary>RPA-Aufgabe nach dem aktuellen Schritt pausieren (<c>POST /api/v1/automation/runs/{id}/pause</c>)</summary>
    public Task<JsonElement> PostAutomationRunsIdPauseAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/runs/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/pause", null, null, cancellationToken);

    /// <summary>Pausierte oder sicher unterbrochene RPA-Aufgabe fortsetzen (<c>POST /api/v1/automation/runs/{id}/resume</c>)</summary>
    public Task<JsonElement> PostAutomationRunsIdResumeAsync(string id, bool? confirmBrowserState = null, bool? restoreBrowserState = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/runs/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/resume", Query(("confirm_browser_state", confirmBrowserState), ("restore_browser_state", restoreBrowserState)), null, cancellationToken);

    /// <summary>Die nächsten fünf Startzeiten eines RPA-Zeitplans berechnen (<c>POST /api/v1/automation/schedule/preview</c>)</summary>
    public Task<JsonElement> PostAutomationSchedulePreviewAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/schedule/preview", null, body, cancellationToken);

    /// <summary>Lokale Ablauffreigaben auflisten (<c>GET /api/v1/automation/shares</c>)</summary>
    public Task<JsonElement> GetAutomationSharesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/shares", null, null, cancellationToken);

    /// <summary>Verschlüsselten Freigabecode mit Ablauf und Abruflimit erzeugen (<c>POST /api/v1/automation/shares</c>)</summary>
    public Task<JsonElement> PostAutomationSharesAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/shares", null, body, cancellationToken);

    /// <summary>Vorbereitetes Freigabepaket als neue Abläufe importieren (<c>POST /api/v1/automation/shares/import</c>)</summary>
    public Task<JsonElement> PostAutomationSharesImportAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/shares/import", null, body, cancellationToken);

    /// <summary>Freigabecode einmal abrufen und Importvorschau erstellen (<c>POST /api/v1/automation/shares/redeem</c>)</summary>
    public Task<JsonElement> PostAutomationSharesRedeemAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/shares/redeem", null, body, cancellationToken);

    /// <summary>Ablauffreigabe widerrufen (<c>DELETE /api/v1/automation/shares/{id}</c>)</summary>
    public Task<JsonElement> DeleteAutomationSharesIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/automation/shares/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Synchronizer-Status (<c>GET /api/v1/automation/synchronizer</c>)</summary>
    public Task<JsonElement> GetAutomationSynchronizerAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/synchronizer", null, null, cancellationToken);

    /// <summary>Synchronizer-Optionen ändern (<c>PATCH /api/v1/automation/synchronizer/options</c>)</summary>
    public Task<JsonElement> PatchAutomationSynchronizerOptionsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/automation/synchronizer/options", null, body, cancellationToken);

    /// <summary>Live-Synchronisierung pausieren; Verbindungen und Tab-Zuordnung bleiben bestehen (<c>POST /api/v1/automation/synchronizer/pause</c>)</summary>
    public Task<JsonElement> PostAutomationSynchronizerPauseAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/synchronizer/pause", null, null, cancellationToken);

    /// <summary>Steuerzugang der geöffneten Profile für den Synchronizer (<c>GET /api/v1/automation/synchronizer/profiles</c>)</summary>
    public Task<JsonElement> GetAutomationSynchronizerProfilesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/synchronizer/profiles", null, null, cancellationToken);

    /// <summary>Pausierte Live-Synchronisierung fortsetzen (<c>POST /api/v1/automation/synchronizer/resume</c>)</summary>
    public Task<JsonElement> PostAutomationSynchronizerResumeAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/synchronizer/resume", null, null, cancellationToken);

    /// <summary>Steuernden Browser im laufenden Betrieb wechseln (<c>POST /api/v1/automation/synchronizer/source</c>)</summary>
    public Task<JsonElement> PostAutomationSynchronizerSourceAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/synchronizer/source", null, body, cancellationToken);

    /// <summary>Live-Synchronisierung starten (<c>POST /api/v1/automation/synchronizer/start</c>)</summary>
    public Task<JsonElement> PostAutomationSynchronizerStartAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/synchronizer/start", null, body, cancellationToken);

    /// <summary>Live-Synchronisierung stoppen (<c>POST /api/v1/automation/synchronizer/stop</c>)</summary>
    public Task<JsonElement> PostAutomationSynchronizerStopAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/synchronizer/stop", null, null, cancellationToken);

    /// <summary>Gemeinsame Tab-Befehle ausführen (<c>POST /api/v1/automation/synchronizer/tabs</c>)</summary>
    public Task<JsonElement> PostAutomationSynchronizerTabsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/synchronizer/tabs", null, body, cancellationToken);

    /// <summary>Text oder Zufallszahlen auf synchronisierte Fenster verteilen (<c>POST /api/v1/automation/synchronizer/text</c>)</summary>
    public Task<JsonElement> PostAutomationSynchronizerTextAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/synchronizer/text", null, body, cancellationToken);

    /// <summary>Öffentlicher RPA-Vorlagenkatalog mit lokalem Rückfall (<c>GET /api/v1/automation/templates</c>)</summary>
    public Task<JsonElement> GetAutomationTemplatesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/templates", null, null, cancellationToken);

    /// <summary>RPA-Entwurf ohne Speicherung testen (<c>POST /api/v1/automation/test/run</c>)</summary>
    public Task<JsonElement> PostAutomationTestRunAsync(object body, bool? debug = null, long? startStep = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/test/run", Query(("debug", debug), ("start_step", startStep)), body, cancellationToken);

    /// <summary>Upload-Datei verschlüsselt für einen RPA-Ablauf speichern (<c>POST /api/v1/automation/uploads</c>)</summary>
    public Task<JsonElement> PostAutomationUploadsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/uploads", null, body, cancellationToken);

    /// <summary>Gespeicherte RPA-Abläufe (<c>GET /api/v1/automation/workflows</c>)</summary>
    public Task<JsonElement> GetAutomationWorkflowsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/workflows", null, null, cancellationToken);

    /// <summary>RPA-Ablauf speichern (<c>POST /api/v1/automation/workflows</c>)</summary>
    public Task<JsonElement> PostAutomationWorkflowsAsync(object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/workflows", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>Ablauf und JavaScript-Syntax ohne Speicherung oder Ausführung prüfen (<c>POST /api/v1/automation/workflows/validate</c>)</summary>
    public Task<JsonElement> PostAutomationWorkflowsValidateAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/workflows/validate", null, body, cancellationToken);

    /// <summary>Ablauf mit aktuellem Versionsstand lesen (<c>GET /api/v1/automation/workflows/{id}</c>)</summary>
    public Task<JsonElement> GetAutomationWorkflowsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/workflows/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>RPA-Ablauf ändern (<c>PUT /api/v1/automation/workflows/{id}</c>)</summary>
    public Task<JsonElement> PutAutomationWorkflowsIdAsync(string id, object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/automation/workflows/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>RPA-Ablauf löschen (<c>DELETE /api/v1/automation/workflows/{id}</c>)</summary>
    public Task<JsonElement> DeleteAutomationWorkflowsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/automation/workflows/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Ablauf als Playwright-Code ausgeben (<c>GET /api/v1/automation/workflows/{id}/code</c>)</summary>
    public Task<JsonElement> GetAutomationWorkflowsIdCodeAsync(string id, string? language = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/workflows/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/code", Query(("language", language)), null, cancellationToken);

    /// <summary>Ablauf oder eigene Vorlage kopieren (<c>POST /api/v1/automation/workflows/{id}/copy</c>)</summary>
    public Task<JsonElement> PostAutomationWorkflowsIdCopyAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/workflows/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/copy", null, body, cancellationToken);

    /// <summary>RPA-Aufgabe einmalig auf mehreren Profilen starten; gespeicherte Zuordnung bleibt erhalten (<c>POST /api/v1/automation/workflows/{id}/profiles/run</c>)</summary>
    public Task<JsonElement> PostAutomationWorkflowsIdProfilesRunAsync(string id, object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/workflows/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/profiles/run", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>RPA-Aufgabe einmalig auf einem Profil starten; gespeicherte Zuordnung bleibt erhalten (<c>POST /api/v1/automation/workflows/{id}/profiles/{profileId}/run</c>)</summary>
    public Task<JsonElement> PostAutomationWorkflowsIdProfilesProfileidRunAsync(string id, string profileId, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/workflows/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/profiles/{Uri.EscapeDataString(profileId.ToString(CultureInfo.InvariantCulture))}/run", Query(("operation_id", operationId)), null, cancellationToken);

    /// <summary>RPA-Aufgabe starten; dieselbe operation_id startet nur einmal (<c>POST /api/v1/automation/workflows/{id}/run</c>)</summary>
    public Task<JsonElement> PostAutomationWorkflowsIdRunAsync(string id, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/workflows/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/run", Query(("operation_id", operationId)), null, cancellationToken);

    /// <summary>Schritte atomar mit Versionsprüfung einfügen, ersetzen oder entfernen (<c>PATCH /api/v1/automation/workflows/{id}/steps</c>)</summary>
    public Task<JsonElement> PatchAutomationWorkflowsIdStepsAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/automation/workflows/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/steps", null, body, cancellationToken);

    /// <summary>Gespeicherte Ablaufversionen auflisten (<c>GET /api/v1/automation/workflows/{id}/versions</c>)</summary>
    public Task<JsonElement> GetAutomationWorkflowsIdVersionsAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/workflows/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/versions", null, null, cancellationToken);

    /// <summary>Gespeicherte Ablaufversion lesen (<c>GET /api/v1/automation/workflows/{id}/versions/{versionId}</c>)</summary>
    public Task<JsonElement> GetAutomationWorkflowsIdVersionsVersionidAsync(string id, string versionId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/automation/workflows/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/versions/{Uri.EscapeDataString(versionId.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Ablaufversion mit Versionsprüfung wiederherstellen und Zeitplan deaktivieren (<c>POST /api/v1/automation/workflows/{id}/versions/{versionId}/restore</c>)</summary>
    public Task<JsonElement> PostAutomationWorkflowsIdVersionsVersionidRestoreAsync(string id, string versionId, object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/automation/workflows/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/versions/{Uri.EscapeDataString(versionId.ToString(CultureInfo.InvariantCulture))}/restore", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>Datenbanksicherungen (täglich, vor Migrationen, vor Massenänderungen) (<c>GET /api/v1/backups</c>)</summary>
    public Task<JsonElement> GetBackupsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/backups", null, null, cancellationToken);

    /// <summary>Datenbank jetzt sichern (VACUUM INTO) (<c>POST /api/v1/backups/db</c>)</summary>
    public Task<JsonElement> PostBackupsDbAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/backups/db", null, null, cancellationToken);

    /// <summary>Einstellungen und Stand des verschlüsselten Vollbackups (.adbbackup) und der Prüfung (<c>GET /api/v1/backups/full</c>)</summary>
    public Task<JsonElement> GetBackupsFullAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/backups/full", null, null, cancellationToken);

    /// <summary>Vollbackup jetzt erstellen: alle Profile portabel, Proxys, Gruppen, Tags, Erweiterungsbibliothek und RPA-Abläufe; verschlüsselt, geprüft und erst dann in den Zielordner verschoben (<c>POST /api/v1/backups/full</c>)</summary>
    public Task<JsonElement> PostBackupsFullAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/backups/full", null, body, cancellationToken);

    /// <summary>Zeitplan, Zielordner und gespeichertes Passwort für Vollbackups festlegen (Passwort liegt dann im Tresor) (<c>PUT /api/v1/backups/full/settings</c>)</summary>
    public Task<JsonElement> PutBackupsFullSettingsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/backups/full/settings", null, body, cancellationToken);

    /// <summary>Vorgemerkte Wiederherstellung verwerfen (<c>DELETE /api/v1/backups/restore-pending</c>)</summary>
    public Task<JsonElement> DeleteBackupsRestorePendingAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/backups/restore-pending", null, null, cancellationToken);

    /// <summary>Sicherungen prüfen: neueste Datenbanksicherung (integrity_check an einer Kopie) und neuestes Vollbackup entschlüsseln und Prüfsummen vergleichen, ohne etwas einzuspielen (<c>POST /api/v1/backups/verify</c>)</summary>
    public Task<JsonElement> PostBackupsVerifyAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/backups/verify", null, body, cancellationToken);

    /// <summary>Sicherung löschen (<c>DELETE /api/v1/backups/{id}</c>)</summary>
    public Task<JsonElement> DeleteBackupsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/backups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Wiederherstellung vormerken: Die Sicherung wird geprüft und beim nächsten Core-Start eingespielt; der aktuelle Stand wird vorher gesichert (<c>POST /api/v1/backups/{id}/restore</c>)</summary>
    public Task<JsonElement> PostBackupsIdRestoreAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/backups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/restore", null, null, cancellationToken);

    /// <summary>Eigene gespeicherte Profilaufträge (<c>GET /api/v1/batch-operations</c>)</summary>
    public Task<JsonElement> GetBatchOperationsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/batch-operations", null, null, cancellationToken);

    /// <summary>Fortschritt eines eigenen Profilauftrags (<c>GET /api/v1/batch-operations/{id}</c>)</summary>
    public Task<JsonElement> GetBatchOperationsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/batch-operations/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Noch nicht begonnene Profilaktionen abbrechen (<c>POST /api/v1/batch-operations/{id}/cancel</c>)</summary>
    public Task<JsonElement> PostBatchOperationsIdCancelAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/batch-operations/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/cancel", null, null, cancellationToken);

    /// <summary>Eigene Auftragsparameter zur geprüften Wiederaufnahme (<c>GET /api/v1/batch-operations/{id}/request</c>)</summary>
    public Task<JsonElement> GetBatchOperationsIdRequestAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/batch-operations/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/request", null, null, cancellationToken);

    /// <summary>Lesezeichen aus Zeilen („Ordner::Name::URL“, „Name::URL“, „URL“) oder HTML-Lesezeichendatei lesen (<c>POST /api/v1/bookmarks/parse</c>)</summary>
    public Task<JsonElement> PostBookmarksParseAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/bookmarks/parse", null, body, cancellationToken);

    /// <summary>Cookie-Formate umwandeln und prüfen, ohne ein Profil zu ändern (<c>POST /api/v1/cookies/convert</c>)</summary>
    public Task<JsonElement> PostCookiesConvertAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/cookies/convert", null, body, cancellationToken);

    /// <summary>Aktuelle Bildschirme des Managers mit Arbeitsbereichen in geräteunabhängigen Pixeln und Skalierung abrufen (<c>GET /api/v1/displays</c>)</summary>
    public Task<JsonElement> GetDisplaysAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/displays", null, null, cancellationToken);

    /// <summary>Eigenen verschlüsselten Entwurf lesen (<c>GET /api/v1/editor-drafts/{kind}/{id}</c>)</summary>
    public Task<JsonElement> GetEditorDraftsKindIdAsync(string kind, string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/editor-drafts/{Uri.EscapeDataString(kind.ToString(CultureInfo.InvariantCulture))}/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Eigenen Entwurf mit Versionsprüfung sichern (<c>PUT /api/v1/editor-drafts/{kind}/{id}</c>)</summary>
    public Task<JsonElement> PutEditorDraftsKindIdAsync(string kind, string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/editor-drafts/{Uri.EscapeDataString(kind.ToString(CultureInfo.InvariantCulture))}/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Eigenen Entwurf mit Versionsprüfung verwerfen (<c>DELETE /api/v1/editor-drafts/{kind}/{id}</c>)</summary>
    public Task<JsonElement> DeleteEditorDraftsKindIdAsync(string kind, string id, string scope, long revision, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/editor-drafts/{Uri.EscapeDataString(kind.ToString(CultureInfo.InvariantCulture))}/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", Query(("scope", scope), ("revision", revision)), null, cancellationToken);

    /// <summary>Verpasste Ereignisse der letzten Stunde nachholen (<c>GET /api/v1/events/history</c>)</summary>
    public Task<JsonElement> GetEventsHistoryAsync(string? after = null, long? limit = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/events/history", Query(("after", after), ("limit", limit)), null, cancellationToken);

    /// <summary>Gruppen und Profile für eine Erweiterungszuweisung (<c>GET /api/v1/extension-assignments</c>)</summary>
    public Task<JsonElement> GetExtensionAssignmentsAsync(string engine, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/extension-assignments", Query(("engine", engine)), null, cancellationToken);

    /// <summary>Standard-Erweiterungen und Einrichtungsvorlagen anzeigen (<c>GET /api/v1/extension-defaults</c>)</summary>
    public Task<JsonElement> GetExtensionDefaultsAsync(string? engine = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/extension-defaults", Query(("engine", engine)), null, cancellationToken);

    /// <summary>Standard einer Erweiterung für neue Profile ändern (<c>PUT /api/v1/extension-defaults/{id}</c>)</summary>
    public Task<JsonElement> PutExtensionDefaultsIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/extension-defaults/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Einrichtung aus einem vorhandenen Profil übernehmen (<c>POST /api/v1/extension-defaults/{id}/capture</c>)</summary>
    public Task<JsonElement> PostExtensionDefaultsIdCaptureAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/extension-defaults/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/capture", null, body, cancellationToken);

    /// <summary>Getrenntes Browserfenster zum Einrichten einer Erweiterung öffnen (<c>POST /api/v1/extension-defaults/{id}/setup</c>)</summary>
    public Task<JsonElement> PostExtensionDefaultsIdSetupAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/extension-defaults/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/setup", null, null, cancellationToken);

    /// <summary>Einrichtungsfenster ohne Übernahme schließen (<c>DELETE /api/v1/extension-defaults/{id}/setup/{setupId}</c>)</summary>
    public Task<JsonElement> DeleteExtensionDefaultsIdSetupSetupidAsync(string id, string setupId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/extension-defaults/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/setup/{Uri.EscapeDataString(setupId.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Einrichtung aus dem getrennten Browserfenster speichern (<c>POST /api/v1/extension-defaults/{id}/setup/{setupId}/capture</c>)</summary>
    public Task<JsonElement> PostExtensionDefaultsIdSetupSetupidCaptureAsync(string id, string setupId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/extension-defaults/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/setup/{Uri.EscapeDataString(setupId.ToString(CultureInfo.InvariantCulture))}/capture", null, null, cancellationToken);

    /// <summary>Verfügbare Quellprofile für eine Einrichtungsvorlage anzeigen (<c>GET /api/v1/extension-defaults/{id}/sources</c>)</summary>
    public Task<JsonElement> GetExtensionDefaultsIdSourcesAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/extension-defaults/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/sources", null, null, cancellationToken);

    /// <summary>Gespeicherte Einrichtungsvorlage entfernen (<c>DELETE /api/v1/extension-defaults/{id}/template</c>)</summary>
    public Task<JsonElement> DeleteExtensionDefaultsIdTemplateAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/extension-defaults/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/template", null, null, cancellationToken);

    /// <summary>Erweiterungssätze (<c>GET /api/v1/extension-sets</c>)</summary>
    public Task<JsonElement> GetExtensionSetsAsync(string? engine = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/extension-sets", Query(("engine", engine)), null, cancellationToken);

    /// <summary>Erweiterungssatz anlegen (höchstens 20 Erweiterungen) (<c>POST /api/v1/extension-sets</c>)</summary>
    public Task<JsonElement> PostExtensionSetsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/extension-sets", null, body, cancellationToken);

    /// <summary>Zuweisung von Erweiterungssätzen entfernen (<c>POST /api/v1/extension-sets/unassign</c>)</summary>
    public Task<JsonElement> PostExtensionSetsUnassignAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/extension-sets/unassign", null, body, cancellationToken);

    /// <summary>Erweiterungssatz ändern (<c>PATCH /api/v1/extension-sets/{id}</c>)</summary>
    public Task<JsonElement> PatchExtensionSetsIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/extension-sets/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Erweiterungssatz löschen; Profile verlieren die Zuweisung (<c>DELETE /api/v1/extension-sets/{id}</c>)</summary>
    public Task<JsonElement> DeleteExtensionSetsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/extension-sets/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Satz Profilen zuweisen: Auswahl, Gruppe, Tag oder alle (nur Profile desselben Kerns) (<c>POST /api/v1/extension-sets/{id}/assign</c>)</summary>
    public Task<JsonElement> PostExtensionSetsIdAssignAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/extension-sets/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/assign", null, body, cancellationToken);

    /// <summary>Erweiterungsbibliothek (Chromium und Firefox getrennt) (<c>GET /api/v1/extensions</c>)</summary>
    public Task<JsonElement> GetExtensionsAsync(string? engine = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/extensions", Query(("engine", engine)), null, cancellationToken);

    /// <summary>Erweiterung hinzufügen: Store-Adresse (Chrome Web Store, addons.mozilla.org), CRX/ZIP/XPI-Datei oder entpackter Ordner (<c>POST /api/v1/extensions</c>)</summary>
    public Task<JsonElement> PostExtensionsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/extensions", null, body, cancellationToken);

    /// <summary>Aktuelle Erweiterungsrichtlinie abrufen (<c>GET /api/v1/extensions/policy</c>)</summary>
    public Task<JsonElement> GetExtensionsPolicyAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/extensions/policy", null, null, cancellationToken);

    /// <summary>Verwaltete Erweiterungsrichtlinie ein- oder ausschalten (<c>PUT /api/v1/extensions/policy</c>)</summary>
    public Task<JsonElement> PutExtensionsPolicyAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/extensions/policy", null, body, cancellationToken);

    /// <summary>Store-Versionen und Veröffentlichungsdaten ohne Paketdownload abrufen (<c>GET /api/v1/extensions/store-metadata</c>)</summary>
    public Task<JsonElement> GetExtensionsStoreMetadataAsync(string? engine = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/extensions/store-metadata", Query(("engine", engine)), null, cancellationToken);

    /// <summary>Erweiterungsversion erneut auf Sicherheits- und Manifestmerkmale prüfen (<c>POST /api/v1/extensions/versions/{id}/reinspect</c>)</summary>
    public Task<JsonElement> PostExtensionsVersionsIdReinspectAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/extensions/versions/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/reinspect", null, null, cancellationToken);

    /// <summary>Erweiterungsversion freigeben oder Freigabe widerrufen (<c>POST /api/v1/extensions/versions/{id}/review</c>)</summary>
    public Task<JsonElement> PostExtensionsVersionsIdReviewAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/extensions/versions/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/review", null, body, cancellationToken);

    /// <summary>Name oder Update-Modus (automatisch, manuell, gesperrt) ändern (<c>PATCH /api/v1/extensions/{id}</c>)</summary>
    public Task<JsonElement> PatchExtensionsIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/extensions/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Erweiterung aus Bibliothek und Sätzen entfernen (nicht bei laufenden Profilen) (<c>DELETE /api/v1/extensions/{id}</c>)</summary>
    public Task<JsonElement> DeleteExtensionsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/extensions/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Dauerhafte Gruppenzuordnung einer Erweiterung (<c>GET /api/v1/extensions/{id}/groups</c>)</summary>
    public Task<JsonElement> GetExtensionsIdGroupsAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/extensions/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/groups", null, null, cancellationToken);

    /// <summary>Gruppenzuordnung atomar ändern; gilt auch für neue Profile und beim nächsten Start (<c>PUT /api/v1/extensions/{id}/groups</c>)</summary>
    public Task<JsonElement> PutExtensionsIdGroupsAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/extensions/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/groups", null, body, cancellationToken);

    /// <summary>Profile, die eine Erweiterung verwenden, mit dem Zeitpunkt der Zuweisung (<c>GET /api/v1/extensions/{id}/profiles</c>)</summary>
    public Task<JsonElement> GetExtensionsIdProfilesAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/extensions/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/profiles", null, null, cancellationToken);

    /// <summary>Neue Version aus dem Store laden (<c>POST /api/v1/extensions/{id}/update</c>)</summary>
    public Task<JsonElement> PostExtensionsIdUpdateAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/extensions/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/update", null, null, cancellationToken);

    /// <summary>Erlaubte Fingerprint-Felder und Werte für Kern und Betriebssystem auflisten (<c>GET /api/v1/fingerprint/options</c>)</summary>
    public Task<JsonElement> GetFingerprintOptionsAsync(string? engine = null, string? os = null, string? engineVersion = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/fingerprint/options", Query(("engine", engine), ("os", os), ("engine_version", engineVersion)), null, cancellationToken);

    /// <summary>Fingerprint-Entwurf erzeugen und prüfen, ohne ein Profil zu speichern (<c>POST /api/v1/fingerprint/preview</c>)</summary>
    public Task<JsonElement> PostFingerprintPreviewAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/fingerprint/preview", null, body, cancellationToken);

    /// <summary>Zustand der lokalen IP-Geo-Datenbank (<c>GET /api/v1/geo</c>)</summary>
    public Task<JsonElement> GetGeoAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/geo", null, null, cancellationToken);

    /// <summary>Land für eine IP-Adresse über die lokale IP-Geo-Datenbank nachschlagen (<c>POST /api/v1/geo/lookup</c>)</summary>
    public Task<JsonElement> PostGeoLookupAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/geo/lookup", null, body, cancellationToken);

    /// <summary>IP-Geo-Datenbank (DB-IP Lite, CC BY 4.0) herunterladen oder aktualisieren (<c>POST /api/v1/geo/update</c>)</summary>
    public Task<JsonElement> PostGeoUpdateAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/geo/update", null, null, cancellationToken);

    /// <summary>Gruppen mit Profilanzahl (<c>GET /api/v1/groups</c>)</summary>
    public Task<JsonElement> GetGroupsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/groups", null, null, cancellationToken);

    /// <summary>Gruppe anlegen (<c>POST /api/v1/groups</c>)</summary>
    public Task<JsonElement> PostGroupsAsync(object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/groups", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>Reihenfolge aller Gruppen speichern (<c>PUT /api/v1/groups/order</c>)</summary>
    public Task<JsonElement> PutGroupsOrderAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/groups/order", null, body, cancellationToken);

    /// <summary>Gruppe abrufen (<c>GET /api/v1/groups/{id}</c>)</summary>
    public Task<JsonElement> GetGroupsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Gruppe ändern (<c>PATCH /api/v1/groups/{id}</c>)</summary>
    public Task<JsonElement> PatchGroupsIdAsync(string id, object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>Gruppe löschen; Profile werden verschoben oder in den Papierkorb gelegt, nie endgültig gelöscht (<c>DELETE /api/v1/groups/{id}</c>)</summary>
    public Task<JsonElement> DeleteGroupsIdAsync(string id, string? mode = null, string? targetGroupId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", Query(("mode", mode), ("target_group_id", targetGroupId)), null, cancellationToken);

    /// <summary>Gemeinsame Konten einer Gruppe ohne Geheimnisse (<c>GET /api/v1/groups/{id}/accounts</c>)</summary>
    public Task<JsonElement> GetGroupsIdAccountsAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts", null, null, cancellationToken);

    /// <summary>Gemeinsames Gruppenkonto anlegen (<c>POST /api/v1/groups/{id}/accounts</c>)</summary>
    public Task<JsonElement> PostGroupsIdAccountsAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts", null, body, cancellationToken);

    /// <summary>Bestätigte Browser-Passwörter in den gewählten Gruppentresor importieren (<c>POST /api/v1/groups/{id}/accounts/browser-import</c>)</summary>
    public Task<JsonElement> PostGroupsIdAccountsBrowserImportAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts/browser-import", null, body, cancellationToken);

    /// <summary>Browser-Passwort-CSV ohne Geheimnisse vorprüfen (<c>POST /api/v1/groups/{id}/accounts/browser-import/preview</c>)</summary>
    public Task<JsonElement> PostGroupsIdAccountsBrowserImportPreviewAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts/browser-import/preview", null, body, cancellationToken);

    /// <summary>Gruppenkonten einschließlich Passwörtern und TOTP-Schlüsseln exportieren (mit Passwort AES-256-GCM + Argon2id verschlüsselt) (<c>POST /api/v1/groups/{id}/accounts/export</c>)</summary>
    public Task<JsonElement> PostGroupsIdAccountsExportAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts/export", null, body, cancellationToken);

    /// <summary>Gruppenkonten importieren (Klartext oder AES-256-GCM + Argon2id verschlüsselt); bestehende Namen mit identischer Adresse und Benutzer bleiben erhalten (<c>POST /api/v1/groups/{id}/accounts/import</c>)</summary>
    public Task<JsonElement> PostGroupsIdAccountsImportAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts/import", null, body, cancellationToken);

    /// <summary>Gemeinsames Gruppenkonto ändern (<c>PATCH /api/v1/groups/{id}/accounts/{accountId}</c>)</summary>
    public Task<JsonElement> PatchGroupsIdAccountsAccountidAsync(string id, string accountId, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts/{Uri.EscapeDataString(accountId.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Gemeinsames Gruppenkonto und seine Geheimnisse entfernen (<c>DELETE /api/v1/groups/{id}/accounts/{accountId}</c>)</summary>
    public Task<JsonElement> DeleteGroupsIdAccountsAccountidAsync(string id, string accountId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts/{Uri.EscapeDataString(accountId.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Gruppenkonto-Passwort protokolliert abrufen (<c>GET /api/v1/groups/{id}/accounts/{accountId}/password</c>)</summary>
    public Task<JsonElement> GetGroupsIdAccountsAccountidPasswordAsync(string id, string accountId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts/{Uri.EscapeDataString(accountId.ToString(CultureInfo.InvariantCulture))}/password", null, null, cancellationToken);

    /// <summary>2FA-Code eines Gruppenkontos abrufen (<c>GET /api/v1/groups/{id}/accounts/{accountId}/totp</c>)</summary>
    public Task<JsonElement> GetGroupsIdAccountsAccountidTotpAsync(string id, string accountId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts/{Uri.EscapeDataString(accountId.ToString(CultureInfo.InvariantCulture))}/totp", null, null, cancellationToken);

    /// <summary>Lokale Freigabe der Browser-Tresorerweiterung (<c>GET /api/v1/groups/{id}/browser-vault</c>)</summary>
    public Task<JsonElement> GetGroupsIdBrowserVaultAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/browser-vault", null, null, cancellationToken);

    /// <summary>Browser-Tresorerweiterung für diese Gruppe auf diesem Gerät freigeben (<c>PUT /api/v1/groups/{id}/browser-vault</c>)</summary>
    public Task<JsonElement> PutGroupsIdBrowserVaultAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/browser-vault", null, body, cancellationToken);

    /// <summary>Fortschritt und Ergebnis eines Migrationsauftrags abrufen (<c>GET /api/v1/import/competitor/jobs/{jobId}</c>)</summary>
    public Task<JsonElement> GetImportCompetitorJobsJobidAsync(string jobId, bool? includeItems = null, long? itemsLimit = null, long? itemsOffset = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/import/competitor/jobs/{Uri.EscapeDataString(jobId.ToString(CultureInfo.InvariantCulture))}", Query(("include_items", includeItems), ("items_limit", itemsLimit), ("items_offset", itemsOffset)), null, cancellationToken);

    /// <summary>Laufenden Migrationsauftrag kooperativ abbrechen (<c>POST /api/v1/import/competitor/jobs/{jobId}/cancel</c>)</summary>
    public Task<JsonElement> PostImportCompetitorJobsJobidCancelAsync(string jobId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/import/competitor/jobs/{Uri.EscapeDataString(jobId.ToString(CultureInfo.InvariantCulture))}/cancel", null, null, cancellationToken);

    /// <summary>1-Klick-Anbieter-Migration prüfen (AdsPower, Dolphin Anty, GoLogin, Octo Browser, Multilogin X, MoreLogin, Undetectable, Nstbrowser, Incogniton, ixBrowser) (<c>POST /api/v1/import/competitor/preview</c>)</summary>
    public Task<JsonElement> PostImportCompetitorPreviewAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/import/competitor/preview", null, body, cancellationToken);

    /// <summary>1-Klick-Anbieter-Migration starten (asynchroner Auftrag mit Fortschritt und Abbruch) (<c>POST /api/v1/import/competitor/run</c>)</summary>
    public Task<JsonElement> PostImportCompetitorRunAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/import/competitor/run", null, body, cancellationToken);

    /// <summary>Rückfragen und Bestätigungen von KI-Zugängen auflisten (<c>GET /api/v1/input-requests</c>)</summary>
    public Task<JsonElement> GetInputRequestsAsync(bool? open = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/input-requests", Query(("open", open)), null, cancellationToken);

    /// <summary>Rückfrage beantworten oder ablehnen (<c>POST /api/v1/input-requests/{id}/answer</c>)</summary>
    public Task<JsonElement> PostInputRequestsIdAnswerAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/input-requests/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/answer", null, body, cancellationToken);

    /// <summary>Installierte Browserkerne (<c>GET /api/v1/kernels</c>)</summary>
    public Task<JsonElement> GetKernelsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/kernels", null, null, cancellationToken);

    /// <summary>Gefundene, noch nicht registrierte Browser-Installationen auf diesem Rechner (<c>GET /api/v1/kernels/candidates</c>)</summary>
    public Task<JsonElement> GetKernelsCandidatesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/kernels/candidates", null, null, cancellationToken);

    /// <summary>Kern-Paket (ZIP aus kern-chromium mit build-info.json) in die Datenwurzel installieren; eigene Kerne unterstützen den Fingerprint (<c>POST /api/v1/kernels/install</c>)</summary>
    public Task<JsonElement> PostKernelsInstallAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/kernels/install", null, body, cancellationToken);

    /// <summary>Lokal installierten Browserkern registrieren (Version wird erkannt) (<c>POST /api/v1/kernels/local</c>)</summary>
    public Task<JsonElement> PostKernelsLocalAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/kernels/local", null, body, cancellationToken);

    /// <summary>Veraltete, von keinem Profil verwendete verwaltete Browserkerne aufräumen (<c>POST /api/v1/kernels/prune</c>)</summary>
    public Task<JsonElement> PostKernelsPruneAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/kernels/prune", null, body, cancellationToken);

    /// <summary>Status und signierte verfügbare Kernel-Updates (<c>GET /api/v1/kernels/updates</c>)</summary>
    public Task<JsonElement> GetKernelsUpdatesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/kernels/updates", null, null, cancellationToken);

    /// <summary>Fehlende Chromium- und Firefox-Kerne im Hintergrund installieren (<c>POST /api/v1/kernels/updates/bootstrap</c>)</summary>
    public Task<JsonElement> PostKernelsUpdatesBootstrapAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/kernels/updates/bootstrap", null, null, cancellationToken);

    /// <summary>Signiertes Kernel-Manifest laden und prüfen (<c>POST /api/v1/kernels/updates/check</c>)</summary>
    public Task<JsonElement> PostKernelsUpdatesCheckAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/kernels/updates/check", null, null, cancellationToken);

    /// <summary>Signierten Kernel herunterladen, prüfen und installieren (<c>POST /api/v1/kernels/updates/install</c>)</summary>
    public Task<JsonElement> PostKernelsUpdatesInstallAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/kernels/updates/install", null, body, cancellationToken);

    /// <summary>Browserkern in die Downloadwarteschlange aufnehmen (<c>POST /api/v1/kernels/updates/provision</c>)</summary>
    public Task<JsonElement> PostKernelsUpdatesProvisionAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/kernels/updates/provision", null, body, cancellationToken);

    /// <summary>Automatische Prüfung auf Kernel-Updates einstellen (<c>PUT /api/v1/kernels/updates/settings</c>)</summary>
    public Task<JsonElement> PutKernelsUpdatesSettingsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/kernels/updates/settings", null, body, cancellationToken);

    /// <summary>Kern entfernen (lokal registrierte Kerne: nur die Registrierung; installierte Kern-Pakete: auch die Dateien) (<c>DELETE /api/v1/kernels/{id}</c>)</summary>
    public Task<JsonElement> DeleteKernelsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/kernels/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Gespeicherte IMAP-Postfächer auflisten, ohne Passwörter (<c>GET /api/v1/mailboxes</c>)</summary>
    public Task<JsonElement> GetMailboxesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/mailboxes", null, null, cancellationToken);

    /// <summary>IMAP-Postfach speichern (<c>POST /api/v1/mailboxes</c>)</summary>
    public Task<JsonElement> PostMailboxesAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/mailboxes", null, body, cancellationToken);

    /// <summary>IMAP-Postfach ändern (<c>PATCH /api/v1/mailboxes/{id}</c>)</summary>
    public Task<JsonElement> PatchMailboxesIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/mailboxes/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>IMAP-Postfach löschen (<c>DELETE /api/v1/mailboxes/{id}</c>)</summary>
    public Task<JsonElement> DeleteMailboxesIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/mailboxes/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>E-Mails, Bestätigungscode oder Bestätigungslink aus einem Postfach lesen (<c>POST /api/v1/mailboxes/{id}/messages</c>)</summary>
    public Task<JsonElement> PostMailboxesIdMessagesAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/mailboxes/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/messages", null, body, cancellationToken);

    /// <summary>Unbekannte Profilordner: Ordner im Profilbereich ohne Datenbankeintrag (z. B. nach Wiederherstellung einer älteren Datenbanksicherung) (<c>GET /api/v1/maintenance/orphans</c>)</summary>
    public Task<JsonElement> GetMaintenanceOrphansAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/maintenance/orphans", null, null, cancellationToken);

    /// <summary>Unbekannte Profilordner endgültig löschen (confirm_count muss der Anzahl entsprechen) (<c>POST /api/v1/maintenance/orphans/delete</c>)</summary>
    public Task<JsonElement> PostMaintenanceOrphansDeleteAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/maintenance/orphans/delete", null, body, cancellationToken);

    /// <summary>Unbekannte Profilordner über profile.json wieder als Profile aufnehmen (Nr. und Kurz-ID bleiben, wenn frei; Geheimnisse müssen neu gesetzt werden) (<c>POST /api/v1/maintenance/orphans/import</c>)</summary>
    public Task<JsonElement> PostMaintenanceOrphansImportAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/maintenance/orphans/import", null, body, cancellationToken);

    /// <summary>Benannte Vorlagen für neue Profile („Mehrere erstellen“, quick-create mit template_id) (<c>GET /api/v1/profile-templates</c>)</summary>
    public Task<JsonElement> GetProfileTemplatesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profile-templates", null, null, cancellationToken);

    /// <summary>Vorlage anlegen (Felder wie beim Anlegen eines Profils, ohne Name, Proxy und Konten) (<c>POST /api/v1/profile-templates</c>)</summary>
    public Task<JsonElement> PostProfileTemplatesAsync(object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profile-templates", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>Vorlage aus den Einstellungen eines Profils erzeugen (ohne Name, Notiz, Fingerabdruck, Proxy, Konten) (<c>POST /api/v1/profile-templates/from-profile</c>)</summary>
    public Task<JsonElement> PostProfileTemplatesFromProfileAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profile-templates/from-profile", null, body, cancellationToken);

    /// <summary>Reihenfolge aller Vorlagen speichern (<c>PUT /api/v1/profile-templates/order</c>)</summary>
    public Task<JsonElement> PutProfileTemplatesOrderAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/profile-templates/order", null, body, cancellationToken);

    /// <summary>Vorlage ändern (<c>PUT /api/v1/profile-templates/{id}</c>)</summary>
    public Task<JsonElement> PutProfileTemplatesIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/profile-templates/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Vorlage löschen (<c>DELETE /api/v1/profile-templates/{id}</c>)</summary>
    public Task<JsonElement> DeleteProfileTemplatesIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/profile-templates/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Gespeicherte Profilansichten auflisten (<c>GET /api/v1/profile-views</c>)</summary>
    public Task<JsonElement> GetProfileViewsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profile-views", null, null, cancellationToken);

    /// <summary>Gespeicherte Profilansicht anlegen (<c>POST /api/v1/profile-views</c>)</summary>
    public Task<JsonElement> PostProfileViewsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profile-views", null, body, cancellationToken);

    /// <summary>Gespeicherte Profilansicht lesen (<c>GET /api/v1/profile-views/{id}</c>)</summary>
    public Task<JsonElement> GetProfileViewsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profile-views/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Gespeicherte Profilansicht mit Versionsprüfung sichern (<c>PUT /api/v1/profile-views/{id}</c>)</summary>
    public Task<JsonElement> PutProfileViewsIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/profile-views/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Gespeicherte Profilansicht löschen (<c>DELETE /api/v1/profile-views/{id}</c>)</summary>
    public Task<JsonElement> DeleteProfileViewsIdAsync(string id, long? revision = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/profile-views/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", Query(("revision", revision)), null, cancellationToken);

    /// <summary>Profile suchen, filtern, sortieren und seitenweise abrufen (<c>GET /api/v1/profiles</c>)</summary>
    public Task<JsonElement> GetProfilesAsync(bool? includeSummary = null, bool? includePendingRpa = null, long? page = null, long? limit = null, string? cursor = null, string? search = null, string? ids = null, string? groupId = null, string? tagIds = null, string? tagMode = null, string? excludeTagIds = null, string? statusId = null, string? engine = null, string? os = null, string? runtimeState = null, bool? pinned = null, string? proxyId = null, string? proxyIds = null, string? sort = null, string? order = null, bool? pinnedFirst = null, string? firstNos = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles", Query(("include_summary", includeSummary), ("include_pending_rpa", includePendingRpa), ("page", page), ("limit", limit), ("cursor", cursor), ("search", search), ("ids", ids), ("group_id", groupId), ("tag_ids", tagIds), ("tag_mode", tagMode), ("exclude_tag_ids", excludeTagIds), ("status_id", statusId), ("engine", engine), ("os", os), ("runtime_state", runtimeState), ("pinned", pinned), ("proxy_id", proxyId), ("proxy_ids", proxyIds), ("sort", sort), ("order", order), ("pinned_first", pinnedFirst), ("first_nos", firstNos)), null, cancellationToken);

    /// <summary>Profil anlegen (<c>POST /api/v1/profiles</c>)</summary>
    public Task<JsonElement> PostProfilesAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles", null, body, cancellationToken);

    /// <summary>Mehrere Profile anlegen; Ergebnis je Eintrag (<c>POST /api/v1/profiles/batch</c>)</summary>
    public Task<JsonElement> PostProfilesBatchAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/batch", null, body, cancellationToken);

    /// <summary>Mehrere Profile bearbeiten; nur angegebene Felder werden geändert (<c>PATCH /api/v1/profiles/batch</c>)</summary>
    public Task<JsonElement> PatchProfilesBatchAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/profiles/batch", null, body, cancellationToken);

    /// <summary>Profile einer Gruppe zuordnen (<c>POST /api/v1/profiles/batch/assign-group</c>)</summary>
    public Task<JsonElement> PostProfilesBatchAssignGroupAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/batch/assign-group", null, body, cancellationToken);

    /// <summary>Proxys zuweisen: ein Proxy für alle, der Reihe nach oder zufällig, optional nur unbenutzte (<c>POST /api/v1/profiles/batch/assign-proxy</c>)</summary>
    public Task<JsonElement> PostProfilesBatchAssignProxyAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/batch/assign-proxy", null, body, cancellationToken);

    /// <summary>Tags hinzufügen, entfernen oder ersetzen (<c>POST /api/v1/profiles/batch/assign-tags</c>)</summary>
    public Task<JsonElement> PostProfilesBatchAssignTagsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/batch/assign-tags", null, body, cancellationToken);

    /// <summary>Lesezeichen für mehrere Profile hinzufügen, ersetzen oder leeren (<c>POST /api/v1/profiles/batch/bookmarks</c>)</summary>
    public Task<JsonElement> PostProfilesBatchBookmarksAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/batch/bookmarks", null, body, cancellationToken);

    /// <summary>Mehrere Profile in einem Vorgang klonen (<c>POST /api/v1/profiles/batch/clone</c>)</summary>
    public Task<JsonElement> PostProfilesBatchCloneAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/batch/clone", null, body, cancellationToken);

    /// <summary>Dieselben Cookies in mehrere Profile importieren: je Profil vorgemerkt und im Hintergrund über den Browser eingespielt (laufende Profile sofort) (<c>POST /api/v1/profiles/batch/cookies</c>)</summary>
    public Task<JsonElement> PostProfilesBatchCookiesAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/batch/cookies", null, body, cancellationToken);

    /// <summary>Cookies mehrerer Profile einschließlich vorgemerkter Importe löschen (<c>POST /api/v1/profiles/batch/cookies/clear</c>)</summary>
    public Task<JsonElement> PostProfilesBatchCookiesClearAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/batch/cookies/clear", null, body, cancellationToken);

    /// <summary>Cookies mehrerer Profile lesen (höchstens 100) und als ZIP mit einer Datei je Profil zurückgeben (<c>POST /api/v1/profiles/batch/cookies/export</c>)</summary>
    public Task<JsonElement> PostProfilesBatchCookiesExportAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/batch/cookies/export", null, body, cancellationToken);

    /// <summary>Mehrere Profile in den Papierkorb legen; Ergebnis je Profil (<c>POST /api/v1/profiles/batch/delete</c>)</summary>
    public Task<JsonElement> PostProfilesBatchDeleteAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/batch/delete", null, body, cancellationToken);

    /// <summary>Profil über die fortlaufende Nummer abrufen (<c>GET /api/v1/profiles/by-no/{no}</c>)</summary>
    public Task<JsonElement> GetProfilesByNoNoAsync(long no, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/by-no/{Uri.EscapeDataString(no.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Profile als XLSX, CSV oder TXT exportieren (wieder importierbar, Spalten id/no für Aktualisierung); Passwörter nur mit secrets:read (<c>POST /api/v1/profiles/export</c>)</summary>
    public Task<JsonElement> PostProfilesExportAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/export", null, body, cancellationToken);

    /// <summary>Profile aus Datei anlegen oder über die Spalte id aktualisieren; Ergebnis je Zeile (<c>POST /api/v1/profiles/import</c>)</summary>
    public Task<JsonElement> PostProfilesImportAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/import", null, body, cancellationToken);

    /// <summary>Profil-Import prüfen (CSV, XLSX, TXT): Spaltenerkennung, Vorschau je Zeile (<c>POST /api/v1/profiles/import/preview</c>)</summary>
    public Task<JsonElement> PostProfilesImportPreviewAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/import/preview", null, body, cancellationToken);

    /// <summary>Import-Vorlage mit allen Spalten (XLSX mit Blatt „Zusatzkonten“, CSV oder TXT) (<c>GET /api/v1/profiles/import/template</c>)</summary>
    public Task<JsonElement> GetProfilesImportTemplateAsync(string? format = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/import/template", Query(("format", format)), null, cancellationToken);

    /// <summary>Profile als verschlüsseltes .adbprofile-Paket exportieren (Argon2id + XChaCha20-Poly1305): Einstellungen, Konten, Proxy, Cookies neutral, Browserdaten ohne Cache; unterstützte Windows-DPAPI-Schlüssel werden im Paket übertragen und beim Import neu geschützt, App-Bound-Daten werden ausgelassen (<c>POST /api/v1/profiles/package/export</c>)</summary>
    public Task<JsonElement> PostProfilesPackageExportAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/package/export", null, body, cancellationToken);

    /// <summary>Profile aus einem .adbprofile-Paket oder .adbbackup-Vollbackup importieren: neue ID und Nr., Fingerprint-Seeds erhalten, Cookies über den Browser eingespielt; on_conflict: new (Standard), skip oder replace (vorhandenes Profil in den Papierkorb) (<c>POST /api/v1/profiles/package/import</c>)</summary>
    public Task<JsonElement> PostProfilesPackageImportAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/package/import", null, body, cancellationToken);

    /// <summary>Inhalt eines .adbprofile-Pakets oder .adbbackup-Vollbackups anzeigen und bereits vorhandene Profile erkennen (ohne etwas einzuspielen) (<c>POST /api/v1/profiles/package/preview</c>)</summary>
    public Task<JsonElement> PostProfilesPackagePreviewAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/package/preview", null, body, cancellationToken);

    /// <summary>Mehrere Profile nach Anzahl anlegen: Namensschema mit {NR}, {N}, {DATUM}, {LOGIN}, {ZUFALL:6}; eigener Fingerprint je Profil (<c>POST /api/v1/profiles/quick-create</c>)</summary>
    public Task<JsonElement> PostProfilesQuickCreateAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/quick-create", null, body, cancellationToken);

    /// <summary>Proxy-Datenverbrauch je Profil: heute, 7 Tage, 30 Tage (<c>GET /api/v1/profiles/traffic</c>)</summary>
    public Task<JsonElement> GetProfilesTrafficAsync(string? id = null, long? days = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/traffic", Query(("id", id), ("days", days)), null, cancellationToken);

    /// <summary>Profil mit Konten (Passwörter maskiert) abrufen (<c>GET /api/v1/profiles/{id}</c>)</summary>
    public Task<JsonElement> GetProfilesIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Profil bearbeiten; Kern und Betriebssystem sind nach der Anlage fest (<c>PATCH /api/v1/profiles/{id}</c>)</summary>
    public Task<JsonElement> PatchProfilesIdAsync(string id, object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>Profil in den Papierkorb legen; permanent=true löscht sofort endgültig (zusätzlich trash:manage) (<c>DELETE /api/v1/profiles/{id}</c>)</summary>
    public Task<JsonElement> DeleteProfilesIdAsync(string id, bool? permanent = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", Query(("permanent", permanent)), null, cancellationToken);

    /// <summary>Plattformkonten eines Profils (Passwörter maskiert) (<c>GET /api/v1/profiles/{id}/accounts</c>)</summary>
    public Task<JsonElement> GetProfilesIdAccountsAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts", null, null, cancellationToken);

    /// <summary>Plattformkonto anlegen (<c>POST /api/v1/profiles/{id}/accounts</c>)</summary>
    public Task<JsonElement> PostProfilesIdAccountsAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts", null, body, cancellationToken);

    /// <summary>Plattformkonto ändern; password/totp_secret null entfernt den Wert (<c>PATCH /api/v1/profiles/{id}/accounts/{accountId}</c>)</summary>
    public Task<JsonElement> PatchProfilesIdAccountsAccountidAsync(string id, string accountId, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts/{Uri.EscapeDataString(accountId.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Plattformkonto löschen (<c>DELETE /api/v1/profiles/{id}/accounts/{accountId}</c>)</summary>
    public Task<JsonElement> DeleteProfilesIdAccountsAccountidAsync(string id, string accountId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts/{Uri.EscapeDataString(accountId.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Passwort im Klartext abrufen (wird protokolliert) (<c>GET /api/v1/profiles/{id}/accounts/{accountId}/password</c>)</summary>
    public Task<JsonElement> GetProfilesIdAccountsAccountidPasswordAsync(string id, string accountId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts/{Uri.EscapeDataString(accountId.ToString(CultureInfo.InvariantCulture))}/password", null, null, cancellationToken);

    /// <summary>Aktuellen 2FA-Code erzeugen (<c>GET /api/v1/profiles/{id}/accounts/{accountId}/totp</c>)</summary>
    public Task<JsonElement> GetProfilesIdAccountsAccountidTotpAsync(string id, string accountId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/accounts/{Uri.EscapeDataString(accountId.ToString(CultureInfo.InvariantCulture))}/totp", null, null, cancellationToken);

    /// <summary>Verwaltete Lesezeichen eines Profils (<c>GET /api/v1/profiles/{id}/bookmarks</c>)</summary>
    public Task<JsonElement> GetProfilesIdBookmarksAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/bookmarks", null, null, cancellationToken);

    /// <summary>Lesezeichen ersetzen; wirksam beim nächsten Start (eigene Lesezeichen im Browser bleiben erhalten) (<c>PUT /api/v1/profiles/{id}/bookmarks</c>)</summary>
    public Task<JsonElement> PutProfilesIdBookmarksAsync(string id, object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/bookmarks", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>Ausgewählte Anmeldefelder ausdrücklich im Gruppentresor speichern (<c>POST /api/v1/profiles/{id}/browser-accounts/capture</c>)</summary>
    public Task<JsonElement> PostProfilesIdBrowserAccountsCaptureAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/browser-accounts/capture", null, body, cancellationToken);

    /// <summary>Ausgewählte Anmeldefelder mit einem passenden Gruppenkonto ausfüllen (<c>POST /api/v1/profiles/{id}/browser-accounts/fill</c>)</summary>
    public Task<JsonElement> PostProfilesIdBrowserAccountsFillAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/browser-accounts/fill", null, body, cancellationToken);

    /// <summary>Anmeldefelder ohne Werte erfassen; Auswahl zwei Minuten gültig (<c>POST /api/v1/profiles/{id}/browser-accounts/inspect</c>)</summary>
    public Task<JsonElement> PostProfilesIdBrowserAccountsInspectAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/browser-accounts/inspect", null, body, cancellationToken);

    /// <summary>Geöffnete HTTP-/HTTPS-Tabs für Gruppenkonten (<c>GET /api/v1/profiles/{id}/browser-accounts/tabs</c>)</summary>
    public Task<JsonElement> GetProfilesIdBrowserAccountsTabsAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/browser-accounts/tabs", null, null, cancellationToken);

    /// <summary>HTTP-/HTTPS-Dokumente des ausgewählten Tabs (<c>GET /api/v1/profiles/{id}/browser-accounts/tabs/{target}/frames</c>)</summary>
    public Task<JsonElement> GetProfilesIdBrowserAccountsTabsTargetFramesAsync(string id, string target, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/browser-accounts/tabs/{Uri.EscapeDataString(target.ToString(CultureInfo.InvariantCulture))}/frames", null, null, cancellationToken);

    /// <summary>Temporäre Feldauswahl schließen (<c>DELETE /api/v1/profiles/{id}/browser-accounts/{ticket}</c>)</summary>
    public Task<JsonElement> DeleteProfilesIdBrowserAccountsTicketAsync(string id, string ticket, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/browser-accounts/{Uri.EscapeDataString(ticket.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Browserdaten eines gestoppten Profils löschen (<c>POST /api/v1/profiles/{id}/cache/clear</c>)</summary>
    public Task<JsonElement> PostProfilesIdCacheClearAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/cache/clear", null, body, cancellationToken);

    /// <summary>Profil klonen: neue ID und Nr.; Fingerprint neu (Standard) oder gleich; Cookies, Proxy, Konten und Browserdaten nur auf Wunsch (<c>POST /api/v1/profiles/{id}/clone</c>)</summary>
    public Task<JsonElement> PostProfilesIdCloneAsync(string id, object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/clone", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>Status einer wartenden Cloud-Sitzungsübernahme lesen (<c>GET /api/v1/profiles/{id}/cloud-session</c>)</summary>
    public Task<JsonElement> GetProfilesIdCloudSessionAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/cloud-session", null, null, cancellationToken);

    /// <summary>Wartende Cloud-Sitzungsübernahme verwerfen (<c>DELETE /api/v1/profiles/{id}/cloud-session</c>)</summary>
    public Task<JsonElement> DeleteProfilesIdCloudSessionAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/cloud-session", null, null, cancellationToken);

    /// <summary>Cookies eines Profils lesen (laufend über CDP, sonst über eine unsichtbare Wartungssitzung des Kerns) (<c>GET /api/v1/profiles/{id}/cookies</c>)</summary>
    public Task<JsonElement> GetProfilesIdCookiesAsync(string id, string? format = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/cookies", Query(("format", format)), null, cancellationToken);

    /// <summary>Cookies importieren (JSON, Netscape, Name=Wert, Base64, storageState); Einspielen über den Browser, nie per Datei (<c>PUT /api/v1/profiles/{id}/cookies</c>)</summary>
    public Task<JsonElement> PutProfilesIdCookiesAsync(string id, object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/cookies", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>Alle Cookies eines Profils löschen, auch noch nicht eingespielte Importe (<c>DELETE /api/v1/profiles/{id}/cookies</c>)</summary>
    public Task<JsonElement> DeleteProfilesIdCookiesAsync(string id, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/cookies", Query(("operation_id", operationId)), null, cancellationToken);

    /// <summary>Ausgewählte Cookies einschließlich vorgemerkter Kopien löschen (<c>POST /api/v1/profiles/{id}/cookies/remove</c>)</summary>
    public Task<JsonElement> PostProfilesIdCookiesRemoveAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/cookies/remove", null, body, cancellationToken);

    /// <summary>Downloads eines Profils seit dem letzten Programmstart auflisten, neueste zuerst (<c>GET /api/v1/profiles/{id}/downloads</c>)</summary>
    public Task<JsonElement> GetProfilesIdDownloadsAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/downloads", null, null, cancellationToken);

    /// <summary>Inhalt eines abgeschlossenen Downloads abrufen (<c>GET /api/v1/profiles/{id}/downloads/{downloadId}/content</c>)</summary>
    public Task<byte[]> GetProfilesIdDownloadsDownloadidContentAsync(string id, string downloadId, CancellationToken cancellationToken = default) =>
        SendBinaryAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/downloads/{Uri.EscapeDataString(downloadId.ToString(CultureInfo.InvariantCulture))}/content", null, null, cancellationToken);

    /// <summary>Zustand der Verschlüsselung ruhender Profildaten (<c>GET /api/v1/profiles/{id}/encryption</c>)</summary>
    public Task<JsonElement> GetProfilesIdEncryptionAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/encryption", null, null, cancellationToken);

    /// <summary>Verschlüsselung ruhender Profildaten ändern (<c>PUT /api/v1/profiles/{id}/encryption</c>)</summary>
    public Task<JsonElement> PutProfilesIdEncryptionAsync(string id, object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/encryption", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>Profilschlüssel erneuern und ruhende Dateien ohne Klartextkopie neu verschlüsseln (<c>POST /api/v1/profiles/{id}/encryption/rotate</c>)</summary>
    public Task<JsonElement> PostProfilesIdEncryptionRotateAsync(string id, object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/encryption/rotate", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>Bereitschaft einer laufenden Profilsitzung für externe Weblinks (<c>GET /api/v1/profiles/{id}/external-links</c>)</summary>
    public Task<JsonElement> GetProfilesIdExternalLinksAsync(string id, string sessionId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/external-links", Query(("session_id", sessionId)), null, cancellationToken);

    /// <summary>Weblink in einer bestehenden Profilsitzung öffnen (<c>POST /api/v1/profiles/{id}/external-links</c>)</summary>
    public Task<JsonElement> PostProfilesIdExternalLinksAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/external-links", null, body, cancellationToken);

    /// <summary>Aufgelöster Fingerprint eines Profils (Werte, die der Kern beim Start erhält) mit Konsistenzprüfung (<c>GET /api/v1/profiles/{id}/fingerprint</c>)</summary>
    public Task<JsonElement> GetProfilesIdFingerprintAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/fingerprint", null, null, cancellationToken);

    /// <summary>Fingerprint mit geänderten Überschreibungen prüfen, ohne zu speichern (<c>POST /api/v1/profiles/{id}/fingerprint/preview</c>)</summary>
    public Task<JsonElement> PostProfilesIdFingerprintPreviewAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/fingerprint/preview", null, body, cancellationToken);

    /// <summary>Fingerprint im laufenden Profil lokal messen und mit der Startkonfiguration vergleichen (<c>POST /api/v1/profiles/{id}/fingerprint/report</c>)</summary>
    public Task<JsonElement> PostProfilesIdFingerprintReportAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/fingerprint/report", null, null, cancellationToken);

    /// <summary>Für ein Profil freigegebene Gruppenkonten (<c>GET /api/v1/profiles/{id}/group-accounts</c>)</summary>
    public Task<JsonElement> GetProfilesIdGroupAccountsAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/group-accounts", null, null, cancellationToken);

    /// <summary>Passwort eines aktuell freigegebenen Gruppenkontos abrufen (<c>GET /api/v1/profiles/{id}/group-accounts/{accountId}/password</c>)</summary>
    public Task<JsonElement> GetProfilesIdGroupAccountsAccountidPasswordAsync(string id, string accountId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/group-accounts/{Uri.EscapeDataString(accountId.ToString(CultureInfo.InvariantCulture))}/password", null, null, cancellationToken);

    /// <summary>2FA-Code eines aktuell freigegebenen Gruppenkontos abrufen (<c>GET /api/v1/profiles/{id}/group-accounts/{accountId}/totp</c>)</summary>
    public Task<JsonElement> GetProfilesIdGroupAccountsAccountidTotpAsync(string id, string accountId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/group-accounts/{Uri.EscapeDataString(accountId.ToString(CultureInfo.InvariantCulture))}/totp", null, null, cancellationToken);

    /// <summary>Profil sofort hart beenden (<c>POST /api/v1/profiles/{id}/kill</c>)</summary>
    public Task<JsonElement> PostProfilesIdKillAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/kill", null, null, cancellationToken);

    /// <summary>Gültige Live-Links eines Profils auflisten (<c>GET /api/v1/profiles/{id}/live-links</c>)</summary>
    public Task<JsonElement> GetProfilesIdLiveLinksAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/live-links", null, null, cancellationToken);

    /// <summary>Ablaufenden Link zur Live-Ansicht eines Profils erstellen (<c>POST /api/v1/profiles/{id}/live-links</c>)</summary>
    public Task<JsonElement> PostProfilesIdLiveLinksAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/live-links", null, body, cancellationToken);

    /// <summary>Live-Link sofort beenden (<c>DELETE /api/v1/profiles/{id}/live-links/{linkId}</c>)</summary>
    public Task<JsonElement> DeleteProfilesIdLiveLinksLinkidAsync(string id, string linkId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/live-links/{Uri.EscapeDataString(linkId.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Local-Storage-Einträge für eine explizite Origin setzen oder ersetzen (<c>PUT /api/v1/profiles/{id}/local-storage</c>)</summary>
    public Task<JsonElement> PutProfilesIdLocalStorageAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/local-storage", null, body, cancellationToken);

    /// <summary>Local Storage für explizite Origins leeren (<c>DELETE /api/v1/profiles/{id}/local-storage</c>)</summary>
    public Task<JsonElement> DeleteProfilesIdLocalStorageAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/local-storage", null, body, cancellationToken);

    /// <summary>Local Storage für explizite Origins ohne Abruf der Webseiten exportieren (<c>POST /api/v1/profiles/{id}/local-storage/export</c>)</summary>
    public Task<JsonElement> PostProfilesIdLocalStorageExportAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/local-storage/export", null, body, cancellationToken);

    /// <summary>Prüfen, ob ein Profil auf einer Webseite noch angemeldet ist (<c>POST /api/v1/profiles/{id}/login-check</c>)</summary>
    public Task<JsonElement> PostProfilesIdLoginCheckAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/login-check", null, body, cancellationToken);

    /// <summary>Tab in den Vordergrund holen (<c>POST /api/v1/profiles/{id}/page/activate</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageActivateAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/activate", null, body, cancellationToken);

    /// <summary>Rückfrage an den Nutzer stellen und auf die Antwort warten (<c>POST /api/v1/profiles/{id}/page/ask-user</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageAskUserAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/ask-user", null, body, cancellationToken);

    /// <summary>Mehrere Seitenaktionen nacheinander ausführen (<c>POST /api/v1/profiles/{id}/page/batch</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageBatchAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/batch", null, body, cancellationToken);

    /// <summary>Element im Tab anklicken (<c>POST /api/v1/profiles/{id}/page/click</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageClickAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/click", null, body, cancellationToken);

    /// <summary>Koordinaten im Tab anklicken (<c>POST /api/v1/profiles/{id}/page/click-at</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageClickAtAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/click-at", null, body, cancellationToken);

    /// <summary>Tab schließen (<c>POST /api/v1/profiles/{id}/page/close</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageCloseAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/close", null, body, cancellationToken);

    /// <summary>Konsolenmeldungen des Tabs lesen (<c>POST /api/v1/profiles/{id}/page/console-messages</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageConsoleMessagesAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/console-messages", null, body, cancellationToken);

    /// <summary>Element im Tab doppelt anklicken (<c>POST /api/v1/profiles/{id}/page/double-click</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageDoubleClickAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/double-click", null, body, cancellationToken);

    /// <summary>Element auf ein anderes Element ziehen (<c>POST /api/v1/profiles/{id}/page/drag</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageDragAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/drag", null, body, cancellationToken);

    /// <summary>JavaScript-Ausdruck im Tab auswerten (<c>POST /api/v1/profiles/{id}/page/evaluate</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageEvaluateAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/evaluate", null, body, cancellationToken);

    /// <summary>Daten eines Tabs nach Feldern und CSS-Selektoren auslesen (<c>POST /api/v1/profiles/{id}/page/extract</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageExtractAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/extract", null, body, cancellationToken);

    /// <summary>Mehrere Formularfelder ausfüllen (<c>POST /api/v1/profiles/{id}/page/fill-form</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageFillFormAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/fill-form", null, body, cancellationToken);

    /// <summary>Text oder Elemente im Tab finden (<c>POST /api/v1/profiles/{id}/page/find</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageFindAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/find", null, body, cancellationToken);

    /// <summary>JavaScript-Dialog annehmen oder abbrechen (<c>POST /api/v1/profiles/{id}/page/handle-dialog</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageHandleDialogAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/handle-dialog", null, body, cancellationToken);

    /// <summary>Im Tab vor, zurück oder neu laden (<c>POST /api/v1/profiles/{id}/page/history</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageHistoryAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/history", null, body, cancellationToken);

    /// <summary>Maus über ein Element bewegen (<c>POST /api/v1/profiles/{id}/page/hover</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageHoverAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/hover", null, body, cancellationToken);

    /// <summary>HTML des Tabs oder eines Elements lesen (<c>POST /api/v1/profiles/{id}/page/html</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageHtmlAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/html", null, body, cancellationToken);

    /// <summary>Element in einem Frame anklicken (<c>POST /api/v1/profiles/{id}/page/iframe-click</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageIframeClickAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/iframe-click", null, body, cancellationToken);

    /// <summary>Offene Tabs auflisten (<c>POST /api/v1/profiles/{id}/page/list</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageListAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/list", null, body, cancellationToken);

    /// <summary>Gespeicherten Login im Tab ausfüllen und absenden (<c>POST /api/v1/profiles/{id}/page/login</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageLoginAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/login", null, body, cancellationToken);

    /// <summary>Passende gespeicherte Logins für den Tab auflisten (<c>POST /api/v1/profiles/{id}/page/login-accounts</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageLoginAccountsAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/login-accounts", null, body, cancellationToken);

    /// <summary>Profil sichtbar zur manuellen Prüfung öffnen (<c>POST /api/v1/profiles/{id}/page/manual-review</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageManualReviewAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/manual-review", null, body, cancellationToken);

    /// <summary>Tab-Inhalt als Markdown lesen (<c>POST /api/v1/profiles/{id}/page/markdown</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageMarkdownAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/markdown", null, body, cancellationToken);

    /// <summary>Tab zu einer Adresse navigieren und auf das Laden warten (<c>POST /api/v1/profiles/{id}/page/navigate</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageNavigateAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/navigate", null, body, cancellationToken);

    /// <summary>Netzwerkverkehr des Tabs als HAR-Datei aufzeichnen (<c>POST /api/v1/profiles/{id}/page/network-record</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageNetworkRecordAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/network-record", null, body, cancellationToken);

    /// <summary>Netzwerkanfragen des Tabs auflisten (<c>POST /api/v1/profiles/{id}/page/network-requests</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageNetworkRequestsAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/network-requests", null, body, cancellationToken);

    /// <summary>Neuen Tab mit einer Adresse öffnen (<c>POST /api/v1/profiles/{id}/page/open</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageOpenAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/open", null, body, cancellationToken);

    /// <summary>Tab als PDF ausgeben (<c>POST /api/v1/profiles/{id}/page/pdf</c>)</summary>
    public Task<JsonElement> PostProfilesIdPagePdfAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/pdf", null, body, cancellationToken);

    /// <summary>Element im sichtbaren Browser vom Nutzer anklicken lassen (<c>POST /api/v1/profiles/{id}/page/pick-element</c>)</summary>
    public Task<JsonElement> PostProfilesIdPagePickElementAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/pick-element", null, body, cancellationToken);

    /// <summary>Taste oder Tastenkombination drücken (<c>POST /api/v1/profiles/{id}/page/press-key</c>)</summary>
    public Task<JsonElement> PostProfilesIdPagePressKeyAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/press-key", null, body, cancellationToken);

    /// <summary>Fenstergröße des Tabs ändern (<c>POST /api/v1/profiles/{id}/page/resize</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageResizeAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/resize", null, body, cancellationToken);

    /// <summary>Seitenaktionen nach der manuellen Prüfung fortsetzen (<c>POST /api/v1/profiles/{id}/page/resume</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageResumeAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/resume", null, body, cancellationToken);

    /// <summary>Status der manuellen Prüfung abfragen (<c>POST /api/v1/profiles/{id}/page/review-status</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageReviewStatusAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/review-status", null, body, cancellationToken);

    /// <summary>Bildschirmfoto von Tab, ganzer Seite oder Element aufnehmen (<c>POST /api/v1/profiles/{id}/page/screenshot</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageScreenshotAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/screenshot", null, body, cancellationToken);

    /// <summary>Tab oder Element scrollen (<c>POST /api/v1/profiles/{id}/page/scroll</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageScrollAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/scroll", null, body, cancellationToken);

    /// <summary>Wert in einer Auswahlliste setzen (<c>POST /api/v1/profiles/{id}/page/select</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageSelectAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/select", null, body, cancellationToken);

    /// <summary>Kompakten Seitenaufbau mit Elementkennungen lesen (<c>POST /api/v1/profiles/{id}/page/snapshot</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageSnapshotAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/snapshot", null, body, cancellationToken);

    /// <summary>Sichtbaren Text eines Tabs lesen (<c>POST /api/v1/profiles/{id}/page/text</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageTextAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/text", null, body, cancellationToken);

    /// <summary>Text in ein Feld tippen (<c>POST /api/v1/profiles/{id}/page/type</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageTypeAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/type", null, body, cancellationToken);

    /// <summary>Hinterlegte Dateien in ein Dateifeld einsetzen (<c>POST /api/v1/profiles/{id}/page/upload</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageUploadAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/upload", null, body, cancellationToken);

    /// <summary>Auf Element oder Text warten (<c>POST /api/v1/profiles/{id}/page/wait-for</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageWaitForAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/wait-for", null, body, cancellationToken);

    /// <summary>Auf das Ende eines Downloads warten (<c>POST /api/v1/profiles/{id}/page/wait-for-download</c>)</summary>
    public Task<JsonElement> PostProfilesIdPageWaitForDownloadAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/page/wait-for-download", null, body, cancellationToken);

    /// <summary>Offene Tabs (target_id, type, title, url) eines laufenden Profils abrufen (<c>GET /api/v1/profiles/{id}/pages</c>)</summary>
    public Task<JsonElement> GetProfilesIdPagesAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/pages", null, null, cancellationToken);

    /// <summary>Im Profil gespeicherte Passkeys ohne privaten Schlüssel (<c>GET /api/v1/profiles/{id}/passkeys</c>)</summary>
    public Task<JsonElement> GetProfilesIdPasskeysAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/passkeys", null, null, cancellationToken);

    /// <summary>Gespeicherten Passkey aus dem Profil löschen (<c>DELETE /api/v1/profiles/{id}/passkeys/{passkeyId}</c>)</summary>
    public Task<JsonElement> DeleteProfilesIdPasskeysPasskeyidAsync(string id, string passkeyId, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/passkeys/{Uri.EscapeDataString(passkeyId.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Gespeicherte Profilverbindung ohne Browserstart prüfen; Ausgangs-IP und Land bei unveränderter Konfiguration speichern (<c>POST /api/v1/profiles/{id}/proxy/test</c>)</summary>
    public Task<JsonElement> PostProfilesIdProxyTestAsync(string id, object body, string? ipChecker = null, bool? detectProtocol = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/proxy/test", Query(("ip_checker", ipChecker), ("detect_protocol", detectProtocol)), body, cancellationToken);

    /// <summary>Profil neu starten (laufende Sitzung beenden und anschließend neu öffnen) (<c>POST /api/v1/profiles/{id}/restart</c>)</summary>
    public Task<JsonElement> PostProfilesIdRestartAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/restart", null, body, cancellationToken);

    /// <summary>Laufzeitstatus eines Profils (<c>GET /api/v1/profiles/{id}/runtime</c>)</summary>
    public Task<JsonElement> GetProfilesIdRuntimeAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/runtime", null, null, cancellationToken);

    /// <summary>Upstream-Proxy eines laufenden Profils ohne Browser-Neustart im RAM umschalten (<c>POST /api/v1/profiles/{id}/runtime/proxy</c>)</summary>
    public Task<JsonElement> PostProfilesIdRuntimeProxyAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/runtime/proxy", null, body, cancellationToken);

    /// <summary>Gespeicherten Proxy des Profils prüfen und ohne Browser-Neustart in der laufenden Sitzung übernehmen; bei Proxygruppen einen anderen Proxy der Gruppe (<c>POST /api/v1/profiles/{id}/runtime/proxy/apply</c>)</summary>
    public Task<JsonElement> PostProfilesIdRuntimeProxyApplyAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/runtime/proxy/apply", null, body, cancellationToken);

    /// <summary>Text mit einzelnen Tastendrücken in das aktive Feld des geöffneten Profils eintippen (<c>POST /api/v1/profiles/{id}/runtime/type</c>)</summary>
    public Task<JsonElement> PostProfilesIdRuntimeTypeAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/runtime/type", null, body, cancellationToken);

    /// <summary>Laufendes Eintippen im geöffneten Profil abbrechen (<c>DELETE /api/v1/profiles/{id}/runtime/type</c>)</summary>
    public Task<JsonElement> DeleteProfilesIdRuntimeTypeAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/runtime/type", null, null, cancellationToken);

    /// <summary>Aktuellen 2FA-Code des zur Seite passenden Kontos in das Codefeld des geöffneten Profils eintippen (<c>POST /api/v1/profiles/{id}/runtime/type-code</c>)</summary>
    public Task<JsonElement> PostProfilesIdRuntimeTypeCodeAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/runtime/type-code", null, body, cancellationToken);

    /// <summary>Session Storage geöffneter Tabs für explizite Origins exportieren (<c>POST /api/v1/profiles/{id}/session-storage/export</c>)</summary>
    public Task<JsonElement> PostProfilesIdSessionStorageExportAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/session-storage/export", null, body, cancellationToken);

    /// <summary>Lokale Snapshots eines Profils (gerätegebunden, ohne Cache) (<c>GET /api/v1/profiles/{id}/snapshots</c>)</summary>
    public Task<JsonElement> GetProfilesIdSnapshotsAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/snapshots", null, null, cancellationToken);

    /// <summary>Snapshot jetzt anlegen (Profil muss geschlossen sein) (<c>POST /api/v1/profiles/{id}/snapshots</c>)</summary>
    public Task<JsonElement> PostProfilesIdSnapshotsAsync(string id, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/snapshots", Query(("operation_id", operationId)), null, cancellationToken);

    /// <summary>Snapshot löschen (<c>DELETE /api/v1/profiles/{id}/snapshots/{snapshotId}</c>)</summary>
    public Task<JsonElement> DeleteProfilesIdSnapshotsSnapshotidAsync(string id, string snapshotId, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/snapshots/{Uri.EscapeDataString(snapshotId.ToString(CultureInfo.InvariantCulture))}", Query(("operation_id", operationId)), null, cancellationToken);

    /// <summary>Snapshot wiederherstellen; vorher wird der aktuelle Stand gesichert, engine_build_last_used wird auf den Build des Snapshots gesetzt (<c>POST /api/v1/profiles/{id}/snapshots/{snapshotId}/restore</c>)</summary>
    public Task<JsonElement> PostProfilesIdSnapshotsSnapshotidRestoreAsync(string id, string snapshotId, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/snapshots/{Uri.EscapeDataString(snapshotId.ToString(CultureInfo.InvariantCulture))}/restore", Query(("operation_id", operationId)), null, cancellationToken);

    /// <summary>Profil starten: Relay, Proxy-Prüfung, Kern-Start; optional ohne API-Steuerung (<c>POST /api/v1/profiles/{id}/start</c>)</summary>
    public Task<JsonElement> PostProfilesIdStartAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/start", null, body, cancellationToken);

    /// <summary>Profil regulär beenden (API oder Fensterverwaltung, nach Zeitlimit hart) (<c>POST /api/v1/profiles/{id}/stop</c>)</summary>
    public Task<JsonElement> PostProfilesIdStopAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/stop", null, body, cancellationToken);

    /// <summary>Playwright-kompatibles storageState (Cookies und optional Local Storage) exportieren (<c>GET /api/v1/profiles/{id}/storage-state</c>)</summary>
    public Task<JsonElement> GetProfilesIdStorageStateAsync(string id, string? origins = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/storage-state", Query(("origins", origins)), null, cancellationToken);

    /// <summary>Playwright-kompatibles storageState (Cookies und Local Storage) importieren (<c>PUT /api/v1/profiles/{id}/storage-state</c>)</summary>
    public Task<JsonElement> PutProfilesIdStorageStateAsync(string id, object body, string? mode = null, bool? skipExpired = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/storage-state", Query(("mode", mode), ("skip_expired", skipExpired)), body, cancellationToken);

    /// <summary>Webadresse mit Browser, Proxy und Cookies des Profils abrufen, ohne sichtbaren Tab (<c>POST /api/v1/profiles/{id}/web-request</c>)</summary>
    public Task<JsonElement> PostProfilesIdWebRequestAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/web-request", null, body, cancellationToken);

    /// <summary>Website-Speicher geöffneter Tabs und Frames mit Partitionenzuordnung exportieren (<c>POST /api/v1/profiles/{id}/website-storage/export</c>)</summary>
    public Task<JsonElement> PostProfilesIdWebsiteStorageExportAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/website-storage/export", null, body, cancellationToken);

    /// <summary>Eine neue IndexedDB-Datenbank aus einem Website-Speicherexport in ein geöffnetes Dokument importieren (<c>POST /api/v1/profiles/{id}/website-storage/indexeddb/import</c>)</summary>
    public Task<JsonElement> PostProfilesIdWebsiteStorageIndexeddbImportAsync(string id, object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/website-storage/indexeddb/import", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>Proxys auflisten (Passwörter maskiert) (<c>GET /api/v1/proxies</c>)</summary>
    public Task<JsonElement> GetProxiesAsync(string? groupId = null, string? checkStatus = null, string? sort = null, string? order = null, string? search = null, string? protocol = null, string? tag = null, bool? unused = null, bool? trash = null, long? page = null, long? limit = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/proxies", Query(("group_id", groupId), ("check_status", checkStatus), ("sort", sort), ("order", order), ("search", search), ("protocol", protocol), ("tag", tag), ("unused", unused), ("trash", trash), ("page", page), ("limit", limit)), null, cancellationToken);

    /// <summary>Proxy anlegen (<c>POST /api/v1/proxies</c>)</summary>
    public Task<JsonElement> PostProxiesAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/proxies", null, body, cancellationToken);

    /// <summary>Proxys in den Papierkorb legen; zugeordnete Profile behalten die Zuordnung oder erhalten einen Ersatz (<c>POST /api/v1/proxies/batch/delete</c>)</summary>
    public Task<JsonElement> PostProxiesBatchDeleteAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/proxies/batch/delete", null, body, cancellationToken);

    /// <summary>Ausgewählte Proxys einer Gruppe zuordnen (<c>POST /api/v1/proxies/batch/group</c>)</summary>
    public Task<JsonElement> PostProxiesBatchGroupAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/proxies/batch/group", null, body, cancellationToken);

    /// <summary>Mehrere Proxys prüfen (höchstens 16 gleichzeitig) (<c>POST /api/v1/proxies/batch/test</c>)</summary>
    public Task<JsonElement> PostProxiesBatchTestAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/proxies/batch/test", null, body, cancellationToken);

    /// <summary>Verfügbare IP-Prüfdienste (<c>GET /api/v1/proxies/checkers</c>)</summary>
    public Task<JsonElement> GetProxiesCheckersAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/proxies/checkers", null, null, cancellationToken);

    /// <summary>Proxy-Zeilen importieren; Ergebnis je Zeile, nichts wird still verworfen (<c>POST /api/v1/proxies/import</c>)</summary>
    public Task<JsonElement> PostProxiesImportAsync(object body, string? operationId = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/proxies/import", Query(("operation_id", operationId)), body, cancellationToken);

    /// <summary>Proxy-Zeilen erkennen und als Vorschau zurückgeben (ohne Speichern, ohne Passwörter) (<c>POST /api/v1/proxies/parse</c>)</summary>
    public Task<JsonElement> PostProxiesParseAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/proxies/parse", null, body, cancellationToken);

    /// <summary>Proxys aus dem Papierkorb sofort endgültig löschen (nur ohne zugeordnete Profile, auch keine im Papierkorb) (<c>POST /api/v1/proxies/purge</c>)</summary>
    public Task<JsonElement> PostProxiesPurgeAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/proxies/purge", null, body, cancellationToken);

    /// <summary>Proxys aus dem Papierkorb wiederherstellen (<c>POST /api/v1/proxies/restore</c>)</summary>
    public Task<JsonElement> PostProxiesRestoreAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/proxies/restore", null, body, cancellationToken);

    /// <summary>Proxys aus einer Benutzervorlage mit je einer eigenen dauerhaft gespeicherten Session erstellen; Platzhalter {session}, {country}, {index} (<c>POST /api/v1/proxies/sticky</c>)</summary>
    public Task<JsonElement> PostProxiesStickyAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/proxies/sticky", null, body, cancellationToken);

    /// <summary>Proxy-Angaben oder direkte Verbindung (mode=none) prüfen, ohne zu speichern; Protokoll optional automatisch erkennen (<c>POST /api/v1/proxies/test</c>)</summary>
    public Task<JsonElement> PostProxiesTestAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/proxies/test", null, body, cancellationToken);

    /// <summary>Datenverbrauch je gespeichertem Proxy: heute, 7 Tage, 30 Tage (<c>GET /api/v1/proxies/traffic</c>)</summary>
    public Task<JsonElement> GetProxiesTrafficAsync(string? id = null, long? days = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/proxies/traffic", Query(("id", id), ("days", days)), null, cancellationToken);

    /// <summary>Proxy abrufen (<c>GET /api/v1/proxies/{id}</c>)</summary>
    public Task<JsonElement> GetProxiesIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/proxies/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Proxy ändern; password null entfernt das Passwort (<c>PATCH /api/v1/proxies/{id}</c>)</summary>
    public Task<JsonElement> PatchProxiesIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/proxies/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Proxy in den Papierkorb legen (<c>DELETE /api/v1/proxies/{id}</c>)</summary>
    public Task<JsonElement> DeleteProxiesIdAsync(string id, string? reassignTo = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/proxies/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", Query(("reassign_to", reassignTo)), null, cancellationToken);

    /// <summary>Change-IP-URL aufrufen; verify=true misst die Ausgangs-IP davor und danach. changed bestätigt den URL-Aufruf, ip_changed den gemessenen Wechsel (null: nicht bestätigt) (<c>POST /api/v1/proxies/{id}/change-ip</c>)</summary>
    public Task<JsonElement> PostProxiesIdChangeIpAsync(string id, bool? verify = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/proxies/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/change-ip", Query(("verify", verify)), null, cancellationToken);

    /// <summary>Proxy-Passwort im Klartext abrufen (wird protokolliert) (<c>GET /api/v1/proxies/{id}/password</c>)</summary>
    public Task<JsonElement> GetProxiesIdPasswordAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/proxies/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/password", null, null, cancellationToken);

    /// <summary>Proxy prüfen: Erreichbarkeit, Exit-IP v4/v6, Standort, Zeitzone, ASN, Latenz; Ergebnis wird gespeichert (<c>POST /api/v1/proxies/{id}/test</c>)</summary>
    public Task<JsonElement> PostProxiesIdTestAsync(string id, object body, string? ipChecker = null, bool? applyProtocol = null, bool? detectProtocol = null, bool? persist = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/proxies/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/test", Query(("ip_checker", ipChecker), ("apply_protocol", applyProtocol), ("detect_protocol", detectProtocol), ("persist", persist)), body, cancellationToken);

    /// <summary>Proxygruppen einschließlich Default auflisten (<c>GET /api/v1/proxy-groups</c>)</summary>
    public Task<JsonElement> GetProxyGroupsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/proxy-groups", null, null, cancellationToken);

    /// <summary>Proxygruppe anlegen (<c>POST /api/v1/proxy-groups</c>)</summary>
    public Task<JsonElement> PostProxyGroupsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/proxy-groups", null, body, cancellationToken);

    /// <summary>Reihenfolge aller Proxygruppen speichern (<c>PUT /api/v1/proxy-groups/order</c>)</summary>
    public Task<JsonElement> PutProxyGroupsOrderAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/proxy-groups/order", null, body, cancellationToken);

    /// <summary>Proxygruppe umbenennen (<c>PATCH /api/v1/proxy-groups/{id}</c>)</summary>
    public Task<JsonElement> PatchProxyGroupsIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/proxy-groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Proxygruppe löschen und enthaltene Proxys nach Default verschieben (<c>DELETE /api/v1/proxy-groups/{id}</c>)</summary>
    public Task<JsonElement> DeleteProxyGroupsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/proxy-groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Alle laufenden Profile (<c>GET /api/v1/runtime</c>)</summary>
    public Task<JsonElement> GetRuntimeAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/runtime", null, null, cancellationToken);

    /// <summary>Browserdaten mehrerer gestoppter Profile löschen (<c>POST /api/v1/runtime/batch/cache/clear</c>)</summary>
    public Task<JsonElement> PostRuntimeBatchCacheClearAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/runtime/batch/cache/clear", null, body, cancellationToken);

    /// <summary>Mehrere Profile neu starten (<c>POST /api/v1/runtime/batch/restart</c>)</summary>
    public Task<JsonElement> PostRuntimeBatchRestartAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/runtime/batch/restart", null, body, cancellationToken);

    /// <summary>Mehrere Profile starten (Warteschlange, Parallelität laut Einstellung) (<c>POST /api/v1/runtime/batch/start</c>)</summary>
    public Task<JsonElement> PostRuntimeBatchStartAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/runtime/batch/start", null, body, cancellationToken);

    /// <summary>Mehrere Profile beenden (<c>POST /api/v1/runtime/batch/stop</c>)</summary>
    public Task<JsonElement> PostRuntimeBatchStopAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/runtime/batch/stop", null, body, cancellationToken);

    /// <summary>Aktive temporäre Browser-Sitzungen des aktuellen Tokens auflisten (<c>GET /api/v1/runtime/once</c>)</summary>
    public Task<JsonElement> GetRuntimeOnceAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/runtime/once", null, null, cancellationToken);

    /// <summary>Temporären Browser starten; Daten nach Ablauf oder Schließen entfernen (<c>POST /api/v1/runtime/once</c>)</summary>
    public Task<JsonElement> PostRuntimeOnceAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/runtime/once", null, body, cancellationToken);

    /// <summary>Temporäre Browser-Sitzung sofort beenden und Daten entfernen (<c>DELETE /api/v1/runtime/once/{id}</c>)</summary>
    public Task<JsonElement> DeleteRuntimeOnceIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/runtime/once/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Temporäre Browser-Sitzung atomar in ein reguläres persistentes Profil umwandeln (<c>POST /api/v1/runtime/once/{id}/promote</c>)</summary>
    public Task<JsonElement> PostRuntimeOnceIdPromoteAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/runtime/once/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/promote", null, body, cancellationToken);

    /// <summary>Alle laufenden Profile beenden (<c>POST /api/v1/runtime/stop-all</c>)</summary>
    public Task<JsonElement> PostRuntimeStopAllAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/runtime/stop-all", null, body, cancellationToken);

    /// <summary>Profile, Gruppen und Abläufe gemeinsam suchen (<c>GET /api/v1/search</c>)</summary>
    public Task<JsonElement> GetSearchAsync(string q, long? limit = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/search", Query(("q", q), ("limit", limit)), null, cancellationToken);

    /// <summary>Aufbewahrung des Audit-Logs (<c>GET /api/v1/settings/audit</c>)</summary>
    public Task<JsonElement> GetSettingsAuditAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/settings/audit", null, null, cancellationToken);

    /// <summary>Aufbewahrung des Audit-Logs ändern (30–1.095 Tage) (<c>PUT /api/v1/settings/audit</c>)</summary>
    public Task<JsonElement> PutSettingsAuditAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/settings/audit", null, body, cancellationToken);

    /// <summary>Automatisches Leeren des Caches von Profilen, die N Tage nicht geöffnet wurden (0 = aus) (<c>GET /api/v1/settings/cache</c>)</summary>
    public Task<JsonElement> GetSettingsCacheAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/settings/cache", null, null, cancellationToken);

    /// <summary>Automatisches Cache-Leeren einstellen (0 = aus, sonst 7–365 Tage ohne Öffnen) (<c>PUT /api/v1/settings/cache</c>)</summary>
    public Task<JsonElement> PutSettingsCacheAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/settings/cache", null, body, cancellationToken);

    /// <summary>Einstellungen der Kompatibilitäts-Schnittstellen (AdsPower, Dolphin Anty, GoLogin) (<c>GET /api/v1/settings/compat</c>)</summary>
    public Task<JsonElement> GetSettingsCompatAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/settings/compat", null, null, cancellationToken);

    /// <summary>Aufbewahrung der Protokolldateien von Programm und Browser-Kernen (<c>GET /api/v1/settings/logs</c>)</summary>
    public Task<JsonElement> GetSettingsLogsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/settings/logs", null, null, cancellationToken);

    /// <summary>Aufbewahrung der Protokolldateien ändern (1–365 Tage); ältere Dateien entfernt der tägliche Aufräumlauf (<c>PUT /api/v1/settings/logs</c>)</summary>
    public Task<JsonElement> PutSettingsLogsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/settings/logs", null, body, cancellationToken);

    /// <summary>Einstellungen für den Profilstart (<c>GET /api/v1/settings/runtime</c>)</summary>
    public Task<JsonElement> GetSettingsRuntimeAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/settings/runtime", null, null, cancellationToken);

    /// <summary>Einstellungen für den Profilstart ändern (<c>PUT /api/v1/settings/runtime</c>)</summary>
    public Task<JsonElement> PutSettingsRuntimeAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/settings/runtime", null, body, cancellationToken);

    /// <summary>Snapshot-Einstellungen (<c>GET /api/v1/settings/snapshots</c>)</summary>
    public Task<JsonElement> GetSettingsSnapshotsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/settings/snapshots", null, null, cancellationToken);

    /// <summary>Snapshot beim Schließen ein-/ausschalten und Anzahl je Profil (1–20) festlegen (<c>PUT /api/v1/settings/snapshots</c>)</summary>
    public Task<JsonElement> PutSettingsSnapshotsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/settings/snapshots", null, body, cancellationToken);

    /// <summary>Einstellungen des Papierkorbs (<c>GET /api/v1/settings/trash</c>)</summary>
    public Task<JsonElement> GetSettingsTrashAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/settings/trash", null, null, cancellationToken);

    /// <summary>Aufbewahrungsfrist ändern (0–365 Tage); wirkt rückwirkend auf alle Einträge (<c>PUT /api/v1/settings/trash</c>)</summary>
    public Task<JsonElement> PutSettingsTrashAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/settings/trash", null, body, cancellationToken);

    /// <summary>Frei definierbare Status (<c>GET /api/v1/statuses</c>)</summary>
    public Task<JsonElement> GetStatusesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/statuses", null, null, cancellationToken);

    /// <summary>Status anlegen (<c>POST /api/v1/statuses</c>)</summary>
    public Task<JsonElement> PostStatusesAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/statuses", null, body, cancellationToken);

    /// <summary>Status ändern (<c>PATCH /api/v1/statuses/{id}</c>)</summary>
    public Task<JsonElement> PatchStatusesIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/statuses/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Status löschen (<c>DELETE /api/v1/statuses/{id}</c>)</summary>
    public Task<JsonElement> DeleteStatusesIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/statuses/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Zielordner für das Verschieben der Datenwurzel prüfen (lokal, leer, beschreibbar, genug Platz); das Verschieben selbst startet die Manager-App bei beendetem Core (<c>POST /api/v1/storage/move/check</c>)</summary>
    public Task<JsonElement> PostStorageMoveCheckAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/storage/move/check", null, body, cancellationToken);

    /// <summary>Alte Datenwurzel nach dem Verschieben (bleibt bis zur Bestätigung erhalten) (<c>GET /api/v1/storage/previous-root</c>)</summary>
    public Task<JsonElement> GetStoragePreviousRootAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/storage/previous-root", null, null, cancellationToken);

    /// <summary>Alte Datenwurzel löschen (path muss der gemeldeten alten Datenwurzel entsprechen) (<c>POST /api/v1/storage/previous-root/delete</c>)</summary>
    public Task<JsonElement> PostStoragePreviousRootDeleteAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/storage/previous-root/delete", null, body, cancellationToken);

    /// <summary>Redigierten Diagnoseexport ohne Geheimnisse oder lokale Pfade abrufen (<c>GET /api/v1/system/diagnostics</c>)</summary>
    public Task<JsonElement> GetSystemDiagnosticsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/system/diagnostics", null, null, cancellationToken);

    /// <summary>Speicherverbrauch nach Bereichen (Profile, Kerne, Snapshots, Papierkorb, Protokolle, Datenbank) abrufen (<c>GET /api/v1/system/disk</c>)</summary>
    public Task<JsonElement> GetSystemDiskAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/system/disk", null, null, cancellationToken);

    /// <summary>Auslastung von Rechner, Core und laufenden Profilen der letzten zehn Minuten abrufen (<c>GET /api/v1/system/load</c>)</summary>
    public Task<JsonElement> GetSystemLoadAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/system/load", null, null, cancellationToken);

    /// <summary>Vorhandene technische Protokolldateien auflisten (<c>GET /api/v1/system/logs</c>)</summary>
    public Task<JsonElement> GetSystemLogsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/system/logs", null, null, cancellationToken);

    /// <summary>Bereinigten Auszug einer technischen Protokolldatei lesen (maximal 256 KiB und 1.000 Zeilen) (<c>GET /api/v1/system/logs/{stream}/{file}</c>)</summary>
    public Task<JsonElement> GetSystemLogsStreamFileAsync(string stream, string file, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/system/logs/{Uri.EscapeDataString(stream.ToString(CultureInfo.InvariantCulture))}/{Uri.EscapeDataString(file.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Zustand des Core (<c>GET /api/v1/system/status</c>)</summary>
    public Task<JsonElement> GetSystemStatusAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/system/status", null, null, cancellationToken);

    /// <summary>Tags mit Profilanzahl (<c>GET /api/v1/tags</c>)</summary>
    public Task<JsonElement> GetTagsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/tags", null, null, cancellationToken);

    /// <summary>Tag anlegen (<c>POST /api/v1/tags</c>)</summary>
    public Task<JsonElement> PostTagsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/tags", null, body, cancellationToken);

    /// <summary>Tag ändern (<c>PATCH /api/v1/tags/{id}</c>)</summary>
    public Task<JsonElement> PatchTagsIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/tags/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Tag löschen; Zuordnungen werden entfernt (<c>DELETE /api/v1/tags/{id}</c>)</summary>
    public Task<JsonElement> DeleteTagsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/tags/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Team- und Synchronisierungsstatus (<c>GET /api/v1/team</c>)</summary>
    public Task<JsonElement> GetTeamAsync(string? profileIds = null, string? compact = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team", Query(("profile_ids", profileIds), ("compact", compact)), null, cancellationToken);

    /// <summary>Automatischen vollständigen Profilabgleich für dieses Konto einstellen (<c>PUT /api/v1/team/automatic-profile-sync</c>)</summary>
    public Task<JsonElement> PutTeamAutomaticProfileSyncAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/team/automatic-profile-sync", null, body, cancellationToken);

    /// <summary>Cloud-Abgleich mit dem angemeldeten Kontoteam verbinden (<c>POST /api/v1/team/cloud/connect</c>)</summary>
    public Task<JsonElement> PostTeamCloudConnectAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/cloud/connect", null, null, cancellationToken);

    /// <summary>Aktuelle Synchronisierungskonflikte anzeigen (<c>GET /api/v1/team/conflicts</c>)</summary>
    public Task<JsonElement> GetTeamConflictsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/conflicts", null, null, cancellationToken);

    /// <summary>Angezeigten Synchronisierungskonflikt auflösen (<c>POST /api/v1/team/conflicts/resolve</c>)</summary>
    public Task<JsonElement> PostTeamConflictsResolveAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/conflicts/resolve", null, body, cancellationToken);

    /// <summary>Team-Zugang auf diesem Gerät trennen (<c>POST /api/v1/team/disconnect</c>)</summary>
    public Task<JsonElement> PostTeamDisconnectAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/disconnect", null, null, cancellationToken);

    /// <summary>Synchronisierte Team-Erweiterungsvorlagen abrufen (<c>GET /api/v1/team/extension-templates</c>)</summary>
    public Task<JsonElement> GetTeamExtensionTemplatesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/extension-templates", null, null, cancellationToken);

    /// <summary>Team-Erweiterungsvorlage erstellen und synchronisieren (<c>POST /api/v1/team/extension-templates</c>)</summary>
    public Task<JsonElement> PostTeamExtensionTemplatesAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/extension-templates", null, body, cancellationToken);

    /// <summary>Team-Erweiterungsvorlagen mit dem Server synchronisieren (<c>POST /api/v1/team/extension-templates/sync</c>)</summary>
    public Task<JsonElement> PostTeamExtensionTemplatesSyncAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/extension-templates/sync", null, body, cancellationToken);

    /// <summary>Team-Erweiterungsvorlage aktualisieren und synchronisieren (<c>PUT /api/v1/team/extension-templates/{id}</c>)</summary>
    public Task<JsonElement> PutTeamExtensionTemplatesIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/team/extension-templates/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Team-Erweiterungsvorlage entfernen und löschen synchronisieren (<c>DELETE /api/v1/team/extension-templates/{id}</c>)</summary>
    public Task<JsonElement> DeleteTeamExtensionTemplatesIdAsync(string id, bool? syncNow = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/team/extension-templates/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", Query(("sync_now", syncNow)), null, cancellationToken);

    /// <summary>Automatischen Cookie- oder Browserdatenabgleich einer lokalen Gruppe einstellen (<c>PUT /api/v1/team/group-sync/{id}</c>)</summary>
    public Task<JsonElement> PutTeamGroupSyncIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/team/group-sync/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Zugängliche verschlüsselte Team-Gruppentresore (<c>GET /api/v1/team/group-vaults</c>)</summary>
    public Task<JsonElement> GetTeamGroupVaultsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/group-vaults", null, null, cancellationToken);

    /// <summary>Synchronisierungsstatus verknüpfter Team-Gruppentresore abrufen (<c>GET /api/v1/team/group-vaults/sync</c>)</summary>
    public Task<JsonElement> GetTeamGroupVaultsSyncAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/group-vaults/sync", null, null, cancellationToken);

    /// <summary>Automatische Synchronisierung eines Team-Gruppentresors deaktivieren (<c>DELETE /api/v1/team/group-vaults/sync/{id}</c>)</summary>
    public Task<JsonElement> DeleteTeamGroupVaultsSyncIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/team/group-vaults/sync/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Team-Gruppentresor in eine lokale Gruppe importieren (<c>POST /api/v1/team/group-vaults/{id}/import</c>)</summary>
    public Task<JsonElement> PostTeamGroupVaultsIdImportAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/group-vaults/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/import", null, body, cancellationToken);

    /// <summary>Lokalen Gruppentresor ausdrücklich für die ausgewählten Teamempfänger verschlüsseln (<c>POST /api/v1/team/group-vaults/{id}/publish</c>)</summary>
    public Task<JsonElement> PostTeamGroupVaultsIdPublishAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/group-vaults/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/publish", null, body, cancellationToken);

    /// <summary>Aktuelle Version und Empfänger vor Veröffentlichung eines Gruppentresors (<c>GET /api/v1/team/group-vaults/{id}/recipients</c>)</summary>
    public Task<JsonElement> GetTeamGroupVaultsIdRecipientsAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/group-vaults/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/recipients", null, null, cancellationToken);

    /// <summary>Veröffentlichten Gruppentresor entfernen; lokale Kopien behalten (<c>POST /api/v1/team/group-vaults/{id}/remove</c>)</summary>
    public Task<JsonElement> PostTeamGroupVaultsIdRemoveAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/group-vaults/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/remove", null, body, cancellationToken);

    /// <summary>Fortschritt einer Geräteübergabe abrufen (<c>GET /api/v1/team/handovers/{id}</c>)</summary>
    public Task<JsonElement> GetTeamHandoversIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/handovers/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Angefragte Geräteübergabe genehmigen oder ablehnen (<c>POST /api/v1/team/handovers/{id}/approve</c>)</summary>
    public Task<JsonElement> PostTeamHandoversIdApproveAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/handovers/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/approve", null, body, cancellationToken);

    /// <summary>Geräteübergabe abbrechen (<c>POST /api/v1/team/handovers/{id}/cancel</c>)</summary>
    public Task<JsonElement> PostTeamHandoversIdCancelAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/handovers/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/cancel", null, null, cancellationToken);

    /// <summary>Fehlgeschlagene Zielübernahme mit derselben Reservierung erneut versuchen (<c>POST /api/v1/team/handovers/{id}/retry</c>)</summary>
    public Task<JsonElement> PostTeamHandoversIdRetryAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/handovers/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/retry", null, body, cancellationToken);

    /// <summary>Lokalen Teamdienst starten (<c>POST /api/v1/team/host</c>)</summary>
    public Task<JsonElement> PostTeamHostAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/host", null, body, cancellationToken);

    /// <summary>Lokalen Teamdienst stoppen (<c>POST /api/v1/team/host/stop</c>)</summary>
    public Task<JsonElement> PostTeamHostStopAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/host/stop", null, null, cancellationToken);

    /// <summary>Freigabe der lokalen Browserausführung anzeigen (<c>GET /api/v1/team/hosted/config</c>)</summary>
    public Task<JsonElement> GetTeamHostedConfigAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/hosted/config", null, null, cancellationToken);

    /// <summary>Lokale Profile zur Browserausführung auf dem Teamhost freigeben (<c>PUT /api/v1/team/hosted/config</c>)</summary>
    public Task<JsonElement> PutTeamHostedConfigAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/team/hosted/config", null, body, cancellationToken);

    /// <summary>Ausführbare Profile und Sitzungen auf dem Teamhost (<c>GET /api/v1/team/hosted/profiles</c>)</summary>
    public Task<JsonElement> GetTeamHostedProfilesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/hosted/profiles", null, null, cancellationToken);

    /// <summary>Freigegebenen Browser auf dem lokalen Teamhost starten (<c>POST /api/v1/team/hosted/profiles/{id}/start</c>)</summary>
    public Task<JsonElement> PostTeamHostedProfilesIdStartAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/hosted/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/start", null, null, cancellationToken);

    /// <summary>Eigene Host-Sitzung beenden (<c>POST /api/v1/team/hosted/profiles/{id}/stop</c>)</summary>
    public Task<JsonElement> PostTeamHostedProfilesIdStopAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/hosted/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/stop", null, null, cancellationToken);

    /// <summary>Team-Mitgliedschaft und Speicherlimit (<c>GET /api/v1/team/info</c>)</summary>
    public Task<JsonElement> GetTeamInfoAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/info", null, null, cancellationToken);

    /// <summary>Einmalige Team-Einladung erstellen (<c>POST /api/v1/team/invitations</c>)</summary>
    public Task<JsonElement> PostTeamInvitationsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/invitations", null, body, cancellationToken);

    /// <summary>Lokaler Team-Einladung beitreten (<c>POST /api/v1/team/join</c>)</summary>
    public Task<JsonElement> PostTeamJoinAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/join", null, body, cancellationToken);

    /// <summary>Team-Mitglieder (<c>GET /api/v1/team/members</c>)</summary>
    public Task<JsonElement> GetTeamMembersAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/members", null, null, cancellationToken);

    /// <summary>Team-Zugang widerrufen (<c>DELETE /api/v1/team/members/{id}</c>)</summary>
    public Task<JsonElement> DeleteTeamMembersIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/team/members/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Berechtigungsgruppe einem Teammitglied zuweisen (<c>PUT /api/v1/team/members/{id}/permission-group</c>)</summary>
    public Task<JsonElement> PutTeamMembersIdPermissionGroupAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/team/members/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/permission-group", null, body, cancellationToken);

    /// <summary>Team-Rolle ändern (<c>PUT /api/v1/team/members/{id}/role</c>)</summary>
    public Task<JsonElement> PutTeamMembersIdRoleAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/team/members/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/role", null, body, cancellationToken);

    /// <summary>Vorgemerkte Freigaben und Empfängeränderungen (<c>GET /api/v1/team/pending-shares</c>)</summary>
    public Task<JsonElement> GetTeamPendingSharesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/pending-shares", null, null, cancellationToken);

    /// <summary>Vorgemerkte Freigabe abbrechen (<c>DELETE /api/v1/team/pending-shares/{id}</c>)</summary>
    public Task<JsonElement> DeleteTeamPendingSharesIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/team/pending-shares/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Team-Berechtigungsgruppen auflisten (<c>GET /api/v1/team/permission-groups</c>)</summary>
    public Task<JsonElement> GetTeamPermissionGroupsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/permission-groups", null, null, cancellationToken);

    /// <summary>Team-Berechtigungsgruppe erstellen (<c>POST /api/v1/team/permission-groups</c>)</summary>
    public Task<JsonElement> PostTeamPermissionGroupsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/permission-groups", null, body, cancellationToken);

    /// <summary>Team-Berechtigungsgruppe ändern (<c>PUT /api/v1/team/permission-groups/{id}</c>)</summary>
    public Task<JsonElement> PutTeamPermissionGroupsIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/team/permission-groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Nicht zugewiesene Team-Berechtigungsgruppe löschen (<c>DELETE /api/v1/team/permission-groups/{id}</c>)</summary>
    public Task<JsonElement> DeleteTeamPermissionGroupsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/team/permission-groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Zugängliche Team-Profilgruppen auflisten (<c>GET /api/v1/team/profile-groups</c>)</summary>
    public Task<JsonElement> GetTeamProfileGroupsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/profile-groups", null, null, cancellationToken);

    /// <summary>Team-Profilgruppe erstellen (<c>POST /api/v1/team/profile-groups</c>)</summary>
    public Task<JsonElement> PostTeamProfileGroupsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/profile-groups", null, body, cancellationToken);

    /// <summary>Team-Profilgruppe ändern (<c>PUT /api/v1/team/profile-groups/{id}</c>)</summary>
    public Task<JsonElement> PutTeamProfileGroupsIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/team/profile-groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Nicht verwendete Team-Profilgruppe löschen (<c>DELETE /api/v1/team/profile-groups/{id}</c>)</summary>
    public Task<JsonElement> DeleteTeamProfileGroupsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/team/profile-groups/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Für dieses Mitglied verschlüsselte Profile (<c>GET /api/v1/team/profiles</c>)</summary>
    public Task<JsonElement> GetTeamProfilesAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/profiles", null, null, cancellationToken);

    /// <summary>Team-Freigabe einschließlich aller Serverversionen löschen (<c>DELETE /api/v1/team/profiles/{id}</c>)</summary>
    public Task<JsonElement> DeleteTeamProfilesIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Empfängerauswahl einer Team-Freigabe (<c>GET /api/v1/team/profiles/{id}/access</c>)</summary>
    public Task<JsonElement> GetTeamProfilesIdAccessAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/access", null, null, cancellationToken);

    /// <summary>Zugriff auf eine Team-Freigabe beschränken (<c>PUT /api/v1/team/profiles/{id}/access</c>)</summary>
    public Task<JsonElement> PutTeamProfilesIdAccessAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/access", null, body, cancellationToken);

    /// <summary>Ausgewählte Cloud-Daten in das verknüpfte lokale Profil übernehmen (<c>POST /api/v1/team/profiles/{id}/apply</c>)</summary>
    public Task<JsonElement> PostTeamProfilesIdApplyAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/apply", null, body, cancellationToken);

    /// <summary>Ungeklärte Sitzung ausdrücklich verwerfen (<c>POST /api/v1/team/profiles/{id}/discard</c>)</summary>
    public Task<JsonElement> PostTeamProfilesIdDiscardAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/discard", null, body, cancellationToken);

    /// <summary>Freigabe als neues lokales Profil laden (<c>POST /api/v1/team/profiles/{id}/download</c>)</summary>
    public Task<JsonElement> PostTeamProfilesIdDownloadAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/download", null, body, cancellationToken);

    /// <summary>Gemeinsames Profil auf anderem Gerät schließen oder hier übernehmen (<c>POST /api/v1/team/profiles/{id}/handover</c>)</summary>
    public Task<JsonElement> PostTeamProfilesIdHandoverAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/handover", null, body, cancellationToken);

    /// <summary>Aktuelle Nutzung einer Team-Freigabe auf anderen Geräten (<c>GET /api/v1/team/profiles/{id}/lease</c>)</summary>
    public Task<JsonElement> GetTeamProfilesIdLeaseAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/lease", null, null, cancellationToken);

    /// <summary>Geschlossenes Profil verschlüsselt im Team veröffentlichen (<c>POST /api/v1/team/profiles/{id}/publish</c>)</summary>
    public Task<JsonElement> PostTeamProfilesIdPublishAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/publish", null, body, cancellationToken);

    /// <summary>Profil in ein anderes Kontoteam übertragen oder teilen (<c>POST /api/v1/team/profiles/{id}/transfer</c>)</summary>
    public Task<JsonElement> PostTeamProfilesIdTransferAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/transfer", null, body, cancellationToken);

    /// <summary>Cookies, Dateien und Einstellungen vor der Übertragung vergleichen (<c>GET /api/v1/team/profiles/{id}/transfer-comparison</c>)</summary>
    public Task<JsonElement> GetTeamProfilesIdTransferComparisonAsync(string id, string direction, string? scope = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/transfer-comparison", Query(("direction", direction), ("scope", scope)), null, cancellationToken);

    /// <summary>Datenumfang und Versionen vor einer Profilübertragung prüfen (<c>GET /api/v1/team/profiles/{id}/transfer-preview</c>)</summary>
    public Task<JsonElement> GetTeamProfilesIdTransferPreviewAsync(string id, string direction, string? scope = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/transfer-preview", Query(("direction", direction), ("scope", scope)), null, cancellationToken);

    /// <summary>Noch nicht übernommene Teamübertragung abbrechen (<c>POST /api/v1/team/profiles/{id}/transfer/cancel</c>)</summary>
    public Task<JsonElement> PostTeamProfilesIdTransferCancelAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/transfer/cancel", null, null, cancellationToken);

    /// <summary>Bestätigte Teamübertragung abschließen und lokale Kopie behalten (<c>POST /api/v1/team/profiles/{id}/transfer/keep-local</c>)</summary>
    public Task<JsonElement> PostTeamProfilesIdTransferKeepLocalAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/transfer/keep-local", null, null, cancellationToken);

    /// <summary>Lokales Profil von der Team-Freigabe lösen (<c>POST /api/v1/team/profiles/{id}/unlink</c>)</summary>
    public Task<JsonElement> PostTeamProfilesIdUnlinkAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/unlink", null, null, cancellationToken);

    /// <summary>Zugängliche Versionen einer Team-Freigabe (<c>GET /api/v1/team/profiles/{id}/versions</c>)</summary>
    public Task<JsonElement> GetTeamProfilesIdVersionsAsync(string id, long? before = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/versions", Query(("before", before)), null, cancellationToken);

    /// <summary>Frühere Cloud-Versionen löschen und aktuellen Stand behalten (<c>DELETE /api/v1/team/profiles/{id}/versions</c>)</summary>
    public Task<JsonElement> DeleteTeamProfilesIdVersionsAsync(string id, long baseVersion, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/versions", Query(("base_version", baseVersion)), null, cancellationToken);

    /// <summary>Alte Serverversion einer Team-Freigabe löschen (<c>DELETE /api/v1/team/profiles/{id}/versions/{version}</c>)</summary>
    public Task<JsonElement> DeleteTeamProfilesIdVersionsVersionAsync(string id, long version, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/versions/{Uri.EscapeDataString(version.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Frühere Team-Version als unabhängige lokale Kopie laden (<c>POST /api/v1/team/profiles/{id}/versions/{version}/download</c>)</summary>
    public Task<JsonElement> PostTeamProfilesIdVersionsVersionDownloadAsync(string id, long version, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/versions/{Uri.EscapeDataString(version.ToString(CultureInfo.InvariantCulture))}/download", null, null, cancellationToken);

    /// <summary>Frühere Cloud-Version im bestehenden Profil wiederherstellen (<c>POST /api/v1/team/profiles/{id}/versions/{version}/restore</c>)</summary>
    public Task<JsonElement> PostTeamProfilesIdVersionsVersionRestoreAsync(string id, long version, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/profiles/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/versions/{Uri.EscapeDataString(version.ToString(CultureInfo.InvariantCulture))}/restore", null, body, cancellationToken);

    /// <summary>Synchronisierte Team-Proxy-Pools und Status abrufen (<c>GET /api/v1/team/proxy-pools</c>)</summary>
    public Task<JsonElement> GetTeamProxyPoolsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/proxy-pools", null, null, cancellationToken);

    /// <summary>Team-Proxy-Pools mit dem Server synchronisieren (<c>POST /api/v1/team/proxy-pools/sync</c>)</summary>
    public Task<JsonElement> PostTeamProxyPoolsSyncAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/proxy-pools/sync", null, body, cancellationToken);

    /// <summary>Status des geräteübergreifenden Sitzungsprotokolls (<c>GET /api/v1/team/session-protocol</c>)</summary>
    public Task<JsonElement> GetTeamSessionProtocolAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/session-protocol", null, null, cancellationToken);

    /// <summary>Strikte Sitzungsverwaltung für das Team aktivieren (<c>PUT /api/v1/team/session-protocol</c>)</summary>
    public Task<JsonElement> PutTeamSessionProtocolAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/team/session-protocol", null, body, cancellationToken);

    /// <summary>Starts nach Wiederherstellung einer Teamdatenbank sperren (<c>POST /api/v1/team/session-restore-barrier</c>)</summary>
    public Task<JsonElement> PostTeamSessionRestoreBarrierAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/session-restore-barrier", null, body, cancellationToken);

    /// <summary>Geräteübergreifende Profilbelegung gebündelt abrufen (<c>GET /api/v1/team/sessions</c>)</summary>
    public Task<JsonElement> GetTeamSessionsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/sessions", null, null, cancellationToken);

    /// <summary>Geteilte Profilkennungen (<c>GET /api/v1/team/sharing</c>)</summary>
    public Task<JsonElement> GetTeamSharingAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/sharing", null, null, cancellationToken);

    /// <summary>Profilauswahl eines Mitglieds einschränken (<c>PUT /api/v1/team/sharing</c>)</summary>
    public Task<JsonElement> PutTeamSharingAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/team/sharing", null, body, cancellationToken);

    /// <summary>Profilauswahl eines Teams (<c>GET /api/v1/team/sharing/{kind}/{id}</c>)</summary>
    public Task<JsonElement> GetTeamSharingKindIdAsync(string kind, string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/team/sharing/{Uri.EscapeDataString(kind.ToString(CultureInfo.InvariantCulture))}/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Automatischen Cloud-Profilabgleich jetzt ausführen (<c>POST /api/v1/team/synchronize</c>)</summary>
    public Task<JsonElement> PostTeamSynchronizeAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/team/synchronize", null, null, cancellationToken);

    /// <summary>API-Tokens auflisten (ohne Klartext) (<c>GET /api/v1/tokens</c>)</summary>
    public Task<JsonElement> GetTokensAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/tokens", null, null, cancellationToken);

    /// <summary>API-Token erzeugen; der Klartext wird nur in dieser Antwort geliefert (<c>POST /api/v1/tokens</c>)</summary>
    public Task<JsonElement> PostTokensAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/tokens", null, body, cancellationToken);

    /// <summary>API-Token aktualisieren (Name, Scopes, Profilgruppen-Zugriff, Ablaufzeit) (<c>PATCH /api/v1/tokens/{id}</c>)</summary>
    public Task<JsonElement> PatchTokensIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Patch, $"/api/v1/tokens/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>API-Token widerrufen (<c>DELETE /api/v1/tokens/{id}</c>)</summary>
    public Task<JsonElement> DeleteTokensIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/tokens/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Profile im Papierkorb mit Löschzeitpunkt, Ablauf und Restzeit (<c>GET /api/v1/trash</c>)</summary>
    public Task<JsonElement> GetTrashAsync(long? limit = null, string? cursor = null, long? offset = null, string? search = null, string? deleteSource = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/trash", Query(("limit", limit), ("cursor", cursor), ("offset", offset), ("search", search), ("delete_source", deleteSource)), null, cancellationToken);

    /// <summary>Profilinhalt vorhandener Datenbanksicherungen und entschlüsselbarer Vollbackups im Zielordner prüfen; unprüfbare Dateien separat zählen (<c>POST /api/v1/trash/backup-coverage</c>)</summary>
    public Task<JsonElement> PostTrashBackupCoverageAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/trash/backup-coverage", null, body, cancellationToken);

    /// <summary>Papierkorb leeren; bestätigte Anzahl zählt alle löschbaren Profile unabhängig von Filtern. (<c>POST /api/v1/trash/empty</c>)</summary>
    public Task<JsonElement> PostTrashEmptyAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/trash/empty", null, body, cancellationToken);

    /// <summary>Ausgewählte Profile endgültig löschen (<c>POST /api/v1/trash/purge</c>)</summary>
    public Task<JsonElement> PostTrashPurgeAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/trash/purge", null, body, cancellationToken);

    /// <summary>Profile wiederherstellen (Ursprungsgruppe, Namenskonflikt mit Zusatz) (<c>POST /api/v1/trash/restore</c>)</summary>
    public Task<JsonElement> PostTrashRestoreAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/trash/restore", null, body, cancellationToken);

    /// <summary>Nach Prüfung der Systemzeit die angehaltene Endlöschung fortsetzen (<c>POST /api/v1/trash/resume-purge</c>)</summary>
    public Task<JsonElement> PostTrashResumePurgeAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/trash/resume-purge", null, null, cancellationToken);

    /// <summary>Einen Eintrag endgültig löschen (<c>DELETE /api/v1/trash/{id}</c>)</summary>
    public Task<JsonElement> DeleteTrashIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/trash/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Zustand des Tresors (<c>GET /api/v1/vault</c>)</summary>
    public Task<JsonElement> GetVaultAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/vault", null, null, cancellationToken);

    /// <summary>Bedienaktivität für die automatische Tresorsperre melden (<c>POST /api/v1/vault/activity</c>)</summary>
    public Task<JsonElement> PostVaultActivityAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/vault/activity", null, null, cancellationToken);

    /// <summary>Tresor sperren, wenn alle Profile und Profilaktionen beendet sind (<c>POST /api/v1/vault/lock</c>)</summary>
    public Task<JsonElement> PostVaultLockAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/vault/lock", null, null, cancellationToken);

    /// <summary>Nach dem Zurücksetzen des Tresors noch fehlende Geheimnisse (Proxys, Konten, eigene Proxys, Passkeys) (<c>GET /api/v1/vault/missing</c>)</summary>
    public Task<JsonElement> GetVaultMissingAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/vault/missing", null, null, cancellationToken);

    /// <summary>Masterpasswort einrichten oder ändern (<c>PUT /api/v1/vault/password</c>)</summary>
    public Task<JsonElement> PutVaultPasswordAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/vault/password", null, body, cancellationToken);

    /// <summary>Masterpasswort entfernen und Windows-Entsperrung verwenden (<c>POST /api/v1/vault/password/remove</c>)</summary>
    public Task<JsonElement> PostVaultPasswordRemoveAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/vault/password/remove", null, body, cancellationToken);

    /// <summary>Tresor mit Wiederherstellungsschlüssel für den aktuellen Windows-Benutzer entsperren (<c>POST /api/v1/vault/recover</c>)</summary>
    public Task<JsonElement> PostVaultRecoverAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/vault/recover", null, body, cancellationToken);

    /// <summary>Wiederherstellungsschlüssel erzeugen; erst nach Bestätigung aktiv (<c>POST /api/v1/vault/recovery-key</c>)</summary>
    public Task<JsonElement> PostVaultRecoveryKeyAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/vault/recovery-key", null, null, cancellationToken);

    /// <summary>Wiederherstellungsschlüssel mit den letzten acht Zeichen bestätigen (<c>POST /api/v1/vault/recovery-key/confirm</c>)</summary>
    public Task<JsonElement> PostVaultRecoveryKeyConfirmAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/vault/recovery-key/confirm", null, body, cancellationToken);

    /// <summary>Defekten Tresor neu anlegen: nicht mehr lesbare Geheimnisse werden entfernt und als fehlend gemeldet; die alte vault.json bleibt als Kopie erhalten (<c>POST /api/v1/vault/reset</c>)</summary>
    public Task<JsonElement> PostVaultResetAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/vault/reset", null, body, cancellationToken);

    /// <summary>Fehlende Geheimnisse aus einem .adbbackup-Vollbackup oder .adbprofile-Paket wiederherstellen (Proxys über Protokoll/Host/Port/Benutzer, Konten über Plattform und Benutzer) (<c>POST /api/v1/vault/restore-secrets</c>)</summary>
    public Task<JsonElement> PostVaultRestoreSecretsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/vault/restore-secrets", null, body, cancellationToken);

    /// <summary>Tresorschlüssel erneuern und alle Geheimnisse neu verschlüsseln (<c>POST /api/v1/vault/rotate</c>)</summary>
    public Task<JsonElement> PostVaultRotateAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/vault/rotate", null, null, cancellationToken);

    /// <summary>Automatische Sperre nach Inaktivität einstellen; null Minuten deaktiviert sie (<c>PUT /api/v1/vault/settings</c>)</summary>
    public Task<JsonElement> PutVaultSettingsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/vault/settings", null, body, cancellationToken);

    /// <summary>Tresor mit Masterpasswort entsperren (<c>POST /api/v1/vault/unlock</c>)</summary>
    public Task<JsonElement> PostVaultUnlockAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/vault/unlock", null, body, cancellationToken);

    /// <summary>Versionen von App, API und Datenbank (<c>GET /api/v1/version</c>)</summary>
    public Task<JsonElement> GetVersionAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/version", null, null, cancellationToken);

    /// <summary>Gespeicherte Web-Änderung an Tag oder Status übernehmen (<c>POST /api/v1/web-workspace/labels/{collection}/{id}</c>)</summary>
    public Task<JsonElement> PostWebWorkspaceLabelsCollectionIdAsync(string collection, string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/web-workspace/labels/{Uri.EscapeDataString(collection.ToString(CultureInfo.InvariantCulture))}/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Ausgehende Webhooks auflisten (ohne Signaturschlüssel) (<c>GET /api/v1/webhooks</c>)</summary>
    public Task<JsonElement> GetWebhooksAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/webhooks", null, null, cancellationToken);

    /// <summary>Ausgehenden Webhook anlegen; Signaturschlüssel wird einmalig in dieser Antwort geliefert (<c>POST /api/v1/webhooks</c>)</summary>
    public Task<JsonElement> PostWebhooksAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/webhooks", null, body, cancellationToken);

    /// <summary>Ausgehenden Webhook aktualisieren und optional Signaturschlüssel rotieren (<c>PUT /api/v1/webhooks/{id}</c>)</summary>
    public Task<JsonElement> PutWebhooksIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/webhooks/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Ausgehenden Webhook einschließlich Zustellprotokoll löschen (<c>DELETE /api/v1/webhooks/{id}</c>)</summary>
    public Task<JsonElement> DeleteWebhooksIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/webhooks/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Letzte Zustellversuche eines Webhooks abrufen (<c>GET /api/v1/webhooks/{id}/deliveries</c>)</summary>
    public Task<JsonElement> GetWebhooksIdDeliveriesAsync(string id, long? limit = null, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/webhooks/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/deliveries", Query(("limit", limit)), null, cancellationToken);

    /// <summary>Signierten Test-Ping (webhook.test) synchron an den Webhook senden (<c>POST /api/v1/webhooks/{id}/test</c>)</summary>
    public Task<JsonElement> PostWebhooksIdTestAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/webhooks/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/test", null, null, cancellationToken);

    /// <summary>Fenster geöffneter Profile anordnen. layout: nach Profilnummer auf die Zonen der aktiven Vorlage des Bildschirms (oder layout_id) verteilen, weitere Fenster auf Bildschirme mit aktiver Vorlage, danach versetzt gestapelt; unter Windows füllt der sichtbare Fensterrahmen die Zone. grid: gleich große Kacheln, cascade: versetzt übereinander in einem Bildschirmbereich (Koordinaten in geräteunabhängigen Pixeln) (<c>POST /api/v1/windows/arrange</c>)</summary>
    public Task<JsonElement> PostWindowsArrangeAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/windows/arrange", null, body, cancellationToken);

    /// <summary>Vorlagen für die Fensteranordnung (Zonen als Anteile der Arbeitsfläche, Abstand und Randabstand in Pixeln) und die je Bildschirm aktive Vorlage abrufen (<c>GET /api/v1/windows/layouts</c>)</summary>
    public Task<JsonElement> GetWindowsLayoutsAsync(CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Get, $"/api/v1/windows/layouts", null, null, cancellationToken);

    /// <summary>Eigene Vorlage für die Fensteranordnung anlegen (<c>POST /api/v1/windows/layouts</c>)</summary>
    public Task<JsonElement> PostWindowsLayoutsAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/windows/layouts", null, body, cancellationToken);

    /// <summary>Vorlage für einen Bildschirm aktivieren (layout_id null: Bildschirm bei der Anordnung auslassen) (<c>PUT /api/v1/windows/layouts/active</c>)</summary>
    public Task<JsonElement> PutWindowsLayoutsActiveAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/windows/layouts/active", null, body, cancellationToken);

    /// <summary>Vorlage für die Fensteranordnung ändern (mitgelieferte Vorlagen behalten ihre Art) (<c>PUT /api/v1/windows/layouts/{id}</c>)</summary>
    public Task<JsonElement> PutWindowsLayoutsIdAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Put, $"/api/v1/windows/layouts/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, body, cancellationToken);

    /// <summary>Eigene Vorlage löschen; eine mitgelieferte Vorlage wird auf den Auslieferungszustand zurückgesetzt (<c>DELETE /api/v1/windows/layouts/{id}</c>)</summary>
    public Task<JsonElement> DeleteWindowsLayoutsIdAsync(string id, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Delete, $"/api/v1/windows/layouts/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}", null, null, cancellationToken);

    /// <summary>Fenstergröße des Steuerprofils auf ausgewählte Profile übertragen, Positionen erhalten (<c>POST /api/v1/windows/uniform</c>)</summary>
    public Task<JsonElement> PostWindowsUniformAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/windows/uniform", null, body, cancellationToken);

    /// <summary>Fenster einzelner oder aller laufenden Profile einblenden, ausblenden, fokussieren oder wiederherstellen (<c>POST /api/v1/windows/visibility</c>)</summary>
    public Task<JsonElement> PostWindowsVisibilityAsync(object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/windows/visibility", null, body, cancellationToken);

    /// <summary>Position und Größe eines Profilfensters setzen oder es minimieren, maximieren bzw. wiederherstellen (<c>POST /api/v1/windows/{id}/bounds</c>)</summary>
    public Task<JsonElement> PostWindowsIdBoundsAsync(string id, object body, CancellationToken cancellationToken = default) =>
        SendAsync(HttpMethod.Post, $"/api/v1/windows/{Uri.EscapeDataString(id.ToString(CultureInfo.InvariantCulture))}/bounds", null, body, cancellationToken);
    }
}

namespace Adbrowser.Sdk
{
    public sealed class AdbrowserException : TabGecko.Sdk.TabGeckoException
    {
        public AdbrowserException(int status, string code, string message, JsonElement? details, string? requestId = null, TimeSpan? retryAfter = null)
            : base(status, code, message, details, requestId, retryAfter) { }
    }

    public sealed class AdbrowserClient : TabGecko.Sdk.TabGeckoClient
    {
        public AdbrowserClient(
            string token,
            string baseUrl = "http://127.0.0.1:47300",
            HttpClient? http = null,
            int maxRetries = 3,
            TimeSpan? retryBaseDelay = null,
            TimeSpan? retryMaxDelay = null)
            : base(token, baseUrl, http, maxRetries, retryBaseDelay, retryMaxDelay) { }

        protected override TabGecko.Sdk.TabGeckoException CreateException(int status, string code, string message, JsonElement? details, string? requestId, TimeSpan? retryAfter) =>
            new AdbrowserException(status, code, message, details, requestId, retryAfter);
    }
}
