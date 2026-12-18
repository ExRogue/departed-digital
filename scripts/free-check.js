// "Ask us first, free": a short question form that opens in a dialog, so a
// family can get help without paying first. It replaces the "email us" links
// on the guides (a mailto link often opens a mail app the reader does not use,
// so the press never becomes an email), adds an "ask first" link under each
// sidebar "Start a case" button, and opens from any [data-free-check] element.
// Questions go to /api/enquiries, which emails the team with the family's
// address as reply-to. If anything fails, the reader is shown the email
// address instead.
(function () {
  'use strict';

  var ENDPOINT = '/api/enquiries';
  var EMAIL = 'hello@departed.digital';

  var PLATFORMS = [
    ['facebook', 'Facebook'],
    ['instagram', 'Instagram'],
    ['tiktok', 'TikTok'],
    ['whatsapp', 'WhatsApp'],
    ['apple', 'Apple ID / iCloud'],
    ['icloud', 'Apple ID / iCloud'],
    ['gmail', 'Google / Gmail'],
    ['google', 'Google / Gmail'],
    ['x-twitter', 'X (Twitter)'],
    ['linkedin', 'LinkedIn'],
    ['paypal', 'PayPal'],
    ['amazon', 'Amazon'],
    ['microsoft', 'Microsoft / Outlook'],
    ['outlook', 'Microsoft / Outlook'],
    ['email', 'Email accounts'],
    ['phone', 'Phone contract'],
    ['cell-phone', 'Phone contract'],
    ['subscriptions', 'Subscriptions'],
    ['post', 'Post and mail']
  ];

  var CSS = [
    '.dd-fc{margin:auto;border:0;border-radius:18px;padding:0;width:min(560px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;color:#2d3a4a;background:#fff;box-shadow:0 24px 60px rgba(17,27,53,.35);font-family:Inter,Arial,sans-serif;line-height:1.55}',
    '.dd-fc::backdrop{background:rgba(17,27,53,.55)}',
    '.dd-fc[open]:not(:modal){position:fixed;inset:12px;margin:auto;z-index:1000}',
    '.dd-fc-inner{padding:26px 26px 22px;position:relative}',
    '.dd-fc h2{font-family:"Playfair Display",Georgia,serif;font-size:1.6rem;line-height:1.2;margin:0 34px 8px 0;color:#1a2744}',
    '.dd-fc p{margin:0 0 12px;font-size:.95rem}',
    '.dd-fc-muted{color:#6b7a8d}',
    '.dd-fc-close{position:absolute;top:14px;right:14px;width:36px;height:36px;border-radius:50%;border:1px solid #e4ddd0;background:#fff;font-size:1.3rem;line-height:1;cursor:pointer;color:#1a2744}',
    '.dd-fc label{display:block;font-weight:600;font-size:.88rem;margin:12px 0 4px;color:#1a2744}',
    '.dd-fc label span{font-weight:400;color:#6b7a8d}',
    '.dd-fc input,.dd-fc textarea{width:100%;box-sizing:border-box;border:1px solid #d6cdbb;border-radius:10px;padding:10px 12px;font:inherit;font-size:1rem;color:#2d3a4a;background:#fdfcf9}',
    '.dd-fc textarea{min-height:120px;resize:vertical}',
    '.dd-fc input:focus,.dd-fc textarea:focus{outline:2px solid #c9a84c;outline-offset:1px;border-color:#c9a84c}',
    '.dd-fc-row{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}',
    '@media (max-width:520px){.dd-fc-row{grid-template-columns:1fr}.dd-fc-inner{padding:22px 18px 18px}}',
    '.dd-fc-hp{position:absolute!important;left:-9999px!important;width:1px;height:1px;overflow:hidden}',
    '.dd-fc-submit{margin-top:16px;width:100%;border:0;border-radius:999px;padding:13px 20px;background:#c9a84c;color:#111b35;font:inherit;font-weight:700;font-size:1rem;cursor:pointer}',
    '.dd-fc-submit[disabled]{opacity:.6;cursor:wait}',
    '.dd-fc-small{font-size:.82rem!important;color:#6b7a8d;margin-top:12px!important}',
    '.dd-fc-error{color:#9b2c2c;font-size:.9rem;margin-top:10px!important}',
    '.dd-fc-error a,.dd-fc-small a{color:inherit}',
    '.dd-fc-ask{display:inline-block;margin-top:12px;font-size:.92rem;color:inherit;text-decoration:underline;background:none;border:0;padding:0;cursor:pointer;font-family:inherit}'
  ].join('\n');

  var dialog = null;
  var lastTrigger = null;
  var lastSource = '';

  function injectStyles() {
    if (document.getElementById('dd-fc-style')) return;
    var style = document.createElement('style');
    style.id = 'dd-fc-style';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  function guessPlatform(text) {
    var haystack = String(text || '').toLowerCase();
    for (var i = 0; i < PLATFORMS.length; i += 1) {
      if (haystack.indexOf(PLATFORMS[i][0]) !== -1) return PLATFORMS[i][1];
    }
    return '';
  }

  function platformFromLink(link) {
    if (link && link.dataset && link.dataset.platform) return link.dataset.platform;
    var href = link && link.getAttribute ? (link.getAttribute('href') || '') : '';
    var subject = '';
    var match = href.match(/[?&]subject=([^&]*)/i);
    if (match) {
      try { subject = decodeURIComponent(match[1]); } catch (e) { subject = match[1]; }
    }
    return guessPlatform(subject) || guessPlatform(window.location.pathname);
  }

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === 'className') node.className = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    if (text) node.textContent = text;
    return node;
  }

  function field(labelText, hint, input) {
    var label = el('label', { for: input.id });
    label.appendChild(document.createTextNode(labelText));
    if (hint) {
      label.appendChild(document.createTextNode(' '));
      label.appendChild(el('span', {}, hint));
    }
    var wrap = el('div');
    wrap.appendChild(label);
    wrap.appendChild(input);
    return wrap;
  }

  function buildDialog() {
    var d = el('dialog', { className: 'dd-fc', 'aria-labelledby': 'dd-fc-title' });
    var inner = el('div', { className: 'dd-fc-inner' });
    var close = el('button', { type: 'button', className: 'dd-fc-close', 'aria-label': 'Close' }, '×');
    close.addEventListener('click', closeDialog);
    inner.appendChild(close);

    var body = el('div', { className: 'dd-fc-body' });
    inner.appendChild(body);
    d.appendChild(inner);

    d.addEventListener('click', function (event) {
      if (event.target === d) closeDialog();
    });
    d.addEventListener('cancel', function () {
      if (lastTrigger && lastTrigger.focus) setTimeout(function () { lastTrigger.focus(); }, 0);
    });

    document.body.appendChild(d);
    return d;
  }

  function renderForm(platform) {
    var body = dialog.querySelector('.dd-fc-body');
    body.textContent = '';

    body.appendChild(el('h2', { id: 'dd-fc-title' }, 'Ask us first, free'));
    var intro = platform
      ? 'Tell us what has happened with ' + platform + ' so far, or paste what they sent you. We will tell you what it means and what to do next.'
      : 'Tell us what has happened so far, or paste what the platform sent you. We will tell you what it means and what to do next.';
    body.appendChild(el('p', {}, intro));
    body.appendChild(el('p', { className: 'dd-fc-muted' }, 'A real person replies, usually within one working day. No payment and no obligation.'));

    var form = el('form', { novalidate: 'novalidate' });

    var row = el('div', { className: 'dd-fc-row' });
    var name = el('input', { id: 'dd-fc-name', name: 'name', type: 'text', autocomplete: 'name', required: 'required', maxlength: '120' });
    var email = el('input', { id: 'dd-fc-email', name: 'email', type: 'email', autocomplete: 'email', required: 'required', maxlength: '180' });
    row.appendChild(field('Your name', '', name));
    row.appendChild(field('Your email', '', email));
    form.appendChild(row);

    var platformInput = el('input', { id: 'dd-fc-platform', name: 'platform', type: 'text', maxlength: '80', placeholder: 'For example Facebook, Gmail, iCloud' });
    platformInput.value = platform || '';
    form.appendChild(field('Which account?', '(if you know)', platformInput));

    var message = el('textarea', {
      id: 'dd-fc-message',
      name: 'message',
      required: 'required',
      maxlength: '4000',
      placeholder: 'For example: we sent the memorialization request twice in October and heard nothing back. The last email said…'
    });
    form.appendChild(field('What has happened so far?', '', message));

    var honeypot = el('div', { className: 'dd-fc-hp', 'aria-hidden': 'true' });
    var trap = el('input', { name: 'website', type: 'text', tabindex: '-1', autocomplete: 'off' });
    honeypot.appendChild(trap);
    form.appendChild(honeypot);

    var submit = el('button', { type: 'submit', className: 'dd-fc-submit' }, 'Send my question');
    form.appendChild(submit);

    var error = el('p', { className: 'dd-fc-error', role: 'alert', hidden: 'hidden' });
    form.appendChild(error);

    var small = el('p', { className: 'dd-fc-small' });
    small.appendChild(document.createTextNode('Please do not send passwords or documents here. Rather use email? '));
    var mail = el('a', { href: 'mailto:' + EMAIL + '?subject=' + encodeURIComponent((platform ? platform + ' ' : '') + 'question') }, EMAIL);
    small.appendChild(mail);
    form.appendChild(small);

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      error.hidden = true;

      var values = {
        name: name.value.trim(),
        email: email.value.trim(),
        platform: platformInput.value.trim(),
        message: message.value.trim(),
        website: trap.value
      };

      if (!values.name || !values.email || !values.message) {
        showError(error, 'Please add your name, your email and a line about what has happened.');
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) {
        showError(error, 'That email address does not look right. Please check it, so we can reply.');
        email.focus();
        return;
      }

      submit.disabled = true;
      submit.textContent = 'Sending…';

      send(values).then(function (ok) {
        if (ok) {
          renderThanks(values);
        } else {
          submit.disabled = false;
          submit.textContent = 'Send my question';
          showError(error, null);
        }
      });
    });

    body.appendChild(form);
    setTimeout(function () { name.focus(); }, 30);
  }

  function showError(node, text) {
    node.textContent = '';
    if (text) {
      node.textContent = text;
    } else {
      node.appendChild(document.createTextNode('Sorry, that did not send. Please email us at '));
      node.appendChild(el('a', { href: 'mailto:' + EMAIL }, EMAIL));
      node.appendChild(document.createTextNode(' instead and we will reply just the same.'));
    }
    node.hidden = false;
  }

  function isOperatorBrowser() {
    try { return localStorage.getItem('departedDigitalOperatorBrowser') === 'true'; } catch (e) { return false; }
  }

  function send(values) {
    var analytics = window.DepartedAnalytics || {};
    var country = '';
    try { country = sessionStorage.getItem('ddGeoCountry') || ''; } catch (e) { /* private mode */ }

    var payload = {
      name: values.name,
      email: values.email,
      platform: values.platform,
      message: values.message,
      website: values.website,
      page: window.location.pathname,
      source: lastSource,
      country: country,
      sessionId: analytics.sessionId || '',
      visitorId: analytics.visitorId || '',
      isInternalOperator: isOperatorBrowser()
    };

    return fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (response) { return response.ok; })
      .catch(function () { return false; });
  }

  function renderThanks(values) {
    var body = dialog.querySelector('.dd-fc-body');
    body.textContent = '';
    var first = values.name.split(/\s+/)[0];
    body.appendChild(el('h2', { id: 'dd-fc-title' }, 'Thank you, ' + first + '.'));
    body.appendChild(el('p', {}, 'Your question is with us. We will reply to ' + values.email + ', usually within one working day.'));
    body.appendChild(el('p', { className: 'dd-fc-muted' }, 'We have sent you a copy of what you wrote. If it does not arrive in a few minutes, check your spam folder.'));
    var done = el('button', { type: 'button', className: 'dd-fc-submit' }, 'Close');
    done.addEventListener('click', closeDialog);
    body.appendChild(done);
    setTimeout(function () { done.focus(); }, 30);
  }

  function openDialog(platform, trigger, source) {
    injectStyles();
    if (!dialog) dialog = buildDialog();
    lastTrigger = trigger || null;
    lastSource = source || '';
    renderForm(platform);
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', 'open');
    }
  }

  function closeDialog() {
    if (!dialog) return;
    if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    else dialog.removeAttribute('open');
    if (lastTrigger && lastTrigger.focus) lastTrigger.focus();
  }

  function isTeamMailto(link) {
    var href = (link.getAttribute('href') || '').toLowerCase();
    return href.indexOf('mailto:' + EMAIL) === 0;
  }

  // Email links inside the page content open the form. The footer "Contact"
  // link, and any link marked data-plain-email, stay plain email links.
  document.addEventListener('click', function (event) {
    var trigger = event.target.closest('[data-free-check]');
    if (trigger) {
      event.preventDefault();
      openDialog(trigger.dataset.platform || guessPlatform(window.location.pathname), trigger, trigger.dataset.trackLabel || 'button');
      return;
    }

    var link = event.target.closest('a[href^="mailto:"]');
    if (!link || !isTeamMailto(link) || link.hasAttribute('data-plain-email') || link.closest('footer') || link.closest('.dd-fc')) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openDialog(platformFromLink(link), link, link.dataset.trackLabel || 'email link');
  });

  // Every sidebar "Start a case" button gets a free alternative underneath,
  // unless the card already offers one.
  function addSidebarAsks() {
    var buttons = document.querySelectorAll('.sidebar-card a.btn-gold[href^="/start"]');
    Array.prototype.forEach.call(buttons, function (button) {
      var card = button.closest('.sidebar-card');
      if (!card || card.querySelector('a[href^="mailto:"], [data-free-check]')) return;
      var ask = el('button', {
        type: 'button',
        className: 'dd-fc-ask',
        'data-free-check': '',
        'data-track': 'free_check_open',
        'data-track-label': 'Free check: sidebar'
      }, 'Not ready? Ask us a question first, free');
      var platform = guessPlatform(button.getAttribute('href')) || guessPlatform(window.location.pathname);
      if (platform) ask.dataset.platform = platform;
      var wrap = el('p', { style: 'margin-top:8px' });
      wrap.appendChild(ask);
      button.insertAdjacentElement('afterend', wrap);
    });
  }

  injectStyles();
  addSidebarAsks();

  window.DepartedFreeCheck = { open: openDialog };
})();
