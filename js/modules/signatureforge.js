/* SignatureForge business module — brand-consistent email signature builder.
   Everything is entered or pasted by the user manually. SignatureForge never scrapes
   LinkedIn or any other service, and it never sends email: it only produces HTML that
   the user copies into their own mail client. */
export const MODULE = {
  id: 'signatureforge',
  title: 'Signature Builder',
  order: 40,
  async init(ctx) {
    const api = makeSignatureForge(ctx);
    ctx.sig = api;
    return api;
  },
  render(el) {
    renderBuilder(el);
  }
};

/* ------------------------------------------------------------------ */
/* Templates. All output is table-based with inline styles so it can be
   pasted into Outlook (which strips most CSS) as well as Gmail and
   Apple Mail. Self-built; no third-party signature markup is reused.   */
const TEMPLATES = [
  { id: 'classic', label: 'Classic', pro: false },
  { id: 'minimal', label: 'Minimal', pro: false },
  { id: 'brand', label: 'Branded', pro: false }
];

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function mailLink(email) {
  const e = esc(email);
  return e ? '<a href="mailto:' + e + '" style="color:#333333;text-decoration:none;">' + e + '</a>' : '';
}

function buildHtml(f, templateId) {
  const c = (f.color || '#0e7490').trim() || '#0e7490';
  const contact = [];
  if (f.phone) contact.push('<span style="color:#333333;">' + esc(f.phone) + '</span>');
  contact.push(mailLink(f.email));
  if (f.website) contact.push('<a href="' + esc(f.website) + '" style="color:#333333;text-decoration:none;">' + esc(f.website) + '</a>');
  const contactHtml = contact.join('<span style="color:' + c + ';"> &middot; </span>');

  if (templateId === 'minimal') {
    return '<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:Helvetica,Arial,sans-serif;font-size:13px;color:#333333;">' +
      '<tr><td style="padding-bottom:2px;">' +
      '<span style="font-weight:bold;color:' + c + ';">' + esc(f.name) + '</span>' +
      (f.role ? ' &middot; ' + esc(f.role) : '') +
      (f.company ? ', ' + esc(f.company) : '') +
      '</td></tr>' +
      (contactHtml ? '<tr><td style="padding-bottom:2px;">' + contactHtml + '</td></tr>' : '') +
      (f.tagline ? '<tr><td><span style="color:#666666;font-style:italic;">' + esc(f.tagline) + '</span></td></tr>' : '') +
      '</table>';
  }

  const nameCell =
    '<tr><td style="vertical-align:top;padding-right:14px;">' +
      '<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">' +
      '<tr><td style="font-weight:bold;font-size:15px;color:' + c + ';padding-bottom:2px;">' + esc(f.name) + '</td></tr>' +
      (f.role ? '<tr><td style="color:#555555;padding-bottom:2px;">' + esc(f.role) + '</td></tr>' : '') +
      (f.company ? '<tr><td style="color:#555555;padding-bottom:6px;">' + esc(f.company) + '</td></tr>' : '') +
      (contactHtml ? '<tr><td>' + contactHtml + '</td></tr>' : '') +
      (f.tagline ? '<tr><td style="padding-top:6px;color:#666666;font-style:italic;">' + esc(f.tagline) + '</td></tr>' : '') +
      '</table>' +
    '</td>';

  if (templateId === 'brand') {
    return '<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:Helvetica,Arial,sans-serif;font-size:13px;color:#333333;">' +
      '<tr><td style="border-left:3px solid ' + c + ';padding-left:14px;">' +
      '<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">' +
      '<tr><td style="font-weight:bold;font-size:15px;color:' + c + ';padding-bottom:2px;">' + esc(f.name) + '</td></tr>' +
      ((f.role || f.company) ? '<tr><td style="color:#555555;padding-bottom:6px;">' + esc(f.role) + (f.role && f.company ? ' &middot; ' : '') + esc(f.company) + '</td></tr>' : '') +
      (contactHtml ? '<tr><td>' + contactHtml + '</td></tr>' : '') +
      (f.tagline ? '<tr><td style="padding-top:6px;color:#666666;font-style:italic;">' + esc(f.tagline) + '</td></tr>' : '') +
      '</table></td></tr></table>';
  }

  /* classic: logo column on the right (only when a logo is attached) */
  const logoCol = f.logoSrc
    ? '<td style="vertical-align:top;text-align:right;">' +
        '<img src="' + esc(f.logoSrc) + '" alt="" width="72" height="72" style="display:inline-block;max-width:72px;max-height:72px;" />' +
      '</td>'
    : '';
  return '<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-family:Helvetica,Arial,sans-serif;font-size:13px;color:#333333;">' +
    nameCell + logoCol + '</table>';
}

