// Support bubble: anyone can send a message; name and email are optional.
const MIN_FILL_MS = 2000;

function select(selector) {
  return document.querySelector(selector);
}

function feedbackApiUrl() {
  const { protocol, hostname, port } = window.location;
  if (port === '4173' || ((hostname === 'localhost' || hostname === '127.0.0.1') && port && port !== '8080')) {
    return `${protocol}//${hostname}:4174/api/feedback`;
  }
  // GitHub Pages is static and returns 405 for POST. Cloudflare is the host that can run /api/feedback.
  if (hostname.endsWith('.github.io')) {
    return 'https://games-101.playfree.party/api/feedback';
  }
  return '/api/feedback';
}

function setBubbleEnabled(enabled) {
  const bubble = select('#feedbackBubble');
  if (!bubble) return;
  bubble.disabled = !enabled;
  bubble.setAttribute('aria-disabled', enabled ? 'false' : 'true');
  bubble.title = enabled ? '' : 'Feedback isn’t available right now.';
}

function setPanelOpen(open) {
  const bubble = select('#feedbackBubble');
  const panel = select('#feedbackPanel');
  if (!bubble || !panel) return;
  if (open && bubble.disabled) return;
  bubble.setAttribute('aria-expanded', open ? 'true' : 'false');
  panel.hidden = !open;
  if (open) {
    panel.dataset.openedAt = String(Date.now());
    select('#feedbackMessage')?.focus();
  } else {
    const errorEl = select('#feedbackError');
    if (errorEl) errorEl.textContent = '';
  }
}

function showThanks(show) {
  const form = select('#feedbackForm');
  const thanks = select('#feedbackThanks');
  if (form) form.hidden = show;
  if (thanks) thanks.hidden = !show;
}

function errorMessage(result) {
  if (result?.error === 'too_many_feedback') return 'You have sent a lot of feedback recently. Please try again later.';
  if (result?.error === 'slack_not_configured') return 'Feedback isn’t available right now. Please try again later.';
  const fieldErrors = result?.fieldErrors || {};
  return fieldErrors.message || fieldErrors.name || fieldErrors.email || 'Could not send your message. Please try again.';
}

async function refreshFeedbackAvailability() {
  const onGitHubPages = window.location.hostname.endsWith('.github.io');
  if (window.__TABLETOP_FEEDBACK_CONFIGURED__ === false || (onGitHubPages && window.__TABLETOP_FEEDBACK_CONFIGURED__ !== true)) {
    setBubbleEnabled(false);
    return;
  }
  try {
    const response = await fetch(feedbackApiUrl(), { method: 'GET' });
    const result = await response.json().catch(() => ({}));
    setBubbleEnabled(response.ok && result.enabled === true);
  } catch {
    setBubbleEnabled(false);
  }
}

function initFeedback() {
  const bubble = select('#feedbackBubble');
  const panel = select('#feedbackPanel');
  const form = select('#feedbackForm');
  const closeBtn = select('#feedbackClose');
  if (!bubble || !panel || !form) return;

  setBubbleEnabled(false);
  refreshFeedbackAvailability();

  bubble.addEventListener('click', () => {
    if (bubble.disabled) return;
    if (panel.hidden) {
      form.reset();
      showThanks(false);
      setPanelOpen(true);
    } else {
      setPanelOpen(false);
    }
  });
  closeBtn?.addEventListener('click', () => setPanelOpen(false));
  select('#feedbackThanksClose')?.addEventListener('click', () => setPanelOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) setPanelOpen(false);
  });
  document.addEventListener('click', (e) => {
    if (panel.hidden) return;
    const widget = select('#feedbackWidget');
    if (widget && !widget.contains(e.target)) setPanelOpen(false);
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errorEl = select('#feedbackError');
    const submit = select('#feedbackSubmit');
    const openedAt = Number(panel.dataset.openedAt || 0);
    if (errorEl) errorEl.textContent = '';

    const payload = {
      message: select('#feedbackMessage')?.value || '',
      name: select('#feedbackName')?.value || '',
      email: select('#feedbackEmail')?.value || '',
      website: select('#feedbackWebsite')?.value || '',
      page: `${window.location.pathname}${window.location.hash || ''}` || '/',
      fillMs: openedAt ? Date.now() - openedAt : MIN_FILL_MS,
    };

    if (submit) submit.disabled = true;
    try {
      const response = await fetch(feedbackApiUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) {
        if (errorEl) errorEl.textContent = errorMessage(result);
        return;
      }
      showThanks(true);
      select('#feedbackThanksClose')?.focus();
    } catch {
      if (errorEl) errorEl.textContent = 'Could not send your message. Please try again.';
    } finally {
      if (submit) submit.disabled = false;
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initFeedback);
} else {
  initFeedback();
}
