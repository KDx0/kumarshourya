/**
 * Kumar Shourya - Personal Website
 * Public portfolio site + hidden admin panel.
 *
 * Run:  npm install && npm start
 * Site: http://localhost:3000        Admin: http://localhost:3000/login
 */
const express = require('express');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const app = express();
// Render (and most hosts) terminate TLS at a proxy, so trust the forwarded
// headers — otherwise req.protocol says "http" and canonical URLs come out
// as http:// instead of https://.
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const PUBLIC_DIR = path.join(ROOT, 'public');
const UPLOAD_DIR = path.join(PUBLIC_DIR, 'uploads');

// ---------------------------------------------------------------- bootstrap
[DATA_DIR, UPLOAD_DIR].forEach((dir) => fs.mkdirSync(dir, { recursive: true }));

function readJSON(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(path.join(DATA_DIR, file), 'utf8'));
  } catch {
    return fallback;
  }
}
function writeJSON(file, value) {
  fs.writeFileSync(path.join(DATA_DIR, file), JSON.stringify(value, null, 2), 'utf8');
}

// Persistent signing secret (generated once, kept out of git).
const SECRET = (() => {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const f = path.join(DATA_DIR, '.secret');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(48).toString('hex'));
  return fs.readFileSync(f, 'utf8').trim();
})();

// Admin credentials (created on first boot, override with env vars).
const ADMIN_DEFAULT_USER = process.env.ADMIN_USERNAME || 'ks_admin';
const ADMIN_DEFAULT_PASS = process.env.ADMIN_PASSWORD || 'Justice@2026#Law';
(function ensureAdmin() {
  if (fs.existsSync(path.join(DATA_DIR, 'admin.json'))) return;
  writeJSON('admin.json', {
    username: ADMIN_DEFAULT_USER,
    passwordHash: bcrypt.hashSync(ADMIN_DEFAULT_PASS, 10),
    createdAt: new Date().toISOString(),
  });
  console.log('\n  ┌──────────────────────────────────────────────┐');
  console.log('  │  ADMIN PANEL CREATED                         │');
  console.log('  │  URL:      http://localhost:' + PORT + '/login        │');
  console.log('  │  Username: ' + ADMIN_DEFAULT_USER.padEnd(34) + '│');
  console.log('  │  Password: ' + ADMIN_DEFAULT_PASS.padEnd(34) + '│');
  console.log('  │  (change it after first login)               │');
  console.log('  └──────────────────────────────────────────────┘\n');
})();

// All imagery is served locally from /uploads so the site never depends on a
// third-party host (which is what caused the broken images in the browser).
const PROFILE_PHOTO = '/uploads/profile.jpg';
const COLLEGE_LOGO = '/uploads/alc-logo.png';

// Default content used on first run. Everything here is editable in the admin panel.
const DEFAULT_SITE = {
  profile: {
    name: 'Kumar Shourya',
    title: 'Law Student \u00b7 Corporate & Finance Law',
    tagline: 'Where the law meets the market \u2014 corporate, banking & finance, taxation and private equity.',
    photo: PROFILE_PHOTO,
    location: 'India',
    university: 'Asian Law College',
    logo: COLLEGE_LOGO,
    availability: 'Open for Internships and Collaborations',
  },
  about: {
    heading: 'Law, finance and the business of getting it right',
    intro:
      'I am a law student at Asian Law College with a focus on corporate and finance law — the deals, the capital ' +
      'and the regulation that move the modern economy. I am drawn to the commercial side of law: how transactions ' +
      'are structured, how risk is priced, and how the rules shape the market.',
    paragraphs: [
      'My interest sits at the intersection of law and finance — corporate structuring, banking and finance, ' +
        'taxation and private equity. Studying at Asian Law College has given me the foundation to work through ' +
        'these questions with rigour, from company law and contracts to securities regulation and insolvency.',
      'I am especially interested in how capital moves: venture and private equity funding, debt and structured ' +
        'finance, and the tax and regulatory frameworks that govern them. I write to make these subjects clearer ' +
        'for anyone trying to understand the business behind the law.',
    ],
    facts: [
      { label: 'University', value: 'Asian Law College' },
      { label: 'Focus', value: 'Corporate & Finance Law' },
      { label: 'Languages', value: 'English, Hindi' },
      { label: 'Based in', value: 'India' },
    ],
    interests: [
      { icon: 'briefcase', title: 'Corporate Law', text: 'Company structuring, governance, contracts and M&A.' },
      { icon: 'shield-check', title: 'Banking & Finance', text: 'Lending, structured finance, debt and banking regulation.' },
      { icon: 'file-text', title: 'Taxation', text: 'Direct and indirect tax, transaction structuring and compliance.' },
      { icon: 'star', title: 'Private Equity & Venture', text: 'Fund structures, investment documents and exits.' },
      { icon: 'link', title: 'Mergers & Acquisitions', text: 'Due diligence, deal documentation and closing mechanics.' },
      { icon: 'globe', title: 'Capital Markets', text: 'Securities regulation, listings and market conduct.' },
    ],
  },
  achievements: [],
  contact: {
    email: 'mail.shouryaaa@gmail.com',
    phone: '7481912916',
    whatsapp: '',
    location: 'India',
    linkedin: 'https://in.linkedin.com/in/kumarshouryaaa',
    instagram: '',
    twitter: '',
    facebook: '',
    github: '',
  },
  settings: {
    footerNote: 'Designed & maintained by Kumar Shourya.',
  },
};