/* Dominant-colour pick from a logo image (already loaded as a data URL): sample the
   pixels on a canvas and take the most saturated one that is not close to white/black
   (the brand colour, not the background). Runs entirely in the browser. */
function extractColour(src) {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const size = 48;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const g = canvas.getContext('2d');
          g.drawImage(img, 0, 0, size, size);
          const data = g.getImageData(0, 0, size, size).data;
          let best = null;
          let bestScore = -1;
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i], gg = data[i + 1], b = data[i + 2], a = data[i + 3];
            if (a < 128) continue;
            const max = Math.max(r, gg, b);
            const min = Math.min(r, gg, b);
            const sat = max === 0 ? 0 : (max - min) / max;
            const lum = (r + gg + b) / 765;
            const score = sat * (1 - Math.abs(lum - 0.45) * 2);
            if (score > bestScore) { bestScore = score; best = { r, g: gg, b }; }
          }
          if (best) {
            const hex = (n) => ('0' + n.toString(16)).slice(-2);
            resolve('#' + hex(best.r) + hex(best.g) + hex(best.b));
          } else resolve(null);
        } catch (e) { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    } catch (e) { resolve(null); }
  });
}

function readLogoFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('No image selected.'));
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the image file.'));
    reader.readAsDataURL(file);
  });
}

