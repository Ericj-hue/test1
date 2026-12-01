// @ts-nocheck  A Supabase Edge Function (runs on Deno). The key is set on the server only:
//   supabase secrets set ANTHROPIC_API_KEY=...
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';

import { DAILY_LIMIT, readBody, readReply, request } from './prompt.ts';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (!Deno.env.get('ANTHROPIC_API_KEY')) return json({ error: 'The cloud coach is not set up on the server.' }, 503);
  let body;
  try {
    body = readBody(await req.json());
  } catch (e) {
    return json({ error: e instanceof SyntaxError ? 'Bad request.' : e.message }, 400);
  }
  // Acts as the signed-in person, so the usage limit is theirs.
  const db = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const { data: allowed, error } = await db.rpc('coach_allow', { chars: body.question.length, daily: DAILY_LIMIT });
  if (error) return json({ error: 'Please sign in again.' }, 401);
  if (!allowed) return json({ error: `You have reached today's limit of ${DAILY_LIMIT} cloud answers. The on-device coach still works.` }, 429);
  try {
    const reply = await new Anthropic().beta.messages.create(request(body));
    return json({ text: readReply(reply) });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'The cloud coach is not set up correctly on the server.' }, 503);
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'The cloud coach is busy. Try again in a minute.' }, 429);
    if (e instanceof Anthropic.APIError) return json({ error: 'The cloud coach is unavailable right now.' }, 502);
    return json({ error: 'The coach did not answer. Please try again.' }, 502);
  }
});
