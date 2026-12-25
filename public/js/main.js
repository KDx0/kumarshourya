/* Public site behaviour: data loading, rendering, nav, gallery, forms. */
(function () {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };

  /* ------------------------------------------------------------ icons */
  const ICON_SLOTS = {
    heroArrow: 'arrow-right', badgeIcon: 'scale', panelIcon: 'graduation',
    sendIcon: 'send', allPostsIcon: 'arrow-right',
  };
  Object.entries(ICON_SLOTS).forEach(([id, name]) => {
    const node = document.getElementById(id);
    if (node) node.innerHTML = icon(name);
  });
  $('#lbClose').innerHTML = icon('x');
  $('#lbPrev').innerHTML = icon('chevron-left');
  $('#lbNext').innerHTML = icon('chevron-right');
  $('#navToggle').innerHTML = icon('menu');
  $('#year').textContent = new Date().getFullYear();

  /* -------------------------------------------------------------- nav */
  const nav = $('#nav');
  const navLinks = $('#navLinks');
  const onScroll = () => nav.classList.toggle('is-solid', window.scrollY > 60);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  $('#navToggle').addEventListener('click', () => {
    const open = navLinks.classList.toggle('open');
    $('#navToggle').setAttribute('aria-expanded', String(open));
  });
  navLinks.querySelectorAll('a').forEach((a) =>
    a.addEventListener('click', () => navLinks.classList.remove('open'))
  );

  const sections = ['about', 'education', 'achievements', 'gallery', 'blog', 'contact'];
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      navLinks.querySelectorAll('a').forEach((a) =>
        a.classList.toggle('is-active', a.getAttribute('href') === '#' + e.target.id)
      );
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  sections.forEach((id) => { const s = document.getElementById(id); if (s) spy.observe(s); });

  /* ----------------------------------------------------------- reveal */
  const revealer = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); revealer.unobserve(e.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -60px 0px' });
  const observeReveals = () => document.querySelectorAll('.reveal:not(.in)').forEach((n) => revealer.observe(n));

  /* --------------------------------------------------- scroll progress */
  const progress = $('#scrollProgress');
  if (progress) {
    const onProgress = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.transform = `scaleX(${max > 0 ? Math.min(window.scrollY / max, 1) : 0})`;
    };
    onProgress();
    window.addEventListener('scroll', onProgress, { passive: true });
    window.addEventListener('resize', onProgress);
  }

  /* --------------------------------------------------- 3D interactions */
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Pointer-driven 3D tilt + glare for any element carrying the `.tilt` class.
  // Adapted from vanilla-tilt.js / Atropos: rotation, a screened glare that
  // tracks the cursor, and Z-lifted children for real depth.
  function initTilt() {
    if (reducedMotion) return;
    document.querySelectorAll('.tilt:not([data-tilt-bound])').forEach((node) => {
      node.setAttribute('data-tilt-bound', '1');
      const strength = Number(node.dataset.tilt || 7);

      const glare = document.createElement('span');
      glare.className = 'tilt-glare';
      glare.setAttribute('aria-hidden', 'true');
      node.appendChild(glare);

      let raf = 0;
      node.addEventListener('pointermove', (e) => {
        const r = node.getBoundingClientRect();
        const fx = (e.clientX - r.left) / r.width;
        const fy = (e.clientY - r.top) / r.height;
        const px = fx - 0.5;
        const py = fy - 0.5;
        node.style.setProperty('--mx', (fx * 100).toFixed(1) + '%');
        node.style.setProperty('--my', (fy * 100).toFixed(1) + '%');
        node.classList.add('is-tilting');
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          node.style.transform =
            `perspective(900px) rotateX(${(-py * strength).toFixed(2)}deg) ` +
            `rotateY(${(px * strength).toFixed(2)}deg) translateZ(10px) scale(1.03)`;
          // Shadow shifts opposite the tilt for depth, with an accent glow ring.
          node.style.boxShadow =
            `${(-px * 26).toFixed(1)}px ${(-py * 26).toFixed(1)}px 42px rgba(10, 26, 47, 0.22), ` +
            `0 0 0 1px rgba(var(--accent-rgb), 0.45), 0 18px 48px rgba(var(--accent-rgb), 0.28)`;
        });
      });
      node.addEventListener('pointerleave', () => {
        cancelAnimationFrame(raf);
        node.classList.remove('is-tilting');
        node.style.transform = '';
        node.style.boxShadow = '';
      });
    });
  }
  initTilt();

  // Gentle 3D parallax on the hero portrait as the cursor moves.
  const heroEl = document.querySelector('.hero');
  const portraitEl = document.getElementById('portrait');
  if (heroEl && portraitEl && !reducedMotion) {
    heroEl.addEventListener('pointermove', (e) => {
      const r = heroEl.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      portraitEl.style.transform =
        `perspective(1200px) rotateY(${(px * 8).toFixed(2)}deg) rotateX(${(-py * 8).toFixed(2)}deg)`;
    });
    heroEl.addEventListener('pointerleave', () => { portraitEl.style.transform = ''; });
  }


  /* ------------------------------------------------------------ fetch */
  const api = (url, opts) => fetch(url, opts).then((r) => r.json());

  Promise.all([api('/api/site'), api('/api/blogs'), api('/api/albums')])
    .then(([site, blogs, albums]) => {
      renderSite(site);
      renderBlogs(blogs);
      renderGallery(albums);
      observeReveals();
    })
    .catch(() => {
      $('#blogGrid').innerHTML = '<div class="empty-state">' + icon('alert-circle') + '<p>Content could not be loaded. Please refresh the page.</p></div>';
    });

  /* ------------------------------------------------------------- site */
  function renderSite(site) {
    const p = site.profile || {};
    const about = site.about || {};
    const contact = site.contact || {};
    const settings = site.settings || {};

    document.title = `${p.name || 'Kumar Shourya'} — ${p.title || 'Law Student'}`;
    const photo = p.photo || '/uploads/profile.jpg';

    $('#navAvatar').src = photo;
    $('#navName').textContent = p.name || '';
    $('#heroName').textContent = p.name || '';
    $('#heroRole').textContent = p.title || '';
    $('#heroTagline').textContent = p.tagline || '';
    $('#heroPhoto').src = photo;
    $('#aboutPhoto').src = photo;
    $('#aboutPanelName').textContent = p.name || '';
    $('#aboutPanelRole').textContent = p.title || '';
    $('#badgeText').textContent = p.availability || 'Open to opportunities';
    $('#footerName').innerHTML = `${escapeHtml(p.name || '')}<small>${escapeHtml((p.title || '').replace(/&/g, '&amp;'))}</small>`;
    $('#footerCopyName').textContent = p.name || '';
    $('#footerNote').textContent = settings.footerNote || '';

    const meta = [];
    if (p.location) meta.push(['map-pin', p.location]);
    if (contact.email) meta.push(['mail', contact.email]);
    if (p.availability) meta.push(['shield-check', p.availability]);
    $('#heroMeta').innerHTML = meta
      .map(([ic, txt]) => `<span class="hero__meta-item">${icon(ic)}${escapeHtml(txt)}</span>`)
      .join('');

    $('#aboutHeading').textContent = about.heading || 'About Me';
    $('#aboutIntro').textContent = about.intro || '';
    $('#aboutParagraphs').innerHTML = (about.paragraphs || [])
      .filter(Boolean).map((t) => `<p>${escapeHtml(t)}</p>`).join('');

    renderFacts(about.facts || []);
    renderEducation(p);
    renderInterests(about.interests || []);
    renderAchievements(site.achievements || []);
    renderContact(contact);
  }

  /* --------------------------------------------------------- quick facts */
  const FACT_ICONS = ['graduation', 'scale', 'globe', 'map-pin', 'sparkles', 'award'];

  function renderFacts(facts) {
    const grid = $('#factsGrid');
    if (!grid) return;
    const list = facts.filter((f) => f && (f.label || f.value));
    if (!list.length) { grid.innerHTML = ''; return; }
    grid.innerHTML = list.map((f, i) => `
      <div class="fact-card reveal tilt" data-tilt="6" style="transition-delay:${Math.min(i * 80, 400)}ms">
        <span class="fact-card__ic">${icon(FACT_ICONS[i % FACT_ICONS.length])}</span>
        <span class="fact-card__label">${escapeHtml(f.label || '')}</span>
        <span class="fact-card__value">${escapeHtml(f.value || '')}</span>
      </div>`).join('');
    observeReveals();
    initTilt();
  }

  /* ---------------------------------------------------------- education */
  function renderEducation(profile) {
    const name = profile.university || 'Asian Law College';
    const logo = profile.logo || '/uploads/alc-logo.png';
    const logoEl = $('#eduLogo');
    if (logoEl) { logoEl.src = logo; logoEl.alt = name + ' logo'; }
    const nameEl = $('#eduName');
    if (nameEl) nameEl.textContent = name;
    const noteEl = $('#eduNote');
    if (noteEl) noteEl.textContent = `Pursuing my law degree at ${name}, grounded in rigorous coursework, mooting and legal research.`;
  }

  /* ---------------------------------------------------------- interests */
  const INTEREST_ICONS = ['scale', 'shield-check', 'briefcase', 'users', 'book-open', 'feather', 'sparkles', 'award'];

  function renderInterests(list) {
    const grid = $('#interestGrid');
    if (!grid) return;
    if (!list.length) { grid.innerHTML = ''; return; }
    grid.innerHTML = list.map((it, i) => `
      <article class="interest-card reveal tilt" data-tilt="7" style="transition-delay:${Math.min(i * 70, 420)}ms">
        <span class="interest-card__ic">${icon(it.icon || INTEREST_ICONS[i % INTEREST_ICONS.length])}</span>
        <h3>${escapeHtml(it.title || '')}</h3>
        <p>${escapeHtml(it.text || '')}</p>
      </article>`).join('');
    observeReveals();
    initTilt();
  }

  /* ----------------------------------------------------- achievements */
  const ACH_ICONS = ['trophy', 'award', 'scale', 'star', 'book-open', 'graduation', 'briefcase', 'users', 'shield-check', 'feather'];

  function renderAchievements(list) {
    const grid = $('#achGrid');
    if (!list.length) {
      grid.innerHTML = '<div class="empty-state">' + icon('trophy') + '<p>Achievements will appear here once they are added.</p></div>';
      return;
    }
    grid.innerHTML = list.map((a, i) => `
      <article class="ach-card reveal" style="transition-delay:${Math.min(i * 70, 420)}ms">
        ${a.image ? `<div class="ach-card__media"><img src="${escapeHtml(a.image)}" alt="${escapeHtml(a.title)}" loading="lazy"></div>` : ''}
        <div class="ach-card__top">
          <span class="ach-card__icon">${icon(ACH_ICONS[i % ACH_ICONS.length])}</span>
          ${a.year ? `<span class="ach-card__year">${escapeHtml(a.year)}</span>` : ''}
        </div>
        <h3>${escapeHtml(a.title)}</h3>
        ${a.org ? `<div class="ach-card__org">${escapeHtml(a.org)}</div>` : ''}
        <p>${escapeHtml(a.description)}</p>
      </article>`).join('');
  }

  /* ---------------------------------------------------------- contact */
  const SOCIAL_ICONS = {
    linkedin: 'linkedin', whatsapp: 'whatsapp', instagram: 'instagram',
    twitter: 'twitter', facebook: 'facebook', github: 'github',
  };
  const SOCIAL_LABELS = {
    linkedin: 'LinkedIn', whatsapp: 'WhatsApp', instagram: 'Instagram',
    twitter: 'Twitter / X', facebook: 'Facebook', github: 'GitHub',
  };
  const SOCIAL_BASE = {
    linkedin: 'https://linkedin.com/in/', instagram: 'https://instagram.com/',
    twitter: 'https://x.com/', facebook: 'https://facebook.com/', github: 'https://github.com/',
  };

  // Accepts a full URL or a bare handle / phone number and returns a link.
  function socialUrl(key, value) {
    const raw = String(value).trim();
    if (/^https?:/i.test(raw)) return raw;
    const handle = raw.replace(/^@/, '');
    // wa.me needs digits only (country code + number, no + or spaces).
    if (key === 'whatsapp') return 'https://wa.me/' + handle.replace(/[^\d]/g, '');
    return SOCIAL_BASE[key] + handle;
  }

  function renderContact(contact) {
    const rows = [];
    if (contact.email) rows.push(['mail', 'Email', `<a href="mailto:${escapeHtml(contact.email)}">${escapeHtml(contact.email)}</a>`]);
    if (contact.phone) rows.push(['phone', 'Phone', `<a href="tel:${escapeHtml(contact.phone)}">${escapeHtml(contact.phone)}</a>`]);
    if (contact.whatsapp) rows.push(['whatsapp', 'WhatsApp', `<a href="${escapeHtml(socialUrl('whatsapp', contact.whatsapp))}" target="_blank" rel="noopener">Message me on WhatsApp</a>`]);
    if (contact.location) rows.push(['map-pin', 'Location', escapeHtml(contact.location)]);

    $('#contactList').innerHTML = rows.map(([ic, label, val]) => `
      <li class="contact__item">
        <div class="ic">${icon(ic)}</div>
        <div><dt>${label}</dt><dd>${val}</dd></div>
      </li>`).join('') || '<li class="contact__item"><div class="ic">' + icon('mail') + '</div><div><dt>Email</dt><dd>Add your contact details in the admin panel.</dd></div></li>';

    const socials = Object.keys(SOCIAL_ICONS)
      .filter((k) => contact[k])
      .map((k) => `<a href="${escapeHtml(socialUrl(k, contact[k]))}" target="_blank" rel="noopener" aria-label="${escapeHtml(SOCIAL_LABELS[k])}" title="${escapeHtml(SOCIAL_LABELS[k])}">${icon(SOCIAL_ICONS[k])}</a>`)
      .join('');

    $('#socials').innerHTML = socials;
    $('#footerSocials').innerHTML = socials;
    const heroSocials = $('#heroSocials');
    if (heroSocials) {
      heroSocials.innerHTML = socials;
      heroSocials.style.display = socials ? '' : 'none';
    }
  }

  /* ----------------------------------------------------------- blogs */
  let allBlogs = [];
  let expanded = false;

  function renderBlogs(blogs) {
    allBlogs = blogs;
    paintBlogs();
    observeReveals();
  }

  function paintBlogs() {
    const grid = $('#blogGrid');
    if (!allBlogs.length) {
      grid.innerHTML = '<div class="empty-state">' + icon('feather') + '<p>No posts published yet. The first one is on its way.</p></div>';
      $('#allPostsBtn').style.display = 'none';
      return;
    }
    const visible = expanded ? allBlogs : allBlogs.slice(0, 6);
    grid.innerHTML = visible.map((b, i) => {
      const initial = (b.title || '?').trim().charAt(0).toUpperCase();
      const cover = b.coverImage
        ? `<img src="${escapeHtml(b.coverImage)}" alt="${escapeHtml(b.title)}" loading="lazy">`
        : `<span>${escapeHtml(initial)}</span>`;
      return `
      <a class="post-card reveal" href="${escapeHtml(b.url || '/blog/' + b.id)}" style="transition-delay:${Math.min(i * 70, 420)}ms">
        <div class="post-card__cover ${b.coverImage ? '' : 'post-card__cover--empty'}">${cover}</div>
        <div class="post-card__body">
          <div class="post-card__meta">
            <span>${icon('calendar', 'inline-ic')}${escapeHtml(formatDate(b.date))}</span>
            <span class="dot"></span>
            <span>${escapeHtml(readingTime(b.excerpt || ''))}</span>
          </div>
          <h3>${escapeHtml(b.title)}</h3>
          <p>${escapeHtml(b.excerpt || '')}</p>
          ${(b.tags || []).length ? `<div class="post-card__tags">${b.tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
          <span class="post-card__link">Read the post ${icon('arrow-right')}</span>
        </div>
      </a>`;
    }).join('');

    const btn = $('#allPostsBtn');
    btn.style.display = allBlogs.length > 6 ? '' : 'none';
    btn.firstChild && (btn.childNodes[0].nodeValue = expanded ? 'Show fewer posts ' : 'View all posts ');
    observeReveals();
  }

  $('#allPostsBtn').addEventListener('click', (e) => {
    e.preventDefault();
    expanded = !expanded;
    paintBlogs();
    if (!expanded) $('#blog').scrollIntoView({ behavior: 'smooth' });
  });

  function formatDate(d) {
    if (!d) return '';
    const dt = new Date(d);
    if (isNaN(dt)) return String(d);
    return dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function readingTime(text) {
    const words = String(text).split(/\s+/).filter(Boolean).length;
    return `${Math.max(1, Math.round(words / 200))} min read`;
  }

  /* --------------------------------------------------------- gallery */
  const lightboxItems = [];
  let lbIndex = 0;

  function renderGallery(albums) {
    const wrap = $('#galleryWrap');
    const withPhotos = albums.filter((a) => a.photos && a.photos.length);
    if (!withPhotos.length) {
      wrap.innerHTML = '<div class="empty-state">' + icon('images') + '<p>Photo albums are being prepared. Check back soon.</p></div>';
      return;
    }
    lightboxItems.length = 0;
    wrap.innerHTML = withPhotos.map((album) => `
      <div class="album-block reveal">
        <div class="album-block__head">
          <h3>${icon('folder')} ${escapeHtml(album.title)} <span class="count">${album.photos.length}</span></h3>
          ${album.description ? `<p>${escapeHtml(album.description)}</p>` : ''}
        </div>
        <div class="gallery-grid">
          ${album.photos.map((ph) => {
            // The click handler must open the photo that was clicked. Matching
            // on data attributes breaks for photos without a caption, so each
            // figure carries the index it has inside lightboxItems instead.
            lightboxItems.push({ url: ph.url, caption: ph.caption || album.title });
            const index = lightboxItems.length - 1;
            return `
            <figure class="gallery-item" data-index="${index}">
              <img src="${escapeHtml(ph.url)}" alt="${escapeHtml(ph.caption || album.title)}" loading="lazy">
              ${ph.caption ? `<figcaption class="gallery-item__cap">${escapeHtml(ph.caption)}</figcaption>` : ''}
            </figure>`;
          }).join('')}
        </div>
      </div>`).join('');

    wrap.querySelectorAll('.gallery-item').forEach((fig) => {
      fig.addEventListener('click', () => openLightbox(Number(fig.dataset.index) || 0));
    });
  }

  const lb = $('#lightbox');
  function openLightbox(i) {
    lbIndex = i;
    const item = lightboxItems[lbIndex];
    if (!item) return;
    $('#lbImg').src = item.url;
    $('#lbImg').alt = item.caption || '';
    $('#lbCap').textContent = item.caption || '';
    const multi = lightboxItems.length > 1;
    $('#lbPrev').style.display = multi ? '' : 'none';
    $('#lbNext').style.display = multi ? '' : 'none';
    lb.classList.add('open');
    document.body.style.overflow = 'hidden';
  }
  function closeLightbox() {
    lb.classList.remove('open');
    document.body.style.overflow = '';
  }
  function step(d) { openLightbox((lbIndex + d + lightboxItems.length) % lightboxItems.length); }

  $('#lbClose').addEventListener('click', closeLightbox);
  $('#lbPrev').addEventListener('click', () => step(-1));
  $('#lbNext').addEventListener('click', () => step(1));
  lb.addEventListener('click', (e) => { if (e.target === lb) closeLightbox(); });
  document.addEventListener('keydown', (e) => {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });

  /* --------------------------------------------------------- contact */
  const form = $('#contactForm');
  const alertBox = $('#contactAlert');

  function showAlert(type, msg) {
    alertBox.className = 'alert alert--' + type + ' show';
    alertBox.textContent = msg;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#contactSubmit');
    const payload = {
      name: $('#cName').value.trim(),
      email: $('#cEmail').value.trim(),
      subject: $('#cSubject').value.trim(),
      message: $('#cMessage').value.trim(),
    };
    if (!payload.name || !payload.email || !payload.message) {
      return showAlert('err', 'Please fill in your name, email and message.');
    }
    btn.disabled = true;
    const original = btn.innerHTML;
    btn.innerHTML = '<span class="spinner"></span> Sending…';
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong.');
      showAlert('ok', 'Thank you — your message has been received. I will get back to you soon.');
      form.reset();
    } catch (err) {
      showAlert('err', err.message);
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  });
})();
