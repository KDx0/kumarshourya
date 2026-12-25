/* ============================================================================
   Kumar Shourya — Admin panel controller
   Vanilla JS. Talks to the Express JSON API with cookie sessions.
   ========================================================================= */
(function () {
  'use strict';

  var IS_ADMIN = !!document.getElementById('sidebar');

  /* ------------------------------------------------------------- helpers */
  function $(id) { return document.getElementById(id); }

  // JSON fetch helper. Throws on error; redirects to /login on 401.
  function api(url, opts) {
    opts = opts || {};
    var init = { method: opts.method || 'GET', headers: {} };
    if (opts.body instanceof FormData) {
      init.body = opts.body;
    } else if (opts.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    return fetch(url, init).then(function (res) {
      var type = res.headers.get('content-type') || '';
      var data = null;
      if (type.indexOf('application/json') > -1) {
        data = res.json().catch(function () { return null; });
      } else {
        data = Promise.resolve(null);
      }
      return data.then(function (parsed) {
        if (res.status === 401) {
          if (IS_ADMIN) location.replace('/login');
          throw new Error((parsed && parsed.error) || 'Not authenticated');
        }
        if (!res.ok) {
          throw new Error((parsed && parsed.error) || ('Request failed (' + res.status + ')'));
        }
        return parsed;
      });
    });
  }

  function toast(message, type) {
    var box = $('toasts');
    if (!box) return;
    var el = document.createElement('div');
    el.className = 'toast' + (type ? ' toast--' + type : '');
    var ic = type === 'err' ? 'alert-circle' : (type === 'ok' ? 'check-circle' : 'sparkles');
    el.innerHTML = icon(ic) + '<span>' + escapeHtml(message) + '</span>';
    box.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .3s ease';
      el.style.opacity = '0';
      setTimeout(function () { el.remove(); }, 300);
    }, 3200);
  }

  function injectIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach(function (el) {
      el.innerHTML = icon(el.getAttribute('data-icon'));
    });
  }

  function uid() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  }

  /* --------------------------------------------------------------- modals */
  function openModal(id) { var m = $(id); if (m) m.classList.add('open'); }
  function closeModal(id) { var m = $(id); if (m) m.classList.remove('open'); }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal.open').forEach(function (m) { m.classList.remove('open'); });
    }
  });
  document.querySelectorAll('.modal').forEach(function (m) {
    m.addEventListener('click', function (e) { if (e.target === m) m.classList.remove('open'); });
  });
  document.querySelectorAll('[data-close]').forEach(function (b) {
    b.addEventListener('click', function () { closeModal(b.getAttribute('data-close')); });
  });

  /* ---------------------------------------------------------- panel router */
  var PANEL_META = {
    dashboard: { title: 'Dashboard', sub: 'An overview of your site.' },
    profile: { title: 'Profile & About', sub: 'Edit the content visitors see on the homepage.' },
    achievements: { title: 'Achievements', sub: 'Manage awards, milestones and recognitions.' },
    blog: { title: 'Blog Posts', sub: 'Write and publish your articles.' },
    albums: { title: 'Photo Albums', sub: 'Curate the public gallery.' },
    messages: { title: 'Inbox', sub: 'Messages from the contact form.' },
    settings: { title: 'Settings', sub: 'Security and account options.' },
  };

  function showPanel(name) {
    document.querySelectorAll('.admin-panel').forEach(function (p) {
      p.classList.toggle('active', p.getAttribute('data-panel') === name);
    });
    document.querySelectorAll('.admin-nav button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-panel') === name);
    });
    var meta = PANEL_META[name] || { title: name, sub: '' };
    var t = $('panelTitle'), s = $('panelSub');
    if (t) t.textContent = meta.title;
    if (s) s.textContent = meta.sub;
    var side = $('sidebar');
    if (side) side.classList.remove('open');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Any element with data-panel switches the panel (nav items + dashboard shortcut).
  document.querySelectorAll('[data-panel]').forEach(function (el) {
    el.addEventListener('click', function () { showPanel(el.getAttribute('data-panel')); });
  });

  var toggle = $('sidebarToggle');
  if (toggle) {
    toggle.addEventListener('click', function () {
      var side = $('sidebar');
      if (side) side.classList.toggle('open');
    });
  }

  /* ---------------------------------------------------------- dropzones */
  function wireDrop(dropEl, inputEl, onFiles) {
    if (!dropEl || !inputEl) return;
    dropEl.addEventListener('click', function () { inputEl.click(); });
    inputEl.addEventListener('change', function () {
      if (inputEl.files && inputEl.files.length) onFiles(inputEl.files);
      inputEl.value = '';
    });
    ['dragenter', 'dragover'].forEach(function (ev) {
      dropEl.addEventListener(ev, function (e) { e.preventDefault(); dropEl.classList.add('drag'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      dropEl.addEventListener(ev, function (e) { e.preventDefault(); dropEl.classList.remove('drag'); });
    });
    dropEl.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
    });
  }

  function uploadSingle(file) {
    var fd = new FormData();
    fd.append('file', file);
    return api('/api/upload', { method: 'POST', body: fd }).then(function (r) { return r.url; });
  }

  /* ====================================================================== */
  /*  STATE                                                                 */
  /* ====================================================================== */
  var site = null;
  var blogs = [];
  var albums = [];
  var messages = [];
  var achievements = [];

  var editingAchIndex = -1;
  var editingBlogId = null;
  var editingAlbumId = null;
  var currentMsgId = null;

  var PROFILE_PHOTO = '/uploads/profile.jpg';

  /* ====================================================================== */
  /*  DASHBOARD                                                             */
  /* ====================================================================== */
  function renderStats() {
    var photoCount = albums.reduce(function (n, a) { return n + ((a.photos && a.photos.length) || 0); }, 0);
    var unread = messages.filter(function (m) { return !m.read; }).length;
    if ($('statBlogs')) $('statBlogs').textContent = blogs.length;
    if ($('statAlbums')) $('statAlbums').textContent = albums.length;
    if ($('statPhotos')) $('statPhotos').textContent = photoCount;
    if ($('statUnread')) $('statUnread').textContent = unread;
  }

  function renderRecent() {
    var box = $('recentMessages');
    if (!box) return;
    var recent = messages.slice(0, 4);
    if (!recent.length) {
      box.innerHTML = '<p class="muted">No messages yet.</p>';
      return;
    }
    box.innerHTML = recent.map(function (m) {
      return '<div class="list-row">' +
        '<div class="list-row__body">' +
          '<strong>' + escapeHtml(m.name) + (m.read ? '' : ' <span class="unread-dot" title="Unread"></span>') + '</strong>' +
          '<span>' + escapeHtml(m.email) + '</span>' +
          '<span>' + escapeHtml(m.subject || '(no subject)') + '</span>' +
        '</div>' +
        '<div class="list-row__actions">' +
          '<button type="button" class="btn btn--ghost btn--sm" data-msg-view="' + escapeHtml(m.id) + '">View</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  /* ====================================================================== */
  /*  PROFILE & ABOUT                                                       */
  /* ====================================================================== */
  function addFactRow(label, value) {
    var box = $('factsEditor');
    if (!box) return;
    var row = document.createElement('div');
    row.className = 'fact-row flex';
    row.style.cssText = 'gap:0.6rem;align-items:center;margin-bottom:0.6rem';
    row.innerHTML =
      '<div class="grid-2" style="flex:1;gap:0.6rem">' +
        '<input class="fact-label" type="text" placeholder="Label" value="' + escapeHtml(label || '') + '">' +
        '<input class="fact-value" type="text" placeholder="Value" value="' + escapeHtml(value || '') + '">' +
      '</div>' +
      '<button type="button" class="icon-btn icon-btn--danger fact-remove" aria-label="Remove fact">' + icon('trash') + '</button>';
    row.querySelector('.fact-remove').addEventListener('click', function () { row.remove(); });
    box.appendChild(row);
  }

  function renderFacts(facts) {
    var box = $('factsEditor');
    if (!box) return;
    box.innerHTML = '';
    (facts || []).forEach(function (f) { addFactRow(f.label, f.value); });
  }

  function fillSiteForm(data) {
    var p = data.profile || {};
    var a = data.about || {};
    var c = data.contact || {};
    var s = data.settings || {};
    $('pName').value = p.name || '';
    $('pTitle').value = p.title || '';
    $('pTagline').value = p.tagline || '';
    $('pPhoto').value = p.photo || '';
    $('pLocation').value = p.location || '';
    $('pAvailability').value = p.availability || '';
    $('aHeading').value = a.heading || '';
    $('aIntro').value = a.intro || '';
    $('aParagraphs').value = (a.paragraphs || []).join('\n');
    renderFacts(a.facts);
    $('cEmail').value = c.email || '';
    $('cPhone').value = c.phone || '';
    $('cWhatsapp').value = c.whatsapp || '';
    $('cLocation').value = c.location || '';
    $('cLinkedin').value = c.linkedin || '';
    $('cInstagram').value = c.instagram || '';
    $('cTwitter').value = c.twitter || '';
    $('cFacebook').value = c.facebook || '';
    $('cGithub').value = c.github || '';
    $('sFooterNote').value = s.footerNote || '';
  }

  function loadSite() {
    return api('/api/site').then(function (data) {
      site = data;
      achievements = Array.isArray(data.achievements) ? data.achievements.slice() : [];
      fillSiteForm(data);
      renderAchList();
    });
  }

  function saveSite(e) {
    if (e) e.preventDefault();
    var btn = $('siteSaveBtn');
    var facts = Array.prototype.map.call(document.querySelectorAll('#factsEditor .fact-row'), function (row) {
      return {
        label: row.querySelector('.fact-label').value.trim(),
        value: row.querySelector('.fact-value').value.trim(),
      };
    }).filter(function (f) { return f.label || f.value; });

    var payload = {
      profile: {
        name: $('pName').value.trim(),
        title: $('pTitle').value.trim(),
        tagline: $('pTagline').value.trim(),
        photo: $('pPhoto').value.trim(),
        location: $('pLocation').value.trim(),
        availability: $('pAvailability').value.trim(),
      },
      about: {
        heading: $('aHeading').value.trim(),
        intro: $('aIntro').value,
        paragraphs: $('aParagraphs').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean),
        facts: facts,
      },
      contact: {
        email: $('cEmail').value.trim(),
        phone: $('cPhone').value.trim(),
        whatsapp: $('cWhatsapp').value.trim(),
        location: $('cLocation').value.trim(),
        linkedin: $('cLinkedin').value.trim(),
        instagram: $('cInstagram').value.trim(),
        twitter: $('cTwitter').value.trim(),
        facebook: $('cFacebook').value.trim(),
        github: $('cGithub').value.trim(),
      },
      settings: { footerNote: $('sFooterNote').value.trim() },
    };

    btn.disabled = true;
    api('/api/site', { method: 'PUT', body: payload })
      .then(function () { toast('Changes saved.', 'ok'); })
      .catch(function (err) { toast(err.message, 'err'); })
      .finally(function () { btn.disabled = false; });
  }

  /* ====================================================================== */
  /*  ACHIEVEMENTS                                                          */
  /* ====================================================================== */
  function renderAchList() {
    var box = $('achList');
    if (!box) return;
    if (!achievements.length) {
      box.innerHTML = '<p class="muted">No achievements yet. Click “Add achievement” to create one.</p>';
      return;
    }
    box.innerHTML = achievements.map(function (a, i) {
      var meta = [a.org, a.year].filter(Boolean).map(escapeHtml).join(' &middot; ');
      return '<div class="list-row">' +
        (a.image ? '<img class="thumb" src="' + escapeHtml(a.image) + '" alt="">' : '') +
        '<div class="list-row__body">' +
          '<strong>' + escapeHtml(a.title || 'Untitled') + '</strong>' +
          '<span>' + (meta || '&nbsp;') + '</span>' +
        '</div>' +
        '<div class="list-row__actions">' +
          '<button type="button" class="icon-btn" data-ach-edit="' + i + '" aria-label="Edit">' + icon('pencil') + '</button>' +
          '<button type="button" class="icon-btn icon-btn--danger" data-ach-del="' + i + '" aria-label="Delete">' + icon('trash') + '</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function openAchModal(index) {
    editingAchIndex = index;
    var a = index >= 0 ? achievements[index] : {};
    $('achModalTitle').textContent = index >= 0 ? 'Edit achievement' : 'Add achievement';
    $('achTitle').value = a.title || '';
    $('achOrg').value = a.org || '';
    $('achYear').value = a.year || '';
    $('achDesc').value = a.description || '';
    $('achImage').value = a.image || '';
    openModal('achModal');
  }

  function saveAchievement() {
    var title = $('achTitle').value.trim();
    if (!title) { toast('Please enter a title.', 'err'); return; }
    var obj = {
      id: editingAchIndex >= 0 ? (achievements[editingAchIndex].id || uid()) : uid(),
      title: title,
      org: $('achOrg').value.trim(),
      year: $('achYear').value.trim(),
      description: $('achDesc').value,
      image: $('achImage').value.trim(),
    };
    if (editingAchIndex >= 0) achievements[editingAchIndex] = obj;
    else achievements.push(obj);

    var btn = $('achSaveBtn');
    btn.disabled = true;
    api('/api/site', { method: 'PUT', body: { achievements: achievements } })
      .then(function (data) {
        achievements = Array.isArray(data.achievements) ? data.achievements.slice() : achievements;
        renderAchList();
        closeModal('achModal');
        toast('Achievement saved.', 'ok');
      })
      .catch(function (err) { toast(err.message, 'err'); })
      .finally(function () { btn.disabled = false; });
  }

  function deleteAchievement(index) {
    var a = achievements[index];
    if (!a) return;
    if (!window.confirm('Delete “' + (a.title || 'this achievement') + '”? This cannot be undone.')) return;
    achievements.splice(index, 1);
    api('/api/site', { method: 'PUT', body: { achievements: achievements } })
      .then(function () { renderAchList(); toast('Achievement deleted.', 'ok'); })
      .catch(function (err) { toast(err.message, 'err'); });
  }

  /* ====================================================================== */
  /*  BLOG                                                                  */
  /* ====================================================================== */
  function fmtDate(value) {
    if (!value) return '';
    var d = new Date(value);
    if (isNaN(d)) return String(value);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function renderBlogList() {
    var box = $('blogList');
    if (!box) return;
    if (!blogs.length) {
      box.innerHTML = '<p class="muted">No posts yet. Click “New post” to write your first article.</p>';
      return;
    }
    box.innerHTML = blogs.map(function (b) {
      return '<div class="list-row">' +
        (b.coverImage ? '<img class="thumb" src="' + escapeHtml(b.coverImage) + '" alt="">' : '') +
        '<div class="list-row__body">' +
          '<strong>' + escapeHtml(b.title || 'Untitled') + '</strong>' +
          '<span>' + escapeHtml(fmtDate(b.date)) + (b.excerpt ? ' — ' + escapeHtml(b.excerpt) : '') + '</span>' +
        '</div>' +
        '<div class="list-row__actions">' +
          '<span class="chip">' + (b.published ? 'Published' : 'Draft') + '</span>' +
          '<button type="button" class="icon-btn" data-blog-edit="' + escapeHtml(b.id) + '" aria-label="Edit">' + icon('pencil') + '</button>' +
          '<button type="button" class="icon-btn icon-btn--danger" data-blog-del="' + escapeHtml(b.id) + '" aria-label="Delete">' + icon('trash') + '</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function updateCoverThumb() {
    var url = $('blogCover').value.trim();
    var thumb = $('blogCoverThumb');
    if (url) { thumb.src = url; thumb.classList.remove('hidden'); }
    else { thumb.classList.add('hidden'); thumb.removeAttribute('src'); }
  }

  function openBlogModal(id) {
    editingBlogId = id || null;
    $('blogModalTitle').textContent = id ? 'Edit post' : 'New post';
    $('blogCoverThumb').classList.add('hidden');
    if (id) {
      api('/api/blogs/' + encodeURIComponent(id)).then(function (post) {
        $('blogTitle').value = post.title || '';
        $('blogDate').value = (post.date || '').slice(0, 10);
        $('blogExcerpt').value = post.excerpt || '';
        $('blogContent').value = post.content || '';
        $('blogTags').value = (post.tags || []).join(', ');
        $('blogCover').value = post.coverImage || '';
        $('blogPublished').checked = post.published !== false;
        updateCoverThumb();
        openModal('blogModal');
      }).catch(function (err) { toast(err.message, 'err'); });
    } else {
      $('blogTitle').value = '';
      $('blogDate').value = new Date().toISOString().slice(0, 10);
      $('blogExcerpt').value = '';
      $('blogContent').value = '';
      $('blogTags').value = '';
      $('blogCover').value = '';
      $('blogPublished').checked = true;
      openModal('blogModal');
    }
  }

  function saveBlog() {
    var title = $('blogTitle').value.trim();
    if (!title) { toast('Please enter a title.', 'err'); return; }
    var payload = {
      title: title,
      date: $('blogDate').value,
      excerpt: $('blogExcerpt').value,
      content: $('blogContent').value,
      coverImage: $('blogCover').value.trim(),
      tags: $('blogTags').value.split(',').map(function (t) { return t.trim(); }).filter(Boolean),
      published: $('blogPublished').checked,
    };
    var btn = $('blogSaveBtn');
    btn.disabled = true;
    var req = editingBlogId
      ? api('/api/blogs/' + encodeURIComponent(editingBlogId), { method: 'PUT', body: payload })
      : api('/api/blogs', { method: 'POST', body: payload });
    req.then(function () {
      closeModal('blogModal');
      toast('Post saved.', 'ok');
      return loadBlogs();
    }).catch(function (err) { toast(err.message, 'err'); })
      .finally(function () { btn.disabled = false; });
  }

  function deleteBlog(id) {
    var b = blogs.filter(function (x) { return x.id === id; })[0];
    if (!window.confirm('Delete “' + (b ? b.title : 'this post') + '”? This cannot be undone.')) return;
    api('/api/blogs/' + encodeURIComponent(id), { method: 'DELETE' })
      .then(function () { toast('Post deleted.', 'ok'); return loadBlogs(); })
      .catch(function (err) { toast(err.message, 'err'); });
  }

  function loadBlogs() {
    return api('/api/blogs').then(function (list) {
      blogs = Array.isArray(list) ? list : [];
      renderBlogList();
      renderStats();
    });
  }

  /* ====================================================================== */
  /*  ALBUMS                                                                */
  /* ====================================================================== */
  function renderAlbums() {
    var box = $('albumsList');
    if (!box) return;
    if (!albums.length) {
      box.innerHTML = '<div class="card"><p class="muted">No albums yet. Click “New album” to create one.</p></div>';
      return;
    }
    box.innerHTML = albums.map(function (a) {
      var photos = a.photos || [];
      var tiles = photos.map(function (p) {
        return '<div class="photo-tile">' +
          '<img src="' + escapeHtml(p.url) + '" alt="' + escapeHtml(p.caption || '') + '">' +
          '<button type="button" class="photo-tile__del" data-album-id="' + escapeHtml(a.id) + '" data-photo-del="' + escapeHtml(p.id) + '" aria-label="Delete photo">' + icon('x') + '</button>' +
        '</div>';
      }).join('');
      return '<div class="card">' +
        '<div class="card__head">' +
          '<div>' +
            '<h2>' + escapeHtml(a.title || 'Untitled') + '</h2>' +
            '<p>' + photos.length + ' photo' + (photos.length === 1 ? '' : 's') + (a.description ? ' · ' + escapeHtml(a.description) : '') + '</p>' +
          '</div>' +
          '<div class="list-row__actions">' +
            '<button type="button" class="icon-btn" data-album-edit="' + escapeHtml(a.id) + '" aria-label="Edit album">' + icon('pencil') + '</button>' +
            '<button type="button" class="icon-btn icon-btn--danger" data-album-del="' + escapeHtml(a.id) + '" aria-label="Delete album">' + icon('trash') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="dropzone" data-album-drop="' + escapeHtml(a.id) + '">' +
          '<span class="dz-ic">' + icon('upload') + '</span>' +
          '<strong>Drop images here or click to upload</strong>' +
          '<span>Add one or more photos to this album</span>' +
        '</div>' +
        (photos.length
          ? '<div class="photo-grid">' + tiles + '</div>'
          : '<p class="form-note mt-2">No photos in this album yet.</p>') +
      '</div>';
    }).join('');
    attachAlbumDrops();
  }

  function attachAlbumDrops() {
    var input = $('albumFile');
    if (!input) return;
    document.querySelectorAll('[data-album-drop]').forEach(function (dz) {
      var albumId = dz.getAttribute('data-album-drop');
      dz.addEventListener('click', function () {
        input.setAttribute('data-album-id', albumId);
        input.click();
      });
      ['dragenter', 'dragover'].forEach(function (ev) {
        dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('drag'); });
      });
      ['dragleave', 'drop'].forEach(function (ev) {
        dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('drag'); });
      });
      dz.addEventListener('drop', function (e) {
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
          uploadAlbumPhotos(albumId, e.dataTransfer.files);
        }
      });
    });
  }

  function uploadAlbumPhotos(albumId, files) {
    var fd = new FormData();
    Array.prototype.forEach.call(files, function (f) { fd.append('photos', f); });
    toast('Uploading…');
    api('/api/albums/' + encodeURIComponent(albumId) + '/photos', { method: 'POST', body: fd })
      .then(function () { toast('Photos uploaded.', 'ok'); return loadAlbums(); })
      .catch(function (err) { toast(err.message, 'err'); });
  }

  function openAlbumModal(id) {
    editingAlbumId = id || null;
    $('albumModalTitle').textContent = id ? 'Edit album' : 'New album';
    var a = id ? albums.filter(function (x) { return x.id === id; })[0] : null;
    $('albumTitle').value = a ? (a.title || '') : '';
    $('albumDesc').value = a ? (a.description || '') : '';
    openModal('albumModal');
  }

  function saveAlbum() {
    var title = $('albumTitle').value.trim();
    if (!title) { toast('Please enter an album title.', 'err'); return; }
    var body = { title: title, description: $('albumDesc').value };
    var btn = $('albumSaveBtn');
    btn.disabled = true;
    var req = editingAlbumId
      ? api('/api/albums/' + encodeURIComponent(editingAlbumId), { method: 'PUT', body: body })
      : api('/api/albums', { method: 'POST', body: body });
    req.then(function () {
      closeModal('albumModal');
      toast('Album saved.', 'ok');
      return loadAlbums();
    }).catch(function (err) { toast(err.message, 'err'); })
      .finally(function () { btn.disabled = false; });
  }

  function deleteAlbum(id) {
    var a = albums.filter(function (x) { return x.id === id; })[0];
    if (!window.confirm('Delete the album “' + (a ? a.title : '') + '” and all its photos? This cannot be undone.')) return;
    api('/api/albums/' + encodeURIComponent(id), { method: 'DELETE' })
      .then(function () { toast('Album deleted.', 'ok'); return loadAlbums(); })
      .catch(function (err) { toast(err.message, 'err'); });
  }

  function deletePhoto(albumId, photoId) {
    if (!window.confirm('Delete this photo? This cannot be undone.')) return;
    api('/api/albums/' + encodeURIComponent(albumId) + '/photos/' + encodeURIComponent(photoId), { method: 'DELETE' })
      .then(function () { toast('Photo deleted.', 'ok'); return loadAlbums(); })
      .catch(function (err) { toast(err.message, 'err'); });
  }

  function loadAlbums() {
    return api('/api/albums').then(function (list) {
      albums = Array.isArray(list) ? list : [];
      renderAlbums();
      renderStats();
    });
  }

  /* ====================================================================== */
  /*  MESSAGES                                                              */
  /* ====================================================================== */
  function updateBadge() {
    var unread = messages.filter(function (m) { return !m.read; }).length;
    var badge = $('msgBadge');
    if (badge) {
      badge.textContent = unread;
      badge.classList.toggle('hidden', unread === 0);
    }
  }

  function renderMessages() {
    var box = $('messagesList');
    if (!box) return;
    if (!messages.length) {
      box.innerHTML = '<p class="muted">Your inbox is empty.</p>';
      return;
    }
    box.innerHTML = messages.map(function (m) {
      return '<div class="list-row">' +
        (m.read ? '' : '<span class="unread-dot" title="Unread"></span>') +
        '<div class="list-row__body">' +
          '<strong>' + escapeHtml(m.name) + ' &middot; <span class="muted">' + escapeHtml(m.email) + '</span></strong>' +
          '<span>' + escapeHtml(m.subject || '(no subject)') + '</span>' +
        '</div>' +
        '<div class="list-row__actions">' +
          '<span class="muted" style="font-size:0.82rem">' + escapeHtml(fmtDate(m.createdAt)) + '</span>' +
          '<button type="button" class="icon-btn" data-msg-view="' + escapeHtml(m.id) + '" aria-label="View">' + icon('eye') + '</button>' +
          '<button type="button" class="icon-btn icon-btn--danger" data-msg-del="' + escapeHtml(m.id) + '" aria-label="Delete">' + icon('trash') + '</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function viewMessage(id) {
    var m = messages.filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    currentMsgId = id;
    $('msgSubject').textContent = m.subject || '(no subject)';
    $('msgFrom').innerHTML = escapeHtml(m.name) + ' &lt;' + escapeHtml(m.email) + '&gt; · ' + escapeHtml(fmtDate(m.createdAt));
    $('msgBody').textContent = m.message || '';
    openModal('msgModal');
    if (!m.read) {
      api('/api/messages/' + encodeURIComponent(id) + '/read', { method: 'PUT' })
        .then(function () { return loadMessages(); })
        .catch(function () { /* non-fatal */ });
    }
  }

  function deleteMessage(id) {
    if (!window.confirm('Delete this message? This cannot be undone.')) return;
    api('/api/messages/' + encodeURIComponent(id), { method: 'DELETE' })
      .then(function () { toast('Message deleted.', 'ok'); return loadMessages(); })
      .catch(function (err) { toast(err.message, 'err'); });
  }

  function loadMessages() {
    return api('/api/messages').then(function (list) {
      messages = Array.isArray(list) ? list : [];
      renderMessages();
      renderRecent();
      renderStats();
      updateBadge();
    });
  }

  /* ====================================================================== */
  /*  SETTINGS                                                              */
  /* ====================================================================== */
  function loadMe() {
    return api('/api/auth/me').then(function (me) {
      if ($('accountUsername')) $('accountUsername').textContent = (me && me.username) || '—';
    }).catch(function () { /* redirect handled in api() */ });
  }

  function changePassword(e) {
    e.preventDefault();
    var alertBox = $('pwdAlert');
    alertBox.classList.remove('show');
    var current = $('pwdCurrent').value;
    var next = $('pwdNew').value;
    var confirm = $('pwdConfirm').value;

    if (next.length < 8) {
      alertBox.textContent = 'New password must be at least 8 characters.';
      alertBox.classList.add('show');
      return;
    }
    if (next !== confirm) {
      alertBox.textContent = 'The new passwords do not match.';
      alertBox.classList.add('show');
      return;
    }
    var btn = $('pwdSaveBtn');
    btn.disabled = true;
    api('/api/auth/change-password', { method: 'POST', body: { currentPassword: current, newPassword: next } })
      .then(function () {
        toast('Password updated.', 'ok');
        $('pwdForm').reset();
      })
      .catch(function (err) {
        alertBox.textContent = err.message;
        alertBox.classList.add('show');
      })
      .finally(function () { btn.disabled = false; });
  }

  function logout() {
    api('/api/auth/logout', { method: 'POST' })
      .catch(function () { /* ignore */ })
      .finally(function () { location.replace('/login'); });
  }

  /* ====================================================================== */
  /*  BACKUP & RESTORE                                                      */
  /* ====================================================================== */
  function bytesLabel(n) {
    if (!n) return '0 KB';
    if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + ' KB';
    return (n / 1024 / 1024).toFixed(1) + ' MB';
  }

  function downloadBackup() {
    var btn = $('backupDownloadBtn');
    btn.disabled = true;
    toast('Preparing backup…');
    fetch('/api/backup', { credentials: 'same-origin' })
      .then(function (res) {
        if (res.status === 401) { location.replace('/login'); throw new Error('Not authenticated'); }
        if (!res.ok) throw new Error('Backup failed (' + res.status + ').');
        return res.text();
      })
      .then(function (text) {
        var blob = new Blob([text], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'kumar-shourya-backup-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
        toast('Backup downloaded (' + bytesLabel(blob.size) + ').', 'ok');
      })
      .catch(function (err) { toast(err.message, 'err'); })
      .finally(function () { btn.disabled = false; });
  }

  function restoreBackup(file) {
    if (!file) return;
    if (!window.confirm('Restore “' + file.name + '”?\n\nThis replaces your current posts, albums, messages, profile and admin account.')) return;
    var btn = $('backupRestoreBtn');
    btn.disabled = true;
    toast('Reading backup…');
    file.text()
      .then(function (text) {
        var payload;
        try { payload = JSON.parse(text); }
        catch (e) { throw new Error('That file is not a valid backup.'); }
        return api('/api/backup/restore', { method: 'POST', body: payload });
      })
      .then(function (result) {
        var r = (result && result.restored) || {};
        toast('Restored ' + (r.blogs || 0) + ' posts, ' + (r.albums || 0) + ' albums and ' + (r.photos || 0) + ' photos.', 'ok');
        return Promise.all([loadSite(), loadBlogs(), loadAlbums(), loadMessages()]);
      })
      .catch(function (err) { toast(err.message || 'Restore failed.', 'err'); })
      .finally(function () { btn.disabled = false; });
  }

  /* ====================================================================== */
  /*  EVENT WIRING                                                          */
  /* ====================================================================== */
  // Profile form
  if ($('siteForm')) $('siteForm').addEventListener('submit', saveSite);
  if ($('addFact')) $('addFact').addEventListener('click', function () { addFactRow('', ''); });
  wireDrop($('photoDrop'), $('photoFile'), function (files) {
    uploadSingle(files[0]).then(function (url) {
      $('pPhoto').value = url;
      toast('Photo uploaded.', 'ok');
    }).catch(function (err) { toast(err.message, 'err'); });
  });

  // Achievements
  if ($('newAchBtn')) $('newAchBtn').addEventListener('click', function () { openAchModal(-1); });
  if ($('achSaveBtn')) $('achSaveBtn').addEventListener('click', saveAchievement);
  wireDrop($('achDrop'), $('achFile'), function (files) {
    uploadSingle(files[0]).then(function (url) {
      $('achImage').value = url;
      toast('Image uploaded.', 'ok');
    }).catch(function (err) { toast(err.message, 'err'); });
  });
  if ($('achList')) {
    $('achList').addEventListener('click', function (e) {
      var edit = e.target.closest('[data-ach-edit]');
      var del = e.target.closest('[data-ach-del]');
      if (edit) openAchModal(parseInt(edit.getAttribute('data-ach-edit'), 10));
      else if (del) deleteAchievement(parseInt(del.getAttribute('data-ach-del'), 10));
    });
  }

  // Blog
  if ($('newBlogBtn')) $('newBlogBtn').addEventListener('click', function () { openBlogModal(null); });
  if ($('blogSaveBtn')) $('blogSaveBtn').addEventListener('click', saveBlog);
  if ($('blogCover')) $('blogCover').addEventListener('input', updateCoverThumb);
  wireDrop($('blogDrop'), $('blogFile'), function (files) {
    uploadSingle(files[0]).then(function (url) {
      $('blogCover').value = url;
      updateCoverThumb();
      toast('Cover uploaded.', 'ok');
    }).catch(function (err) { toast(err.message, 'err'); });
  });
  if ($('blogList')) {
    $('blogList').addEventListener('click', function (e) {
      var edit = e.target.closest('[data-blog-edit]');
      var del = e.target.closest('[data-blog-del]');
      if (edit) openBlogModal(edit.getAttribute('data-blog-edit'));
      else if (del) deleteBlog(del.getAttribute('data-blog-del'));
    });
  }

  // Albums
  if ($('newAlbumBtn')) $('newAlbumBtn').addEventListener('click', function () { openAlbumModal(null); });
  if ($('albumSaveBtn')) $('albumSaveBtn').addEventListener('click', saveAlbum);
  if ($('albumsList')) {
    $('albumsList').addEventListener('click', function (e) {
      var edit = e.target.closest('[data-album-edit]');
      var del = e.target.closest('[data-album-del]');
      var pd = e.target.closest('[data-photo-del]');
      if (pd) deletePhoto(pd.getAttribute('data-album-id'), pd.getAttribute('data-photo-del'));
      else if (edit) openAlbumModal(edit.getAttribute('data-album-edit'));
      else if (del) deleteAlbum(del.getAttribute('data-album-del'));
    });
  }
  if ($('albumFile')) {
    $('albumFile').addEventListener('change', function () {
      var albumId = $('albumFile').getAttribute('data-album-id');
      if (albumId && $('albumFile').files.length) uploadAlbumPhotos(albumId, $('albumFile').files);
      $('albumFile').value = '';
    });
  }

  // Messages (delegated on both the inbox list and the dashboard recent list)
  function messageClickHandler(e) {
    var view = e.target.closest('[data-msg-view]');
    var del = e.target.closest('[data-msg-del]');
    if (del) { deleteMessage(del.getAttribute('data-msg-del')); return; }
    if (view) {
      var id = view.getAttribute('data-msg-view');
      if (e.currentTarget && e.currentTarget.id === 'recentMessages') showPanel('messages');
      viewMessage(id);
    }
  }
  if ($('messagesList')) $('messagesList').addEventListener('click', messageClickHandler);
  if ($('recentMessages')) $('recentMessages').addEventListener('click', messageClickHandler);
  if ($('refreshMsgsBtn')) $('refreshMsgsBtn').addEventListener('click', function () { loadMessages().then(function () { toast('Inbox refreshed.'); }); });
  if ($('msgDeleteBtn')) {
    $('msgDeleteBtn').addEventListener('click', function () { closeModal('msgModal'); if (currentMsgId) deleteMessage(currentMsgId); });
  }

  // Settings / account
  if ($('pwdForm')) $('pwdForm').addEventListener('submit', changePassword);
  if ($('logoutBtn')) $('logoutBtn').addEventListener('click', logout);
  if ($('accountLogoutBtn')) $('accountLogoutBtn').addEventListener('click', logout);

  // Backup & restore
  if ($('backupDownloadBtn')) $('backupDownloadBtn').addEventListener('click', downloadBackup);
  if ($('backupRestoreBtn')) $('backupRestoreBtn').addEventListener('click', function () { $('backupFile').click(); });
  if ($('backupFile')) {
    $('backupFile').addEventListener('change', function () {
      if ($('backupFile').files.length) restoreBackup($('backupFile').files[0]);
      $('backupFile').value = '';
    });
  }

  /* ====================================================================== */
  /*  INIT                                                                  */
  /* ====================================================================== */
  function init() {
    injectIcons(document);
    showPanel('dashboard');

    var jobs = [loadSite(), loadBlogs(), loadAlbums(), loadMessages(), loadMe()];
    Promise.all(jobs).then(function () {
      updateBadge();
    }).catch(function (err) {
      if (err && err.message !== 'Not authenticated') toast(err.message, 'err');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
