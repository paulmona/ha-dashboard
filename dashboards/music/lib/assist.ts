import type { HassEntities } from 'home-assistant-js-websocket';
import type { MusicConfig } from './types';

/**
 * Which assistant this voice request is for.
 *
 * With a wake word sensor (Ava's "Last Wake Word"), that's known from the moment it starts listening: the agent
 * whose `wakeWord` matches. Otherwise, or when the request didn't start with a wake word, fall back to the
 * conversation agents' states, each the time it last handled a request: the one used since this run started is
 * the one answering, known from Thinking on.
 */
export function answeringAgent(entities: HassEntities, assist: MusicConfig['assist'], since: string | undefined) {
  if (!assist?.agents || !since) return undefined;
  const agents = Object.entries(assist.agents);

  const heard = assist.wakeWordSensor ? entities[assist.wakeWordSensor]?.state.trim().toLowerCase() : '';
  const byWakeWord = heard ? agents.find(([, a]) => a.wakeWord?.trim().toLowerCase() === heard)?.[1] : undefined;
  if (byWakeWord) return byWakeWord;

  const start = Date.parse(since);
  return agents.find(([id]) => Date.parse(entities[id]?.state ?? '') >= start)?.[1];
}

/**
 * Whether the satellite is handling a voice request, given whether it was before this state. A request goes through
 * listening or processing; an announcement goes straight to responding, and has no pipeline reply to fetch.
 */
export function isRequest(before: boolean, state: 'listening' | 'processing' | 'responding' | undefined): boolean {
  return state === 'responding' ? before : !!state;
}
