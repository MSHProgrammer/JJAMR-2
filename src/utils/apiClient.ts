export interface ApiResult<T = Record<string, any>> {
  ok: boolean;
  status: number;
  data: T | null;
  rawText: string;
  isHtmlOrStatic: boolean;
  isAuthBlocked: boolean;
  networkError: boolean;
}

export async function tryUnlockIframeStorageAccess(): Promise<void> {
  try {
    if (
      typeof window !== 'undefined' &&
      window.self !== window.top &&
      typeof document.requestStorageAccess === 'function'
    ) {
      await document.requestStorageAccess();
    }
  } catch {
    // Browser denied or unsupported; ignore cleanly
  }
}

function extractAuthHeader(headers?: HeadersInit): string | undefined {
  if (!headers) return undefined;
  if (headers instanceof Headers) {
    return headers.get('Authorization') || headers.get('authorization') || undefined;
  }
  if (Array.isArray(headers)) {
    const found = headers.find(([k]) => k.toLowerCase() === 'authorization');
    return found?.[1];
  }
  const rec = headers as Record<string, string>;
  return rec.Authorization || rec.authorization || undefined;
}

function mapRouteToWsRpc(
  url: string,
  options: RequestInit
): { action: string; payload: Record<string, unknown> } | null {
  try {
    const parsed = new URL(url, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
    const pathname = parsed.pathname;
    let bodyObj: Record<string, unknown> = {};
    if (typeof options.body === 'string' && options.body.trim()) {
      try {
        bodyObj = JSON.parse(options.body) as Record<string, unknown>;
      } catch {
        bodyObj = {};
      }
    }
    const authHeader = extractAuthHeader(options.headers);
    if (authHeader && !bodyObj._authHeader) {
      bodyObj._authHeader = authHeader;
    }

    if (pathname === '/api/users/register') return { action: 'users_register', payload: bodyObj };
    if (pathname === '/api/users/sync-presence') return { action: 'users_sync_presence', payload: bodyObj };
    if (pathname === '/api/users/claim-admin-qr') return { action: 'users_claim_admin_qr', payload: bodyObj };
    if (pathname === '/api/friends/state') {
      return { action: 'friends_state', payload: { username: parsed.searchParams.get('username') || '' } };
    }
    if (pathname === '/api/friends/request') return { action: 'friends_request', payload: bodyObj };
    if (pathname === '/api/friends/respond') return { action: 'friends_respond', payload: bodyObj };
    if (pathname === '/api/friends/invite-room') return { action: 'friends_invite_room', payload: bodyObj };
    if (pathname === '/api/notifications/read') return { action: 'notifications_read', payload: bodyObj };
    if (pathname === '/api/cheats/redeem') return { action: 'cheats_redeem', payload: bodyObj };
    if (pathname === '/api/catalog') return { action: 'catalog_get', payload: bodyObj };
    if (pathname === '/api/jamrain/data') return { action: 'jamrain_data', payload: bodyObj };
    if (pathname === '/api/barrah/categories') return { action: 'barrah_categories', payload: bodyObj };
    if (pathname === '/api/reports') return { action: 'reports_create', payload: bodyObj };
    if (pathname === '/api/detective/cases') return { action: 'detective_cases', payload: bodyObj };
    if (pathname === '/api/detective/verify') return { action: 'detective_verify', payload: bodyObj };
    if (pathname === '/api/ism/analyze-answers') return { action: 'ism_analyze', payload: bodyObj };
    if (pathname === '/api/auth/register') return { action: 'auth_register', payload: bodyObj };
    if (pathname === '/api/auth/login') return { action: 'auth_login', payload: bodyObj };
    if (pathname === '/api/auth/me') return { action: 'auth_me', payload: bodyObj };
    if (pathname === '/api/plus/checkout') return { action: 'plus_checkout', payload: bodyObj };
    if (pathname === '/api/plus/free-unlock') return { action: 'plus_free_unlock', payload: bodyObj };
    if (pathname === '/api/plus/customize') return { action: 'plus_customize', payload: bodyObj };
    if (pathname === '/api/tv/create') return { action: 'tv_create', payload: bodyObj };
    if (pathname.startsWith('/api/tv/status/')) {
      const tvCode = decodeURIComponent(pathname.slice('/api/tv/status/'.length));
      return { action: 'tv_status', payload: { ...bodyObj, tvCode } };
    }
    if (pathname === '/api/tv/pair') return { action: 'tv_pair', payload: bodyObj };
    if (pathname === '/api/tv/cast') return { action: 'tv_cast', payload: bodyObj };
    if (pathname === '/api/legends/leaderboard') {
      return {
        action: 'legends_leaderboard',
        payload: {
          category: parsed.searchParams.get('category') || 'overall',
          limit: Number(parsed.searchParams.get('limit')) || 50,
        },
      };
    }
    if (pathname === '/api/legends/catalog') {
      return { action: 'legends_catalog', payload: { legendKey: parsed.searchParams.get('legendKey') || '' } };
    }
    if (pathname === '/api/legends/me') {
      return { action: 'legends_me', payload: { ...bodyObj, legendKey: parsed.searchParams.get('legendKey') || bodyObj.legendKey || '' } };
    }
    if (pathname.startsWith('/api/legends/profile/')) {
      const targetKey = decodeURIComponent(pathname.slice('/api/legends/profile/'.length));
      return { action: 'legends_profile', payload: { ...bodyObj, targetKey, legendKey: parsed.searchParams.get('legendKey') || '' } };
    }
    if (pathname === '/api/legends/register-identity') return { action: 'legends_register_identity', payload: bodyObj };
    if (pathname === '/api/legends/equip') return { action: 'legends_equip', payload: bodyObj };
    if (pathname === '/api/legends/ack-unlocks') return { action: 'legends_ack_unlocks', payload: bodyObj };
    if (pathname === '/api/legends/notifications') {
      return { action: 'legends_notifications', payload: { ...bodyObj, legendKey: parsed.searchParams.get('legendKey') || bodyObj.legendKey || '' } };
    }
    if (pathname === '/api/legends/notifications/read') {
      return { action: 'legends_notifications_read', payload: bodyObj };
    }

    // Admin endpoints (strictly enforced server-side by dev host + valid admin token)
    const method = (options.method || 'GET').toUpperCase();
    if (pathname === '/api/admin/snapshot') return { action: 'admin_snapshot', payload: bodyObj };
    if (pathname === '/api/admin/action') return { action: 'admin_action', payload: bodyObj };
    if (pathname.startsWith('/api/admin/reports/')) {
      const id = decodeURIComponent(pathname.slice('/api/admin/reports/'.length));
      if (method === 'DELETE') return { action: 'admin_report_delete', payload: { ...bodyObj, _id: id } };
      return { action: 'admin_report_update', payload: { ...bodyObj, _id: id } };
    }
    if (pathname.startsWith('/api/admin/games/') && method === 'PUT') {
      const id = decodeURIComponent(pathname.slice('/api/admin/games/'.length));
      return { action: 'admin_game_update', payload: { ...bodyObj, _id: id } };
    }
    if (pathname === '/api/admin/cheats' && method === 'POST') {
      return { action: 'admin_cheat_create', payload: bodyObj };
    }
    if (pathname.startsWith('/api/admin/cheats/') && method === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/admin/cheats/'.length));
      return { action: 'admin_cheat_delete', payload: { ...bodyObj, _id: id } };
    }
    if (pathname === '/api/admin/legends/badges' && method === 'GET') {
      return { action: 'admin_legends_badges_get', payload: bodyObj };
    }
    if (pathname === '/api/admin/legends/badges' && method === 'POST') {
      return { action: 'admin_legends_badges_save', payload: bodyObj };
    }
    if (pathname.startsWith('/api/admin/legends/badges/')) {
      const id = decodeURIComponent(pathname.slice('/api/admin/legends/badges/'.length));
      if (method === 'DELETE') return { action: 'admin_legends_badges_delete', payload: { ...bodyObj, _id: id } };
      return { action: 'admin_legends_badges_save', payload: { ...bodyObj, _id: id } };
    }
    if (pathname === '/api/admin/legends/grant' && method === 'POST') {
      return { action: 'admin_legends_grant', payload: bodyObj };
    }
    return null;
  } catch {
    return null;
  }
}

let sharedRpcWs: WebSocket | null = null;
let sharedRpcConnectPromise: Promise<WebSocket | null> | null = null;
const pendingRpcMap = new Map<
  string,
  { resolve: (res: { ok: boolean; status: number; data: unknown } | null) => void; timer: number }
>();

function getOrConnectRpcWs(): Promise<WebSocket | null> {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return Promise.resolve(null);
  const host = window.location.hostname;
  if (['pages.dev', 'netlify.app', 'github.io'].some((s) => host.endsWith(s))) {
    return Promise.resolve(null);
  }
  if (sharedRpcWs && sharedRpcWs.readyState === WebSocket.OPEN) {
    return Promise.resolve(sharedRpcWs);
  }
  if (sharedRpcConnectPromise) return sharedRpcConnectPromise;

  sharedRpcConnectPromise = new Promise((resolve) => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    let settled = false;
    const done = (ws: WebSocket | null) => {
      if (settled) return;
      settled = true;
      sharedRpcConnectPromise = null;
      resolve(ws);
    };
    const timeout = window.setTimeout(() => done(null), 5000);
    try {
      const ws = new WebSocket(wsUrl);
      ws.onopen = () => {
        clearTimeout(timeout);
        sharedRpcWs = ws;
        done(ws);
      };
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg?.type === 'ws_rpc_result' && typeof msg.rpcId === 'string') {
            const pending = pendingRpcMap.get(msg.rpcId);
            if (pending) {
              clearTimeout(pending.timer);
              pendingRpcMap.delete(msg.rpcId);
              pending.resolve({
                ok: Boolean(msg.ok),
                status: Number(msg.status || 200),
                data: msg.data ?? null,
              });
            }
          }
        } catch {
          // ignore
        }
      };
      ws.onclose = () => {
        clearTimeout(timeout);
        if (sharedRpcWs === ws) sharedRpcWs = null;
        done(null);
      };
      ws.onerror = () => {
        clearTimeout(timeout);
        if (sharedRpcWs === ws) sharedRpcWs = null;
        done(null);
      };
    } catch {
      clearTimeout(timeout);
      done(null);
    }
  });

  return sharedRpcConnectPromise;
}

