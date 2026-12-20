const MAX_MESSAGE_LENGTH = 2000;
const MAX_NAME_LENGTH = 80;
const MAX_EMAIL_LENGTH = 254;
const MAX_PAGE_LENGTH = 300;
const MIN_FILL_MS = 2000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FEEDBACK_PER_IP = { limit: 5, windowMs: 60 * 60 * 1000 };
const FEEDBACK_TOTAL = { limit: 200, windowMs: 24 * 60 * 60 * 1000 };

const rateBuckets = new Map();

function trimmed(value) {
  return String(value ?? '').trim();
}

function looksAutomated(body) {
  const fillMs = Number(body.fillMs);
  return Boolean(trimmed(body.website)) || !Number.isFinite(fillMs) || fillMs < MIN_FILL_MS;
}

function isRateLimited(key, { limit, windowMs }) {
  const now = Date.now();
  const current = rateBuckets.get(key);
  if (!current || current.windowStart <= now - windowMs) {
    rateBuckets.set(key, { windowStart: now, count: 1 });
    return false;
  }
  current.count += 1;
  return current.count > limit;
}

export function feedbackEnabled(webhookUrl) {
  return Boolean(slackWebhookUrl(webhookUrl));
}

function slackWebhookUrl(value) {
  const url = trimmed(value);
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'hooks.slack.com') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function escapeSlack(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function quote(value) {
  return escapeSlack(value)
    .split('\n')
    .map((line) => `>${line}`)
    .join('\n');
}

async function notifyFeedback(webhookUrl, { message, name, email, page }) {
  const from = [name, email].filter(Boolean).join(' · ') || 'Anonymous';
  const where = page ? ` on \`${escapeSlack(page)}\`` : '';
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: `*New Tabletop feedback* from ${escapeSlack(from)}${where}\n${quote(message)}`,
      unfurl_links: false,
      unfurl_media: false,
    }),
  });
  if (!response.ok) {
    throw new Error(`Slack webhook returned ${response.status}`);
  }
}

function validate(body) {
  const message = trimmed(body.message);
  const name = trimmed(body.name);
  const email = trimmed(body.email);
  const page = trimmed(body.page);
  const fieldErrors = {};

  if (!message) fieldErrors.message = 'Write a message first.';
  else if (message.length > MAX_MESSAGE_LENGTH) fieldErrors.message = 'Please keep it under 2000 characters.';
  if (name.length > MAX_NAME_LENGTH) fieldErrors.name = 'Please keep the name under 80 characters.';
  if (email && (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email))) {
    fieldErrors.email = 'Please enter a valid email, or leave it empty.';
  }
  if (Object.keys(fieldErrors).length) {
    return { ok: false, status: 400, body: { ok: false, error: 'validation_failed', fieldErrors } };
  }

  const isLocalPath = page.startsWith('/') && !page.startsWith('//');
  return {
    ok: true,
    feedback: {
      message,
      name: name || null,
      email: email || null,
      page: isLocalPath ? page.slice(0, MAX_PAGE_LENGTH) : null,
    },
  };
}

export async function handleFeedback({ body, ip, webhookUrl }) {
  if (isRateLimited(`feedback:${ip || 'unknown'}`, FEEDBACK_PER_IP) || isRateLimited('feedback:all', FEEDBACK_TOTAL)) {
    return { status: 429, body: { ok: false, error: 'too_many_feedback' } };
  }

  if (looksAutomated(body || {})) {
    return { status: 201, body: { ok: true } };
  }

  const checked = validate(body || {});
  if (!checked.ok) return { status: checked.status, body: checked.body };

  const webhook = slackWebhookUrl(webhookUrl);
  if (!webhook) {
    return { status: 503, body: { ok: false, error: 'slack_not_configured' } };
  }

  try {
    await notifyFeedback(webhook, checked.feedback);
  } catch (error) {
    console.error('Slack notification failed', error?.cause?.message || error?.message || error);
    return { status: 502, body: { ok: false, error: 'slack_failed' } };
  }

  return { status: 201, body: { ok: true } };
}
