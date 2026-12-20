import { feedbackEnabled, handleFeedback } from '../lib/feedback-core.js';

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    },
  });
}

export async function onRequestOptions() {
  return json(204, {});
}

export async function onRequestGet({ env }) {
  return json(200, { ok: true, enabled: feedbackEnabled(env.SLACK_WEBHOOK_URL) });
}

export async function onRequestPost({ request, env }) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    return json(400, { ok: false, error: 'invalid_json' });
  }

  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
  const result = await handleFeedback({
    body,
    ip: String(ip).split(',')[0].trim(),
    webhookUrl: env.SLACK_WEBHOOK_URL,
  });
  return json(result.status, result.body);
}