const DEFAULT_BLOGS = [];

const DEFAULT_ALBUMS = [
  {
    id: 'album-achievements',
    title: 'Achievements',
    description: 'Milestones, awards and recognitions.',
    coverImage: '',
    photos: [],
    createdAt: new Date().toISOString(),
  },
  {
    id: 'album-personal',
    title: 'Personal Photos',
    description: 'Moments beyond the courtroom.',
    coverImage: PROFILE_PHOTO,
    photos: [{ id: 'photo-profile', url: PROFILE_PHOTO, caption: 'Kumar Shourya', uploadedAt: new Date().toISOString() }],
    createdAt: new Date().toISOString(),
  },
];

function getSite() {
  return readJSON('site.json', DEFAULT_SITE);
}
function getBlogs() {
  return readJSON('blogs.json', DEFAULT_BLOGS);
}
function getAlbums() {
  return readJSON('albums.json', DEFAULT_ALBUMS);
}
function getMessages() {
  return readJSON('messages.json', []);
}

// ------------------------------------------------------------------ helpers
const uid = () => crypto.randomUUID();

// Admin sessions are effectively permanent. The cookie lives for 400 days (the
// maximum browsers honour) and is silently re-issued on every authenticated
// request, so an admin who visits the panel now and then never gets logged out.
const SESSION_DAYS = 400;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
const SESSION_SEC = Math.floor(SESSION_MS / 1000);

function setCookie(res, name, value, maxAgeSec) {
  const parts = [
    `${name}=${value}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`,
  ];
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  res.append('Set-Cookie', parts.join('; '));
}

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx > -1) out[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim());
  });
  return out;
}

function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}
function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

// Simple brute-force guard for the login route.
const loginAttempts = new Map();
function tooManyAttempts(ip) {
  const rec = loginAttempts.get(ip);
  if (!rec) return false;
  if (Date.now() - rec.first > 15 * 60 * 1000) {
    loginAttempts.delete(ip);
    return false;
  }
  return rec.count >= 8;
}
function recordFailure(ip) {
  const rec = loginAttempts.get(ip) || { count: 0, first: Date.now() };
  rec.count += 1;
  loginAttempts.set(ip, rec);
}

function requireAuth(req, res, next) {
  const token = parseCookies(req).ks_session;
  const payload = verifyToken(token);
  if (!payload) return res.status(401).json({ error: 'Not authenticated' });
  // Rolling session: top the cookie up so an active admin is never signed out.
  if (!payload.exp || payload.exp - Date.now() < SESSION_MS / 2) {
    setCookie(res, 'ks_session', signToken({ sub: payload.sub, exp: Date.now() + SESSION_MS }), SESSION_SEC);
  }
  req.admin = payload;
  next();
}

// ------------------------------------------------------------------ uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = (path.extname(file.originalname) || '.jpg').toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif|avif|svg\+xml)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Only image files are allowed'));
  },
});

// ------------------------------------------------------------------ middleware
app.use(express.urlencoded({ extended: true }));

// ------------------------------------------------------------------ backup
// Everything the site writes lives in data/ and public/uploads/, and Render
// wipes both on every deploy or restart. These two routes let the admin pull a
// single JSON snapshot down and put it back afterwards. They are registered
// before the global JSON parser so a full backup (which can be tens of MB of
// base64 photos) is accepted, while every other route keeps the small limit.
const BACKUP_PARTS = {
  site: getSite,
  blogs: getBlogs,
  albums: getAlbums,
  messages: getMessages,
  admin: () => readJSON('admin.json', {}),
};