function copyText(text, plain) {
  if (navigator.clipboard && navigator.clipboard.write) {
    if (plain) return navigator.clipboard.writeText(text).then(() => true).catch(() => false);
    return navigator.clipboard.write([new ClipboardItem({
      'text/html': new Blob([text], { type: 'text/html' }),
      'text/plain': new Blob([text], { type: 'text/plain' })
    })]).then(() => true).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (e) { return false; }
}

/* ------------------------------------------------------------------ */

function makeSignatureForge(ctx) {
  const cfg = (ctx.config && ctx.config.signatureforge) || {};
  const FREE_MAX = cfg.freeSignatures == null ? 1 : cfg.freeSignatures;
  const clients = cfg.clients || [];
  const db = ctx.db;
  const pro = ctx.pro;

  const state = { fields: {}, template: 'classic', html: '', logoName: '' };

  const api = {
    state,
    isPro: () => Boolean(pro && pro.isPro && pro.isPro()),
    count: () => db.getAll('signatures').then((rows) => rows.length),
    canSave: () => Promise.resolve(api.isPro() || 0),
    save: async (fields) => {
      const n = await api.count();
      if (!api.isPro() && n >= FREE_MAX) {
        return { ok: false, error: 'Free tier includes ' + FREE_MAX + ' saved signature. Upgrade to Pro to save more.' };
      }
      const rec = {
        id: fields.id || null,
        name: fields.name, role: fields.role, company: fields.company,
        email: fields.email, phone: fields.phone, website: fields.website,
        tagline: fields.tagline, color: fields.color, template: fields.template,
        logoSrc: fields.logoSrc || '', logoName: fields.logoName || '',
        html: buildHtml(fields, fields.template),
        createdAt: fields.createdAt || Date.now()
      };
      if (rec.id) { await db.update('signatures', rec.id, rec); return { ok: true, rec }; }
      const id = await db.add('signatures', rec);
      rec.id = id;
      return { ok: true, rec };
    },
    remove: async (id) => { await db.remove('signatures', id); },
    all: () => db.getAll('signatures'),
    get: (id) => db.get('signatures', id),
    build: (f) => buildHtml(f, f.template || 'classic'),
    extractColour,
    readLogoFile,
    copyText,
    /* Optional BYOK helper: writes a one-line tagline from the details the user has
       already typed. Never invents facts; the prompt is constrained to that. */
    suggestTagline: async (fields) => {
      if (!ctx.gemini) return { ok: false, error: 'AI module unavailable.' };
      const key = ctx.settings ? ctx.settings.getKey() : '';
      if (!key) return { ok: false, error: 'Add your Gemini key in Settings first.' };
      const input = 'Name: ' + (fields.name || '') +
        '; Role: ' + (fields.role || '') +
        '; Company: ' + (fields.company || '') +
        '; Website: ' + (fields.website || '');
      const r = await ctx.gemini.extract(input, { apiKey: key, provider: 'gemini' });
      if (!r.ok) return r;
      const line = String((r.data && r.data.tagline) || '').slice(0, 140);
      return { ok: true, tagline: line };
    }
  };

  return api;
}

/* ------------------------------------------------------------------ */

function renderBuilder(el) {
  const api = el.__api;
  const cfg = el.__cfg || {};
  const clients = cfg.clients || [];
  const isPro = api.isPro();

  el.innerHTML =
    '<div class="panel">' +
      '<h2>Signature Builder</h2>' +
      '<p class="muted small">Type or paste your own details below. SignatureForge never scrapes LinkedIn or any other service, and it does not send email &mdash; it only builds the HTML you copy into your own mail client.</p>' +
      '<div class="grid2">' +
      '  <label><span>Full name *</span><input data-x="name" placeholder="Jane Doe" /></label>' +
      '  <label><span>Role</span><input data-x="role" placeholder="Product Designer" /></label>' +
      '  <label><span>Company</span><input data-x="company" placeholder="Acme Co" /></label>' +
      '  <label><span>Email</span><input data-x="email" type="email" placeholder="jane@acme.com" /></label>' +
      '  <label><span>Phone</span><input data-x="phone" placeholder="+1 555 000 0000" /></label>' +
      '  <label><span>Website</span><input data-x="website" placeholder="acme.com" /></label>' +
      '</div>' +
      '<label><span>One-line tagline</span><input data-x="tagline" placeholder="Optional line under your name" /></label>' +
      '<div class="row">' +
      '  <button class="ghost" data-x="suggest" type="button">Suggest tagline (AI, Pro)</button>' +
      '  <span class="muted small" data-x="suggest-status"></span>' +
      '</div>' +
    '</div>' +

    '<div class="panel">' +
      '<h3>Brand colour</h3>' +
      '<div class="row">' +
      '  <label class="inline"><span class="muted small">Colour</span><input data-x="color" type="color" value="#0e7490" style="width:56px;height:38px;padding:2px;" /></label>' +
      '  <label class="inline"><span class="muted small">Hex</span><input data-x="colorhex" value="#0e7490" style="width:110px;" /></label>' +
      '  <span class="muted small" data-x="color-status"></span>' +
      '</div>' +
      '<div class="row">' +
      '  <label class="inline"><span class="muted small">Logo (optional)</span><input data-x="logo" type="file" accept="image/*" /></label>' +
      '  <button class="ghost" data-x="pickcolour" type="button">Pick colour from logo</button>' +
      '  <button class="ghost" data-x="clearlogo" type="button">Remove logo</button>' +
      '  <span class="muted small" data-x="logo-status"></span>' +
      '</div>' +
      '<p class="muted small">Brand-colour extraction runs on your device. The logo is stored only in your local browser.</p>' +
    '</div>' +

    '<div class="panel">' +
      '<h3>Template</h3>' +
      '<div class="chips" data-x="templates">' +
      TEMPLATES.map((t) => '<span class="chip' + (t.id === 'classic' ? ' active' : '') + '" data-tpl="' + t.id + '">' + t.label + '</span>').join('') +
      '</div>' +
      '<div class="row"><button class="primary" data-x="preview" type="button">Build preview</button>' +
      '<button class="ghost" data-x="save" type="button">Save signature</button>' +
      '<button class="ghost" data-x="copy" type="button">Copy HTML</button>' +
      '<button class="ghost" data-x="copytext" type="button">Copy as text</button>' +
      '<span class="muted small" data-x="status"></span></div>' +
      (clients.length ? '<div class="row"><span class="muted small">Paste into:</span>' +
        clients.map((c) => '<span class="chip">' + c.label + '</span>').join('') + '</div>' : '') +
      '<p class="muted small">Paste steps: Outlook &mdash; File &gt; Options &gt; Mail &gt; Signatures &gt; New &gt; paste into the Edit signature box. Gmail &mdash; Settings &gt; See all settings &gt; Signature &gt; paste. Apple Mail &mdash; Preferences &gt; Signatures &gt; paste.</p>' +
    '</div>' +

    '<div class="panel">' +
      '<h3>Preview</h3>' +
      '<div data-x="previewbox" style="border:1px solid var(--line);border-radius:8px;padding:16px;background:#ffffff;color:#333333;">' +
      '<p class="muted small">Fill in your details and press "Build preview".</p>' +
      '</div>' +
    '</div>' +

    '<div class="panel">' +
      '<h3>Saved signatures</h3>' +
      '<p class="muted small" data-x="count"></p>' +
      '<div data-x="list"></div>' +
    '</div>';

  const q = (x) => el.querySelector('[data-x="' + x + '"]');
  const fields = () => ({
    name: q('name').value.trim(),
    role: q('role').value.trim(),
    company: q('company').value.trim(),
    email: q('email').value.trim(),
    phone: q('phone').value.trim(),
    website: q('website').value.trim(),
    tagline: q('tagline').value.trim(),
    color: q('colorhex').value.trim() || '#0e7490',
    template: state.template,
    logoSrc: state.logoSrc || '',
    logoName: state.logoName || ''
  });
  const status = (t) => { q('status').textContent = t; };

  /* Colour pickers stay in sync. */
  q('color').addEventListener('input', () => { q('colorhex').value = q('color').value.toUpperCase(); });
  q('colorhex').addEventListener('change', () => {
    const v = q('colorhex').value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) q('color').value = v;
  });

  /* Template chips. */
  el.querySelectorAll('[data-tpl]').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.template = chip.dataset.tpl;
      el.querySelectorAll('[data-tpl]').forEach((c) => c.classList.toggle('active', c === chip));
      refresh();
    });
  });

  /* Logo upload + on-device colour extraction (Pro). */
  q('logo').addEventListener('change', async () => {
    const file = q('logo').files && q('logo').files[0];
    if (!file) return;
    if (!isPro) {
      q('logo-status').textContent = 'Logo and colour extraction are Pro features.';
      return;
    }
    state.logoSrc = await api.readLogoFile(file);
    state.logoName = file.name;
    q('logo-status').textContent = 'Logo loaded: ' + file.name;
    refresh();
  });
  q('pickcolour').addEventListener('click', async () => {
    if (!isPro) { q('color-status').textContent = 'Brand-colour extraction is a Pro feature.'; return; }
    if (!state.logoSrc) { q('color-status').textContent = 'Load a logo first.'; return; }
    const hex = await api.extractColour(state.logoSrc);
    if (hex) {
      q('colorhex').value = hex.toUpperCase();
      q('color').value = hex;
      q('color-status').textContent = 'Colour picked: ' + hex.toUpperCase() + ' (on your device)';
      refresh();
    } else {
      q('color-status').textContent = 'No clear brand colour found in that image.';
    }
  });
  q('clearlogo').addEventListener('click', () => {
    state.logoSrc = '';
    state.logoName = '';
    q('logo').value = '';
    q('logo-status').textContent = '';
    refresh();
  });

  /* Optional BYOK tagline suggestion. */
  q('suggest').addEventListener('click', async () => {
    const st = q('suggest-status');
    st.textContent = 'Asking the provider…';
    const r = await api.suggestTagline(fields());
    if (!r.ok) { st.textContent = r.error || 'Suggestion failed.'; return; }
    q('tagline').value = r.tagline;
    st.textContent = 'Suggested (edit freely).';
  });

  function refresh() {
    const f = fields();
    if (!f.name && !f.email) return;
    state.html = api.build(f);
    q('previewbox').innerHTML = state.html;
    if (q('colorhex').value) q('colorhex').value = f.color;
  }

  q('preview').addEventListener('click', () => { refresh(); status('Preview built.'); });

  q('save').addEventListener('click', async () => {
    const f = fields();
    if (!f.name && !f.email) { status('Enter a name or an email first.'); return; }
    state.html = state.html || api.build(f);
    f.html = state.html;
    const r = await api.save(f);
    if (!r.ok) { status(r.error); return; }
    status('Saved.');
    await listHistory();
  });

  q('copy').addEventListener('click', async () => {
    if (!state.html) { refresh(); }
    if (!state.html) { status('Build the preview first.'); return; }
    const ok = await api.copyText(state.html, false);
    status(ok ? 'HTML copied. Paste it into your mail client signature box.' : 'Copy failed. Select and copy the source shown in Preview instead.');
  });

  q('copytext').addEventListener('click', async () => {
    const f = fields();
    const line = [f.name, f.role, f.company, f.phone, f.email, f.website, f.tagline].filter(Boolean).join(' | ');
    const ok = await api.copyText(line, true);
    status(ok ? 'Plain text copied.' : 'Copy failed.');
  });

  async function listHistory() {
    const rows = (await api.all()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    q('count').textContent = rows.length
      ? rows.length + ' signature(s) on this device. Free tier includes ' + api.state.freeMax + ' saved signature' + (api.state.freeMax === 1 ? '' : 's') + '.'
      : 'No signatures saved yet. Free tier includes ' + api.state.freeMax + ' saved signature.';
    const list = q('list');
    list.innerHTML = rows.length ? '' : '<p class="empty">Nothing saved yet.</p>';
    for (const r of rows) {
      const item = document.createElement('div');
      item.className = 'item';
      item.innerHTML =
        '<div style="min-width:160px;"><strong>' + esc(r.name || 'Signature') + '</strong>' +
        '<span class="muted small"> &mdash; ' + esc(r.role || '') + (r.company ? ', ' + esc(r.company) : '') + '</span>' +
        '<p class="muted small">' + new Date(r.createdAt || Date.now()).toLocaleString() + '</p></div>' +
        '<div class="row">' +
        '<button class="ghost" data-a="edit" type="button">Edit</button>' +
        '<button class="ghost" data-a="copy" type="button">Copy HTML</button>' +
        '<button class="ghost btn-inline danger" data-a="del" type="button">Delete</button>' +
        '</div>';
      item.querySelector('[data-a="edit"]').addEventListener('click', () => loadIntoForm(r));
      item.querySelector('[data-a="copy"]').addEventListener('click', async () => {
        const ok = await api.copyText(r.html || api.build(r, r.template), false);
        status(ok ? 'HTML copied.' : 'Copy failed.');
      });
      item.querySelector('[data-a="del"]').addEventListener('click', async () => {
        await api.remove(r.id);
        await listHistory();
      });
      list.appendChild(item);
    }
  }

  function loadIntoForm(r) {
    q('name').value = r.name || '';
    q('role').value = r.role || '';
    q('company').value = r.company || '';
    q('email').value = r.email || '';
    q('phone').value = r.phone || '';
    q('website').value = r.website || '';
    q('tagline').value = r.tagline || '';
    q('colorhex').value = r.color || '#0e7490';
    q('color').value = r.color || '#0e7490';
    state.template = r.template || 'classic';
    state.logoSrc = r.logoSrc || '';
    state.logoName = r.logoName || '';
    el.querySelectorAll('[data-tpl]').forEach((c) => c.classList.toggle('active', c.dataset.tpl === state.template));
    status('Loaded for editing (saved id ' + r.id + ').');
    refresh();
  }

  api.state.freeMax = api.state.freeMax || (cfg.freeSignatures == null ? 1 : cfg.freeSignatures);
  listHistory();
}