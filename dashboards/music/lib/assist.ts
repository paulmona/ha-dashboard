import type { HassEntities } from 'home-assistant-js-websocket';
import type { AssistAgent } from './types';

/**
 * Which assistant is answering the current voice request. HA doesn't expose the wake word to a non-admin
 * login, but each conversation agent's state is the time it last handled a request, so the one used since
 * this run started listening is the one answering. Unknown until the request reaches an agent.
 */
export function answeringAgent(entities: HassEntities, agents: Record<string, AssistAgent> | undefined, since: string | undefined) {
  if (!agents || !since) return undefined;
  const start = Date.parse(since);
  for (const [id, agent] of Object.entries(agents)) {
    const used = Date.parse(entities[id]?.state ?? '');
    if (used >= start) return agent;
  }
  return undefined;
}
