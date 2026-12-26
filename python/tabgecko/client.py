"""Official Python SDK for the TabGecko Local API (standard library only)."""

import datetime
import email.utils
import json
import time
import urllib.error
import urllib.parse
import urllib.request


class TabGeckoError(Exception):
    def __init__(self, status, code, message, details=None, request_id=None, retry_after=None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.details = details
        self.request_id = request_id
        self.retry_after = retry_after


AdbrowserError = TabGeckoError


def _q(value):
    text = str(value)
    if not text or text in (".", "..") or "/" in text or "\\" in text or "\x00" in text:
        raise ValueError(f"Invalid path parameter: {text!r}")
    return urllib.parse.quote(text, safe="")


def _parse_retry_after(header_value):
    if not header_value:
        return None
    cleaned = str(header_value).strip()
    if not cleaned:
        return None
    try:
        seconds = float(cleaned)
        return max(0.0, seconds)
    except ValueError:
        pass
    try:
        parsed = email.utils.parsedate_to_datetime(cleaned)
    except (TypeError, ValueError):
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=datetime.timezone.utc)
    now = datetime.datetime.now(datetime.timezone.utc)
    return max(0.0, (parsed - now).total_seconds())


class PlaywrightConnection:
    def __init__(self, browser, ws_endpoint, manager=None):
        self.browser = browser
        self.ws_endpoint = ws_endpoint
        self._manager = manager

    def close(self):
        try:
            self.browser.close()
        finally:
            if self._manager is not None:
                self._manager.stop()
                self._manager = None

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        self.close()
        return False


class AsyncPlaywrightConnection:
    def __init__(self, browser, ws_endpoint, manager=None):
        self.browser = browser
        self.ws_endpoint = ws_endpoint
        self._manager = manager

    async def close(self):
        try:
            await self.browser.close()
        finally:
            if self._manager is not None:
                await self._manager.stop()
                self._manager = None

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        await self.close()
        return False


class _ProfilesNamespace:
    def __init__(self, client):
        self._client = client

    def list(self, **query):
        return self._client._request("GET", "/api/v1/profiles", query or None)

    def get(self, profile_id):
        return self._client._request("GET", "/api/v1/profiles/" + _q(profile_id))

    def get_by_no(self, no):
        return self._client._request("GET", "/api/v1/profiles/by-no/" + _q(no))

    def create(self, body):
        return self._client._request("POST", "/api/v1/profiles", None, body)

    def update(self, profile_id, body):
        return self._client._request("PATCH", "/api/v1/profiles/" + _q(profile_id), None, body)

    def start(self, profile_id, body=None):
        return self._client._request("POST", "/api/v1/profiles/" + _q(profile_id) + "/start", None, body if body is not None else {})

    def stop(self, profile_id):
        return self._client._request("POST", "/api/v1/profiles/" + _q(profile_id) + "/stop", None, {})

    def restart(self, profile_id, body=None):
        return self._client._request("POST", "/api/v1/profiles/" + _q(profile_id) + "/restart", None, body if body is not None else {})

    def delete(self, profile_id):
        return self._client._request("DELETE", "/api/v1/profiles/" + _q(profile_id))

    def switch_proxy(self, profile_id, body):
        return self._client._request("POST", "/api/v1/profiles/" + _q(profile_id) + "/runtime/proxy", None, body)


class _RuntimeNamespace:
    def __init__(self, client):
        self._client = client

    def list(self):
        return self._client._request("GET", "/api/v1/runtime")

    def status(self, profile_id):
        return self._client._request("GET", "/api/v1/profiles/" + _q(profile_id) + "/runtime")

    def once(self, body=None):
        return self._client._request("POST", "/api/v1/runtime/once", None, body if body is not None else {})

    def list_once(self):
        return self._client._request("GET", "/api/v1/runtime/once")

    def stop_once(self, once_id):
        return self._client._request("DELETE", "/api/v1/runtime/once/" + _q(once_id))

    def promote_once(self, once_id, body=None):
        return self._client._request("POST", "/api/v1/runtime/once/" + _q(once_id) + "/promote", None, body if body is not None else {})

    def stop_all(self, body=None):
        return self._client._request("POST", "/api/v1/runtime/stop-all", None, body if body is not None else {})


class _ProxiesNamespace:
    def __init__(self, client):
        self._client = client

    def list(self, **query):
        return self._client._request("GET", "/api/v1/proxies", query or None)

    def get(self, proxy_id):
        return self._client._request("GET", "/api/v1/proxies/" + _q(proxy_id))

    def create(self, body):
        return self._client._request("POST", "/api/v1/proxies", None, body)

    def update(self, proxy_id, body):
        return self._client._request("PATCH", "/api/v1/proxies/" + _q(proxy_id), None, body)

    def delete(self, proxy_id):
        return self._client._request("DELETE", "/api/v1/proxies/" + _q(proxy_id))

    def test(self, proxy_id, body=None, **query):
        return self._client._request("POST", "/api/v1/proxies/" + _q(proxy_id) + "/test", query or None, body if body is not None else {})

    def change_ip(self, proxy_id, **query):
        return self._client._request("POST", "/api/v1/proxies/" + _q(proxy_id) + "/change-ip", query or None)


class _CookiesNamespace:
    def __init__(self, client):
        self._client = client

    def get(self, profile_id, **query):
        return self._client._request("GET", "/api/v1/profiles/" + _q(profile_id) + "/cookies", query or None)

    export = get

    def put(self, profile_id, body, **query):
        return self._client._request("PUT", "/api/v1/profiles/" + _q(profile_id) + "/cookies", query or None, body)

    def clear(self, profile_id, **query):
        return self._client._request("DELETE", "/api/v1/profiles/" + _q(profile_id) + "/cookies", query or None)

    delete = clear


class _StorageStateNamespace:
    def __init__(self, client):
        self._client = client

    def get(self, profile_id, **query):
        return self._client._request("GET", "/api/v1/profiles/" + _q(profile_id) + "/storage-state", query or None)

    def put(self, profile_id, body, **query):
        return self._client._request("PUT", "/api/v1/profiles/" + _q(profile_id) + "/storage-state", query or None, body)


class _WebhooksNamespace:
    def __init__(self, client):
        self._client = client

    def list(self):
        return self._client._request("GET", "/api/v1/webhooks")

    def create(self, body):
        return self._client._request("POST", "/api/v1/webhooks", None, body)

    def update(self, webhook_id, body):
        return self._client._request("PUT", "/api/v1/webhooks/" + _q(webhook_id), None, body)

    def delete(self, webhook_id):
        return self._client._request("DELETE", "/api/v1/webhooks/" + _q(webhook_id))

    def test(self, webhook_id):
        return self._client._request("POST", "/api/v1/webhooks/" + _q(webhook_id) + "/test", None, {})

    def deliveries(self, webhook_id, **query):
        return self._client._request("GET", "/api/v1/webhooks/" + _q(webhook_id) + "/deliveries", query or None)


class _TokensNamespace:
    def __init__(self, client):
        self._client = client

    def list(self):
        return self._client._request("GET", "/api/v1/tokens")

    def create(self, body):
        return self._client._request("POST", "/api/v1/tokens", None, body)

    def update(self, token_id, body):
        return self._client._request("PATCH", "/api/v1/tokens/" + _q(token_id), None, body)

    def delete(self, token_id):
        return self._client._request("DELETE", "/api/v1/tokens/" + _q(token_id))