async function tryWsRpc<T>(
  url: string,
  options: RequestInit
): Promise<ApiResult<T> | null> {
  const mapped = mapRouteToWsRpc(url, options);
  if (!mapped) return null;
  const ws = await getOrConnectRpcWs();
  if (!ws || ws.readyState !== WebSocket.OPEN) return null;

  const rpcId = `rpc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const res = await new Promise<{ ok: boolean; status: number; data: unknown } | null>((resolve) => {
    const timer = window.setTimeout(() => {
      pendingRpcMap.delete(rpcId);
      resolve(null);
    }, 6500);
    pendingRpcMap.set(rpcId, { resolve, timer });
    try {
      ws.send(
        JSON.stringify({
          type: 'ws_rpc',
          rpcId,
          action: mapped.action,
          payload: mapped.payload,
        })
      );
    } catch {
      clearTimeout(timer);
      pendingRpcMap.delete(rpcId);
      resolve(null);
    }
  });

  if (!res) return null;
  return {
    ok: res.ok && res.data !== null,
    status: res.status,
    data: (res.data as T) ?? null,
    rawText: '',
    isHtmlOrStatic: false,
    isAuthBlocked: false,
    networkError: false,
  };
}

export async function apiFetchJson<T = Record<string, any>>(
  url: string,
  options: RequestInit = {},
  config?: { unlockStorageOnGesture?: boolean }
): Promise<ApiResult<T>> {
  if (config?.unlockStorageOnGesture) {
    await tryUnlockIframeStorageAccess();
  }

  const doFetch = async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 9000) : null;
    try {
      return await fetch(url, {
        credentials: 'include',
        cache: 'no-store',
        signal: controller?.signal,
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
      });
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  try {
    let res = await doFetch();
    if ([502, 503, 504].includes(res.status)) {
      await new Promise((r) => window.setTimeout(r, 900));
      res = await doFetch();
    }

    const rawText = await res.text();
    let parsed: T | null = null;
    try {
      parsed = rawText ? (JSON.parse(rawText) as T) : null;
    } catch {
      parsed = null;
    }

    const lower = rawText.toLowerCase();
    const isAuthBlocked =
      !parsed &&
      (res.status === 405 ||
        lower.includes('__cookie_check') ||
        lower.includes('applet-auth-bridge') ||
        lower.includes('405 not allowed') ||
        lower.includes('aistudio'));

    const isHtmlOrStatic =
      !parsed &&
      (res.status === 404 ||
        res.status === 405 ||
        isAuthBlocked ||
        lower.includes('<!doctype html') ||
        lower.includes('<html'));

    if (isHtmlOrStatic || isAuthBlocked) {
      const wsFallback = await tryWsRpc<T>(url, options);
      if (wsFallback) return wsFallback;
    }

    return {
      ok: res.ok && parsed !== null,
      status: res.status,
      data: parsed,
      rawText,
      isHtmlOrStatic,
      isAuthBlocked,
      networkError: false,
    };
  } catch {
    const wsFallback = await tryWsRpc<T>(url, options);
    if (wsFallback) return wsFallback;

    return {
      ok: false,
      status: 0,
      data: null,
      rawText: '',
      isHtmlOrStatic: true,
      isAuthBlocked: false,
      networkError: true,
    };
  }
}
