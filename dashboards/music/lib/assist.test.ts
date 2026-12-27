import { describe, expect, it } from 'vitest';
import type { HassEntities } from 'home-assistant-js-websocket';
import { answeringAgent, isRequest } from './assist';

const ent = (id: string, state: string) => ({ [id]: { entity_id: id, state, attributes: {}, context: { id: '', parent_id: null, user_id: null }, last_changed: '', last_updated: '' } });
const agents = { 'conversation.claude': { name: 'Sunday', wakeWord: 'Hey Sunday' }, 'conversation.home_assistant': { name: 'Home Assistant', wakeWord: 'Okay Computer' } };
const assist = { entity: 'assist_satellite.x', agents };
const withSensor = { ...assist, wakeWordSensor: 'sensor.last_wake_word' };

describe('answeringAgent', () => {
  const since = '2026-12-14T00:00:00Z';
  it('picks the agent used since the run started', () => {
    const e: HassEntities = { ...ent('conversation.claude', '2026-12-13T23:00:00Z'), ...ent('conversation.home_assistant', '2026-12-14T00:00:04Z') };
    expect(answeringAgent(e, assist, since)?.name).toBe('Home Assistant');
  });
  it('is unknown before any agent has been used in this run', () => {
    const e: HassEntities = { ...ent('conversation.claude', '2026-12-13T23:00:00Z'), ...ent('conversation.home_assistant', 'unknown') };
    expect(answeringAgent(e, assist, since)).toBeUndefined();
  });
  it('is unknown without agents or a start time', () => {
    expect(answeringAgent({}, undefined, since)).toBeUndefined();
    expect(answeringAgent({}, assist, undefined)).toBeUndefined();
  });
  it('knows the agent from the wake word as soon as it is heard', () => {
    const e: HassEntities = { ...ent('sensor.last_wake_word', 'okay computer'), ...ent('conversation.claude', '2026-12-13T23:00:00Z') };
    expect(answeringAgent(e, withSensor, since)?.name).toBe('Home Assistant');
  });
  it('falls back to the agents when no wake word started the request', () => {
    const e: HassEntities = { ...ent('sensor.last_wake_word', ''), ...ent('conversation.claude', '2026-12-14T00:00:03Z') };
    expect(answeringAgent(e, withSensor, since)?.name).toBe('Sunday');
  });
});

describe('isRequest', () => {
  const run = (...states: Parameters<typeof isRequest>[1][]) => states.reduce<boolean[]>((seen, s) => [...seen, isRequest(seen[seen.length - 1] ?? false, s)], []);

  it('stays true from listening through the reply', () => {
    expect(run('listening', 'processing', 'responding', undefined)).toEqual([true, true, true, false]);
  });
  it('is false for an announcement, then true once the satellite listens for the answer', () => {
    expect(run('responding', undefined, 'listening', 'processing', 'responding')).toEqual([false, false, true, true, true]);
    expect(run('responding', 'listening')).toEqual([false, true]);
  });
  it('does not carry over from an earlier request', () => {
    expect(run('listening', 'responding', undefined, 'responding')).toEqual([true, true, false, false]);
  });
});