function buildBackup() {
  const payload = {
    app: 'kumar-shourya',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: {},
    photos: {},
    counts: {},
  };
  Object.keys(BACKUP_PARTS).forEach((key) => {
    payload.data[key] = BACKUP_PARTS[key]();
  });
  if (fs.existsSync(UPLOAD_DIR)) {
    fs.readdirSync(UPLOAD_DIR).forEach((name) => {
      const abs = path.join(UPLOAD_DIR, name);
      try {
        if (!fs.statSync(abs).isFile()) return;
        payload.photos[name] = fs.readFileSync(abs).toString('base64');
      } catch { /* unreadable file, skip it */ }
    });
  }
  payload.counts = {
    blogs: Array.isArray(payload.data.blogs) ? payload.data.blogs.length : 0,
    albums: Array.isArray(payload.data.albums) ? payload.data.albums.length : 0,
    messages: Array.isArray(payload.data.messages) ? payload.data.messages.length : 0,
    photos: Object.keys(payload.photos).length,
  };
  return payload;
}

app.get('/api/backup', requireAuth, (_req, res) => {
  const payload = buildBackup();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="kumar-shourya-backup-${payload.exportedAt.slice(0, 10)}.json"`);
  res.send(JSON.stringify(payload));
});

app.post('/api/backup/restore', express.json({ limit: '256mb' }), requireAuth, (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || body.app !== 'kumar-shourya' || !body.data) {
    return res.status(400).json({ error: 'That file is not a Kumar Shourya backup.' });
  }
  Object.keys(BACKUP_PARTS).forEach((key) => {
    if (body.data[key] === undefined || body.data[key] === null) return;
    writeJSON(`${key}.json`, body.data[key]);
  });
  let photos = 0;
  if (body.photos && typeof body.photos === 'object') {
    Object.keys(body.photos).forEach((name) => {
      const safe = path.basename(name); // a hand-edited backup must not escape the folder
      if (!safe || safe.startsWith('.')) return;
      try {
        fs.writeFileSync(path.join(UPLOAD_DIR, safe), Buffer.from(String(body.photos[name]), 'base64'));
        photos += 1;
      } catch { /* skip entries that cannot be written */ }
    });
  }
  res.json({
    ok: true,
    restored: {
      blogs: Array.isArray(body.data.blogs) ? body.data.blogs.length : 0,
      albums: Array.isArray(body.data.albums) ? body.data.albums.length : 0,
      messages: Array.isArray(body.data.messages) ? body.data.messages.length : 0,
      photos,
    },
  });
});

app.use(express.json({ limit: '2mb' }));

// ------------------------------------------------------------------ public API
app.get('/api/site', (_req, res) => {
  const site = getSite();
  res.json({
    profile: site.profile,
    about: site.about,
    achievements: site.achievements,
    contact: site.contact,
    settings: site.settings,
  });
});

app.get('/api/blogs', (req, res) => {
  let blogs = getBlogs();
  const isAdmin = Boolean(verifyToken(parseCookies(req).ks_session));
  if (!isAdmin) blogs = blogs.filter((b) => b.published);
  blogs = blogs
    .slice()
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  res.json(blogs.map(({ content, ...rest }) => ({ ...rest, url: blogPath(rest) })));
});

app.get('/api/blogs/:id', (req, res) => {
  const blog = getBlogs().find((b) => b.id === req.params.id);
  if (!blog) return res.status(404).json({ error: 'Post not found' });
  const isAdmin = Boolean(verifyToken(parseCookies(req).ks_session));
  if (!blog.published && !isAdmin) return res.status(404).json({ error: 'Post not found' });
  res.json(blog);
});

app.get('/api/albums', (_req, res) => {
  res.json(getAlbums().map((a) => ({ ...a, count: a.photos.length })));
});

app.post('/api/contact', (req, res) => {
  const { name, email, subject, message } = req.body || {};
  if (!name || !email || !message) return res.status(400).json({ error: 'Name, email and message are required.' });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(email))) return res.status(400).json({ error: 'Please enter a valid email address.' });
  const messages = getMessages();
  messages.unshift({
    id: uid(),
    name: String(name).slice(0, 120),
    email: String(email).slice(0, 160),
    subject: String(subject || 'Website enquiry').slice(0, 160),
    message: String(message).slice(0, 4000),
    read: false,
    createdAt: new Date().toISOString(),
  });
  writeJSON('messages.json', messages);
  res.json({ ok: true });
});

// ------------------------------------------------------------------ auth
app.post('/api/auth/login', (req, res) => {
  const ip = req.ip || 'unknown';
  if (tooManyAttempts(ip)) return res.status(429).json({ error: 'Too many attempts. Please try again in 15 minutes.' });
  const { username, password } = req.body || {};
  const admin = readJSON('admin.json', {});
  const userOk = typeof username === 'string' && crypto.timingSafeEqual(
    Buffer.from(username.padEnd(64).slice(0, 64)),
    Buffer.from(String(admin.username).padEnd(64).slice(0, 64))
  );
  const passOk = password && admin.passwordHash && bcrypt.compareSync(String(password), admin.passwordHash);
  if (!userOk || !passOk) {
    recordFailure(ip);
    return res.status(401).json({ error: 'Invalid username or password.' });
  }
  loginAttempts.delete(ip);
  const token = signToken({ sub: admin.username, exp: Date.now() + SESSION_MS });
  setCookie(res, 'ks_session', token, SESSION_SEC);
  res.json({ ok: true, username: admin.username });
});

app.post('/api/auth/logout', (_req, res) => {
  setCookie(res, 'ks_session', '', 0);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ username: req.admin.sub });
});

app.post('/api/auth/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const admin = readJSON('admin.json', {});
  if (!currentPassword || !bcrypt.compareSync(String(currentPassword), admin.passwordHash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  if (!newPassword || String(newPassword).length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }
  admin.passwordHash = bcrypt.hashSync(String(newPassword), 10);
  writeJSON('admin.json', admin);
  res.json({ ok: true });
});

// ------------------------------------------------------------------ admin: site
app.put('/api/site', requireAuth, (req, res) => {
  const site = getSite();
  const { profile, about, contact, settings, achievements } = req.body || {};
  if (profile) site.profile = { ...site.profile, ...profile };
  if (about) site.about = { ...site.about, ...about };
  if (contact) site.contact = { ...site.contact, ...contact };
  if (settings) site.settings = { ...site.settings, ...settings };
  if (Array.isArray(achievements)) site.achievements = achievements;
  writeJSON('site.json', site);
  res.json(site);
});

// ------------------------------------------------------------------ admin: blogs
app.post('/api/blogs', requireAuth, (req, res) => {
  const { title, excerpt, content, coverImage, tags, published } = req.body || {};
  if (!title || !String(title).trim()) return res.status(400).json({ error: 'Title is required.' });
  const now = new Date().toISOString();
  const blog = {
    id: uid(),
    title: String(title).trim(),
    excerpt: String(excerpt || '').trim(),
    content: String(content || ''),
    coverImage: String(coverImage || ''),
    tags: Array.isArray(tags) ? tags.map((t) => String(t).trim()).filter(Boolean) : [],
    published: published !== false,
    date: String((req.body && req.body.date) || '').trim() || now.slice(0, 10),
    createdAt: now,
    updatedAt: now,
  };
  const blogs = getBlogs();
  blogs.unshift(blog);
  writeJSON('blogs.json', blogs);
  res.json(blog);
});

app.put('/api/blogs/:id', requireAuth, (req, res) => {
  const blogs = getBlogs();
  const idx = blogs.findIndex((b) => b.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Post not found' });
  const { title, excerpt, content, coverImage, tags, published, date } = req.body || {};
  const b = blogs[idx];
  if (title !== undefined) b.title = String(title).trim();
  if (excerpt !== undefined) b.excerpt = String(excerpt);
  if (content !== undefined) b.content = String(content);
  if (coverImage !== undefined) b.coverImage = String(coverImage);
  if (tags !== undefined) b.tags = Array.isArray(tags) ? tags.map((t) => String(t).trim()).filter(Boolean) : [];
  if (published !== undefined) b.published = Boolean(published);
  if (date !== undefined && String(date).trim()) b.date = String(date).trim();
  b.updatedAt = new Date().toISOString();
  blogs[idx] = b;
  writeJSON('blogs.json', blogs);
  res.json(b);
});

app.delete('/api/blogs/:id', requireAuth, (req, res) => {
  const blogs = getBlogs();
  const next = blogs.filter((b) => b.id !== req.params.id);
  if (next.length === blogs.length) return res.status(404).json({ error: 'Post not found' });
  writeJSON('blogs.json', next);
  res.json({ ok: true });
});

// ------------------------------------------------------------------ admin: albums
app.post('/api/albums', requireAuth, (req, res) => {
  const { title, description } = req.body || {};
  if (!title || !String(title).trim()) return res.status(400).json({ error: 'Album title is required.' });
  const albums = getAlbums();
  const album = {
    id: uid(),
    title: String(title).trim(),
    description: String(description || ''),
    coverImage: '',
    photos: [],
    createdAt: new Date().toISOString(),
  };
  albums.push(album);
  writeJSON('albums.json', albums);
  res.json(album);
});

app.put('/api/albums/:id', requireAuth, (req, res) => {
  const albums = getAlbums();
  const album = albums.find((a) => a.id === req.params.id);
  if (!album) return res.status(404).json({ error: 'Album not found' });
  const { title, description, coverImage } = req.body || {};
  if (title !== undefined) album.title = String(title).trim();
  if (description !== undefined) album.description = String(description);
  if (coverImage !== undefined) album.coverImage = String(coverImage);
  writeJSON('albums.json', albums);
  res.json(album);
});

app.delete('/api/albums/:id', requireAuth, (req, res) => {
  const albums = getAlbums();
  const next = albums.filter((a) => a.id !== req.params.id);
  if (next.length === albums.length) return res.status(404).json({ error: 'Album not found' });
  writeJSON('albums.json', next);
  res.json({ ok: true });
});

app.post('/api/albums/:id/photos', requireAuth, upload.array('photos', 20), (req, res) => {
  const albums = getAlbums();
  const album = albums.find((a) => a.id === req.params.id);
  if (!album) return res.status(404).json({ error: 'Album not found' });
  const captions = [].concat(req.body.captions || []);
  const added = (req.files || []).map((f, i) => ({
    id: uid(),
    url: `/uploads/${f.filename}`,
    caption: String(captions[i] || ''),
    uploadedAt: new Date().toISOString(),
  }));
  album.photos.push(...added);
  if (!album.coverImage && added[0]) album.coverImage = added[0].url;
  writeJSON('albums.json', albums);
  res.json(album);
});

app.delete('/api/albums/:id/photos/:photoId', requireAuth, (req, res) => {
  const albums = getAlbums();
  const album = albums.find((a) => a.id === req.params.id);
  if (!album) return res.status(404).json({ error: 'Album not found' });
  const photo = album.photos.find((p) => p.id === req.params.photoId);
  if (!photo) return res.status(404).json({ error: 'Photo not found' });
  album.photos = album.photos.filter((p) => p.id !== req.params.photoId);
  if (album.coverImage === photo.url) album.coverImage = album.photos[0] ? album.photos[0].url : '';
  try {
    fs.unlinkSync(path.join(PUBLIC_DIR, photo.url));
  } catch { /* file already gone */ }
  writeJSON('albums.json', albums);
  res.json(album);
});

// ------------------------------------------------------------------ admin: upload + messages
app.post('/api/upload', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  res.json({ url: `/uploads/${req.file.filename}` });
});

app.get('/api/messages', requireAuth, (_req, res) => {
  res.json(getMessages());
});

app.put('/api/messages/:id/read', requireAuth, (req, res) => {
  const messages = getMessages();
  const msg = messages.find((m) => m.id === req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found' });
  msg.read = true;
  writeJSON('messages.json', messages);
  res.json(msg);
});

app.delete('/api/messages/:id', requireAuth, (req, res) => {
  const messages = getMessages();
  const next = messages.filter((m) => m.id !== req.params.id);
  if (next.length === messages.length) return res.status(404).json({ error: 'Message not found' });
  writeJSON('messages.json', next);
  res.json({ ok: true });
});

// ------------------------------------------------------------------ SEO
// Blog posts are rendered on the server so search engines (and anyone without
// JavaScript) get the real title, description and full article text, plus
// structured data. Set SITE_URL on the host to pin the absolute domain.
const SITE_URL = String(process.env.SITE_URL || '').replace(/\/+$/, '');

function baseUrl(req) {
  return SITE_URL || `${req.protocol}://${req.get('host')}`;
}
function absUrl(req, p) {
  if (!p) return `${baseUrl(req)}/`;
  if (/^https?:\/\//i.test(p)) return p;
  return baseUrl(req) + (p.startsWith('/') ? p : `/${p}`);
}
function esc(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 70)
    .replace(/-+$/, '');
}

const UUID_RE = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
function blogPath(post) {
  const slug = slugify(post.title);
  return slug ? `/blog/${slug}-${post.id}` : `/blog/${post.id}`;
}
function publishedPosts() {
  return getBlogs()
    .filter((b) => b.published)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
function postSummary(post) {
  const excerpt = String(post.excerpt || '').trim();
  if (excerpt) return excerpt.slice(0, 160);
  return String(post.content || '')
    .replace(/[#*>`[\]()_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

/* Server-side twin of the client Markdown renderer (public/js/icons.js). */
function renderMarkdown(src) {
  return String(src || '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => {
      const b = block.trim();
      if (!b) return '';
      if (/^###\s+/.test(b)) return `<h3>${inline(esc(b.replace(/^###\s+/, '')))}</h3>`;
      if (/^##\s+/.test(b)) return `<h2>${inline(esc(b.replace(/^##\s+/, '')))}</h2>`;
      if (/^#\s+/.test(b)) return `<h2>${inline(esc(b.replace(/^#\s+/, '')))}</h2>`;
      if (/^>\s?/.test(b)) return `<blockquote>${inline(esc(b.replace(/^>\s?/gm, '')))}</blockquote>`;
      if (/^[-*]\s/.test(b)) {
        return `<ul>${b.split('\n').map((l) => `<li>${inline(esc(l.replace(/^[-*]\s+/, '')))}</li>`).join('')}</ul>`;
      }
      if (/^\d+\.\s/.test(b)) {
        return `<ol>${b.split('\n').map((l) => `<li>${inline(esc(l.replace(/^\d+\.\s+/, '')))}</li>`).join('')}</ol>`;
      }
      return `<p>${inline(esc(b)).replace(/\n/g, '<br>')}</p>`;
    })
    .join('\n');

  function inline(s) {
    return s
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  }
}

function headTags({ title, description, canonical, image, type, published, tags, jsonLd, siteName }) {
  const meta = [];
  if (canonical) meta.push(`<link rel="canonical" href="${esc(canonical)}">`);
  if (type) meta.push(`<meta property="og:type" content="${esc(type)}">`);
  if (siteName) meta.push(`<meta property="og:site_name" content="${esc(siteName)}">`);
  if (title) meta.push(`<meta property="og:title" content="${esc(title)}">`);
  if (description) meta.push(`<meta property="og:description" content="${esc(description)}">`);
  if (canonical) meta.push(`<meta property="og:url" content="${esc(canonical)}">`);
  if (image) meta.push(`<meta property="og:image" content="${esc(image)}">`);
  meta.push('<meta name="twitter:card" content="summary_large_image">');
  if (title) meta.push(`<meta name="twitter:title" content="${esc(title)}">`);
  if (description) meta.push(`<meta name="twitter:description" content="${esc(description)}">`);
  if (image) meta.push(`<meta name="twitter:image" content="${esc(image)}">`);
  if (published) meta.push(`<meta property="article:published_time" content="${esc(published)}">`);
  (tags || []).forEach((t) => meta.push(`<meta property="article:tag" content="${esc(t)}">`));
  (Array.isArray(jsonLd) ? jsonLd : [jsonLd]).filter(Boolean).forEach((obj) => {
    meta.push(`<script type="application/ld+json">${JSON.stringify(obj)}</script>`);
  });
  return meta.join('\n');
}

function fillTemplate(html, values) {
  return Object.keys(values).reduce(
    (out, key) => out.split(`<!--${key}-->`).join(values[key]),
    html
  );
}

function setHead(html, title, description, block) {
  let out = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`);
  out = out.replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(description)}">`);
  // Inject the SEO block exactly once: at the marker when the page provides
  // one, otherwise just before </head>.
  return out.includes('<!--SEO-->')
    ? out.replace('<!--SEO-->', block)
    : out.replace('</head>', `${block}\n</head>`);
}

const BLOG_TEMPLATE = path.join(PUBLIC_DIR, 'blog.html');

function pageShell(req) {
  const site = getSite();
  const profile = site.profile || {};
  return {
    site,
    name: profile.name || 'Kumar Shourya',
    photo: profile.photo || '/uploads/profile.jpg',
    year: String(new Date().getFullYear()),
    html: fs.readFileSync(BLOG_TEMPLATE, 'utf8'),
  };
}

function personJsonLd(req, site) {
  const p = site.profile || {};
  const c = site.contact || {};
  const sameAs = [c.linkedin, c.twitter, c.instagram, c.facebook, c.github].filter(Boolean);
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: p.name || 'Kumar Shourya',
    description: p.tagline || '',
    jobTitle: p.title || 'Law Student',
    url: absUrl(req, '/'),
    image: absUrl(req, p.photo || '/uploads/profile.jpg'),
    alumniOf: { '@type': 'CollegeOrUniversity', name: p.university || 'Asian Law College' },
    knowsAbout: (site.about && site.about.interests ? site.about.interests.map((i) => i.title) : [])
      .concat(['Corporate Law', 'Banking and Finance', 'Taxation', 'Private Equity']),
    ...(sameAs.length ? { sameAs } : {}),
  };
}

// robots.txt
app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send([
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /login',
    'Disallow: /api/',
    '',
    `Sitemap: ${absUrl(req, '/sitemap.xml')}`,
    '',
  ].join('\n'));
});

// sitemap.xml
app.get('/sitemap.xml', (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: absUrl(req, '/'), lastmod: today, changefreq: 'weekly', priority: '1.0' },
    { loc: absUrl(req, '/blog'), lastmod: today, changefreq: 'weekly', priority: '0.9' },
  ].concat(publishedPosts().map((post) => ({
    loc: absUrl(req, blogPath(post)),
    lastmod: String(post.updatedAt || post.createdAt || post.date || today).slice(0, 10),
    changefreq: 'monthly',
    priority: '0.8',
  })));
  const body = urls.map((u) => [
    '  <url>',
    `    <loc>${esc(u.loc)}</loc>`,
    `    <lastmod>${esc(u.lastmod)}</lastmod>`,
    `    <changefreq>${u.changefreq}</changefreq>`,
    `    <priority>${u.priority}</priority>`,
    '  </url>',
  ].join('\n')).join('\n');
  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`
  );
});

// Blog index — a plain, crawlable list of every published post.
app.get('/blog', (req, res) => {
  const { name, html: template, photo, year } = pageShell(req);
  const posts = publishedPosts();
  const canonical = absUrl(req, '/blog');
  const description = `Essays and notes by ${name} on corporate and finance law, banking, taxation and private equity.`;

  const list = posts.length
    ? `<div class="blog-grid">${posts.map((post) => {
      const initial = esc((post.title || '?').trim().charAt(0).toUpperCase());
      const cover = post.coverImage
        ? `<img src="${esc(post.coverImage)}" alt="${esc(post.title)}" loading="lazy">`
        : `<span>${initial}</span>`;
      return `<a class="post-card" href="${esc(blogPath(post))}">` +
        `<div class="post-card__cover${post.coverImage ? '' : ' post-card__cover--empty'}">${cover}</div>` +
        `<div class="post-card__body">` +
        `<div class="post-card__meta"><span>${esc(post.date || '')}</span><span class="dot"></span><span>${Math.max(1, Math.round(String(post.content || '').split(/\s+/).filter(Boolean).length / 200))} min read</span></div>` +
        `<h3>${esc(post.title)}</h3><p>${esc(postSummary(post))}</p>` +
        ((post.tags || []).length ? `<div class="post-card__tags">${post.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : '') +
        `<span class="post-card__link">Read the post</span>` +
        `</div></a>`;
    }).join('')}</div>`
    : '<p>No posts published yet — the first one is on its way.</p>';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: `${name} — Blog`,
    description,
    url: canonical,
    inLanguage: 'en',
    author: { '@type': 'Person', name, url: absUrl(req, '/') },
    blogPost: posts.slice(0, 20).map((post) => ({
      '@type': 'BlogPosting',
      headline: post.title,
      url: absUrl(req, blogPath(post)),
      datePublished: post.date || post.createdAt,
      author: { '@type': 'Person', name },
    })),
  };

  const filled = fillTemplate(template, {
    SITE_NAME: esc(name),
    SITE_PHOTO: esc(photo),
    YEAR: year,
    POST_TITLE: esc(`${name} — Blog`),
    POST_META: `<span>All posts</span>`,
    POST_COVER: '',
    POST_BODY: `<h2>Writing by ${esc(name)}</h2><p>${esc(description)}</p>${list}`,
    POST_TAGS: '',
  });
  res.type('html').send(setHead(
    filled, `${name} — Blog`,
    description,
    headTags({
      title: `${name} — Blog`, description, canonical,
      image: absUrl(req, photo), type: 'website', jsonLd, siteName: name,
    })
  ));
});

// Single post — server-rendered so crawlers read the full article.
app.get('/blog/:slug', (req, res, next) => {
  const seg = String(req.params.slug || '');
  const match = seg.match(UUID_RE);
  const post = getBlogs().find((b) => b.id === (match ? match[1] : seg));
  const isAdmin = Boolean(verifyToken(parseCookies(req).ks_session));
  if (!post || (!post.published && !isAdmin)) return next();

  const { site, name, html: template, photo, year } = pageShell(req);
  const canonical = absUrl(req, blogPath(post));
  const description = postSummary(post);
  const image = absUrl(req, post.coverImage || photo);
  const title = `${post.title} — ${name}`;

  const date = post.date ? new Date(post.date) : null;
  const dateStr = date && !isNaN(date)
    ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : String(post.date || '');
  const words = String(post.content || '').split(/\s+/).filter(Boolean).length;

  const filled = fillTemplate(template, {
    SITE_NAME: esc(name),
    SITE_PHOTO: esc(photo),
    YEAR: year,
    POST_TITLE: esc(post.title),
    POST_META: `<span>${esc(dateStr)}</span><span class="dot"></span><span>${Math.max(1, Math.round(words / 200))} min read</span>`,
    POST_COVER: post.coverImage
      ? `<figure><img src="${esc(post.coverImage)}" alt="${esc(post.title)}"></figure>`
      : '',
    POST_BODY: renderMarkdown(post.content || post.excerpt || ''),
    POST_TAGS: (post.tags || []).length
      ? `<span>Tagged</span>${post.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}`
      : '',
  });

  res.type('html').send(setHead(
    filled, title, description,
    headTags({
      title, description, canonical, image, type: 'article',
      published: post.date || post.createdAt,
      tags: post.tags, siteName: name,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: post.title,
          description,
          datePublished: post.date || post.createdAt,
          dateModified: post.updatedAt || post.date || post.createdAt,
          author: { '@type': 'Person', name, url: absUrl(req, '/') },
          publisher: { '@type': 'Person', name, url: absUrl(req, '/') },
          mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
          image: [image],
          keywords: (post.tags || []).join(', '),
          wordCount: words,
          inLanguage: 'en',
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: absUrl(req, '/') },
            { '@type': 'ListItem', position: 2, name: 'Blog', item: absUrl(req, '/blog') },
            { '@type': 'ListItem', position: 3, name: post.title, item: canonical },
          ],
        },
      ],
    })
  ));
});

