/* Single blog post page. */
(function () {
  'use strict';

  document.getElementById('year').textContent = new Date().getFullYear();

  const id = new URLSearchParams(location.search).get('id');
  const titleEl = document.getElementById('postTitle');
  const bodyEl = document.getElementById('postBody');

  fetch('/api/site').then((r) => r.json()).then((site) => {
    const p = site.profile || {};
    document.getElementById('navAvatar').src = p.photo || '/uploads/profile.jpg';
    document.getElementById('navName').textContent = p.name || '';
    document.getElementById('footerCopyName').textContent = p.name || '';
    if (p.name) document.title = `${p.name} — Article`;
  }).catch(() => {});

  if (!id) return fail('No article was specified.');

  fetch('/api/blogs/' + encodeURIComponent(id))
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error('not found'))))
    .then((post) => {
      document.title = `${post.title} — Kumar Shourya`;
      titleEl.textContent = post.title;

      const dt = post.date ? new Date(post.date) : null;
      const dateStr = dt && !isNaN(dt)
        ? dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
        : escapeHtml(post.date || '');
      const words = String(post.content || '').split(/\s+/).filter(Boolean).length;
      document.getElementById('postMeta').innerHTML =
        `<span>${dateStr}</span><span class="dot"></span><span>${Math.max(1, Math.round(words / 200))} min read</span>`;

      if (post.coverImage) {
        document.getElementById('postCover').classList.remove('hidden');
        document.getElementById('postCoverImg').src = post.coverImage;
        document.getElementById('postCoverImg').alt = post.title;
      }

      bodyEl.innerHTML = renderMarkdown(post.content || post.excerpt || '');

      if ((post.tags || []).length) {
        document.getElementById('postTags').innerHTML =
          post.tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join('');
      }
    })
    .catch(() => fail('This article could not be found — it may have been moved or unpublished.'));

  function fail(msg) {
    titleEl.textContent = 'Article not available';
    bodyEl.innerHTML = `<p>${escapeHtml(msg)}</p><p><a href="/#blog">Return to the blog &rarr;</a></p>`;
  }
})();
