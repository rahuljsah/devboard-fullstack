'use strict';

const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');

const VALID_COLUMNS = ['todo', 'in_progress', 'review', 'done'];
const VALID_PRIORITIES = ['low', 'medium', 'high'];

function createBoardStore(dbPath = path.join(__dirname, '..', 'data', 'devboard.sqlite')) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      column_id TEXT NOT NULL DEFAULT 'todo',
      priority TEXT NOT NULL DEFAULT 'medium',
      label TEXT NOT NULL DEFAULT 'feature',
      created_at TEXT NOT NULL
    );
  `);

  const countRow = db.prepare('SELECT COUNT(*) AS count FROM cards').get();
  if (countRow.count === 0) {
    const seed = db.prepare(
      'INSERT INTO cards (title, description, column_id, priority, label, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    const now = new Date().toISOString();
    seed.run('Design REST API contract', 'Document routes, payloads, and status codes for sprint cards.', 'done', 'high', 'backend', now);
    seed.run('Build accessible Kanban modal', 'Use native <dialog> element with focus management and Esc dismiss.', 'in_progress', 'high', 'frontend', now);
    seed.run('Add column drag-and-drop', 'Persist card moves immediately via PATCH /api/cards/:id.', 'review', 'medium', 'ux', now);
    seed.run('Write Docker compose config', 'Support reproducible local container launch with mounted volume.', 'todo', 'low', 'devops', now);
  }

  return {
    listCards({ q = '', priority = '', label = '' } = {}) {
      const rows = db.prepare('SELECT * FROM cards ORDER BY id DESC').all();
      const needle = q.trim().toLowerCase();
      return rows.filter((row) => {
        if (priority && row.priority !== priority) return false;
        if (label && row.label.toLowerCase() !== label.toLowerCase()) return false;
        if (needle) {
          return (
            row.title.toLowerCase().includes(needle) ||
            row.description.toLowerCase().includes(needle) ||
            row.label.toLowerCase().includes(needle)
          );
        }
        return true;
      });
    },

    createCard({ title, description = '', column_id = 'todo', priority = 'medium', label = 'feature' }) {
      const cleanTitle = String(title || '').trim();
      if (!cleanTitle) {
        throw new Error('Title is required.');
      }
      const col = VALID_COLUMNS.includes(column_id) ? column_id : 'todo';
      const prio = VALID_PRIORITIES.includes(priority) ? priority : 'medium';
      const cleanLabel = String(label || 'feature').trim().slice(0, 24) || 'feature';
      const now = new Date().toISOString();
      const info = db
        .prepare(
          'INSERT INTO cards (title, description, column_id, priority, label, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(cleanTitle, String(description || '').trim(), col, prio, cleanLabel, now);
      return db.prepare('SELECT * FROM cards WHERE id = ?').get(info.lastInsertRowid);
    },

    updateCard(id, patch) {
      const existing = db.prepare('SELECT * FROM cards WHERE id = ?').get(id);
      if (!existing) return null;
      const title = patch.title !== undefined ? String(patch.title).trim() : existing.title;
      if (!title) throw new Error('Title cannot be empty.');
      const description = patch.description !== undefined ? String(patch.description).trim() : existing.description;
      const column_id =
        patch.column_id !== undefined && VALID_COLUMNS.includes(patch.column_id)
          ? patch.column_id
          : existing.column_id;
      const priority =
        patch.priority !== undefined && VALID_PRIORITIES.includes(patch.priority)
          ? patch.priority
          : existing.priority;
      const label = patch.label !== undefined ? String(patch.label).trim().slice(0, 24) || existing.label : existing.label;

      db.prepare(
        'UPDATE cards SET title = ?, description = ?, column_id = ?, priority = ?, label = ? WHERE id = ?'
      ).run(title, description, column_id, priority, label, id);
      return db.prepare('SELECT * FROM cards WHERE id = ?').get(id);
    },

    deleteCard(id) {
      const info = db.prepare('DELETE FROM cards WHERE id = ?').run(id);
      return info.changes > 0;
    },

    close() {
      db.close();
    },
  };
}

module.exports = { createBoardStore, VALID_COLUMNS, VALID_PRIORITIES };
