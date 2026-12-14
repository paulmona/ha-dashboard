import { describe, expect, it } from 'vitest';
import type { HassEntities } from 'home-assistant-js-websocket';
import { answeringAgent } from './assist';

const ent = (id: string, state: string) => ({ [id]: { entity_id: id, state, attributes: {}, context: { id: '', parent_id: null, user_id: null }, last_changed: '', last_updated: '' } });
const agents = { 'conversation.claude': { name: 'Sunday' }, 'conversation.home_assistant': { name: 'Home Assistant' } };

describe('answeringAgent', () => {
  const since = '2026-12-14T00:00:00Z';
  it('picks the agent used since the run started', () => {
    const e: HassEntities = { ...ent('conversation.claude', '2026-12-13T23:00:00Z'), ...ent('conversation.home_assistant', '2026-12-14T00:00:04Z') };
    expect(answeringAgent(e, agents, since)?.name).toBe('Home Assistant');
  });
  it('is unknown before any agent has been used in this run', () => {
    const e: HassEntities = { ...ent('conversation.claude', '2026-12-13T23:00:00Z'), ...ent('conversation.home_assistant', 'unknown') };
    expect(answeringAgent(e, agents, since)).toBeUndefined();
  });
  it('is unknown without agents or a start time', () => {
    expect(answeringAgent({}, undefined, since)).toBeUndefined();
    expect(answeringAgent({}, agents, undefined)).toBeUndefined();
  });
});
