import {
  callService,
  createConnection,
  getAuth,
  subscribeEntities,
  type Auth,
  type AuthData,
  type Connection,
  type HassEntities,
  type HassEntity,
  type HassServiceTarget,
} from 'home-assistant-js-websocket';

const TOKEN_KEY = 'ha-dashboard-tokens';

// Raw state: the entity map is replaced wholesale on every update, and deep
// proxying a few hundred entities is too slow for a low-end wall tablet.
let entities = $state.raw<HassEntities>({});
let connected = $state(false);
let hassUrl = $state('');
let conn: Connection | undefined;

export const ha = {
  get entities() { return entities; },
  get connected() { return connected; },
  get hassUrl() { return hassUrl; },
};

export function entity(id: string | undefined): HassEntity | undefined {
  return id ? entities[id] : undefined;
}

export function num(id: string | undefined): number | null {
  const s = entity(id)?.state;
  if (s === undefined || s === 'unknown' || s === 'unavailable') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export async function connect(url?: string): Promise<void> {
  // Uses Home Assistant's own login flow: the first visit redirects to the HA
  // login page, and the refresh token is kept in this browser's localStorage.
  // No access token is ever written to a file served from /local.
  const auth: Auth = await getAuth({
    hassUrl: url || location.origin,
    saveTokens: (data: AuthData | null) => {
      if (data) localStorage.setItem(TOKEN_KEY, JSON.stringify(data));
      else localStorage.removeItem(TOKEN_KEY);
    },
    loadTokens: async () => {
      const raw = localStorage.getItem(TOKEN_KEY);
      return raw ? (JSON.parse(raw) as AuthData) : undefined;
    },
  });
  if (location.search.includes('auth_callback=1')) history.replaceState(null, '', location.pathname);

  hassUrl = auth.data.hassUrl;
  conn = await createConnection({ auth });
  connected = true;
  conn.addEventListener('ready', () => { connected = true; });
  conn.addEventListener('disconnected', () => { connected = false; });
  subscribeEntities(conn, (e) => { entities = e; });
  keepAlive(conn);
}

const PING_EVERY = 10_000;
const PONG_WITHIN = 4000;

/**
 * A tablet's connection can die while its screen is off without the browser being told. The page then looks fine
 * but gets no more updates, and misses an alarm. So ask HA for a sign of life, and reconnect if none comes.
 */
function keepAlive(c: Connection) {
  let checking = false;
  async function check() {
    if (checking || !c.connected) return;
    checking = true;
    const began = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const alive = await Promise.race([
      c.ping().then(() => true, () => true), // rejected: the library already knows it's gone and is reconnecting
      new Promise<boolean>((r) => { timer = setTimeout(() => r(false), PONG_WITHIN); }),
    ]);
    clearTimeout(timer);
    checking = false;
    if (alive) return;
    // Suspended while waiting, so the answer may just not have been read yet: ask again.
    if (Date.now() - began > PONG_WITHIN * 2) return void check();
    const back = () => {
      c.removeEventListener('ready', back);
      call('system_log', 'write', { message: 'Connection was dead without notice, reconnected', level: 'warning', logger: 'ha_dashboard.connection' }).catch(() => {});
    };
    c.addEventListener('ready', back);
    c.reconnect(true);
  }
  setInterval(check, PING_EVERY);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void check(); });
}

export function service(domain: string, name: string, entityId: string): Promise<unknown> {
  if (!conn) return Promise.reject(new Error('Not connected'));
  return callService(conn, domain, name, { entity_id: entityId });
}

export function call(domain: string, name: string, data?: object, target?: HassServiceTarget): Promise<unknown> {
  if (!conn) return Promise.reject(new Error('Not connected'));
  return callService(conn, domain, name, data, target);
}

/** For services that return data, such as spotifyplus.search_tracks. */
export async function callForResponse<T>(domain: string, name: string, data?: object, target?: HassServiceTarget): Promise<T> {
  if (!conn) throw new Error('Not connected');
  const r = (await callService(conn, domain, name, data, target, true)) as { response: T };
  return r.response;
}

/** A raw websocket command, such as assist_pipeline/pipeline/list. */
export function message<T>(msg: { type: string; [key: string]: unknown }): Promise<T> {
  if (!conn) return Promise.reject(new Error('Not connected'));
  return conn.sendMessagePromise<T>(msg);
}

/** Fills the entity map without connecting, for ?demo previews of a dashboard's layout. */
export function preview(e: HassEntities): void {
  entities = e;
  connected = true;
}

export interface BrowseNode {
  title: string;
  media_content_id: string;
  media_content_type: string;
  media_class?: string;
  thumbnail?: string | null;
  can_play?: boolean;
  can_expand?: boolean;
  children?: BrowseNode[];
}

/** Media browser of a media_player, as in HA's Media panel. Omit the ids for the top level. */
export function browse(entityId: string, contentId?: string, contentType?: string): Promise<BrowseNode> {
  if (!conn) return Promise.reject(new Error('Not connected'));
  return conn.sendMessagePromise<BrowseNode>({
    type: 'media_player/browse_media', entity_id: entityId,
    ...(contentId ? { media_content_id: contentId, media_content_type: contentType } : {}),
  });
}
