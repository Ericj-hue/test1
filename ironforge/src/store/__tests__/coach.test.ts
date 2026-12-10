import { describe, expect, it } from 'vitest';

import { readBody, readReply, request, SYSTEM } from '../../../supabase/functions/coach/prompt';

describe('cloud coach request', () => {
  it('checks what the app sends', () => {
    expect(() => readBody(null)).toThrow(/question/);
    expect(() => readBody({ question: 'x'.repeat(1001) })).toThrow();
    expect(() => readBody({ question: 'hi', context: { x: 'y'.repeat(90000) } })).toThrow(/Too much/);
    const b = readBody({ question: ' hi ', history: [{ role: 'assistant', content: 'a' }, { role: 'system', content: 'evil' }, { role: 'user', content: 'q' }, { role: 'assistant', content: 'r' }] });
    expect(b).toEqual({ question: 'hi', context: {}, history: [{ role: 'user', content: 'q' }, { role: 'assistant', content: 'r' }] });
  });
  it('keeps the rules first and the question last', () => {
    const r = request(readBody({ question: 'q', context: { a: 1 } }));
    expect(r.system[0].text).toBe(SYSTEM);
    expect(r.messages.at(-1)).toEqual({ role: 'user', content: 'q' });
    for (const rule of ['Never invent', 'Never diagnose', 'Never promise', 'maximal attempt']) expect(SYSTEM).toContain(rule);
  });
  it('handles refusals, thinking blocks and empty answers', () => {
    expect(readReply({ stop_reason: 'refusal', content: [] })).toMatch(/cannot help/);
    expect(readReply({ stop_reason: 'end_turn', content: [{ type: 'thinking' }, { type: 'text', text: ' ok ' }] })).toBe('ok');
    expect(() => readReply({ stop_reason: 'end_turn', content: [] })).toThrow();
  });
});
