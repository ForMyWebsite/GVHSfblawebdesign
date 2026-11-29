const directory = document.querySelector('[data-directory]');

if (directory) {
  const form = directory.querySelector('[data-filters]');
  const results = directory.querySelector('[data-results]');
  const resultCount = directory.querySelector('[data-result-count]');
  const empty = directory.querySelector('[data-empty]');
  const search = form.elements.namedItem('q');
  const category = form.elements.namedItem('category');
  const savedOnly = form.elements.namedItem('saved');
  const storageKey = 'concord-commons-saved-v1';
  const entries = [...results.children].map(row => ({
    row,
    category: row.dataset.category,
    id: row.querySelector('article').id,
    name: row.querySelector('h3').textContent,
    save: row.querySelector('.resource-save'),
    text: [...row.querySelectorAll('p, h3, a')]
      .map(node => node.textContent)
      .concat(row.dataset.keywords || '')
      .join(' ')
      .toLowerCase()
  }));
  const saved = new Set();
  const params = new URLSearchParams(window.location.search);

  if (search) search.value = (params.get('q') || '').slice(0, search.maxLength);
  const initialCategory = params.get('category');
  if (entries.some(entry => entry.category === initialCategory)) category.value = initialCategory;

  if (savedOnly) {
    savedOnly.checked = params.get('saved') === '1';
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
      if (Array.isArray(stored)) {
        entries.filter(entry => stored.includes(entry.id)).forEach(entry => saved.add(entry.id));
      }
    } catch {
      // Browsing and in-memory saves remain available if storage is unavailable.
    }
  }

  function updateResults() {
    const terms = (search?.value || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    let visible = 0;
    for (const entry of entries) {
      const matches = (!category.value || category.value === entry.category)
        && (!savedOnly?.checked || saved.has(entry.id))
        && terms.every(term => entry.text.includes(term));
      entry.row.hidden = !matches;
      if (matches) visible += 1;
    }
    const item = search ? 'resource' : 'calendar';
    const label = `${visible} ${item}${visible === 1 ? '' : 's'}`;
    if (resultCount.textContent !== label) resultCount.textContent = label;
    if (empty) {
      empty.hidden = visible !== 0;
      if (visible === 0) {
        empty.textContent = savedOnly.checked && !saved.size
          ? 'You have no saved resources yet. Turn off the saved filter, then choose Save on a resource to find it here.'
          : 'No resources match these filters. Clear the filters or try a different search.';
      }
    }
  }

  function applyFilters() {
    updateResults();
    const url = new URL(window.location.href);
    for (const [key, value] of [
      ['q', search?.value.trim()],
      ['category', category.value],
      ['saved', savedOnly?.checked ? '1' : '']
    ]) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== window.location.href && url.protocol !== 'file:') {
      window.history.replaceState(null, '', url);
    }
  }

  for (const entry of entries) {
    if (!entry.save) continue;
    entry.save.hidden = false;
    entry.save.setAttribute('aria-label', `Save ${entry.name}`);
    entry.save.setAttribute('aria-pressed', String(saved.has(entry.id)));
    entry.save.addEventListener('click', () => {
      if (saved.has(entry.id)) saved.delete(entry.id);
      else saved.add(entry.id);

      entry.save.setAttribute('aria-pressed', String(saved.has(entry.id)));
      try {
        localStorage.setItem(storageKey, JSON.stringify([...saved]));
      } catch {
        directory.querySelector('[data-save-note]').textContent = 'Browser storage is unavailable. Saves stay on this page until you leave.';
      }

      updateResults();
      if (entry.row.hidden) {
        const next = entries.find(result => !result.row.hidden);
        (next?.save || savedOnly).focus();
      }
    });
  }

  form.addEventListener('input', applyFilters);
  form.addEventListener('submit', event => {
    event.preventDefault();
    applyFilters();
  });
  form.addEventListener('reset', event => {
    event.preventDefault();
    search.value = '';
    category.value = '';
    savedOnly.checked = false;
    applyFilters();
    search.focus();
  });

  form.hidden = false;
  updateResults();
}