// Homepage — served through here so canonical + structured data get the real domain.
app.get(['/', '/index.html'], (req, res) => {
  const site = getSite();
  const profile = site.profile || {};
  const name = profile.name || 'Kumar Shourya';
  const description = profile.tagline
    || `The personal website of ${name} — essays on corporate and finance law.`;
  const title = `${name} — ${profile.title || 'Law Student'}`;
  const html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
  res.type('html').send(setHead(
    html, title, description,
    headTags({
      title, description,
      canonical: absUrl(req, '/'),
      image: absUrl(req, profile.photo || '/uploads/og-image.jpg'),
      type: 'profile', siteName: name,
      jsonLd: [
        personJsonLd(req, site),
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name,
          url: absUrl(req, '/'),
          inLanguage: 'en',
          author: { '@type': 'Person', name },
        },
      ],
    })
  ));
});

// The blog template is only ever sent through the routes above.
app.get('/blog.html', (_req, res) => res.redirect(301, '/blog'));

// ------------------------------------------------------------------ static + pages
app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

app.get('/login', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'login.html')));
app.get('/admin', (_req, res) => res.sendFile(path.join(PUBLIC_DIR, 'admin.html')));

app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
  res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
});

// Multer / body-parser friendly error handler.
app.use((err, _req, res, _next) => {
  if (err) {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({ error: err.message || 'Request failed.' });
  }
});

app.listen(PORT, () => {
  console.log(`\n  Website  →  http://localhost:${PORT}`);
  console.log(`  Admin    →  http://localhost:${PORT}/login\n`);
});
