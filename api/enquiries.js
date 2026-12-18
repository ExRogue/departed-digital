const { handleBadJson, methodNotAllowed, parseJsonBody, sendError, sendJson } = require('./_lib/http');
const { sendFreeCheckEmails } = require('./_lib/email');
const { recordAnalyticsEvent } = require('./_lib/store');

// Free questions from the "Ask us first" form (scripts/free-check.js). Nothing
// is stored here apart from an analytics event with no personal details, so
// the Traffic tab can count questions. The question itself travels by email
// to the team, with the family's address as reply-to.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(value, maxLength) {
  return String(value || '').replace(/\r\n/g, '\n').trim().slice(0, maxLength);
}

function oneLine(value, maxLength) {
  return clean(value, maxLength).replace(/\s+/g, ' ');
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    methodNotAllowed(res, ['POST']);
    return;
  }

  let body;

  try {
    body = await parseJsonBody(req);
  } catch (error) {
    if (handleBadJson(res, error)) {
      return;
    }

    sendError(res, 400, 'We could not read that question.');
    return;
  }

  // Bots fill in the hidden "website" field. Tell them it worked and do nothing.
  if (clean(body.website, 200)) {
    sendJson(res, 200, { ok: true });
    return;
  }

  const enquiry = {
    name: oneLine(body.name, 120),
    email: oneLine(body.email, 180).toLowerCase(),
    platform: oneLine(body.platform, 80),
    message: clean(body.message, 4000),
    page: oneLine(body.page, 240).startsWith('/') ? oneLine(body.page, 240) : '',
    source: oneLine(body.source, 120),
    // Vercel's own country header first; the page's cached guess as backup.
    country: oneLine(req.headers['x-vercel-ip-country'] || body.country, 2).toUpperCase()
  };

  if (!enquiry.name || !enquiry.email || !enquiry.message) {
    sendError(res, 400, 'Name, email and a short message are required.');
    return;
  }

  if (!EMAIL_PATTERN.test(enquiry.email)) {
    sendError(res, 400, 'That email address does not look right.');
    return;
  }

  // Link spam rarely reads like a family's question.
  if ((enquiry.message.match(/https?:\/\//gi) || []).length > 4) {
    sendError(res, 400, 'Please send fewer links and describe what happened in words.');
    return;
  }

  try {
    await sendFreeCheckEmails(enquiry);
  } catch (error) {
    sendError(res, 502, 'We could not send your question just now.');
    return;
  }

  const sessionId = oneLine(body.sessionId, 120);

  if (sessionId) {
    try {
      await recordAnalyticsEvent({
        eventType: 'enquiry_submitted',
        sessionId,
        path: enquiry.page,
        label: `Free question: ${enquiry.platform || 'not given'}`,
        metadata: {
          platform: enquiry.platform,
          source: enquiry.source,
          country: enquiry.country,
          visitorId: oneLine(body.visitorId, 120),
          // Keeps the team's own test questions out of the Traffic tab.
          isInternalOperator: body.isInternalOperator === true
        }
      });
    } catch (error) {
      // The question has been sent; counting it is a nice-to-have.
    }
  }

  sendJson(res, 200, { ok: true });
};