class TabGeckoClient:
    def __init__(
        self,
        token,
        base_url="http://127.0.0.1:47300",
        timeout=120,
        max_retries=3,
        retry_base_delay=0.25,
        retry_max_delay=30.0,
        sleep=None,
    ):
        self.token = token
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.max_retries = max(0, int(max_retries))
        self.retry_base_delay = max(0.0, float(retry_base_delay))
        self.retry_max_delay = max(0.0, float(retry_max_delay))
        self._sleep = sleep if sleep is not None else time.sleep
        self._opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        self.profiles = _ProfilesNamespace(self)
        self.runtime = _RuntimeNamespace(self)
        self.proxies = _ProxiesNamespace(self)
        self.cookies = _CookiesNamespace(self)
        self.storage_state = _StorageStateNamespace(self)
        self.webhooks = _WebhooksNamespace(self)
        self.tokens = _TokensNamespace(self)

    def connect_playwright_headers(self):
        return {"Authorization": "Bearer " + self.token}

    def _ws_url(self, path, params):
        parsed = urllib.parse.urlsplit(self.base_url)
        scheme = "wss" if parsed.scheme == "https" else "ws"
        prefix = parsed.path.rstrip("/")
        pairs = []
        for key, value in params.items():
            if value is None:
                continue
            if isinstance(value, bool):
                pairs.append((key, "true" if value else "false"))
            else:
                pairs.append((key, str(value)))
        query = urllib.parse.urlencode(pairs)
        return urllib.parse.urlunsplit((scheme, parsed.netloc, prefix + path, query, ""))

    def connect_playwright_url(
        self,
        profile_id,
        *,
        headless=None,
        stop_on_disconnect=None,
        disconnect_grace_seconds=None,
        skip_proxy_check=None,
    ):
        return self._ws_url(
            "/api/v1/connect/" + _q(profile_id),
            {
                "headless": headless,
                "stop_on_disconnect": stop_on_disconnect,
                "disconnect_grace_seconds": disconnect_grace_seconds,
                "skip_proxy_check": skip_proxy_check,
            },
        )

    def connect_once_playwright_url(
        self,
        *,
        headless=None,
        stop_on_disconnect=None,
        disconnect_grace_seconds=None,
        skip_proxy_check=None,
        duration_seconds=None,
        config=None,
    ):
        return self._ws_url(
            "/api/v1/connect/once",
            {
                "headless": headless,
                "stop_on_disconnect": stop_on_disconnect,
                "disconnect_grace_seconds": disconnect_grace_seconds,
                "skip_proxy_check": skip_proxy_check,
                "duration_seconds": duration_seconds,
                "config": json.dumps(config) if config is not None else None,
            },
        )

    def connect_playwright(
        self,
        profile_id,
        playwright=None,
        *,
        headless=None,
        stop_on_disconnect=None,
        disconnect_grace_seconds=None,
        skip_proxy_check=None,
        **cdp_kwargs,
    ):
        ws_url = self.connect_playwright_url(
            profile_id,
            headless=headless,
            stop_on_disconnect=stop_on_disconnect,
            disconnect_grace_seconds=disconnect_grace_seconds,
            skip_proxy_check=skip_proxy_check,
        )
        manager = None
        if playwright is None:
            from playwright.sync_api import sync_playwright

            manager = sync_playwright().start()
            chromium = manager.chromium
        else:
            chromium = getattr(playwright, "chromium", playwright)
        try:
            browser = chromium.connect_over_cdp(ws_url, headers=self.connect_playwright_headers(), **cdp_kwargs)
        except Exception:
            if manager is not None:
                manager.stop()
            raise
        return PlaywrightConnection(browser, ws_url, manager=manager)

    def connect_once_playwright(
        self,
        playwright=None,
        *,
        headless=None,
        stop_on_disconnect=None,
        disconnect_grace_seconds=None,
        skip_proxy_check=None,
        duration_seconds=None,
        config=None,
        **cdp_kwargs,
    ):
        ws_url = self.connect_once_playwright_url(
            headless=headless,
            stop_on_disconnect=stop_on_disconnect,
            disconnect_grace_seconds=disconnect_grace_seconds,
            skip_proxy_check=skip_proxy_check,
            duration_seconds=duration_seconds,
            config=config,
        )
        manager = None
        if playwright is None:
            from playwright.sync_api import sync_playwright

            manager = sync_playwright().start()
            chromium = manager.chromium
        else:
            chromium = getattr(playwright, "chromium", playwright)
        try:
            browser = chromium.connect_over_cdp(ws_url, headers=self.connect_playwright_headers(), **cdp_kwargs)
        except Exception:
            if manager is not None:
                manager.stop()
            raise
        return PlaywrightConnection(browser, ws_url, manager=manager)

    async def connect_playwright_async(
        self,
        profile_id,
        playwright=None,
        *,
        headless=None,
        stop_on_disconnect=None,
        disconnect_grace_seconds=None,
        skip_proxy_check=None,
        **cdp_kwargs,
    ):
        ws_url = self.connect_playwright_url(
            profile_id,
            headless=headless,
            stop_on_disconnect=stop_on_disconnect,
            disconnect_grace_seconds=disconnect_grace_seconds,
            skip_proxy_check=skip_proxy_check,
        )
        manager = None
        if playwright is None:
            from playwright.async_api import async_playwright

            manager = await async_playwright().start()
            chromium = manager.chromium
        else:
            chromium = getattr(playwright, "chromium", playwright)
        try:
            browser = await chromium.connect_over_cdp(ws_url, headers=self.connect_playwright_headers(), **cdp_kwargs)
        except Exception:
            if manager is not None:
                await manager.stop()
            raise
        return AsyncPlaywrightConnection(browser, ws_url, manager=manager)

    async def connect_once_playwright_async(
        self,
        playwright=None,
        *,
        headless=None,
        stop_on_disconnect=None,
        disconnect_grace_seconds=None,
        skip_proxy_check=None,
        duration_seconds=None,
        config=None,
        **cdp_kwargs,
    ):
        ws_url = self.connect_once_playwright_url(
            headless=headless,
            stop_on_disconnect=stop_on_disconnect,
            disconnect_grace_seconds=disconnect_grace_seconds,
            skip_proxy_check=skip_proxy_check,
            duration_seconds=duration_seconds,
            config=config,
        )
        manager = None
        if playwright is None:
            from playwright.async_api import async_playwright

            manager = await async_playwright().start()
            chromium = manager.chromium
        else:
            chromium = getattr(playwright, "chromium", playwright)
        try:
            browser = await chromium.connect_over_cdp(ws_url, headers=self.connect_playwright_headers(), **cdp_kwargs)
        except Exception:
            if manager is not None:
                await manager.stop()
            raise
        return AsyncPlaywrightConnection(browser, ws_url, manager=manager)

    def _request(self, method, path, query=None, body=None, binary=False):
        pairs = []
        for key, value in (query or {}).items():
            if value is None:
                continue
            for item in value if isinstance(value, (list, tuple)) else [value]:
                pairs.append((key, str(item).lower() if isinstance(item, bool) else str(item)))
        url = self.base_url + path + ("?" + urllib.parse.urlencode(pairs) if pairs else "")
        headers = {"Authorization": "Bearer " + self.token}
        data = None
        if body is not None:
            data = json.dumps(body).encode("utf-8")
        if data is not None or method in ("POST", "PUT", "PATCH"):
            headers["Content-Type"] = "application/json"
        attempt = 0
        while True:
            request = urllib.request.Request(url, data=data, method=method, headers=headers)
            try:
                with self._opener.open(request, timeout=self.timeout) as response:
                    content = response.read()
                    if binary:
                        return content
                    text = content.decode("utf-8")
                    return json.loads(text) if text else None
            except urllib.error.HTTPError as error:
                try:
                    retry_after = _parse_retry_after(error.headers.get("Retry-After")) if error.code == 429 else None
                    text = error.read().decode("utf-8", errors="replace")
                    request_id_header = error.headers.get("X-Request-Id")
                    status_code = error.code
                finally:
                    error.close()
                if (status_code == 429 and attempt < self.max_retries
                        and (retry_after is None or retry_after <= self.retry_max_delay)):
                    delay = retry_after if retry_after is not None else min(
                        self.retry_max_delay, self.retry_base_delay * (2 ** attempt)
                    )
                    if delay > 0:
                        self._sleep(delay)
                    attempt += 1
                    continue
                try:
                    envelope = json.loads(text)
                    if not isinstance(envelope, dict):
                        envelope = {}
                except ValueError:
                    envelope = {}
                payload = envelope.get("error", {})
                if not isinstance(payload, dict):
                    payload = {}
                code = payload.get("code")
                message = payload.get("message")
                request_id = envelope.get("request_id")
                raise TabGeckoError(
                    status_code,
                    code if isinstance(code, str) else "http.error",
                    message if isinstance(message, str) else "HTTP %d" % status_code,
                    payload.get("details"),
                    request_id if isinstance(request_id, str) and request_id else request_id_header,
                    retry_after=retry_after,
                ) from None

    def get_account_status(self):
        """Serverbestätigten Kontostatus abrufen

        GET /api/v1/account/status"""
        return self._request("GET", "/api/v1/account/status", None, None)

    def get_agent_policies(self):
        """Zugriffsregeln für MCP-Zugänge lesen

        GET /api/v1/agent-policies"""
        return self._request("GET", "/api/v1/agent-policies", None, None)

    def put_agent_policies_id(self, id, body):
        """Zugriffsregeln für einen MCP-Zugang oder als Standard festlegen

        PUT /api/v1/agent-policies/{id}"""
        return self._request("PUT", "/api/v1/agent-policies/" + _q(id), None, body)

    def delete_agent_policies_id(self, id):
        """Zugriffsregeln eines MCP-Zugangs entfernen

        DELETE /api/v1/agent-policies/{id}"""
        return self._request("DELETE", "/api/v1/agent-policies/" + _q(id), None, None)

    def get_audit(self, *, category=None, from_=None, to=None, action=None, source=None, actor_type=None, entity_id=None, entity_no=None, result=None, search=None, request_id=None, before_seq=None, limit=None):
        """Audit-Log mit Filtern, neueste zuerst; Weiterblättern über before_seq

        GET /api/v1/audit"""
        return self._request("GET", "/api/v1/audit", {"category": category, "from": from_, "to": to, "action": action, "source": source, "actor_type": actor_type, "entity_id": entity_id, "entity_no": entity_no, "result": result, "search": search, "request_id": request_id, "before_seq": before_seq, "limit": limit}, None)

    def get_audit_export(self, *, format, category=None, from_=None, to=None, action=None, source=None, actor_type=None, entity_id=None, entity_no=None, result=None, search=None, request_id=None):
        """Audit-Log als CSV oder JSONL exportieren (Filter wie bei der Liste)

        GET /api/v1/audit/export"""
        return self._request("GET", "/api/v1/audit/export", {"category": category, "from": from_, "to": to, "action": action, "source": source, "actor_type": actor_type, "entity_id": entity_id, "entity_no": entity_no, "result": result, "search": search, "request_id": request_id, "format": format}, None)

    def get_audit_verify(self):
        """Hash-Kette und Tagesanker prüfen; meldet die erste Abweichung

        GET /api/v1/audit/verify"""
        return self._request("GET", "/api/v1/audit/verify", None, None)

    def get_automation_browsers_zenrows(self):
        """Status des ZenRows-API-Schlüssels ohne Schlüsselwert

        GET /api/v1/automation/browsers/zenrows"""
        return self._request("GET", "/api/v1/automation/browsers/zenrows", None, None)

    def put_automation_browsers_zenrows(self, body):
        """ZenRows-API-Schlüssel verschlüsselt speichern oder entfernen

        PUT /api/v1/automation/browsers/zenrows"""
        return self._request("PUT", "/api/v1/automation/browsers/zenrows", None, body)

    def post_automation_cookie_robot_run(self, body):
        """Cookie-Roboter ausführen: Profile optional headless öffnen, Zieladressen mit Scrollen und Verweildauer besuchen und Cookies speichern

        POST /api/v1/automation/cookie-robot/run"""
        return self._request("POST", "/api/v1/automation/cookie-robot/run", None, body)

    def get_automation_cookie_robot_schedules(self):
        """Zeitpläne des Cookie-Roboters auflisten

        GET /api/v1/automation/cookie-robot/schedules"""
        return self._request("GET", "/api/v1/automation/cookie-robot/schedules", None, None)

    def post_automation_cookie_robot_schedules(self, body):
        """Zeitplan für den Cookie-Roboter anlegen

        POST /api/v1/automation/cookie-robot/schedules"""
        return self._request("POST", "/api/v1/automation/cookie-robot/schedules", None, body)

    def patch_automation_cookie_robot_schedules_id(self, id, body):
        """Zeitplan des Cookie-Roboters ändern, pausieren oder fortsetzen

        PATCH /api/v1/automation/cookie-robot/schedules/{id}"""
        return self._request("PATCH", "/api/v1/automation/cookie-robot/schedules/" + _q(id), None, body)

    def delete_automation_cookie_robot_schedules_id(self, id):
        """Zeitplan des Cookie-Roboters löschen

        DELETE /api/v1/automation/cookie-robot/schedules/{id}"""
        return self._request("DELETE", "/api/v1/automation/cookie-robot/schedules/" + _q(id), None, None)

    def get_automation_files(self):
        """RPA-Dateien auflisten

        GET /api/v1/automation/files"""
        return self._request("GET", "/api/v1/automation/files", None, None)

    def post_automation_files(self, body):
        """Eine RPA-Datei importieren, ohne bestehende Dateien zu ersetzen

        POST /api/v1/automation/files"""
        return self._request("POST", "/api/v1/automation/files", None, body)

    def get_automation_files_content(self, *, name):
        """Eine RPA-Datei exportieren

        GET /api/v1/automation/files/content"""
        return self._request("GET", "/api/v1/automation/files/content", {"name": name}, None)

    def get_automation_globals(self):
        """Globale RPA-Variablen ohne Werte auflisten

        GET /api/v1/automation/globals"""
        return self._request("GET", "/api/v1/automation/globals", None, None)

    def get_automation_globals_name(self, name):
        """Globale RPA-Variable lesen

        GET /api/v1/automation/globals/{name}"""
        return self._request("GET", "/api/v1/automation/globals/" + _q(name), None, None)

    def put_automation_globals_name(self, name, body):
        """Globale RPA-Variable mit Versionsprüfung speichern

        PUT /api/v1/automation/globals/{name}"""
        return self._request("PUT", "/api/v1/automation/globals/" + _q(name), None, body)

    def delete_automation_globals_name(self, name, *, expected_revision):
        """Globale RPA-Variable mit Versionsprüfung löschen

        DELETE /api/v1/automation/globals/{name}"""
        return self._request("DELETE", "/api/v1/automation/globals/" + _q(name), {"expected_revision": expected_revision}, None)

    def get_automation_groups(self):
        """Ablaufgruppen mit Anzahl

        GET /api/v1/automation/groups"""
        return self._request("GET", "/api/v1/automation/groups", None, None)

    def put_automation_groups(self, body):
        """Ablaufgruppe umbenennen oder Zuordnung entfernen

        PUT /api/v1/automation/groups"""
        return self._request("PUT", "/api/v1/automation/groups", None, body)

    def get_automation_node_types(self):
        """Alle RPA-Schritte mit Pflichtfeldern, Feldschemas und Beispiel auflisten

        GET /api/v1/automation/node-types"""
        return self._request("GET", "/api/v1/automation/node-types", None, None)

    def post_automation_package_export(self, body):
        """Ausgewählte Abläufe und Vorlagen als verschlüsseltes Paket exportieren

        POST /api/v1/automation/package/export"""
        return self._request("POST", "/api/v1/automation/package/export", None, body)

    def post_automation_package_import(self, body):
        """Geprüfte Abläufe als neue Kopien ohne Profile und aktive Zeitpläne importieren

        POST /api/v1/automation/package/import"""
        return self._request("POST", "/api/v1/automation/package/import", None, body)

    def post_automation_package_preview(self, body):
        """Verschlüsseltes Ablaufpaket prüfen und Inhalte ohne Eingabewerte anzeigen

        POST /api/v1/automation/package/preview"""
        return self._request("POST", "/api/v1/automation/package/preview", None, body)

    def get_automation_profiles_pending(self, *, limit=None, offset=None):
        """Noch nicht freigegebene RPA-Profile auflisten

        GET /api/v1/automation/profiles/pending"""
        return self._request("GET", "/api/v1/automation/profiles/pending", {"limit": limit, "offset": offset}, None)

    def post_automation_profiles_pending_discard(self, body):
        """Unbenutzte RPA-Vorbereitungen in den Papierkorb verschieben

        POST /api/v1/automation/profiles/pending/discard"""
        return self._request("POST", "/api/v1/automation/profiles/pending/discard", None, body)

    def get_automation_recorder(self):
        """Aktuelle RPA-Aufzeichnung und bearbeitbare Schritte lesen

        GET /api/v1/automation/recorder"""
        return self._request("GET", "/api/v1/automation/recorder", None, None)

    def post_automation_recorder_start(self, body):
        """Web-Aktionen eines geöffneten Profils aufzeichnen

        POST /api/v1/automation/recorder/start"""
        return self._request("POST", "/api/v1/automation/recorder/start", None, body)

    def patch_automation_recorder_id(self, id, body):
        """RPA-Aufzeichnung pausieren oder fortsetzen

        PATCH /api/v1/automation/recorder/{id}"""
        return self._request("PATCH", "/api/v1/automation/recorder/" + _q(id), None, body)

    def delete_automation_recorder_id(self, id):
        """Aufzeichnung verwerfen; Browser geöffnet lassen

        DELETE /api/v1/automation/recorder/{id}"""
        return self._request("DELETE", "/api/v1/automation/recorder/" + _q(id), None, None)

    def post_automation_recorder_id_save(self, id, *, operation_id=None):
        """Aufzeichnung als bearbeitbaren Ablauf speichern

        POST /api/v1/automation/recorder/{id}/save"""
        return self._request("POST", "/api/v1/automation/recorder/" + _q(id) + "/save", {"operation_id": operation_id}, None)

    def post_automation_recorder_id_stop(self, id):
        """Aufzeichnung beenden und Schritte behalten

        POST /api/v1/automation/recorder/{id}/stop"""
        return self._request("POST", "/api/v1/automation/recorder/" + _q(id) + "/stop", None, None)

    def get_automation_resources(self):
        """RPA-Ressourcenstatus lesen

        GET /api/v1/automation/resources"""
        return self._request("GET", "/api/v1/automation/resources", None, None)

    def get_automation_runs(self):
        """RPA-Ausführungen und Ergebnisse

        GET /api/v1/automation/runs"""
        return self._request("GET", "/api/v1/automation/runs", None, None)

    def get_automation_runs_id(self, id, *, since=None, limit=None):
        """Ausführungsstatus und neue Protokolleinträge ab Cursor lesen

        GET /api/v1/automation/runs/{id}"""
        return self._request("GET", "/api/v1/automation/runs/" + _q(id), {"since": since, "limit": limit}, None)

    def post_automation_runs_id_cancel(self, id):
        """RPA-Aufgabe abbrechen

        POST /api/v1/automation/runs/{id}/cancel"""
        return self._request("POST", "/api/v1/automation/runs/" + _q(id) + "/cancel", None, None)

    def post_automation_runs_id_debug_run(self, id, body):
        """Angehaltenen Debug-Testlauf fortsetzen

        POST /api/v1/automation/runs/{id}/debug/run"""
        return self._request("POST", "/api/v1/automation/runs/" + _q(id) + "/debug/run", None, body)

    def post_automation_runs_id_pause(self, id):
        """RPA-Aufgabe nach dem aktuellen Schritt pausieren

        POST /api/v1/automation/runs/{id}/pause"""
        return self._request("POST", "/api/v1/automation/runs/" + _q(id) + "/pause", None, None)

    def post_automation_runs_id_resume(self, id, *, confirm_browser_state=None, restore_browser_state=None):
        """Pausierte oder sicher unterbrochene RPA-Aufgabe fortsetzen

        POST /api/v1/automation/runs/{id}/resume"""
        return self._request("POST", "/api/v1/automation/runs/" + _q(id) + "/resume", {"confirm_browser_state": confirm_browser_state, "restore_browser_state": restore_browser_state}, None)

    def post_automation_schedule_preview(self, body):
        """Die nächsten fünf Startzeiten eines RPA-Zeitplans berechnen

        POST /api/v1/automation/schedule/preview"""
        return self._request("POST", "/api/v1/automation/schedule/preview", None, body)

    def get_automation_shares(self):
        """Lokale Ablauffreigaben auflisten

        GET /api/v1/automation/shares"""
        return self._request("GET", "/api/v1/automation/shares", None, None)

    def post_automation_shares(self, body):
        """Verschlüsselten Freigabecode mit Ablauf und Abruflimit erzeugen

        POST /api/v1/automation/shares"""
        return self._request("POST", "/api/v1/automation/shares", None, body)

    def post_automation_shares_import(self, body):
        """Vorbereitetes Freigabepaket als neue Abläufe importieren

        POST /api/v1/automation/shares/import"""
        return self._request("POST", "/api/v1/automation/shares/import", None, body)

    def post_automation_shares_redeem(self, body):
        """Freigabecode einmal abrufen und Importvorschau erstellen

        POST /api/v1/automation/shares/redeem"""
        return self._request("POST", "/api/v1/automation/shares/redeem", None, body)

    def delete_automation_shares_id(self, id):
        """Ablauffreigabe widerrufen

        DELETE /api/v1/automation/shares/{id}"""
        return self._request("DELETE", "/api/v1/automation/shares/" + _q(id), None, None)

    def get_automation_synchronizer(self):
        """Synchronizer-Status

        GET /api/v1/automation/synchronizer"""
        return self._request("GET", "/api/v1/automation/synchronizer", None, None)

    def patch_automation_synchronizer_options(self, body):
        """Synchronizer-Optionen ändern

        PATCH /api/v1/automation/synchronizer/options"""
        return self._request("PATCH", "/api/v1/automation/synchronizer/options", None, body)

    def post_automation_synchronizer_pause(self):
        """Live-Synchronisierung pausieren; Verbindungen und Tab-Zuordnung bleiben bestehen

        POST /api/v1/automation/synchronizer/pause"""
        return self._request("POST", "/api/v1/automation/synchronizer/pause", None, None)

    def get_automation_synchronizer_profiles(self):
        """Steuerzugang der geöffneten Profile für den Synchronizer

        GET /api/v1/automation/synchronizer/profiles"""
        return self._request("GET", "/api/v1/automation/synchronizer/profiles", None, None)

    def post_automation_synchronizer_resume(self):
        """Pausierte Live-Synchronisierung fortsetzen

        POST /api/v1/automation/synchronizer/resume"""
        return self._request("POST", "/api/v1/automation/synchronizer/resume", None, None)

    def post_automation_synchronizer_source(self, body):
        """Steuernden Browser im laufenden Betrieb wechseln

        POST /api/v1/automation/synchronizer/source"""
        return self._request("POST", "/api/v1/automation/synchronizer/source", None, body)

    def post_automation_synchronizer_start(self, body):
        """Live-Synchronisierung starten

        POST /api/v1/automation/synchronizer/start"""
        return self._request("POST", "/api/v1/automation/synchronizer/start", None, body)

    def post_automation_synchronizer_stop(self):
        """Live-Synchronisierung stoppen

        POST /api/v1/automation/synchronizer/stop"""
        return self._request("POST", "/api/v1/automation/synchronizer/stop", None, None)

    def post_automation_synchronizer_tabs(self, body):
        """Gemeinsame Tab-Befehle ausführen

        POST /api/v1/automation/synchronizer/tabs"""
        return self._request("POST", "/api/v1/automation/synchronizer/tabs", None, body)

    def post_automation_synchronizer_text(self, body):
        """Text oder Zufallszahlen auf synchronisierte Fenster verteilen

        POST /api/v1/automation/synchronizer/text"""
        return self._request("POST", "/api/v1/automation/synchronizer/text", None, body)

    def get_automation_templates(self):
        """Öffentlicher RPA-Vorlagenkatalog mit lokalem Rückfall

        GET /api/v1/automation/templates"""
        return self._request("GET", "/api/v1/automation/templates", None, None)

    def post_automation_test_run(self, body, *, debug=None, start_step=None):
        """RPA-Entwurf ohne Speicherung testen

        POST /api/v1/automation/test/run"""
        return self._request("POST", "/api/v1/automation/test/run", {"debug": debug, "start_step": start_step}, body)

    def post_automation_uploads(self, body):
        """Upload-Datei verschlüsselt für einen RPA-Ablauf speichern

        POST /api/v1/automation/uploads"""
        return self._request("POST", "/api/v1/automation/uploads", None, body)

    def get_automation_workflows(self):
        """Gespeicherte RPA-Abläufe

        GET /api/v1/automation/workflows"""
        return self._request("GET", "/api/v1/automation/workflows", None, None)

    def post_automation_workflows(self, body, *, operation_id=None):
        """RPA-Ablauf speichern

        POST /api/v1/automation/workflows"""
        return self._request("POST", "/api/v1/automation/workflows", {"operation_id": operation_id}, body)

    def post_automation_workflows_validate(self, body):
        """Ablauf und JavaScript-Syntax ohne Speicherung oder Ausführung prüfen

        POST /api/v1/automation/workflows/validate"""
        return self._request("POST", "/api/v1/automation/workflows/validate", None, body)

    def get_automation_workflows_id(self, id):
        """Ablauf mit aktuellem Versionsstand lesen

        GET /api/v1/automation/workflows/{id}"""
        return self._request("GET", "/api/v1/automation/workflows/" + _q(id), None, None)

    def put_automation_workflows_id(self, id, body, *, operation_id=None):
        """RPA-Ablauf ändern

        PUT /api/v1/automation/workflows/{id}"""
        return self._request("PUT", "/api/v1/automation/workflows/" + _q(id), {"operation_id": operation_id}, body)

    def delete_automation_workflows_id(self, id):
        """RPA-Ablauf löschen

        DELETE /api/v1/automation/workflows/{id}"""
        return self._request("DELETE", "/api/v1/automation/workflows/" + _q(id), None, None)

    def get_automation_workflows_id_code(self, id, *, language=None):
        """Ablauf als Playwright-Code ausgeben

        GET /api/v1/automation/workflows/{id}/code"""
        return self._request("GET", "/api/v1/automation/workflows/" + _q(id) + "/code", {"language": language}, None)

    def post_automation_workflows_id_copy(self, id, body):
        """Ablauf oder eigene Vorlage kopieren

        POST /api/v1/automation/workflows/{id}/copy"""
        return self._request("POST", "/api/v1/automation/workflows/" + _q(id) + "/copy", None, body)

    def post_automation_workflows_id_profiles_run(self, id, body, *, operation_id=None):
        """RPA-Aufgabe einmalig auf mehreren Profilen starten; gespeicherte Zuordnung bleibt erhalten

        POST /api/v1/automation/workflows/{id}/profiles/run"""
        return self._request("POST", "/api/v1/automation/workflows/" + _q(id) + "/profiles/run", {"operation_id": operation_id}, body)

    def post_automation_workflows_id_profiles_profileid_run(self, id, profile_id, *, operation_id=None):
        """RPA-Aufgabe einmalig auf einem Profil starten; gespeicherte Zuordnung bleibt erhalten

        POST /api/v1/automation/workflows/{id}/profiles/{profileId}/run"""
        return self._request("POST", "/api/v1/automation/workflows/" + _q(id) + "/profiles/" + _q(profile_id) + "/run", {"operation_id": operation_id}, None)

    def post_automation_workflows_id_run(self, id, *, operation_id=None):
        """RPA-Aufgabe starten; dieselbe operation_id startet nur einmal

        POST /api/v1/automation/workflows/{id}/run"""
        return self._request("POST", "/api/v1/automation/workflows/" + _q(id) + "/run", {"operation_id": operation_id}, None)

    def patch_automation_workflows_id_steps(self, id, body):
        """Schritte atomar mit Versionsprüfung einfügen, ersetzen oder entfernen

        PATCH /api/v1/automation/workflows/{id}/steps"""
        return self._request("PATCH", "/api/v1/automation/workflows/" + _q(id) + "/steps", None, body)

    def get_automation_workflows_id_versions(self, id):
        """Gespeicherte Ablaufversionen auflisten

        GET /api/v1/automation/workflows/{id}/versions"""
        return self._request("GET", "/api/v1/automation/workflows/" + _q(id) + "/versions", None, None)

    def get_automation_workflows_id_versions_versionid(self, id, version_id):
        """Gespeicherte Ablaufversion lesen

        GET /api/v1/automation/workflows/{id}/versions/{versionId}"""
        return self._request("GET", "/api/v1/automation/workflows/" + _q(id) + "/versions/" + _q(version_id), None, None)

    def post_automation_workflows_id_versions_versionid_restore(self, id, version_id, body, *, operation_id=None):
        """Ablaufversion mit Versionsprüfung wiederherstellen und Zeitplan deaktivieren

        POST /api/v1/automation/workflows/{id}/versions/{versionId}/restore"""
        return self._request("POST", "/api/v1/automation/workflows/" + _q(id) + "/versions/" + _q(version_id) + "/restore", {"operation_id": operation_id}, body)

    def get_backups(self):
        """Datenbanksicherungen (täglich, vor Migrationen, vor Massenänderungen)

        GET /api/v1/backups"""
        return self._request("GET", "/api/v1/backups", None, None)

    def post_backups_db(self):
        """Datenbank jetzt sichern (VACUUM INTO)

        POST /api/v1/backups/db"""
        return self._request("POST", "/api/v1/backups/db", None, None)

    def get_backups_full(self):
        """Einstellungen und Stand des verschlüsselten Vollbackups (.adbbackup) und der Prüfung

        GET /api/v1/backups/full"""
        return self._request("GET", "/api/v1/backups/full", None, None)

    def post_backups_full(self, body):
        """Vollbackup jetzt erstellen: alle Profile portabel, Proxys, Gruppen, Tags, Erweiterungsbibliothek und RPA-Abläufe; verschlüsselt, geprüft und erst dann in den Zielordner verschoben

        POST /api/v1/backups/full"""
        return self._request("POST", "/api/v1/backups/full", None, body)

    def put_backups_full_settings(self, body):
        """Zeitplan, Zielordner und gespeichertes Passwort für Vollbackups festlegen (Passwort liegt dann im Tresor)

        PUT /api/v1/backups/full/settings"""
        return self._request("PUT", "/api/v1/backups/full/settings", None, body)

    def delete_backups_restore_pending(self):
        """Vorgemerkte Wiederherstellung verwerfen

        DELETE /api/v1/backups/restore-pending"""
        return self._request("DELETE", "/api/v1/backups/restore-pending", None, None)

    def post_backups_verify(self, body):
        """Sicherungen prüfen: neueste Datenbanksicherung (integrity_check an einer Kopie) und neuestes Vollbackup entschlüsseln und Prüfsummen vergleichen, ohne etwas einzuspielen

        POST /api/v1/backups/verify"""
        return self._request("POST", "/api/v1/backups/verify", None, body)

    def delete_backups_id(self, id):
        """Sicherung löschen

        DELETE /api/v1/backups/{id}"""
        return self._request("DELETE", "/api/v1/backups/" + _q(id), None, None)

    def post_backups_id_restore(self, id):
        """Wiederherstellung vormerken: Die Sicherung wird geprüft und beim nächsten Core-Start eingespielt; der aktuelle Stand wird vorher gesichert

        POST /api/v1/backups/{id}/restore"""
        return self._request("POST", "/api/v1/backups/" + _q(id) + "/restore", None, None)

    def get_batch_operations(self):
        """Eigene gespeicherte Profilaufträge

        GET /api/v1/batch-operations"""
        return self._request("GET", "/api/v1/batch-operations", None, None)

    def get_batch_operations_id(self, id):
        """Fortschritt eines eigenen Profilauftrags

        GET /api/v1/batch-operations/{id}"""
        return self._request("GET", "/api/v1/batch-operations/" + _q(id), None, None)

    def post_batch_operations_id_cancel(self, id):
        """Noch nicht begonnene Profilaktionen abbrechen

        POST /api/v1/batch-operations/{id}/cancel"""
        return self._request("POST", "/api/v1/batch-operations/" + _q(id) + "/cancel", None, None)

    def get_batch_operations_id_request(self, id):
        """Eigene Auftragsparameter zur geprüften Wiederaufnahme

        GET /api/v1/batch-operations/{id}/request"""
        return self._request("GET", "/api/v1/batch-operations/" + _q(id) + "/request", None, None)

    def post_bookmarks_parse(self, body):
        """Lesezeichen aus Zeilen („Ordner::Name::URL“, „Name::URL“, „URL“) oder HTML-Lesezeichendatei lesen

        POST /api/v1/bookmarks/parse"""
        return self._request("POST", "/api/v1/bookmarks/parse", None, body)

    def post_cookies_convert(self, body):
        """Cookie-Formate umwandeln und prüfen, ohne ein Profil zu ändern

        POST /api/v1/cookies/convert"""
        return self._request("POST", "/api/v1/cookies/convert", None, body)

    def get_displays(self):
        """Aktuelle Bildschirme des Managers mit Arbeitsbereichen in geräteunabhängigen Pixeln und Skalierung abrufen

        GET /api/v1/displays"""
        return self._request("GET", "/api/v1/displays", None, None)

    def get_editor_drafts_kind_id(self, kind, id):
        """Eigenen verschlüsselten Entwurf lesen

        GET /api/v1/editor-drafts/{kind}/{id}"""
        return self._request("GET", "/api/v1/editor-drafts/" + _q(kind) + "/" + _q(id), None, None)

    def put_editor_drafts_kind_id(self, kind, id, body):
        """Eigenen Entwurf mit Versionsprüfung sichern

        PUT /api/v1/editor-drafts/{kind}/{id}"""
        return self._request("PUT", "/api/v1/editor-drafts/" + _q(kind) + "/" + _q(id), None, body)

    def delete_editor_drafts_kind_id(self, kind, id, *, scope, revision):
        """Eigenen Entwurf mit Versionsprüfung verwerfen

        DELETE /api/v1/editor-drafts/{kind}/{id}"""
        return self._request("DELETE", "/api/v1/editor-drafts/" + _q(kind) + "/" + _q(id), {"scope": scope, "revision": revision}, None)

    def get_events_history(self, *, after=None, limit=None):
        """Verpasste Ereignisse der letzten Stunde nachholen

        GET /api/v1/events/history"""
        return self._request("GET", "/api/v1/events/history", {"after": after, "limit": limit}, None)

    def get_extension_assignments(self, *, engine):
        """Gruppen und Profile für eine Erweiterungszuweisung

        GET /api/v1/extension-assignments"""
        return self._request("GET", "/api/v1/extension-assignments", {"engine": engine}, None)

    def get_extension_defaults(self, *, engine=None):
        """Standard-Erweiterungen und Einrichtungsvorlagen anzeigen

        GET /api/v1/extension-defaults"""
        return self._request("GET", "/api/v1/extension-defaults", {"engine": engine}, None)

    def put_extension_defaults_id(self, id, body):
        """Standard einer Erweiterung für neue Profile ändern

        PUT /api/v1/extension-defaults/{id}"""
        return self._request("PUT", "/api/v1/extension-defaults/" + _q(id), None, body)

    def post_extension_defaults_id_capture(self, id, body):
        """Einrichtung aus einem vorhandenen Profil übernehmen

        POST /api/v1/extension-defaults/{id}/capture"""
        return self._request("POST", "/api/v1/extension-defaults/" + _q(id) + "/capture", None, body)

    def post_extension_defaults_id_setup(self, id):
        """Getrenntes Browserfenster zum Einrichten einer Erweiterung öffnen

        POST /api/v1/extension-defaults/{id}/setup"""
        return self._request("POST", "/api/v1/extension-defaults/" + _q(id) + "/setup", None, None)

    def delete_extension_defaults_id_setup_setupid(self, id, setup_id):
        """Einrichtungsfenster ohne Übernahme schließen

        DELETE /api/v1/extension-defaults/{id}/setup/{setupId}"""
        return self._request("DELETE", "/api/v1/extension-defaults/" + _q(id) + "/setup/" + _q(setup_id), None, None)

    def post_extension_defaults_id_setup_setupid_capture(self, id, setup_id):
        """Einrichtung aus dem getrennten Browserfenster speichern

        POST /api/v1/extension-defaults/{id}/setup/{setupId}/capture"""
        return self._request("POST", "/api/v1/extension-defaults/" + _q(id) + "/setup/" + _q(setup_id) + "/capture", None, None)

    def get_extension_defaults_id_sources(self, id):
        """Verfügbare Quellprofile für eine Einrichtungsvorlage anzeigen

        GET /api/v1/extension-defaults/{id}/sources"""
        return self._request("GET", "/api/v1/extension-defaults/" + _q(id) + "/sources", None, None)

    def delete_extension_defaults_id_template(self, id):
        """Gespeicherte Einrichtungsvorlage entfernen

        DELETE /api/v1/extension-defaults/{id}/template"""
        return self._request("DELETE", "/api/v1/extension-defaults/" + _q(id) + "/template", None, None)

    def get_extension_sets(self, *, engine=None):
        """Erweiterungssätze

        GET /api/v1/extension-sets"""
        return self._request("GET", "/api/v1/extension-sets", {"engine": engine}, None)

    def post_extension_sets(self, body):
        """Erweiterungssatz anlegen (höchstens 20 Erweiterungen)

        POST /api/v1/extension-sets"""
        return self._request("POST", "/api/v1/extension-sets", None, body)

    def post_extension_sets_unassign(self, body):
        """Zuweisung von Erweiterungssätzen entfernen

        POST /api/v1/extension-sets/unassign"""
        return self._request("POST", "/api/v1/extension-sets/unassign", None, body)

    def patch_extension_sets_id(self, id, body):
        """Erweiterungssatz ändern

        PATCH /api/v1/extension-sets/{id}"""
        return self._request("PATCH", "/api/v1/extension-sets/" + _q(id), None, body)

    def delete_extension_sets_id(self, id):
        """Erweiterungssatz löschen; Profile verlieren die Zuweisung

        DELETE /api/v1/extension-sets/{id}"""
        return self._request("DELETE", "/api/v1/extension-sets/" + _q(id), None, None)

    def post_extension_sets_id_assign(self, id, body):
        """Satz Profilen zuweisen: Auswahl, Gruppe, Tag oder alle (nur Profile desselben Kerns)

        POST /api/v1/extension-sets/{id}/assign"""
        return self._request("POST", "/api/v1/extension-sets/" + _q(id) + "/assign", None, body)

    def get_extensions(self, *, engine=None):
        """Erweiterungsbibliothek (Chromium und Firefox getrennt)

        GET /api/v1/extensions"""
        return self._request("GET", "/api/v1/extensions", {"engine": engine}, None)

    def post_extensions(self, body):
        """Erweiterung hinzufügen: Store-Adresse (Chrome Web Store, addons.mozilla.org), CRX/ZIP/XPI-Datei oder entpackter Ordner

        POST /api/v1/extensions"""
        return self._request("POST", "/api/v1/extensions", None, body)

    def get_extensions_policy(self):
        """Aktuelle Erweiterungsrichtlinie abrufen

        GET /api/v1/extensions/policy"""
        return self._request("GET", "/api/v1/extensions/policy", None, None)

    def put_extensions_policy(self, body):
        """Verwaltete Erweiterungsrichtlinie ein- oder ausschalten

        PUT /api/v1/extensions/policy"""
        return self._request("PUT", "/api/v1/extensions/policy", None, body)

    def get_extensions_store_metadata(self, *, engine=None):
        """Store-Versionen und Veröffentlichungsdaten ohne Paketdownload abrufen

        GET /api/v1/extensions/store-metadata"""
        return self._request("GET", "/api/v1/extensions/store-metadata", {"engine": engine}, None)

    def post_extensions_versions_id_reinspect(self, id):
        """Erweiterungsversion erneut auf Sicherheits- und Manifestmerkmale prüfen

        POST /api/v1/extensions/versions/{id}/reinspect"""
        return self._request("POST", "/api/v1/extensions/versions/" + _q(id) + "/reinspect", None, None)

    def post_extensions_versions_id_review(self, id, body):
        """Erweiterungsversion freigeben oder Freigabe widerrufen

        POST /api/v1/extensions/versions/{id}/review"""
        return self._request("POST", "/api/v1/extensions/versions/" + _q(id) + "/review", None, body)

    def patch_extensions_id(self, id, body):
        """Name oder Update-Modus (automatisch, manuell, gesperrt) ändern

        PATCH /api/v1/extensions/{id}"""
        return self._request("PATCH", "/api/v1/extensions/" + _q(id), None, body)

    def delete_extensions_id(self, id):
        """Erweiterung aus Bibliothek und Sätzen entfernen (nicht bei laufenden Profilen)

        DELETE /api/v1/extensions/{id}"""
        return self._request("DELETE", "/api/v1/extensions/" + _q(id), None, None)

    def get_extensions_id_groups(self, id):
        """Dauerhafte Gruppenzuordnung einer Erweiterung

        GET /api/v1/extensions/{id}/groups"""
        return self._request("GET", "/api/v1/extensions/" + _q(id) + "/groups", None, None)

    def put_extensions_id_groups(self, id, body):
        """Gruppenzuordnung atomar ändern; gilt auch für neue Profile und beim nächsten Start

        PUT /api/v1/extensions/{id}/groups"""
        return self._request("PUT", "/api/v1/extensions/" + _q(id) + "/groups", None, body)

    def get_extensions_id_profiles(self, id):
        """Profile, die eine Erweiterung verwenden, mit dem Zeitpunkt der Zuweisung

        GET /api/v1/extensions/{id}/profiles"""
        return self._request("GET", "/api/v1/extensions/" + _q(id) + "/profiles", None, None)

    def post_extensions_id_update(self, id):
        """Neue Version aus dem Store laden

        POST /api/v1/extensions/{id}/update"""
        return self._request("POST", "/api/v1/extensions/" + _q(id) + "/update", None, None)

    def get_fingerprint_options(self, *, engine=None, os=None, engine_version=None):
        """Erlaubte Fingerprint-Felder und Werte für Kern und Betriebssystem auflisten

        GET /api/v1/fingerprint/options"""
        return self._request("GET", "/api/v1/fingerprint/options", {"engine": engine, "os": os, "engine_version": engine_version}, None)

    def post_fingerprint_preview(self, body):
        """Fingerprint-Entwurf erzeugen und prüfen, ohne ein Profil zu speichern

        POST /api/v1/fingerprint/preview"""
        return self._request("POST", "/api/v1/fingerprint/preview", None, body)

    def get_geo(self):
        """Zustand der lokalen IP-Geo-Datenbank

        GET /api/v1/geo"""
        return self._request("GET", "/api/v1/geo", None, None)

    def post_geo_lookup(self, body):
        """Land für eine IP-Adresse über die lokale IP-Geo-Datenbank nachschlagen

        POST /api/v1/geo/lookup"""
        return self._request("POST", "/api/v1/geo/lookup", None, body)

    def post_geo_update(self):
        """IP-Geo-Datenbank (DB-IP Lite, CC BY 4.0) herunterladen oder aktualisieren

        POST /api/v1/geo/update"""
        return self._request("POST", "/api/v1/geo/update", None, None)

    def get_groups(self):
        """Gruppen mit Profilanzahl

        GET /api/v1/groups"""
        return self._request("GET", "/api/v1/groups", None, None)

    def post_groups(self, body, *, operation_id=None):
        """Gruppe anlegen

        POST /api/v1/groups"""
        return self._request("POST", "/api/v1/groups", {"operation_id": operation_id}, body)

    def put_groups_order(self, body):
        """Reihenfolge aller Gruppen speichern

        PUT /api/v1/groups/order"""
        return self._request("PUT", "/api/v1/groups/order", None, body)

    def get_groups_id(self, id):
        """Gruppe abrufen

        GET /api/v1/groups/{id}"""
        return self._request("GET", "/api/v1/groups/" + _q(id), None, None)

    def patch_groups_id(self, id, body, *, operation_id=None):
        """Gruppe ändern

        PATCH /api/v1/groups/{id}"""
        return self._request("PATCH", "/api/v1/groups/" + _q(id), {"operation_id": operation_id}, body)

    def delete_groups_id(self, id, *, mode=None, target_group_id=None):
        """Gruppe löschen; Profile werden verschoben oder in den Papierkorb gelegt, nie endgültig gelöscht

        DELETE /api/v1/groups/{id}"""
        return self._request("DELETE", "/api/v1/groups/" + _q(id), {"mode": mode, "target_group_id": target_group_id}, None)

    def get_groups_id_accounts(self, id):
        """Gemeinsame Konten einer Gruppe ohne Geheimnisse

        GET /api/v1/groups/{id}/accounts"""
        return self._request("GET", "/api/v1/groups/" + _q(id) + "/accounts", None, None)

    def post_groups_id_accounts(self, id, body):
        """Gemeinsames Gruppenkonto anlegen

        POST /api/v1/groups/{id}/accounts"""
        return self._request("POST", "/api/v1/groups/" + _q(id) + "/accounts", None, body)

    def post_groups_id_accounts_browser_import(self, id, body):
        """Bestätigte Browser-Passwörter in den gewählten Gruppentresor importieren

        POST /api/v1/groups/{id}/accounts/browser-import"""
        return self._request("POST", "/api/v1/groups/" + _q(id) + "/accounts/browser-import", None, body)

    def post_groups_id_accounts_browser_import_preview(self, id, body):
        """Browser-Passwort-CSV ohne Geheimnisse vorprüfen

        POST /api/v1/groups/{id}/accounts/browser-import/preview"""
        return self._request("POST", "/api/v1/groups/" + _q(id) + "/accounts/browser-import/preview", None, body)

    def post_groups_id_accounts_export(self, id, body):
        """Gruppenkonten einschließlich Passwörtern und TOTP-Schlüsseln exportieren (mit Passwort AES-256-GCM + Argon2id verschlüsselt)

        POST /api/v1/groups/{id}/accounts/export"""
        return self._request("POST", "/api/v1/groups/" + _q(id) + "/accounts/export", None, body)

    def post_groups_id_accounts_import(self, id, body):
        """Gruppenkonten importieren (Klartext oder AES-256-GCM + Argon2id verschlüsselt); bestehende Namen mit identischer Adresse und Benutzer bleiben erhalten

        POST /api/v1/groups/{id}/accounts/import"""
        return self._request("POST", "/api/v1/groups/" + _q(id) + "/accounts/import", None, body)

    def patch_groups_id_accounts_accountid(self, id, account_id, body):
        """Gemeinsames Gruppenkonto ändern

        PATCH /api/v1/groups/{id}/accounts/{accountId}"""
        return self._request("PATCH", "/api/v1/groups/" + _q(id) + "/accounts/" + _q(account_id), None, body)

    def delete_groups_id_accounts_accountid(self, id, account_id):
        """Gemeinsames Gruppenkonto und seine Geheimnisse entfernen

        DELETE /api/v1/groups/{id}/accounts/{accountId}"""
        return self._request("DELETE", "/api/v1/groups/" + _q(id) + "/accounts/" + _q(account_id), None, None)

    def get_groups_id_accounts_accountid_password(self, id, account_id):
        """Gruppenkonto-Passwort protokolliert abrufen

        GET /api/v1/groups/{id}/accounts/{accountId}/password"""
        return self._request("GET", "/api/v1/groups/" + _q(id) + "/accounts/" + _q(account_id) + "/password", None, None)

    def get_groups_id_accounts_accountid_totp(self, id, account_id):
        """2FA-Code eines Gruppenkontos abrufen

        GET /api/v1/groups/{id}/accounts/{accountId}/totp"""
        return self._request("GET", "/api/v1/groups/" + _q(id) + "/accounts/" + _q(account_id) + "/totp", None, None)

    def get_groups_id_browser_vault(self, id):
        """Lokale Freigabe der Browser-Tresorerweiterung

        GET /api/v1/groups/{id}/browser-vault"""
        return self._request("GET", "/api/v1/groups/" + _q(id) + "/browser-vault", None, None)

    def put_groups_id_browser_vault(self, id, body):
        """Browser-Tresorerweiterung für diese Gruppe auf diesem Gerät freigeben

        PUT /api/v1/groups/{id}/browser-vault"""
        return self._request("PUT", "/api/v1/groups/" + _q(id) + "/browser-vault", None, body)

    def get_import_competitor_jobs_jobid(self, job_id, *, include_items=None, items_limit=None, items_offset=None):
        """Fortschritt und Ergebnis eines Migrationsauftrags abrufen

        GET /api/v1/import/competitor/jobs/{jobId}"""
        return self._request("GET", "/api/v1/import/competitor/jobs/" + _q(job_id), {"include_items": include_items, "items_limit": items_limit, "items_offset": items_offset}, None)

    def post_import_competitor_jobs_jobid_cancel(self, job_id):
        """Laufenden Migrationsauftrag kooperativ abbrechen

        POST /api/v1/import/competitor/jobs/{jobId}/cancel"""
        return self._request("POST", "/api/v1/import/competitor/jobs/" + _q(job_id) + "/cancel", None, None)

    def post_import_competitor_preview(self, body):
        """1-Klick-Anbieter-Migration prüfen (AdsPower, Dolphin Anty, GoLogin, Octo Browser, Multilogin X, MoreLogin, Undetectable, Nstbrowser, Incogniton, ixBrowser)

        POST /api/v1/import/competitor/preview"""
        return self._request("POST", "/api/v1/import/competitor/preview", None, body)

    def post_import_competitor_run(self, body):
        """1-Klick-Anbieter-Migration starten (asynchroner Auftrag mit Fortschritt und Abbruch)

        POST /api/v1/import/competitor/run"""
        return self._request("POST", "/api/v1/import/competitor/run", None, body)

    def get_input_requests(self, *, open=None):
        """Rückfragen und Bestätigungen von KI-Zugängen auflisten

        GET /api/v1/input-requests"""
        return self._request("GET", "/api/v1/input-requests", {"open": open}, None)

    def post_input_requests_id_answer(self, id, body):
        """Rückfrage beantworten oder ablehnen

        POST /api/v1/input-requests/{id}/answer"""
        return self._request("POST", "/api/v1/input-requests/" + _q(id) + "/answer", None, body)

    def get_kernels(self):
        """Installierte Browserkerne

        GET /api/v1/kernels"""
        return self._request("GET", "/api/v1/kernels", None, None)

    def get_kernels_candidates(self):
        """Gefundene, noch nicht registrierte Browser-Installationen auf diesem Rechner

        GET /api/v1/kernels/candidates"""
        return self._request("GET", "/api/v1/kernels/candidates", None, None)

    def post_kernels_install(self, body):
        """Kern-Paket (ZIP aus kern-chromium mit build-info.json) in die Datenwurzel installieren; eigene Kerne unterstützen den Fingerprint

        POST /api/v1/kernels/install"""
        return self._request("POST", "/api/v1/kernels/install", None, body)

    def post_kernels_local(self, body):
        """Lokal installierten Browserkern registrieren (Version wird erkannt)

        POST /api/v1/kernels/local"""
        return self._request("POST", "/api/v1/kernels/local", None, body)

    def post_kernels_prune(self, body):
        """Veraltete, von keinem Profil verwendete verwaltete Browserkerne aufräumen

        POST /api/v1/kernels/prune"""
        return self._request("POST", "/api/v1/kernels/prune", None, body)

    def get_kernels_updates(self):
        """Status und signierte verfügbare Kernel-Updates

        GET /api/v1/kernels/updates"""
        return self._request("GET", "/api/v1/kernels/updates", None, None)

    def post_kernels_updates_bootstrap(self):
        """Fehlende Chromium- und Firefox-Kerne im Hintergrund installieren

        POST /api/v1/kernels/updates/bootstrap"""
        return self._request("POST", "/api/v1/kernels/updates/bootstrap", None, None)

    def post_kernels_updates_check(self):
        """Signiertes Kernel-Manifest laden und prüfen

        POST /api/v1/kernels/updates/check"""
        return self._request("POST", "/api/v1/kernels/updates/check", None, None)

    def post_kernels_updates_install(self, body):
        """Signierten Kernel herunterladen, prüfen und installieren

        POST /api/v1/kernels/updates/install"""
        return self._request("POST", "/api/v1/kernels/updates/install", None, body)

    def post_kernels_updates_provision(self, body):
        """Browserkern in die Downloadwarteschlange aufnehmen

        POST /api/v1/kernels/updates/provision"""
        return self._request("POST", "/api/v1/kernels/updates/provision", None, body)

    def put_kernels_updates_settings(self, body):
        """Automatische Prüfung auf Kernel-Updates einstellen

        PUT /api/v1/kernels/updates/settings"""
        return self._request("PUT", "/api/v1/kernels/updates/settings", None, body)

    def delete_kernels_id(self, id):
        """Kern entfernen (lokal registrierte Kerne: nur die Registrierung; installierte Kern-Pakete: auch die Dateien)

        DELETE /api/v1/kernels/{id}"""
        return self._request("DELETE", "/api/v1/kernels/" + _q(id), None, None)

    def get_mailboxes(self):
        """Gespeicherte IMAP-Postfächer auflisten, ohne Passwörter

        GET /api/v1/mailboxes"""
        return self._request("GET", "/api/v1/mailboxes", None, None)

    def post_mailboxes(self, body):
        """IMAP-Postfach speichern

        POST /api/v1/mailboxes"""
        return self._request("POST", "/api/v1/mailboxes", None, body)

    def patch_mailboxes_id(self, id, body):
        """IMAP-Postfach ändern

        PATCH /api/v1/mailboxes/{id}"""
        return self._request("PATCH", "/api/v1/mailboxes/" + _q(id), None, body)

    def delete_mailboxes_id(self, id):
        """IMAP-Postfach löschen

        DELETE /api/v1/mailboxes/{id}"""
        return self._request("DELETE", "/api/v1/mailboxes/" + _q(id), None, None)

    def post_mailboxes_id_messages(self, id, body):
        """E-Mails, Bestätigungscode oder Bestätigungslink aus einem Postfach lesen

        POST /api/v1/mailboxes/{id}/messages"""
        return self._request("POST", "/api/v1/mailboxes/" + _q(id) + "/messages", None, body)

    def get_maintenance_orphans(self):
        """Unbekannte Profilordner: Ordner im Profilbereich ohne Datenbankeintrag (z. B. nach Wiederherstellung einer älteren Datenbanksicherung)

        GET /api/v1/maintenance/orphans"""
        return self._request("GET", "/api/v1/maintenance/orphans", None, None)

    def post_maintenance_orphans_delete(self, body):
        """Unbekannte Profilordner endgültig löschen (confirm_count muss der Anzahl entsprechen)

        POST /api/v1/maintenance/orphans/delete"""
        return self._request("POST", "/api/v1/maintenance/orphans/delete", None, body)

    def post_maintenance_orphans_import(self, body):
        """Unbekannte Profilordner über profile.json wieder als Profile aufnehmen (Nr. und Kurz-ID bleiben, wenn frei; Geheimnisse müssen neu gesetzt werden)

        POST /api/v1/maintenance/orphans/import"""
        return self._request("POST", "/api/v1/maintenance/orphans/import", None, body)

    def get_profile_templates(self):
        """Benannte Vorlagen für neue Profile („Mehrere erstellen“, quick-create mit template_id)

        GET /api/v1/profile-templates"""
        return self._request("GET", "/api/v1/profile-templates", None, None)

    def post_profile_templates(self, body, *, operation_id=None):
        """Vorlage anlegen (Felder wie beim Anlegen eines Profils, ohne Name, Proxy und Konten)

        POST /api/v1/profile-templates"""
        return self._request("POST", "/api/v1/profile-templates", {"operation_id": operation_id}, body)

    def post_profile_templates_from_profile(self, body):
        """Vorlage aus den Einstellungen eines Profils erzeugen (ohne Name, Notiz, Fingerabdruck, Proxy, Konten)

        POST /api/v1/profile-templates/from-profile"""
        return self._request("POST", "/api/v1/profile-templates/from-profile", None, body)

    def put_profile_templates_order(self, body):
        """Reihenfolge aller Vorlagen speichern

        PUT /api/v1/profile-templates/order"""
        return self._request("PUT", "/api/v1/profile-templates/order", None, body)

    def put_profile_templates_id(self, id, body):
        """Vorlage ändern

        PUT /api/v1/profile-templates/{id}"""
        return self._request("PUT", "/api/v1/profile-templates/" + _q(id), None, body)

    def delete_profile_templates_id(self, id):
        """Vorlage löschen

        DELETE /api/v1/profile-templates/{id}"""
        return self._request("DELETE", "/api/v1/profile-templates/" + _q(id), None, None)

    def get_profile_views(self):
        """Gespeicherte Profilansichten auflisten

        GET /api/v1/profile-views"""
        return self._request("GET", "/api/v1/profile-views", None, None)

    def post_profile_views(self, body):
        """Gespeicherte Profilansicht anlegen

        POST /api/v1/profile-views"""
        return self._request("POST", "/api/v1/profile-views", None, body)

    def get_profile_views_id(self, id):
        """Gespeicherte Profilansicht lesen

        GET /api/v1/profile-views/{id}"""
        return self._request("GET", "/api/v1/profile-views/" + _q(id), None, None)

    def put_profile_views_id(self, id, body):
        """Gespeicherte Profilansicht mit Versionsprüfung sichern

        PUT /api/v1/profile-views/{id}"""
        return self._request("PUT", "/api/v1/profile-views/" + _q(id), None, body)

    def delete_profile_views_id(self, id, *, revision=None):
        """Gespeicherte Profilansicht löschen

        DELETE /api/v1/profile-views/{id}"""
        return self._request("DELETE", "/api/v1/profile-views/" + _q(id), {"revision": revision}, None)

    def get_profiles(self, *, include_summary=None, include_pending_rpa=None, page=None, limit=None, cursor=None, search=None, ids=None, group_id=None, tag_ids=None, tag_mode=None, exclude_tag_ids=None, status_id=None, engine=None, os=None, runtime_state=None, pinned=None, proxy_id=None, proxy_ids=None, sort=None, order=None, pinned_first=None, first_nos=None):
        """Profile suchen, filtern, sortieren und seitenweise abrufen

        GET /api/v1/profiles"""
        return self._request("GET", "/api/v1/profiles", {"include_summary": include_summary, "include_pending_rpa": include_pending_rpa, "page": page, "limit": limit, "cursor": cursor, "search": search, "ids": ids, "group_id": group_id, "tag_ids": tag_ids, "tag_mode": tag_mode, "exclude_tag_ids": exclude_tag_ids, "status_id": status_id, "engine": engine, "os": os, "runtime_state": runtime_state, "pinned": pinned, "proxy_id": proxy_id, "proxy_ids": proxy_ids, "sort": sort, "order": order, "pinned_first": pinned_first, "first_nos": first_nos}, None)

    def post_profiles(self, body):
        """Profil anlegen

        POST /api/v1/profiles"""
        return self._request("POST", "/api/v1/profiles", None, body)

    def post_profiles_batch(self, body):
        """Mehrere Profile anlegen; Ergebnis je Eintrag

        POST /api/v1/profiles/batch"""
        return self._request("POST", "/api/v1/profiles/batch", None, body)

    def patch_profiles_batch(self, body):
        """Mehrere Profile bearbeiten; nur angegebene Felder werden geändert

        PATCH /api/v1/profiles/batch"""
        return self._request("PATCH", "/api/v1/profiles/batch", None, body)

    def post_profiles_batch_assign_group(self, body):
        """Profile einer Gruppe zuordnen

        POST /api/v1/profiles/batch/assign-group"""
        return self._request("POST", "/api/v1/profiles/batch/assign-group", None, body)

    def post_profiles_batch_assign_proxy(self, body):
        """Proxys zuweisen: ein Proxy für alle, der Reihe nach oder zufällig, optional nur unbenutzte

        POST /api/v1/profiles/batch/assign-proxy"""
        return self._request("POST", "/api/v1/profiles/batch/assign-proxy", None, body)

    def post_profiles_batch_assign_tags(self, body):
        """Tags hinzufügen, entfernen oder ersetzen

        POST /api/v1/profiles/batch/assign-tags"""
        return self._request("POST", "/api/v1/profiles/batch/assign-tags", None, body)

    def post_profiles_batch_bookmarks(self, body):
        """Lesezeichen für mehrere Profile hinzufügen, ersetzen oder leeren

        POST /api/v1/profiles/batch/bookmarks"""
        return self._request("POST", "/api/v1/profiles/batch/bookmarks", None, body)

    def post_profiles_batch_clone(self, body):
        """Mehrere Profile in einem Vorgang klonen

        POST /api/v1/profiles/batch/clone"""
        return self._request("POST", "/api/v1/profiles/batch/clone", None, body)

    def post_profiles_batch_cookies(self, body):
        """Dieselben Cookies in mehrere Profile importieren: je Profil vorgemerkt und im Hintergrund über den Browser eingespielt (laufende Profile sofort)

        POST /api/v1/profiles/batch/cookies"""
        return self._request("POST", "/api/v1/profiles/batch/cookies", None, body)

    def post_profiles_batch_cookies_clear(self, body):
        """Cookies mehrerer Profile einschließlich vorgemerkter Importe löschen

        POST /api/v1/profiles/batch/cookies/clear"""
        return self._request("POST", "/api/v1/profiles/batch/cookies/clear", None, body)

    def post_profiles_batch_cookies_export(self, body):
        """Cookies mehrerer Profile lesen (höchstens 100) und als ZIP mit einer Datei je Profil zurückgeben

        POST /api/v1/profiles/batch/cookies/export"""
        return self._request("POST", "/api/v1/profiles/batch/cookies/export", None, body)

    def post_profiles_batch_delete(self, body):
        """Mehrere Profile in den Papierkorb legen; Ergebnis je Profil

        POST /api/v1/profiles/batch/delete"""
        return self._request("POST", "/api/v1/profiles/batch/delete", None, body)

    def get_profiles_by_no_no(self, no):
        """Profil über die fortlaufende Nummer abrufen

        GET /api/v1/profiles/by-no/{no}"""
        return self._request("GET", "/api/v1/profiles/by-no/" + _q(no), None, None)

    def post_profiles_export(self, body):
        """Profile als XLSX, CSV oder TXT exportieren (wieder importierbar, Spalten id/no für Aktualisierung); Passwörter nur mit secrets:read

        POST /api/v1/profiles/export"""
        return self._request("POST", "/api/v1/profiles/export", None, body)

    def post_profiles_import(self, body):
        """Profile aus Datei anlegen oder über die Spalte id aktualisieren; Ergebnis je Zeile

        POST /api/v1/profiles/import"""
        return self._request("POST", "/api/v1/profiles/import", None, body)

    def post_profiles_import_preview(self, body):
        """Profil-Import prüfen (CSV, XLSX, TXT): Spaltenerkennung, Vorschau je Zeile

        POST /api/v1/profiles/import/preview"""
        return self._request("POST", "/api/v1/profiles/import/preview", None, body)

    def get_profiles_import_template(self, *, format=None):
        """Import-Vorlage mit allen Spalten (XLSX mit Blatt „Zusatzkonten“, CSV oder TXT)

        GET /api/v1/profiles/import/template"""
        return self._request("GET", "/api/v1/profiles/import/template", {"format": format}, None)

    def post_profiles_package_export(self, body):
        """Profile als verschlüsseltes .adbprofile-Paket exportieren (Argon2id + XChaCha20-Poly1305): Einstellungen, Konten, Proxy, Cookies neutral, Browserdaten ohne Cache; unterstützte Windows-DPAPI-Schlüssel werden im Paket übertragen und beim Import neu geschützt, App-Bound-Daten werden ausgelassen

        POST /api/v1/profiles/package/export"""
        return self._request("POST", "/api/v1/profiles/package/export", None, body)

    def post_profiles_package_import(self, body):
        """Profile aus einem .adbprofile-Paket oder .adbbackup-Vollbackup importieren: neue ID und Nr., Fingerprint-Seeds erhalten, Cookies über den Browser eingespielt; on_conflict: new (Standard), skip oder replace (vorhandenes Profil in den Papierkorb)

        POST /api/v1/profiles/package/import"""
        return self._request("POST", "/api/v1/profiles/package/import", None, body)

    def post_profiles_package_preview(self, body):
        """Inhalt eines .adbprofile-Pakets oder .adbbackup-Vollbackups anzeigen und bereits vorhandene Profile erkennen (ohne etwas einzuspielen)

        POST /api/v1/profiles/package/preview"""
        return self._request("POST", "/api/v1/profiles/package/preview", None, body)

    def post_profiles_quick_create(self, body):
        """Mehrere Profile nach Anzahl anlegen: Namensschema mit {NR}, {N}, {DATUM}, {LOGIN}, {ZUFALL:6}; eigener Fingerprint je Profil

        POST /api/v1/profiles/quick-create"""
        return self._request("POST", "/api/v1/profiles/quick-create", None, body)

    def get_profiles_traffic(self, *, id=None, days=None):
        """Proxy-Datenverbrauch je Profil: heute, 7 Tage, 30 Tage

        GET /api/v1/profiles/traffic"""
        return self._request("GET", "/api/v1/profiles/traffic", {"id": id, "days": days}, None)

    def get_profiles_id(self, id):
        """Profil mit Konten (Passwörter maskiert) abrufen

        GET /api/v1/profiles/{id}"""
        return self._request("GET", "/api/v1/profiles/" + _q(id), None, None)

    def patch_profiles_id(self, id, body, *, operation_id=None):
        """Profil bearbeiten; Kern und Betriebssystem sind nach der Anlage fest

        PATCH /api/v1/profiles/{id}"""
        return self._request("PATCH", "/api/v1/profiles/" + _q(id), {"operation_id": operation_id}, body)

    def delete_profiles_id(self, id, *, permanent=None):
        """Profil in den Papierkorb legen; permanent=true löscht sofort endgültig (zusätzlich trash:manage)

        DELETE /api/v1/profiles/{id}"""
        return self._request("DELETE", "/api/v1/profiles/" + _q(id), {"permanent": permanent}, None)

    def get_profiles_id_accounts(self, id):
        """Plattformkonten eines Profils (Passwörter maskiert)

        GET /api/v1/profiles/{id}/accounts"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/accounts", None, None)

    def post_profiles_id_accounts(self, id, body):
        """Plattformkonto anlegen

        POST /api/v1/profiles/{id}/accounts"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/accounts", None, body)

    def patch_profiles_id_accounts_accountid(self, id, account_id, body):
        """Plattformkonto ändern; password/totp_secret null entfernt den Wert

        PATCH /api/v1/profiles/{id}/accounts/{accountId}"""
        return self._request("PATCH", "/api/v1/profiles/" + _q(id) + "/accounts/" + _q(account_id), None, body)

    def delete_profiles_id_accounts_accountid(self, id, account_id):
        """Plattformkonto löschen

        DELETE /api/v1/profiles/{id}/accounts/{accountId}"""
        return self._request("DELETE", "/api/v1/profiles/" + _q(id) + "/accounts/" + _q(account_id), None, None)

    def get_profiles_id_accounts_accountid_password(self, id, account_id):
        """Passwort im Klartext abrufen (wird protokolliert)

        GET /api/v1/profiles/{id}/accounts/{accountId}/password"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/accounts/" + _q(account_id) + "/password", None, None)

    def get_profiles_id_accounts_accountid_totp(self, id, account_id):
        """Aktuellen 2FA-Code erzeugen

        GET /api/v1/profiles/{id}/accounts/{accountId}/totp"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/accounts/" + _q(account_id) + "/totp", None, None)

    def get_profiles_id_bookmarks(self, id):
        """Verwaltete Lesezeichen eines Profils

        GET /api/v1/profiles/{id}/bookmarks"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/bookmarks", None, None)

    def put_profiles_id_bookmarks(self, id, body, *, operation_id=None):
        """Lesezeichen ersetzen; wirksam beim nächsten Start (eigene Lesezeichen im Browser bleiben erhalten)

        PUT /api/v1/profiles/{id}/bookmarks"""
        return self._request("PUT", "/api/v1/profiles/" + _q(id) + "/bookmarks", {"operation_id": operation_id}, body)

    def post_profiles_id_browser_accounts_capture(self, id, body):
        """Ausgewählte Anmeldefelder ausdrücklich im Gruppentresor speichern

        POST /api/v1/profiles/{id}/browser-accounts/capture"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/browser-accounts/capture", None, body)

    def post_profiles_id_browser_accounts_fill(self, id, body):
        """Ausgewählte Anmeldefelder mit einem passenden Gruppenkonto ausfüllen

        POST /api/v1/profiles/{id}/browser-accounts/fill"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/browser-accounts/fill", None, body)

    def post_profiles_id_browser_accounts_inspect(self, id, body):
        """Anmeldefelder ohne Werte erfassen; Auswahl zwei Minuten gültig

        POST /api/v1/profiles/{id}/browser-accounts/inspect"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/browser-accounts/inspect", None, body)

    def get_profiles_id_browser_accounts_tabs(self, id):
        """Geöffnete HTTP-/HTTPS-Tabs für Gruppenkonten

        GET /api/v1/profiles/{id}/browser-accounts/tabs"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/browser-accounts/tabs", None, None)

    def get_profiles_id_browser_accounts_tabs_target_frames(self, id, target):
        """HTTP-/HTTPS-Dokumente des ausgewählten Tabs

        GET /api/v1/profiles/{id}/browser-accounts/tabs/{target}/frames"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/browser-accounts/tabs/" + _q(target) + "/frames", None, None)

    def delete_profiles_id_browser_accounts_ticket(self, id, ticket):
        """Temporäre Feldauswahl schließen

        DELETE /api/v1/profiles/{id}/browser-accounts/{ticket}"""
        return self._request("DELETE", "/api/v1/profiles/" + _q(id) + "/browser-accounts/" + _q(ticket), None, None)

    def post_profiles_id_cache_clear(self, id, body):
        """Browserdaten eines gestoppten Profils löschen

        POST /api/v1/profiles/{id}/cache/clear"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/cache/clear", None, body)

    def post_profiles_id_clone(self, id, body, *, operation_id=None):
        """Profil klonen: neue ID und Nr.; Fingerprint neu (Standard) oder gleich; Cookies, Proxy, Konten und Browserdaten nur auf Wunsch

        POST /api/v1/profiles/{id}/clone"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/clone", {"operation_id": operation_id}, body)

    def get_profiles_id_cloud_session(self, id):
        """Status einer wartenden Cloud-Sitzungsübernahme lesen

        GET /api/v1/profiles/{id}/cloud-session"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/cloud-session", None, None)

    def delete_profiles_id_cloud_session(self, id):
        """Wartende Cloud-Sitzungsübernahme verwerfen

        DELETE /api/v1/profiles/{id}/cloud-session"""
        return self._request("DELETE", "/api/v1/profiles/" + _q(id) + "/cloud-session", None, None)

    def get_profiles_id_cookies(self, id, *, format=None):
        """Cookies eines Profils lesen (laufend über CDP, sonst über eine unsichtbare Wartungssitzung des Kerns)

        GET /api/v1/profiles/{id}/cookies"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/cookies", {"format": format}, None)

    def put_profiles_id_cookies(self, id, body, *, operation_id=None):
        """Cookies importieren (JSON, Netscape, Name=Wert, Base64, storageState); Einspielen über den Browser, nie per Datei

        PUT /api/v1/profiles/{id}/cookies"""
        return self._request("PUT", "/api/v1/profiles/" + _q(id) + "/cookies", {"operation_id": operation_id}, body)

    def delete_profiles_id_cookies(self, id, *, operation_id=None):
        """Alle Cookies eines Profils löschen, auch noch nicht eingespielte Importe

        DELETE /api/v1/profiles/{id}/cookies"""
        return self._request("DELETE", "/api/v1/profiles/" + _q(id) + "/cookies", {"operation_id": operation_id}, None)

    def post_profiles_id_cookies_remove(self, id, body):
        """Ausgewählte Cookies einschließlich vorgemerkter Kopien löschen

        POST /api/v1/profiles/{id}/cookies/remove"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/cookies/remove", None, body)

    def get_profiles_id_downloads(self, id):
        """Downloads eines Profils seit dem letzten Programmstart auflisten, neueste zuerst

        GET /api/v1/profiles/{id}/downloads"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/downloads", None, None)

    def get_profiles_id_downloads_downloadid_content(self, id, download_id):
        """Inhalt eines abgeschlossenen Downloads abrufen

        GET /api/v1/profiles/{id}/downloads/{downloadId}/content"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/downloads/" + _q(download_id) + "/content", None, None, binary=True)

    def get_profiles_id_encryption(self, id):
        """Zustand der Verschlüsselung ruhender Profildaten

        GET /api/v1/profiles/{id}/encryption"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/encryption", None, None)

    def put_profiles_id_encryption(self, id, body, *, operation_id=None):
        """Verschlüsselung ruhender Profildaten ändern

        PUT /api/v1/profiles/{id}/encryption"""
        return self._request("PUT", "/api/v1/profiles/" + _q(id) + "/encryption", {"operation_id": operation_id}, body)

    def post_profiles_id_encryption_rotate(self, id, body, *, operation_id=None):
        """Profilschlüssel erneuern und ruhende Dateien ohne Klartextkopie neu verschlüsseln

        POST /api/v1/profiles/{id}/encryption/rotate"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/encryption/rotate", {"operation_id": operation_id}, body)

    def get_profiles_id_external_links(self, id, *, session_id):
        """Bereitschaft einer laufenden Profilsitzung für externe Weblinks

        GET /api/v1/profiles/{id}/external-links"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/external-links", {"session_id": session_id}, None)

    def post_profiles_id_external_links(self, id, body):
        """Weblink in einer bestehenden Profilsitzung öffnen

        POST /api/v1/profiles/{id}/external-links"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/external-links", None, body)

    def get_profiles_id_fingerprint(self, id):
        """Aufgelöster Fingerprint eines Profils (Werte, die der Kern beim Start erhält) mit Konsistenzprüfung

        GET /api/v1/profiles/{id}/fingerprint"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/fingerprint", None, None)

    def post_profiles_id_fingerprint_preview(self, id, body):
        """Fingerprint mit geänderten Überschreibungen prüfen, ohne zu speichern

        POST /api/v1/profiles/{id}/fingerprint/preview"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/fingerprint/preview", None, body)

    def post_profiles_id_fingerprint_report(self, id):
        """Fingerprint im laufenden Profil lokal messen und mit der Startkonfiguration vergleichen

        POST /api/v1/profiles/{id}/fingerprint/report"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/fingerprint/report", None, None)

    def get_profiles_id_group_accounts(self, id):
        """Für ein Profil freigegebene Gruppenkonten

        GET /api/v1/profiles/{id}/group-accounts"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/group-accounts", None, None)

    def get_profiles_id_group_accounts_accountid_password(self, id, account_id):
        """Passwort eines aktuell freigegebenen Gruppenkontos abrufen

        GET /api/v1/profiles/{id}/group-accounts/{accountId}/password"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/group-accounts/" + _q(account_id) + "/password", None, None)

    def get_profiles_id_group_accounts_accountid_totp(self, id, account_id):
        """2FA-Code eines aktuell freigegebenen Gruppenkontos abrufen

        GET /api/v1/profiles/{id}/group-accounts/{accountId}/totp"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/group-accounts/" + _q(account_id) + "/totp", None, None)

    def post_profiles_id_kill(self, id):
        """Profil sofort hart beenden

        POST /api/v1/profiles/{id}/kill"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/kill", None, None)

    def get_profiles_id_live_links(self, id):
        """Gültige Live-Links eines Profils auflisten

        GET /api/v1/profiles/{id}/live-links"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/live-links", None, None)

    def post_profiles_id_live_links(self, id, body):
        """Ablaufenden Link zur Live-Ansicht eines Profils erstellen

        POST /api/v1/profiles/{id}/live-links"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/live-links", None, body)

    def delete_profiles_id_live_links_linkid(self, id, link_id):
        """Live-Link sofort beenden

        DELETE /api/v1/profiles/{id}/live-links/{linkId}"""
        return self._request("DELETE", "/api/v1/profiles/" + _q(id) + "/live-links/" + _q(link_id), None, None)

    def put_profiles_id_local_storage(self, id, body):
        """Local-Storage-Einträge für eine explizite Origin setzen oder ersetzen

        PUT /api/v1/profiles/{id}/local-storage"""
        return self._request("PUT", "/api/v1/profiles/" + _q(id) + "/local-storage", None, body)

    def delete_profiles_id_local_storage(self, id, body):
        """Local Storage für explizite Origins leeren

        DELETE /api/v1/profiles/{id}/local-storage"""
        return self._request("DELETE", "/api/v1/profiles/" + _q(id) + "/local-storage", None, body)

    def post_profiles_id_local_storage_export(self, id, body):
        """Local Storage für explizite Origins ohne Abruf der Webseiten exportieren

        POST /api/v1/profiles/{id}/local-storage/export"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/local-storage/export", None, body)

    def post_profiles_id_login_check(self, id, body):
        """Prüfen, ob ein Profil auf einer Webseite noch angemeldet ist

        POST /api/v1/profiles/{id}/login-check"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/login-check", None, body)

    def post_profiles_id_page_activate(self, id, body):
        """Tab in den Vordergrund holen

        POST /api/v1/profiles/{id}/page/activate"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/activate", None, body)

    def post_profiles_id_page_ask_user(self, id, body):
        """Rückfrage an den Nutzer stellen und auf die Antwort warten

        POST /api/v1/profiles/{id}/page/ask-user"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/ask-user", None, body)

    def post_profiles_id_page_batch(self, id, body):
        """Mehrere Seitenaktionen nacheinander ausführen

        POST /api/v1/profiles/{id}/page/batch"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/batch", None, body)

    def post_profiles_id_page_click(self, id, body):
        """Element im Tab anklicken

        POST /api/v1/profiles/{id}/page/click"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/click", None, body)

    def post_profiles_id_page_click_at(self, id, body):
        """Koordinaten im Tab anklicken

        POST /api/v1/profiles/{id}/page/click-at"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/click-at", None, body)

    def post_profiles_id_page_close(self, id, body):
        """Tab schließen

        POST /api/v1/profiles/{id}/page/close"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/close", None, body)

    def post_profiles_id_page_console_messages(self, id, body):
        """Konsolenmeldungen des Tabs lesen

        POST /api/v1/profiles/{id}/page/console-messages"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/console-messages", None, body)

    def post_profiles_id_page_double_click(self, id, body):
        """Element im Tab doppelt anklicken

        POST /api/v1/profiles/{id}/page/double-click"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/double-click", None, body)

    def post_profiles_id_page_drag(self, id, body):
        """Element auf ein anderes Element ziehen

        POST /api/v1/profiles/{id}/page/drag"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/drag", None, body)

    def post_profiles_id_page_evaluate(self, id, body):
        """JavaScript-Ausdruck im Tab auswerten

        POST /api/v1/profiles/{id}/page/evaluate"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/evaluate", None, body)

    def post_profiles_id_page_extract(self, id, body):
        """Daten eines Tabs nach Feldern und CSS-Selektoren auslesen

        POST /api/v1/profiles/{id}/page/extract"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/extract", None, body)

    def post_profiles_id_page_fill_form(self, id, body):
        """Mehrere Formularfelder ausfüllen

        POST /api/v1/profiles/{id}/page/fill-form"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/fill-form", None, body)

    def post_profiles_id_page_find(self, id, body):
        """Text oder Elemente im Tab finden

        POST /api/v1/profiles/{id}/page/find"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/find", None, body)

    def post_profiles_id_page_handle_dialog(self, id, body):
        """JavaScript-Dialog annehmen oder abbrechen

        POST /api/v1/profiles/{id}/page/handle-dialog"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/handle-dialog", None, body)

    def post_profiles_id_page_history(self, id, body):
        """Im Tab vor, zurück oder neu laden

        POST /api/v1/profiles/{id}/page/history"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/history", None, body)

    def post_profiles_id_page_hover(self, id, body):
        """Maus über ein Element bewegen

        POST /api/v1/profiles/{id}/page/hover"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/hover", None, body)

    def post_profiles_id_page_html(self, id, body):
        """HTML des Tabs oder eines Elements lesen

        POST /api/v1/profiles/{id}/page/html"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/html", None, body)

    def post_profiles_id_page_iframe_click(self, id, body):
        """Element in einem Frame anklicken

        POST /api/v1/profiles/{id}/page/iframe-click"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/iframe-click", None, body)

    def post_profiles_id_page_list(self, id, body):
        """Offene Tabs auflisten

        POST /api/v1/profiles/{id}/page/list"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/list", None, body)

    def post_profiles_id_page_login(self, id, body):
        """Gespeicherten Login im Tab ausfüllen und absenden

        POST /api/v1/profiles/{id}/page/login"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/login", None, body)

    def post_profiles_id_page_login_accounts(self, id, body):
        """Passende gespeicherte Logins für den Tab auflisten

        POST /api/v1/profiles/{id}/page/login-accounts"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/login-accounts", None, body)

    def post_profiles_id_page_manual_review(self, id, body):
        """Profil sichtbar zur manuellen Prüfung öffnen

        POST /api/v1/profiles/{id}/page/manual-review"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/manual-review", None, body)

    def post_profiles_id_page_markdown(self, id, body):
        """Tab-Inhalt als Markdown lesen

        POST /api/v1/profiles/{id}/page/markdown"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/markdown", None, body)

    def post_profiles_id_page_navigate(self, id, body):
        """Tab zu einer Adresse navigieren und auf das Laden warten

        POST /api/v1/profiles/{id}/page/navigate"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/navigate", None, body)

    def post_profiles_id_page_network_record(self, id, body):
        """Netzwerkverkehr des Tabs als HAR-Datei aufzeichnen

        POST /api/v1/profiles/{id}/page/network-record"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/network-record", None, body)

    def post_profiles_id_page_network_requests(self, id, body):
        """Netzwerkanfragen des Tabs auflisten

        POST /api/v1/profiles/{id}/page/network-requests"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/network-requests", None, body)

    def post_profiles_id_page_open(self, id, body):
        """Neuen Tab mit einer Adresse öffnen

        POST /api/v1/profiles/{id}/page/open"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/open", None, body)

    def post_profiles_id_page_pdf(self, id, body):
        """Tab als PDF ausgeben

        POST /api/v1/profiles/{id}/page/pdf"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/pdf", None, body)

    def post_profiles_id_page_pick_element(self, id, body):
        """Element im sichtbaren Browser vom Nutzer anklicken lassen

        POST /api/v1/profiles/{id}/page/pick-element"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/pick-element", None, body)

    def post_profiles_id_page_press_key(self, id, body):
        """Taste oder Tastenkombination drücken

        POST /api/v1/profiles/{id}/page/press-key"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/press-key", None, body)

    def post_profiles_id_page_resize(self, id, body):
        """Fenstergröße des Tabs ändern

        POST /api/v1/profiles/{id}/page/resize"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/resize", None, body)

    def post_profiles_id_page_resume(self, id, body):
        """Seitenaktionen nach der manuellen Prüfung fortsetzen

        POST /api/v1/profiles/{id}/page/resume"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/resume", None, body)

    def post_profiles_id_page_review_status(self, id, body):
        """Status der manuellen Prüfung abfragen

        POST /api/v1/profiles/{id}/page/review-status"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/review-status", None, body)

    def post_profiles_id_page_screenshot(self, id, body):
        """Bildschirmfoto von Tab, ganzer Seite oder Element aufnehmen

        POST /api/v1/profiles/{id}/page/screenshot"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/screenshot", None, body)

    def post_profiles_id_page_scroll(self, id, body):
        """Tab oder Element scrollen

        POST /api/v1/profiles/{id}/page/scroll"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/scroll", None, body)

    def post_profiles_id_page_select(self, id, body):
        """Wert in einer Auswahlliste setzen

        POST /api/v1/profiles/{id}/page/select"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/select", None, body)

    def post_profiles_id_page_snapshot(self, id, body):
        """Kompakten Seitenaufbau mit Elementkennungen lesen

        POST /api/v1/profiles/{id}/page/snapshot"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/snapshot", None, body)

    def post_profiles_id_page_text(self, id, body):
        """Sichtbaren Text eines Tabs lesen

        POST /api/v1/profiles/{id}/page/text"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/text", None, body)

    def post_profiles_id_page_type(self, id, body):
        """Text in ein Feld tippen

        POST /api/v1/profiles/{id}/page/type"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/type", None, body)

    def post_profiles_id_page_upload(self, id, body):
        """Hinterlegte Dateien in ein Dateifeld einsetzen

        POST /api/v1/profiles/{id}/page/upload"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/upload", None, body)

    def post_profiles_id_page_wait_for(self, id, body):
        """Auf Element oder Text warten

        POST /api/v1/profiles/{id}/page/wait-for"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/wait-for", None, body)

    def post_profiles_id_page_wait_for_download(self, id, body):
        """Auf das Ende eines Downloads warten

        POST /api/v1/profiles/{id}/page/wait-for-download"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/page/wait-for-download", None, body)

    def get_profiles_id_pages(self, id):
        """Offene Tabs (target_id, type, title, url) eines laufenden Profils abrufen

        GET /api/v1/profiles/{id}/pages"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/pages", None, None)

    def get_profiles_id_passkeys(self, id):
        """Im Profil gespeicherte Passkeys ohne privaten Schlüssel

        GET /api/v1/profiles/{id}/passkeys"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/passkeys", None, None)

    def delete_profiles_id_passkeys_passkeyid(self, id, passkey_id):
        """Gespeicherten Passkey aus dem Profil löschen

        DELETE /api/v1/profiles/{id}/passkeys/{passkeyId}"""
        return self._request("DELETE", "/api/v1/profiles/" + _q(id) + "/passkeys/" + _q(passkey_id), None, None)

    def post_profiles_id_proxy_test(self, id, body, *, ip_checker=None, detect_protocol=None):
        """Gespeicherte Profilverbindung ohne Browserstart prüfen; Ausgangs-IP und Land bei unveränderter Konfiguration speichern

        POST /api/v1/profiles/{id}/proxy/test"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/proxy/test", {"ip_checker": ip_checker, "detect_protocol": detect_protocol}, body)

    def post_profiles_id_restart(self, id, body):
        """Profil neu starten (laufende Sitzung beenden und anschließend neu öffnen)

        POST /api/v1/profiles/{id}/restart"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/restart", None, body)

    def get_profiles_id_runtime(self, id):
        """Laufzeitstatus eines Profils

        GET /api/v1/profiles/{id}/runtime"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/runtime", None, None)

    def post_profiles_id_runtime_proxy(self, id, body):
        """Upstream-Proxy eines laufenden Profils ohne Browser-Neustart im RAM umschalten

        POST /api/v1/profiles/{id}/runtime/proxy"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/runtime/proxy", None, body)

    def post_profiles_id_runtime_proxy_apply(self, id, body):
        """Gespeicherten Proxy des Profils prüfen und ohne Browser-Neustart in der laufenden Sitzung übernehmen; bei Proxygruppen einen anderen Proxy der Gruppe

        POST /api/v1/profiles/{id}/runtime/proxy/apply"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/runtime/proxy/apply", None, body)

    def post_profiles_id_runtime_type(self, id, body):
        """Text mit einzelnen Tastendrücken in das aktive Feld des geöffneten Profils eintippen

        POST /api/v1/profiles/{id}/runtime/type"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/runtime/type", None, body)

    def delete_profiles_id_runtime_type(self, id):
        """Laufendes Eintippen im geöffneten Profil abbrechen

        DELETE /api/v1/profiles/{id}/runtime/type"""
        return self._request("DELETE", "/api/v1/profiles/" + _q(id) + "/runtime/type", None, None)

    def post_profiles_id_runtime_type_code(self, id, body):
        """Aktuellen 2FA-Code des zur Seite passenden Kontos in das Codefeld des geöffneten Profils eintippen

        POST /api/v1/profiles/{id}/runtime/type-code"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/runtime/type-code", None, body)

    def post_profiles_id_session_storage_export(self, id, body):
        """Session Storage geöffneter Tabs für explizite Origins exportieren

        POST /api/v1/profiles/{id}/session-storage/export"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/session-storage/export", None, body)

    def get_profiles_id_snapshots(self, id):
        """Lokale Snapshots eines Profils (gerätegebunden, ohne Cache)

        GET /api/v1/profiles/{id}/snapshots"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/snapshots", None, None)

    def post_profiles_id_snapshots(self, id, *, operation_id=None):
        """Snapshot jetzt anlegen (Profil muss geschlossen sein)

        POST /api/v1/profiles/{id}/snapshots"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/snapshots", {"operation_id": operation_id}, None)

    def delete_profiles_id_snapshots_snapshotid(self, id, snapshot_id, *, operation_id=None):
        """Snapshot löschen

        DELETE /api/v1/profiles/{id}/snapshots/{snapshotId}"""
        return self._request("DELETE", "/api/v1/profiles/" + _q(id) + "/snapshots/" + _q(snapshot_id), {"operation_id": operation_id}, None)

    def post_profiles_id_snapshots_snapshotid_restore(self, id, snapshot_id, *, operation_id=None):
        """Snapshot wiederherstellen; vorher wird der aktuelle Stand gesichert, engine_build_last_used wird auf den Build des Snapshots gesetzt

        POST /api/v1/profiles/{id}/snapshots/{snapshotId}/restore"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/snapshots/" + _q(snapshot_id) + "/restore", {"operation_id": operation_id}, None)

    def post_profiles_id_start(self, id, body):
        """Profil starten: Relay, Proxy-Prüfung, Kern-Start; optional ohne API-Steuerung

        POST /api/v1/profiles/{id}/start"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/start", None, body)

    def post_profiles_id_stop(self, id, body):
        """Profil regulär beenden (API oder Fensterverwaltung, nach Zeitlimit hart)

        POST /api/v1/profiles/{id}/stop"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/stop", None, body)

    def get_profiles_id_storage_state(self, id, *, origins=None):
        """Playwright-kompatibles storageState (Cookies und optional Local Storage) exportieren

        GET /api/v1/profiles/{id}/storage-state"""
        return self._request("GET", "/api/v1/profiles/" + _q(id) + "/storage-state", {"origins": origins}, None)

    def put_profiles_id_storage_state(self, id, body, *, mode=None, skip_expired=None):
        """Playwright-kompatibles storageState (Cookies und Local Storage) importieren

        PUT /api/v1/profiles/{id}/storage-state"""
        return self._request("PUT", "/api/v1/profiles/" + _q(id) + "/storage-state", {"mode": mode, "skip_expired": skip_expired}, body)

    def post_profiles_id_web_request(self, id, body):
        """Webadresse mit Browser, Proxy und Cookies des Profils abrufen, ohne sichtbaren Tab

        POST /api/v1/profiles/{id}/web-request"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/web-request", None, body)

    def post_profiles_id_website_storage_export(self, id, body):
        """Website-Speicher geöffneter Tabs und Frames mit Partitionenzuordnung exportieren

        POST /api/v1/profiles/{id}/website-storage/export"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/website-storage/export", None, body)

    def post_profiles_id_website_storage_indexeddb_import(self, id, body, *, operation_id=None):
        """Eine neue IndexedDB-Datenbank aus einem Website-Speicherexport in ein geöffnetes Dokument importieren

        POST /api/v1/profiles/{id}/website-storage/indexeddb/import"""
        return self._request("POST", "/api/v1/profiles/" + _q(id) + "/website-storage/indexeddb/import", {"operation_id": operation_id}, body)

    def get_proxies(self, *, group_id=None, check_status=None, sort=None, order=None, search=None, protocol=None, tag=None, unused=None, trash=None, page=None, limit=None):
        """Proxys auflisten (Passwörter maskiert)

        GET /api/v1/proxies"""
        return self._request("GET", "/api/v1/proxies", {"group_id": group_id, "check_status": check_status, "sort": sort, "order": order, "search": search, "protocol": protocol, "tag": tag, "unused": unused, "trash": trash, "page": page, "limit": limit}, None)

    def post_proxies(self, body):
        """Proxy anlegen

        POST /api/v1/proxies"""
        return self._request("POST", "/api/v1/proxies", None, body)

    def post_proxies_batch_delete(self, body):
        """Proxys in den Papierkorb legen; zugeordnete Profile behalten die Zuordnung oder erhalten einen Ersatz

        POST /api/v1/proxies/batch/delete"""
        return self._request("POST", "/api/v1/proxies/batch/delete", None, body)

    def post_proxies_batch_group(self, body):
        """Ausgewählte Proxys einer Gruppe zuordnen

        POST /api/v1/proxies/batch/group"""
        return self._request("POST", "/api/v1/proxies/batch/group", None, body)

    def post_proxies_batch_test(self, body):
        """Mehrere Proxys prüfen (höchstens 16 gleichzeitig)

        POST /api/v1/proxies/batch/test"""
        return self._request("POST", "/api/v1/proxies/batch/test", None, body)

    def get_proxies_checkers(self):
        """Verfügbare IP-Prüfdienste

        GET /api/v1/proxies/checkers"""
        return self._request("GET", "/api/v1/proxies/checkers", None, None)

    def post_proxies_import(self, body, *, operation_id=None):
        """Proxy-Zeilen importieren; Ergebnis je Zeile, nichts wird still verworfen

        POST /api/v1/proxies/import"""
        return self._request("POST", "/api/v1/proxies/import", {"operation_id": operation_id}, body)

    def post_proxies_parse(self, body):
        """Proxy-Zeilen erkennen und als Vorschau zurückgeben (ohne Speichern, ohne Passwörter)

        POST /api/v1/proxies/parse"""
        return self._request("POST", "/api/v1/proxies/parse", None, body)

    def post_proxies_purge(self, body):
        """Proxys aus dem Papierkorb sofort endgültig löschen (nur ohne zugeordnete Profile, auch keine im Papierkorb)

        POST /api/v1/proxies/purge"""
        return self._request("POST", "/api/v1/proxies/purge", None, body)

    def post_proxies_restore(self, body):
        """Proxys aus dem Papierkorb wiederherstellen

        POST /api/v1/proxies/restore"""
        return self._request("POST", "/api/v1/proxies/restore", None, body)

    def post_proxies_sticky(self, body):
        """Proxys aus einer Benutzervorlage mit je einer eigenen dauerhaft gespeicherten Session erstellen; Platzhalter {session}, {country}, {index}

        POST /api/v1/proxies/sticky"""
        return self._request("POST", "/api/v1/proxies/sticky", None, body)

    def post_proxies_test(self, body):
        """Proxy-Angaben oder direkte Verbindung (mode=none) prüfen, ohne zu speichern; Protokoll optional automatisch erkennen

        POST /api/v1/proxies/test"""
        return self._request("POST", "/api/v1/proxies/test", None, body)

    def get_proxies_traffic(self, *, id=None, days=None):
        """Datenverbrauch je gespeichertem Proxy: heute, 7 Tage, 30 Tage

        GET /api/v1/proxies/traffic"""
        return self._request("GET", "/api/v1/proxies/traffic", {"id": id, "days": days}, None)

    def get_proxies_id(self, id):
        """Proxy abrufen

        GET /api/v1/proxies/{id}"""
        return self._request("GET", "/api/v1/proxies/" + _q(id), None, None)

    def patch_proxies_id(self, id, body):
        """Proxy ändern; password null entfernt das Passwort

        PATCH /api/v1/proxies/{id}"""
        return self._request("PATCH", "/api/v1/proxies/" + _q(id), None, body)

    def delete_proxies_id(self, id, *, reassign_to=None):
        """Proxy in den Papierkorb legen

        DELETE /api/v1/proxies/{id}"""
        return self._request("DELETE", "/api/v1/proxies/" + _q(id), {"reassign_to": reassign_to}, None)

    def post_proxies_id_change_ip(self, id, *, verify=None):
        """Change-IP-URL aufrufen; verify=true misst die Ausgangs-IP davor und danach. changed bestätigt den URL-Aufruf, ip_changed den gemessenen Wechsel (null: nicht bestätigt)

        POST /api/v1/proxies/{id}/change-ip"""
        return self._request("POST", "/api/v1/proxies/" + _q(id) + "/change-ip", {"verify": verify}, None)

    def get_proxies_id_password(self, id):
        """Proxy-Passwort im Klartext abrufen (wird protokolliert)

        GET /api/v1/proxies/{id}/password"""
        return self._request("GET", "/api/v1/proxies/" + _q(id) + "/password", None, None)

    def post_proxies_id_test(self, id, body, *, ip_checker=None, apply_protocol=None, detect_protocol=None, persist=None):
        """Proxy prüfen: Erreichbarkeit, Exit-IP v4/v6, Standort, Zeitzone, ASN, Latenz; Ergebnis wird gespeichert

        POST /api/v1/proxies/{id}/test"""
        return self._request("POST", "/api/v1/proxies/" + _q(id) + "/test", {"ip_checker": ip_checker, "apply_protocol": apply_protocol, "detect_protocol": detect_protocol, "persist": persist}, body)

    def get_proxy_groups(self):
        """Proxygruppen einschließlich Default auflisten

        GET /api/v1/proxy-groups"""
        return self._request("GET", "/api/v1/proxy-groups", None, None)

    def post_proxy_groups(self, body):
        """Proxygruppe anlegen

        POST /api/v1/proxy-groups"""
        return self._request("POST", "/api/v1/proxy-groups", None, body)

    def put_proxy_groups_order(self, body):
        """Reihenfolge aller Proxygruppen speichern

        PUT /api/v1/proxy-groups/order"""
        return self._request("PUT", "/api/v1/proxy-groups/order", None, body)

    def patch_proxy_groups_id(self, id, body):
        """Proxygruppe umbenennen

        PATCH /api/v1/proxy-groups/{id}"""
        return self._request("PATCH", "/api/v1/proxy-groups/" + _q(id), None, body)

    def delete_proxy_groups_id(self, id):
        """Proxygruppe löschen und enthaltene Proxys nach Default verschieben

        DELETE /api/v1/proxy-groups/{id}"""
        return self._request("DELETE", "/api/v1/proxy-groups/" + _q(id), None, None)

    def get_runtime(self):
        """Alle laufenden Profile

        GET /api/v1/runtime"""
        return self._request("GET", "/api/v1/runtime", None, None)

    def post_runtime_batch_cache_clear(self, body):
        """Browserdaten mehrerer gestoppter Profile löschen

        POST /api/v1/runtime/batch/cache/clear"""
        return self._request("POST", "/api/v1/runtime/batch/cache/clear", None, body)

    def post_runtime_batch_restart(self, body):
        """Mehrere Profile neu starten

        POST /api/v1/runtime/batch/restart"""
        return self._request("POST", "/api/v1/runtime/batch/restart", None, body)

    def post_runtime_batch_start(self, body):
        """Mehrere Profile starten (Warteschlange, Parallelität laut Einstellung)

        POST /api/v1/runtime/batch/start"""
        return self._request("POST", "/api/v1/runtime/batch/start", None, body)

    def post_runtime_batch_stop(self, body):
        """Mehrere Profile beenden

        POST /api/v1/runtime/batch/stop"""
        return self._request("POST", "/api/v1/runtime/batch/stop", None, body)

    def get_runtime_once(self):
        """Aktive temporäre Browser-Sitzungen des aktuellen Tokens auflisten

        GET /api/v1/runtime/once"""
        return self._request("GET", "/api/v1/runtime/once", None, None)

    def post_runtime_once(self, body):
        """Temporären Browser starten; Daten nach Ablauf oder Schließen entfernen

        POST /api/v1/runtime/once"""
        return self._request("POST", "/api/v1/runtime/once", None, body)

    def delete_runtime_once_id(self, id):
        """Temporäre Browser-Sitzung sofort beenden und Daten entfernen

        DELETE /api/v1/runtime/once/{id}"""
        return self._request("DELETE", "/api/v1/runtime/once/" + _q(id), None, None)

    def post_runtime_once_id_promote(self, id, body):
        """Temporäre Browser-Sitzung atomar in ein reguläres persistentes Profil umwandeln

        POST /api/v1/runtime/once/{id}/promote"""
        return self._request("POST", "/api/v1/runtime/once/" + _q(id) + "/promote", None, body)

    def post_runtime_stop_all(self, body):
        """Alle laufenden Profile beenden

        POST /api/v1/runtime/stop-all"""
        return self._request("POST", "/api/v1/runtime/stop-all", None, body)

    def get_search(self, *, q, limit=None):
        """Profile, Gruppen und Abläufe gemeinsam suchen

        GET /api/v1/search"""
        return self._request("GET", "/api/v1/search", {"q": q, "limit": limit}, None)

    def get_settings_audit(self):
        """Aufbewahrung des Audit-Logs

        GET /api/v1/settings/audit"""
        return self._request("GET", "/api/v1/settings/audit", None, None)

    def put_settings_audit(self, body):
        """Aufbewahrung des Audit-Logs ändern (30–1.095 Tage)

        PUT /api/v1/settings/audit"""
        return self._request("PUT", "/api/v1/settings/audit", None, body)

    def get_settings_cache(self):
        """Automatisches Leeren des Caches von Profilen, die N Tage nicht geöffnet wurden (0 = aus)

        GET /api/v1/settings/cache"""
        return self._request("GET", "/api/v1/settings/cache", None, None)

    def put_settings_cache(self, body):
        """Automatisches Cache-Leeren einstellen (0 = aus, sonst 7–365 Tage ohne Öffnen)

        PUT /api/v1/settings/cache"""
        return self._request("PUT", "/api/v1/settings/cache", None, body)

    def get_settings_compat(self):
        """Einstellungen der Kompatibilitäts-Schnittstellen (AdsPower, Dolphin Anty, GoLogin)

        GET /api/v1/settings/compat"""
        return self._request("GET", "/api/v1/settings/compat", None, None)

    def get_settings_logs(self):
        """Aufbewahrung der Protokolldateien von Programm und Browser-Kernen

        GET /api/v1/settings/logs"""
        return self._request("GET", "/api/v1/settings/logs", None, None)

    def put_settings_logs(self, body):
        """Aufbewahrung der Protokolldateien ändern (1–365 Tage); ältere Dateien entfernt der tägliche Aufräumlauf

        PUT /api/v1/settings/logs"""
        return self._request("PUT", "/api/v1/settings/logs", None, body)

    def get_settings_runtime(self):
        """Einstellungen für den Profilstart

        GET /api/v1/settings/runtime"""
        return self._request("GET", "/api/v1/settings/runtime", None, None)

    def put_settings_runtime(self, body):
        """Einstellungen für den Profilstart ändern

        PUT /api/v1/settings/runtime"""
        return self._request("PUT", "/api/v1/settings/runtime", None, body)

    def get_settings_snapshots(self):
        """Snapshot-Einstellungen

        GET /api/v1/settings/snapshots"""
        return self._request("GET", "/api/v1/settings/snapshots", None, None)

    def put_settings_snapshots(self, body):
        """Snapshot beim Schließen ein-/ausschalten und Anzahl je Profil (1–20) festlegen

        PUT /api/v1/settings/snapshots"""
        return self._request("PUT", "/api/v1/settings/snapshots", None, body)

    def get_settings_trash(self):
        """Einstellungen des Papierkorbs

        GET /api/v1/settings/trash"""
        return self._request("GET", "/api/v1/settings/trash", None, None)

    def put_settings_trash(self, body):
        """Aufbewahrungsfrist ändern (0–365 Tage); wirkt rückwirkend auf alle Einträge

        PUT /api/v1/settings/trash"""
        return self._request("PUT", "/api/v1/settings/trash", None, body)

    def get_statuses(self):
        """Frei definierbare Status

        GET /api/v1/statuses"""
        return self._request("GET", "/api/v1/statuses", None, None)

    def post_statuses(self, body):
        """Status anlegen

        POST /api/v1/statuses"""
        return self._request("POST", "/api/v1/statuses", None, body)

    def patch_statuses_id(self, id, body):
        """Status ändern

        PATCH /api/v1/statuses/{id}"""
        return self._request("PATCH", "/api/v1/statuses/" + _q(id), None, body)

    def delete_statuses_id(self, id):
        """Status löschen

        DELETE /api/v1/statuses/{id}"""
        return self._request("DELETE", "/api/v1/statuses/" + _q(id), None, None)

    def post_storage_move_check(self, body):
        """Zielordner für das Verschieben der Datenwurzel prüfen (lokal, leer, beschreibbar, genug Platz); das Verschieben selbst startet die Manager-App bei beendetem Core

        POST /api/v1/storage/move/check"""
        return self._request("POST", "/api/v1/storage/move/check", None, body)

    def get_storage_previous_root(self):
        """Alte Datenwurzel nach dem Verschieben (bleibt bis zur Bestätigung erhalten)

        GET /api/v1/storage/previous-root"""
        return self._request("GET", "/api/v1/storage/previous-root", None, None)

    def post_storage_previous_root_delete(self, body):
        """Alte Datenwurzel löschen (path muss der gemeldeten alten Datenwurzel entsprechen)

        POST /api/v1/storage/previous-root/delete"""
        return self._request("POST", "/api/v1/storage/previous-root/delete", None, body)

    def get_system_diagnostics(self):
        """Redigierten Diagnoseexport ohne Geheimnisse oder lokale Pfade abrufen

        GET /api/v1/system/diagnostics"""
        return self._request("GET", "/api/v1/system/diagnostics", None, None)

    def get_system_disk(self):
        """Speicherverbrauch nach Bereichen (Profile, Kerne, Snapshots, Papierkorb, Protokolle, Datenbank) abrufen

        GET /api/v1/system/disk"""
        return self._request("GET", "/api/v1/system/disk", None, None)

    def get_system_load(self):
        """Auslastung von Rechner, Core und laufenden Profilen der letzten zehn Minuten abrufen

        GET /api/v1/system/load"""
        return self._request("GET", "/api/v1/system/load", None, None)

    def get_system_logs(self):
        """Vorhandene technische Protokolldateien auflisten

        GET /api/v1/system/logs"""
        return self._request("GET", "/api/v1/system/logs", None, None)

    def get_system_logs_stream_file(self, stream, file):
        """Bereinigten Auszug einer technischen Protokolldatei lesen (maximal 256 KiB und 1.000 Zeilen)

        GET /api/v1/system/logs/{stream}/{file}"""
        return self._request("GET", "/api/v1/system/logs/" + _q(stream) + "/" + _q(file), None, None)

    def get_system_status(self):
        """Zustand des Core

        GET /api/v1/system/status"""
        return self._request("GET", "/api/v1/system/status", None, None)

    def get_tags(self):
        """Tags mit Profilanzahl

        GET /api/v1/tags"""
        return self._request("GET", "/api/v1/tags", None, None)

    def post_tags(self, body):
        """Tag anlegen

        POST /api/v1/tags"""
        return self._request("POST", "/api/v1/tags", None, body)

    def patch_tags_id(self, id, body):
        """Tag ändern

        PATCH /api/v1/tags/{id}"""
        return self._request("PATCH", "/api/v1/tags/" + _q(id), None, body)

    def delete_tags_id(self, id):
        """Tag löschen; Zuordnungen werden entfernt

        DELETE /api/v1/tags/{id}"""
        return self._request("DELETE", "/api/v1/tags/" + _q(id), None, None)

    def get_team(self, *, profile_ids=None, compact=None):
        """Team- und Synchronisierungsstatus

        GET /api/v1/team"""
        return self._request("GET", "/api/v1/team", {"profile_ids": profile_ids, "compact": compact}, None)

    def put_team_automatic_profile_sync(self, body):
        """Automatischen vollständigen Profilabgleich für dieses Konto einstellen

        PUT /api/v1/team/automatic-profile-sync"""
        return self._request("PUT", "/api/v1/team/automatic-profile-sync", None, body)

    def post_team_cloud_connect(self):
        """Cloud-Abgleich mit dem angemeldeten Kontoteam verbinden

        POST /api/v1/team/cloud/connect"""
        return self._request("POST", "/api/v1/team/cloud/connect", None, None)

    def get_team_conflicts(self):
        """Aktuelle Synchronisierungskonflikte anzeigen

        GET /api/v1/team/conflicts"""
        return self._request("GET", "/api/v1/team/conflicts", None, None)

    def post_team_conflicts_resolve(self, body):
        """Angezeigten Synchronisierungskonflikt auflösen

        POST /api/v1/team/conflicts/resolve"""
        return self._request("POST", "/api/v1/team/conflicts/resolve", None, body)

    def post_team_disconnect(self):
        """Team-Zugang auf diesem Gerät trennen

        POST /api/v1/team/disconnect"""
        return self._request("POST", "/api/v1/team/disconnect", None, None)

    def get_team_extension_templates(self):
        """Synchronisierte Team-Erweiterungsvorlagen abrufen

        GET /api/v1/team/extension-templates"""
        return self._request("GET", "/api/v1/team/extension-templates", None, None)

    def post_team_extension_templates(self, body):
        """Team-Erweiterungsvorlage erstellen und synchronisieren

        POST /api/v1/team/extension-templates"""
        return self._request("POST", "/api/v1/team/extension-templates", None, body)

    def post_team_extension_templates_sync(self, body):
        """Team-Erweiterungsvorlagen mit dem Server synchronisieren

        POST /api/v1/team/extension-templates/sync"""
        return self._request("POST", "/api/v1/team/extension-templates/sync", None, body)

    def put_team_extension_templates_id(self, id, body):
        """Team-Erweiterungsvorlage aktualisieren und synchronisieren

        PUT /api/v1/team/extension-templates/{id}"""
        return self._request("PUT", "/api/v1/team/extension-templates/" + _q(id), None, body)

    def delete_team_extension_templates_id(self, id, *, sync_now=None):
        """Team-Erweiterungsvorlage entfernen und löschen synchronisieren

        DELETE /api/v1/team/extension-templates/{id}"""
        return self._request("DELETE", "/api/v1/team/extension-templates/" + _q(id), {"sync_now": sync_now}, None)

    def put_team_group_sync_id(self, id, body):
        """Automatischen Cookie- oder Browserdatenabgleich einer lokalen Gruppe einstellen

        PUT /api/v1/team/group-sync/{id}"""
        return self._request("PUT", "/api/v1/team/group-sync/" + _q(id), None, body)

    def get_team_group_vaults(self):
        """Zugängliche verschlüsselte Team-Gruppentresore

        GET /api/v1/team/group-vaults"""
        return self._request("GET", "/api/v1/team/group-vaults", None, None)

    def get_team_group_vaults_sync(self):
        """Synchronisierungsstatus verknüpfter Team-Gruppentresore abrufen

        GET /api/v1/team/group-vaults/sync"""
        return self._request("GET", "/api/v1/team/group-vaults/sync", None, None)

    def delete_team_group_vaults_sync_id(self, id):
        """Automatische Synchronisierung eines Team-Gruppentresors deaktivieren

        DELETE /api/v1/team/group-vaults/sync/{id}"""
        return self._request("DELETE", "/api/v1/team/group-vaults/sync/" + _q(id), None, None)

    def post_team_group_vaults_id_import(self, id, body):
        """Team-Gruppentresor in eine lokale Gruppe importieren

        POST /api/v1/team/group-vaults/{id}/import"""
        return self._request("POST", "/api/v1/team/group-vaults/" + _q(id) + "/import", None, body)

    def post_team_group_vaults_id_publish(self, id, body):
        """Lokalen Gruppentresor ausdrücklich für die ausgewählten Teamempfänger verschlüsseln

        POST /api/v1/team/group-vaults/{id}/publish"""
        return self._request("POST", "/api/v1/team/group-vaults/" + _q(id) + "/publish", None, body)

    def get_team_group_vaults_id_recipients(self, id):
        """Aktuelle Version und Empfänger vor Veröffentlichung eines Gruppentresors

        GET /api/v1/team/group-vaults/{id}/recipients"""
        return self._request("GET", "/api/v1/team/group-vaults/" + _q(id) + "/recipients", None, None)

    def post_team_group_vaults_id_remove(self, id, body):
        """Veröffentlichten Gruppentresor entfernen; lokale Kopien behalten

        POST /api/v1/team/group-vaults/{id}/remove"""
        return self._request("POST", "/api/v1/team/group-vaults/" + _q(id) + "/remove", None, body)

    def get_team_handovers_id(self, id):
        """Fortschritt einer Geräteübergabe abrufen

        GET /api/v1/team/handovers/{id}"""
        return self._request("GET", "/api/v1/team/handovers/" + _q(id), None, None)

    def post_team_handovers_id_approve(self, id, body):
        """Angefragte Geräteübergabe genehmigen oder ablehnen

        POST /api/v1/team/handovers/{id}/approve"""
        return self._request("POST", "/api/v1/team/handovers/" + _q(id) + "/approve", None, body)

    def post_team_handovers_id_cancel(self, id):
        """Geräteübergabe abbrechen

        POST /api/v1/team/handovers/{id}/cancel"""
        return self._request("POST", "/api/v1/team/handovers/" + _q(id) + "/cancel", None, None)

    def post_team_handovers_id_retry(self, id, body):
        """Fehlgeschlagene Zielübernahme mit derselben Reservierung erneut versuchen

        POST /api/v1/team/handovers/{id}/retry"""
        return self._request("POST", "/api/v1/team/handovers/" + _q(id) + "/retry", None, body)

    def post_team_host(self, body):
        """Lokalen Teamdienst starten

        POST /api/v1/team/host"""
        return self._request("POST", "/api/v1/team/host", None, body)

    def post_team_host_stop(self):
        """Lokalen Teamdienst stoppen

        POST /api/v1/team/host/stop"""
        return self._request("POST", "/api/v1/team/host/stop", None, None)

    def get_team_hosted_config(self):
        """Freigabe der lokalen Browserausführung anzeigen

        GET /api/v1/team/hosted/config"""
        return self._request("GET", "/api/v1/team/hosted/config", None, None)

    def put_team_hosted_config(self, body):
        """Lokale Profile zur Browserausführung auf dem Teamhost freigeben

        PUT /api/v1/team/hosted/config"""
        return self._request("PUT", "/api/v1/team/hosted/config", None, body)

    def get_team_hosted_profiles(self):
        """Ausführbare Profile und Sitzungen auf dem Teamhost

        GET /api/v1/team/hosted/profiles"""
        return self._request("GET", "/api/v1/team/hosted/profiles", None, None)

    def post_team_hosted_profiles_id_start(self, id):
        """Freigegebenen Browser auf dem lokalen Teamhost starten

        POST /api/v1/team/hosted/profiles/{id}/start"""
        return self._request("POST", "/api/v1/team/hosted/profiles/" + _q(id) + "/start", None, None)

    def post_team_hosted_profiles_id_stop(self, id):
        """Eigene Host-Sitzung beenden

        POST /api/v1/team/hosted/profiles/{id}/stop"""
        return self._request("POST", "/api/v1/team/hosted/profiles/" + _q(id) + "/stop", None, None)

    def get_team_info(self):
        """Team-Mitgliedschaft und Speicherlimit

        GET /api/v1/team/info"""
        return self._request("GET", "/api/v1/team/info", None, None)

    def post_team_invitations(self, body):
        """Einmalige Team-Einladung erstellen

        POST /api/v1/team/invitations"""
        return self._request("POST", "/api/v1/team/invitations", None, body)

    def post_team_join(self, body):
        """Lokaler Team-Einladung beitreten

        POST /api/v1/team/join"""
        return self._request("POST", "/api/v1/team/join", None, body)

    def get_team_members(self):
        """Team-Mitglieder

        GET /api/v1/team/members"""
        return self._request("GET", "/api/v1/team/members", None, None)

    def delete_team_members_id(self, id):
        """Team-Zugang widerrufen

        DELETE /api/v1/team/members/{id}"""
        return self._request("DELETE", "/api/v1/team/members/" + _q(id), None, None)

    def put_team_members_id_permission_group(self, id, body):
        """Berechtigungsgruppe einem Teammitglied zuweisen

        PUT /api/v1/team/members/{id}/permission-group"""
        return self._request("PUT", "/api/v1/team/members/" + _q(id) + "/permission-group", None, body)

    def put_team_members_id_role(self, id, body):
        """Team-Rolle ändern

        PUT /api/v1/team/members/{id}/role"""
        return self._request("PUT", "/api/v1/team/members/" + _q(id) + "/role", None, body)

    def get_team_pending_shares(self):
        """Vorgemerkte Freigaben und Empfängeränderungen

        GET /api/v1/team/pending-shares"""
        return self._request("GET", "/api/v1/team/pending-shares", None, None)

    def delete_team_pending_shares_id(self, id):
        """Vorgemerkte Freigabe abbrechen

        DELETE /api/v1/team/pending-shares/{id}"""
        return self._request("DELETE", "/api/v1/team/pending-shares/" + _q(id), None, None)

    def get_team_permission_groups(self):
        """Team-Berechtigungsgruppen auflisten

        GET /api/v1/team/permission-groups"""
        return self._request("GET", "/api/v1/team/permission-groups", None, None)

    def post_team_permission_groups(self, body):
        """Team-Berechtigungsgruppe erstellen

        POST /api/v1/team/permission-groups"""
        return self._request("POST", "/api/v1/team/permission-groups", None, body)

    def put_team_permission_groups_id(self, id, body):
        """Team-Berechtigungsgruppe ändern

        PUT /api/v1/team/permission-groups/{id}"""
        return self._request("PUT", "/api/v1/team/permission-groups/" + _q(id), None, body)

    def delete_team_permission_groups_id(self, id):
        """Nicht zugewiesene Team-Berechtigungsgruppe löschen

        DELETE /api/v1/team/permission-groups/{id}"""
        return self._request("DELETE", "/api/v1/team/permission-groups/" + _q(id), None, None)

    def get_team_profile_groups(self):
        """Zugängliche Team-Profilgruppen auflisten

        GET /api/v1/team/profile-groups"""
        return self._request("GET", "/api/v1/team/profile-groups", None, None)

    def post_team_profile_groups(self, body):
        """Team-Profilgruppe erstellen

        POST /api/v1/team/profile-groups"""
        return self._request("POST", "/api/v1/team/profile-groups", None, body)

    def put_team_profile_groups_id(self, id, body):
        """Team-Profilgruppe ändern

        PUT /api/v1/team/profile-groups/{id}"""
        return self._request("PUT", "/api/v1/team/profile-groups/" + _q(id), None, body)

    def delete_team_profile_groups_id(self, id):
        """Nicht verwendete Team-Profilgruppe löschen

        DELETE /api/v1/team/profile-groups/{id}"""
        return self._request("DELETE", "/api/v1/team/profile-groups/" + _q(id), None, None)

    def get_team_profiles(self):
        """Für dieses Mitglied verschlüsselte Profile

        GET /api/v1/team/profiles"""
        return self._request("GET", "/api/v1/team/profiles", None, None)

    def delete_team_profiles_id(self, id):
        """Team-Freigabe einschließlich aller Serverversionen löschen

        DELETE /api/v1/team/profiles/{id}"""
        return self._request("DELETE", "/api/v1/team/profiles/" + _q(id), None, None)

    def get_team_profiles_id_access(self, id):
        """Empfängerauswahl einer Team-Freigabe

        GET /api/v1/team/profiles/{id}/access"""
        return self._request("GET", "/api/v1/team/profiles/" + _q(id) + "/access", None, None)

    def put_team_profiles_id_access(self, id, body):
        """Zugriff auf eine Team-Freigabe beschränken

        PUT /api/v1/team/profiles/{id}/access"""
        return self._request("PUT", "/api/v1/team/profiles/" + _q(id) + "/access", None, body)

    def post_team_profiles_id_apply(self, id, body):
        """Ausgewählte Cloud-Daten in das verknüpfte lokale Profil übernehmen

        POST /api/v1/team/profiles/{id}/apply"""
        return self._request("POST", "/api/v1/team/profiles/" + _q(id) + "/apply", None, body)

    def post_team_profiles_id_discard(self, id, body):
        """Ungeklärte Sitzung ausdrücklich verwerfen

        POST /api/v1/team/profiles/{id}/discard"""
        return self._request("POST", "/api/v1/team/profiles/" + _q(id) + "/discard", None, body)

    def post_team_profiles_id_download(self, id, body):
        """Freigabe als neues lokales Profil laden

        POST /api/v1/team/profiles/{id}/download"""
        return self._request("POST", "/api/v1/team/profiles/" + _q(id) + "/download", None, body)

    def post_team_profiles_id_handover(self, id, body):
        """Gemeinsames Profil auf anderem Gerät schließen oder hier übernehmen

        POST /api/v1/team/profiles/{id}/handover"""
        return self._request("POST", "/api/v1/team/profiles/" + _q(id) + "/handover", None, body)

    def get_team_profiles_id_lease(self, id):
        """Aktuelle Nutzung einer Team-Freigabe auf anderen Geräten

        GET /api/v1/team/profiles/{id}/lease"""
        return self._request("GET", "/api/v1/team/profiles/" + _q(id) + "/lease", None, None)

    def post_team_profiles_id_publish(self, id, body):
        """Geschlossenes Profil verschlüsselt im Team veröffentlichen

        POST /api/v1/team/profiles/{id}/publish"""
        return self._request("POST", "/api/v1/team/profiles/" + _q(id) + "/publish", None, body)

    def post_team_profiles_id_transfer(self, id, body):
        """Profil in ein anderes Kontoteam übertragen oder teilen

        POST /api/v1/team/profiles/{id}/transfer"""
        return self._request("POST", "/api/v1/team/profiles/" + _q(id) + "/transfer", None, body)

    def get_team_profiles_id_transfer_comparison(self, id, *, direction, scope=None):
        """Cookies, Dateien und Einstellungen vor der Übertragung vergleichen

        GET /api/v1/team/profiles/{id}/transfer-comparison"""
        return self._request("GET", "/api/v1/team/profiles/" + _q(id) + "/transfer-comparison", {"direction": direction, "scope": scope}, None)

    def get_team_profiles_id_transfer_preview(self, id, *, direction, scope=None):
        """Datenumfang und Versionen vor einer Profilübertragung prüfen

        GET /api/v1/team/profiles/{id}/transfer-preview"""
        return self._request("GET", "/api/v1/team/profiles/" + _q(id) + "/transfer-preview", {"direction": direction, "scope": scope}, None)

    def post_team_profiles_id_transfer_cancel(self, id):
        """Noch nicht übernommene Teamübertragung abbrechen

        POST /api/v1/team/profiles/{id}/transfer/cancel"""
        return self._request("POST", "/api/v1/team/profiles/" + _q(id) + "/transfer/cancel", None, None)

    def post_team_profiles_id_transfer_keep_local(self, id):
        """Bestätigte Teamübertragung abschließen und lokale Kopie behalten

        POST /api/v1/team/profiles/{id}/transfer/keep-local"""
        return self._request("POST", "/api/v1/team/profiles/" + _q(id) + "/transfer/keep-local", None, None)

    def post_team_profiles_id_unlink(self, id):
        """Lokales Profil von der Team-Freigabe lösen

        POST /api/v1/team/profiles/{id}/unlink"""
        return self._request("POST", "/api/v1/team/profiles/" + _q(id) + "/unlink", None, None)

    def get_team_profiles_id_versions(self, id, *, before=None):
        """Zugängliche Versionen einer Team-Freigabe

        GET /api/v1/team/profiles/{id}/versions"""
        return self._request("GET", "/api/v1/team/profiles/" + _q(id) + "/versions", {"before": before}, None)

    def delete_team_profiles_id_versions(self, id, *, base_version):
        """Frühere Cloud-Versionen löschen und aktuellen Stand behalten

        DELETE /api/v1/team/profiles/{id}/versions"""
        return self._request("DELETE", "/api/v1/team/profiles/" + _q(id) + "/versions", {"base_version": base_version}, None)

    def delete_team_profiles_id_versions_version(self, id, version):
        """Alte Serverversion einer Team-Freigabe löschen

        DELETE /api/v1/team/profiles/{id}/versions/{version}"""
        return self._request("DELETE", "/api/v1/team/profiles/" + _q(id) + "/versions/" + _q(version), None, None)

    def post_team_profiles_id_versions_version_download(self, id, version):
        """Frühere Team-Version als unabhängige lokale Kopie laden

        POST /api/v1/team/profiles/{id}/versions/{version}/download"""
        return self._request("POST", "/api/v1/team/profiles/" + _q(id) + "/versions/" + _q(version) + "/download", None, None)

    def post_team_profiles_id_versions_version_restore(self, id, version, body):
        """Frühere Cloud-Version im bestehenden Profil wiederherstellen

        POST /api/v1/team/profiles/{id}/versions/{version}/restore"""
        return self._request("POST", "/api/v1/team/profiles/" + _q(id) + "/versions/" + _q(version) + "/restore", None, body)

    def get_team_proxy_pools(self):
        """Synchronisierte Team-Proxy-Pools und Status abrufen

        GET /api/v1/team/proxy-pools"""
        return self._request("GET", "/api/v1/team/proxy-pools", None, None)

    def post_team_proxy_pools_sync(self, body):
        """Team-Proxy-Pools mit dem Server synchronisieren

        POST /api/v1/team/proxy-pools/sync"""
        return self._request("POST", "/api/v1/team/proxy-pools/sync", None, body)

    def get_team_session_protocol(self):
        """Status des geräteübergreifenden Sitzungsprotokolls

        GET /api/v1/team/session-protocol"""
        return self._request("GET", "/api/v1/team/session-protocol", None, None)

    def put_team_session_protocol(self, body):
        """Strikte Sitzungsverwaltung für das Team aktivieren

        PUT /api/v1/team/session-protocol"""
        return self._request("PUT", "/api/v1/team/session-protocol", None, body)

    def post_team_session_restore_barrier(self, body):
        """Starts nach Wiederherstellung einer Teamdatenbank sperren

        POST /api/v1/team/session-restore-barrier"""
        return self._request("POST", "/api/v1/team/session-restore-barrier", None, body)

    def get_team_sessions(self):
        """Geräteübergreifende Profilbelegung gebündelt abrufen

        GET /api/v1/team/sessions"""
        return self._request("GET", "/api/v1/team/sessions", None, None)

    def get_team_sharing(self):
        """Geteilte Profilkennungen

        GET /api/v1/team/sharing"""
        return self._request("GET", "/api/v1/team/sharing", None, None)

    def put_team_sharing(self, body):
        """Profilauswahl eines Mitglieds einschränken

        PUT /api/v1/team/sharing"""
        return self._request("PUT", "/api/v1/team/sharing", None, body)

    def get_team_sharing_kind_id(self, kind, id):
        """Profilauswahl eines Teams

        GET /api/v1/team/sharing/{kind}/{id}"""
        return self._request("GET", "/api/v1/team/sharing/" + _q(kind) + "/" + _q(id), None, None)

    def post_team_synchronize(self):
        """Automatischen Cloud-Profilabgleich jetzt ausführen

        POST /api/v1/team/synchronize"""
        return self._request("POST", "/api/v1/team/synchronize", None, None)

    def get_tokens(self):
        """API-Tokens auflisten (ohne Klartext)

        GET /api/v1/tokens"""
        return self._request("GET", "/api/v1/tokens", None, None)

    def post_tokens(self, body):
        """API-Token erzeugen; der Klartext wird nur in dieser Antwort geliefert

        POST /api/v1/tokens"""
        return self._request("POST", "/api/v1/tokens", None, body)

    def patch_tokens_id(self, id, body):
        """API-Token aktualisieren (Name, Scopes, Profilgruppen-Zugriff, Ablaufzeit)

        PATCH /api/v1/tokens/{id}"""
        return self._request("PATCH", "/api/v1/tokens/" + _q(id), None, body)

    def delete_tokens_id(self, id):
        """API-Token widerrufen

        DELETE /api/v1/tokens/{id}"""
        return self._request("DELETE", "/api/v1/tokens/" + _q(id), None, None)

    def get_trash(self, *, limit=None, cursor=None, offset=None, search=None, delete_source=None):
        """Profile im Papierkorb mit Löschzeitpunkt, Ablauf und Restzeit

        GET /api/v1/trash"""
        return self._request("GET", "/api/v1/trash", {"limit": limit, "cursor": cursor, "offset": offset, "search": search, "delete_source": delete_source}, None)

    def post_trash_backup_coverage(self, body):
        """Profilinhalt vorhandener Datenbanksicherungen und entschlüsselbarer Vollbackups im Zielordner prüfen; unprüfbare Dateien separat zählen

        POST /api/v1/trash/backup-coverage"""
        return self._request("POST", "/api/v1/trash/backup-coverage", None, body)

    def post_trash_empty(self, body):
        """Papierkorb leeren; bestätigte Anzahl zählt alle löschbaren Profile unabhängig von Filtern.

        POST /api/v1/trash/empty"""
        return self._request("POST", "/api/v1/trash/empty", None, body)

    def post_trash_purge(self, body):
        """Ausgewählte Profile endgültig löschen

        POST /api/v1/trash/purge"""
        return self._request("POST", "/api/v1/trash/purge", None, body)

    def post_trash_restore(self, body):
        """Profile wiederherstellen (Ursprungsgruppe, Namenskonflikt mit Zusatz)

        POST /api/v1/trash/restore"""
        return self._request("POST", "/api/v1/trash/restore", None, body)

    def post_trash_resume_purge(self):
        """Nach Prüfung der Systemzeit die angehaltene Endlöschung fortsetzen

        POST /api/v1/trash/resume-purge"""
        return self._request("POST", "/api/v1/trash/resume-purge", None, None)

    def delete_trash_id(self, id):
        """Einen Eintrag endgültig löschen

        DELETE /api/v1/trash/{id}"""
        return self._request("DELETE", "/api/v1/trash/" + _q(id), None, None)

    def get_vault(self):
        """Zustand des Tresors

        GET /api/v1/vault"""
        return self._request("GET", "/api/v1/vault", None, None)

    def post_vault_activity(self):
        """Bedienaktivität für die automatische Tresorsperre melden

        POST /api/v1/vault/activity"""
        return self._request("POST", "/api/v1/vault/activity", None, None)

    def post_vault_lock(self):
        """Tresor sperren, wenn alle Profile und Profilaktionen beendet sind

        POST /api/v1/vault/lock"""
        return self._request("POST", "/api/v1/vault/lock", None, None)

    def get_vault_missing(self):
        """Nach dem Zurücksetzen des Tresors noch fehlende Geheimnisse (Proxys, Konten, eigene Proxys, Passkeys)

        GET /api/v1/vault/missing"""
        return self._request("GET", "/api/v1/vault/missing", None, None)

    def put_vault_password(self, body):
        """Masterpasswort einrichten oder ändern

        PUT /api/v1/vault/password"""
        return self._request("PUT", "/api/v1/vault/password", None, body)

    def post_vault_password_remove(self, body):
        """Masterpasswort entfernen und Windows-Entsperrung verwenden

        POST /api/v1/vault/password/remove"""
        return self._request("POST", "/api/v1/vault/password/remove", None, body)

    def post_vault_recover(self, body):
        """Tresor mit Wiederherstellungsschlüssel für den aktuellen Windows-Benutzer entsperren

        POST /api/v1/vault/recover"""
        return self._request("POST", "/api/v1/vault/recover", None, body)

    def post_vault_recovery_key(self):
        """Wiederherstellungsschlüssel erzeugen; erst nach Bestätigung aktiv

        POST /api/v1/vault/recovery-key"""
        return self._request("POST", "/api/v1/vault/recovery-key", None, None)

    def post_vault_recovery_key_confirm(self, body):
        """Wiederherstellungsschlüssel mit den letzten acht Zeichen bestätigen

        POST /api/v1/vault/recovery-key/confirm"""
        return self._request("POST", "/api/v1/vault/recovery-key/confirm", None, body)

    def post_vault_reset(self, body):
        """Defekten Tresor neu anlegen: nicht mehr lesbare Geheimnisse werden entfernt und als fehlend gemeldet; die alte vault.json bleibt als Kopie erhalten

        POST /api/v1/vault/reset"""
        return self._request("POST", "/api/v1/vault/reset", None, body)

    def post_vault_restore_secrets(self, body):
        """Fehlende Geheimnisse aus einem .adbbackup-Vollbackup oder .adbprofile-Paket wiederherstellen (Proxys über Protokoll/Host/Port/Benutzer, Konten über Plattform und Benutzer)

        POST /api/v1/vault/restore-secrets"""
        return self._request("POST", "/api/v1/vault/restore-secrets", None, body)

    def post_vault_rotate(self):
        """Tresorschlüssel erneuern und alle Geheimnisse neu verschlüsseln

        POST /api/v1/vault/rotate"""
        return self._request("POST", "/api/v1/vault/rotate", None, None)

    def put_vault_settings(self, body):
        """Automatische Sperre nach Inaktivität einstellen; null Minuten deaktiviert sie

        PUT /api/v1/vault/settings"""
        return self._request("PUT", "/api/v1/vault/settings", None, body)

    def post_vault_unlock(self, body):
        """Tresor mit Masterpasswort entsperren

        POST /api/v1/vault/unlock"""
        return self._request("POST", "/api/v1/vault/unlock", None, body)

    def get_version(self):
        """Versionen von App, API und Datenbank

        GET /api/v1/version"""
        return self._request("GET", "/api/v1/version", None, None)

    def post_web_workspace_labels_collection_id(self, collection, id, body):
        """Gespeicherte Web-Änderung an Tag oder Status übernehmen

        POST /api/v1/web-workspace/labels/{collection}/{id}"""
        return self._request("POST", "/api/v1/web-workspace/labels/" + _q(collection) + "/" + _q(id), None, body)

    def get_webhooks(self):
        """Ausgehende Webhooks auflisten (ohne Signaturschlüssel)

        GET /api/v1/webhooks"""
        return self._request("GET", "/api/v1/webhooks", None, None)

    def post_webhooks(self, body):
        """Ausgehenden Webhook anlegen; Signaturschlüssel wird einmalig in dieser Antwort geliefert

        POST /api/v1/webhooks"""
        return self._request("POST", "/api/v1/webhooks", None, body)

    def put_webhooks_id(self, id, body):
        """Ausgehenden Webhook aktualisieren und optional Signaturschlüssel rotieren

        PUT /api/v1/webhooks/{id}"""
        return self._request("PUT", "/api/v1/webhooks/" + _q(id), None, body)

    def delete_webhooks_id(self, id):
        """Ausgehenden Webhook einschließlich Zustellprotokoll löschen

        DELETE /api/v1/webhooks/{id}"""
        return self._request("DELETE", "/api/v1/webhooks/" + _q(id), None, None)

    def get_webhooks_id_deliveries(self, id, *, limit=None):
        """Letzte Zustellversuche eines Webhooks abrufen

        GET /api/v1/webhooks/{id}/deliveries"""
        return self._request("GET", "/api/v1/webhooks/" + _q(id) + "/deliveries", {"limit": limit}, None)

    def post_webhooks_id_test(self, id):
        """Signierten Test-Ping (webhook.test) synchron an den Webhook senden

        POST /api/v1/webhooks/{id}/test"""
        return self._request("POST", "/api/v1/webhooks/" + _q(id) + "/test", None, None)

    def post_windows_arrange(self, body):
        """Fenster geöffneter Profile anordnen. layout: nach Profilnummer auf die Zonen der aktiven Vorlage des Bildschirms (oder layout_id) verteilen, weitere Fenster auf Bildschirme mit aktiver Vorlage, danach versetzt gestapelt; unter Windows füllt der sichtbare Fensterrahmen die Zone. grid: gleich große Kacheln, cascade: versetzt übereinander in einem Bildschirmbereich (Koordinaten in geräteunabhängigen Pixeln)

        POST /api/v1/windows/arrange"""
        return self._request("POST", "/api/v1/windows/arrange", None, body)

    def get_windows_layouts(self):
        """Vorlagen für die Fensteranordnung (Zonen als Anteile der Arbeitsfläche, Abstand und Randabstand in Pixeln) und die je Bildschirm aktive Vorlage abrufen

        GET /api/v1/windows/layouts"""
        return self._request("GET", "/api/v1/windows/layouts", None, None)

    def post_windows_layouts(self, body):
        """Eigene Vorlage für die Fensteranordnung anlegen

        POST /api/v1/windows/layouts"""
        return self._request("POST", "/api/v1/windows/layouts", None, body)

    def put_windows_layouts_active(self, body):
        """Vorlage für einen Bildschirm aktivieren (layout_id null: Bildschirm bei der Anordnung auslassen)

        PUT /api/v1/windows/layouts/active"""
        return self._request("PUT", "/api/v1/windows/layouts/active", None, body)

    def put_windows_layouts_id(self, id, body):
        """Vorlage für die Fensteranordnung ändern (mitgelieferte Vorlagen behalten ihre Art)

        PUT /api/v1/windows/layouts/{id}"""
        return self._request("PUT", "/api/v1/windows/layouts/" + _q(id), None, body)

    def delete_windows_layouts_id(self, id):
        """Eigene Vorlage löschen; eine mitgelieferte Vorlage wird auf den Auslieferungszustand zurückgesetzt

        DELETE /api/v1/windows/layouts/{id}"""
        return self._request("DELETE", "/api/v1/windows/layouts/" + _q(id), None, None)

    def post_windows_uniform(self, body):
        """Fenstergröße des Steuerprofils auf ausgewählte Profile übertragen, Positionen erhalten

        POST /api/v1/windows/uniform"""
        return self._request("POST", "/api/v1/windows/uniform", None, body)

    def post_windows_visibility(self, body):
        """Fenster einzelner oder aller laufenden Profile einblenden, ausblenden, fokussieren oder wiederherstellen

        POST /api/v1/windows/visibility"""
        return self._request("POST", "/api/v1/windows/visibility", None, body)

    def post_windows_id_bounds(self, id, body):
        """Position und Größe eines Profilfensters setzen oder es minimieren, maximieren bzw. wiederherstellen

        POST /api/v1/windows/{id}/bounds"""
        return self._request("POST", "/api/v1/windows/" + _q(id) + "/bounds", None, body)


AdbrowserClient = TabGeckoClient
