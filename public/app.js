(() => {
  const COLUMNS = [
    { id: 'todo', title: 'To Do' },
    { id: 'in_progress', title: 'In Progress' },
    { id: 'review', title: 'Review' },
    { id: 'done', title: 'Done' },
  ];

  const boardEl = document.getElementById('board');
  const searchEl = document.getElementById('search');
  const priorityFilterEl = document.getElementById('priority-filter');
  const dialog = document.getElementById('card-dialog');
  const form = document.getElementById('card-form');
  const statusEl = document.getElementById('live-status');
  const themeMeta = document.querySelector('meta[name="color-scheme"]');

  let draggedCardId = null;

  function announce(msg) {
    statusEl.textContent = msg;
  }

  async function fetchCards() {
    const params = new URLSearchParams();
    if (searchEl.value.trim()) params.set('q', searchEl.value.trim());
    if (priorityFilterEl.value) params.set('priority', priorityFilterEl.value);
    const res = await fetch(`/api/cards?${params.toString()}`);
    const data = await res.json();
    renderBoard(data.cards || []);
  }

  function renderBoard(cards) {
    boardEl.innerHTML = '';
    for (const col of COLUMNS) {
      const colCards = cards.filter((c) => c.column_id === col.id);
      const section = document.createElement('section');
      section.className = 'column';
      section.dataset.columnId = col.id;
      section.setAttribute('aria-label', col.title);

      section.addEventListener('dragover', (e) => {
        e.preventDefault();
        section.classList.add('drag-over');
      });
      section.addEventListener('dragleave', () => section.classList.remove('drag-over'));
      section.addEventListener('drop', async (e) => {
        e.preventDefault();
        section.classList.remove('drag-over');
        if (!draggedCardId) return;
        await fetch(`/api/cards/${draggedCardId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ column_id: col.id }),
        });
        draggedCardId = null;
        announce(`Moved card to ${col.title}`);
        fetchCards();
      });

      const header = document.createElement('div');
      header.className = 'col-header';
      const h2 = document.createElement('span');
      h2.textContent = col.title;
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = String(colCards.length);
      header.append(h2, count);
      section.appendChild(header);

      for (const card of colCards) {
        const article = document.createElement('article');
        article.className = 'card';
        article.draggable = true;
        article.addEventListener('dragstart', () => {
          draggedCardId = card.id;
        });

        const title = document.createElement('h3');
        title.textContent = card.title;
        const desc = document.createElement('p');
        desc.textContent = card.description || 'No description';

        const footer = document.createElement('div');
        footer.className = 'card-footer';
        const tags = document.createElement('div');
        const badge = document.createElement('span');
        badge.className = `badge prio-${card.priority}`;
        badge.textContent = `${card.priority} • ${card.label}`;
        tags.appendChild(badge);

        const controls = document.createElement('div');
        controls.className = 'card-controls';

        const colIdx = COLUMNS.findIndex((c) => c.id === col.id);
        const moveLeft = document.createElement('button');
        moveLeft.type = 'button';
        moveLeft.className = 'move-btn';
        moveLeft.textContent = '←';
        moveLeft.disabled = colIdx <= 0;
        moveLeft.setAttribute('aria-label', `Move ${card.title} left`);
        moveLeft.addEventListener('click', async () => {
          const targetCol = COLUMNS[colIdx - 1];
          if (!targetCol) return;
          await fetch(`/api/cards/${card.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ column_id: targetCol.id }),
          });
          announce(`Moved ${card.title} to ${targetCol.title}`);
          fetchCards();
        });

        const moveRight = document.createElement('button');
        moveRight.type = 'button';
        moveRight.className = 'move-btn';
        moveRight.textContent = '→';
        moveRight.disabled = colIdx >= COLUMNS.length - 1;
        moveRight.setAttribute('aria-label', `Move ${card.title} right`);
        moveRight.addEventListener('click', async () => {
          const targetCol = COLUMNS[colIdx + 1];
          if (!targetCol) return;
          await fetch(`/api/cards/${card.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ column_id: targetCol.id }),
          });
          announce(`Moved ${card.title} to ${targetCol.title}`);
          fetchCards();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'delete-btn';
        delBtn.setAttribute('aria-label', `Delete ${card.title}`);
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', async () => {
          await fetch(`/api/cards/${card.id}`, { method: 'DELETE' });
          announce(`Deleted ${card.title}`);
          fetchCards();
        });

        controls.append(moveLeft, moveRight, delBtn);
        footer.append(tags, controls);
        article.append(title, desc, footer);
        section.appendChild(article);
      }

      boardEl.appendChild(section);
    }
  }

  document.getElementById('new-card-btn').addEventListener('click', () => {
    form.reset();
    dialog.showModal();
  });
  document.getElementById('cancel-dialog').addEventListener('click', () => dialog.close());

  dialog.addEventListener('close', async () => {
    const action = dialog.returnValue;
    dialog.returnValue = '';
    if (action !== 'save') return;
    const payload = {
      title: document.getElementById('card-title').value.trim(),
      description: document.getElementById('card-desc').value.trim(),
      column_id: document.getElementById('card-column').value,
      priority: document.getElementById('card-priority').value,
      label: document.getElementById('card-label').value.trim(),
    };
    if (!payload.title) return;
    await fetch('/api/cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    announce(`Created card ${payload.title}`);
    fetchCards();
  });

  document.getElementById('theme-toggle').addEventListener('click', () => {
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const current = themeMeta.content === 'light dark' ? (systemDark ? 'dark' : 'light') : themeMeta.content;
    const target = current === 'dark' ? 'light' : 'dark';
    const systemScheme = systemDark ? 'dark' : 'light';
    if (target === systemScheme) {
      try { localStorage.removeItem('color-scheme'); } catch {}
      themeMeta.content = 'light dark';
    } else {
      try { localStorage.setItem('color-scheme', target); } catch {}
      themeMeta.content = target;
    }
  });

  searchEl.addEventListener('input', fetchCards);
  priorityFilterEl.addEventListener('change', fetchCards);

  window.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement.tagName !== 'INPUT' && document.activeElement.tagName !== 'TEXTAREA') {
      e.preventDefault();
      searchEl.focus();
    }
  });

  fetchCards();
})();
