// Campaign library: rules text a table types from books it owns. Members can
// read it. A GM or the author can change an entry. Nothing here is public.
const db = require('./db');
const { MAX_ENTRIES_PER_SESSION, sanitizeLibraryEntry } = require('./library-data');

function nowStamp() {
  return new Date().toISOString().replace('T', ' ').replace('Z', '');
}

function parseData(row) {
  try {
    return JSON.parse(row.data);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('Corrupt library entry', { sessionId: row.session_id, entryId: row.id, message });
    return null;
  }
}

function entryJson(row, viewerId, isGm) {
  const data = parseData(row);
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    data,
    authorId: row.author_id,
    authorName: row.author_name || null,
    updatedAt: row.updated_at,
    canEdit: isGm || row.author_id === viewerId,
  };
}

const ENTRY_SELECT = `
  SELECT e.*, u.display_name AS author_name
  FROM library_entries e
  LEFT JOIN users u ON u.id = e.author_id
`;

function registerLibraryRoutes(app, deps) {
  const { requireAuth, isMember, isSessionAdmin, publish, requireSiteAdmin } = deps;

  function memberSession(req, res) {
    const session = db.prepare('SELECT id FROM sessions WHERE id = ?').get(req.params.id);
    if (!session || !isMember(session.id, req.user.id)) {
      res.status(404).json({ error: 'Session not found.' });
      return null;
    }
    return session;
  }

  function readEntry(req, res) {
    const result = sanitizeLibraryEntry(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return null;
    }
    return result.entry;
  }

  function loadOwned(sessionId, entryId) {
    return db.prepare(`${ENTRY_SELECT} WHERE e.id = ? AND e.session_id = ?`).get(entryId, sessionId);
  }

  app.get('/api/sessions/:id/library', requireAuth, (req, res) => {
    const session = memberSession(req, res);
    if (!session) return;
    const isGm = isSessionAdmin(session.id, req.user.id);
    const rows = db.prepare(`${ENTRY_SELECT} WHERE e.session_id = ? ORDER BY e.kind ASC, e.name ASC, e.id ASC`).all(session.id);
    res.json({ entries: rows.map((row) => entryJson(row, req.user.id, isGm)) });
  });

  app.post('/api/sessions/:id/library', requireAuth, (req, res) => {
    const session = memberSession(req, res);
    if (!session) return;
    const entry = readEntry(req, res);
    if (!entry) return;
    const count = db.prepare('SELECT COUNT(*) AS n FROM library_entries WHERE session_id = ?').get(session.id).n;
    if (count >= MAX_ENTRIES_PER_SESSION) {
      return res.status(409).json({ error: `A table can hold ${MAX_ENTRIES_PER_SESSION} library entries. Remove one first.` });
    }
    const info = db.prepare(`
      INSERT INTO library_entries (session_id, kind, name, data, author_id, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(session.id, entry.kind, entry.name, JSON.stringify(entry.data), req.user.id, nowStamp());
    const saved = loadOwned(session.id, Number(info.lastInsertRowid));
    const payload = entryJson(saved, req.user.id, isSessionAdmin(session.id, req.user.id));
    publish(session.id, { type: 'library', entry: payload });
    res.json({ entry: payload });
  });

  app.put('/api/sessions/:id/library/:entryId', requireAuth, (req, res) => {
    const session = memberSession(req, res);
    if (!session) return;
    const existing = loadOwned(session.id, req.params.entryId);
    if (!existing) return res.status(404).json({ error: 'Library entry not found.' });
    const isGm = isSessionAdmin(session.id, req.user.id);
    if (!isGm && existing.author_id !== req.user.id) {
      return res.status(403).json({ error: 'Only a GM or the author can change that entry.' });
    }
    const entry = readEntry(req, res);
    if (!entry) return;
    db.prepare('UPDATE library_entries SET kind = ?, name = ?, data = ?, updated_at = ? WHERE id = ?')
      .run(entry.kind, entry.name, JSON.stringify(entry.data), nowStamp(), existing.id);
    const saved = loadOwned(session.id, existing.id);
    const payload = entryJson(saved, req.user.id, isGm);
    publish(session.id, { type: 'library', entry: payload });
    res.json({ entry: payload });
  });

  app.delete('/api/sessions/:id/library/:entryId', requireAuth, (req, res) => {
    const session = memberSession(req, res);
    if (!session) return;
    const existing = loadOwned(session.id, req.params.entryId);
    if (!existing) return res.status(404).json({ error: 'Library entry not found.' });
    const isGm = isSessionAdmin(session.id, req.user.id);
    if (!isGm && existing.author_id !== req.user.id) {
      return res.status(403).json({ error: 'Only a GM or the author can remove that entry.' });
    }
    db.prepare('DELETE FROM library_entries WHERE id = ? AND session_id = ?').run(existing.id, session.id);
    publish(session.id, { type: 'library-removed', entryId: existing.id });
    res.json({ ok: true });
  });

  app.post('/api/sessions/:id/library/copy', requireAuth, (req, res) => {
    const session = memberSession(req, res);
    if (!session) return;
    if (!isSessionAdmin(session.id, req.user.id)) {
      return res.status(403).json({ error: 'Only a GM can copy library entries.' });
    }
    const fromSessionId = Number(req.body && req.body.fromSessionId);
    const entryIds = Array.isArray(req.body && req.body.entryIds) ? req.body.entryIds.map(Number) : [];
    if (!Number.isInteger(fromSessionId) || fromSessionId <= 0) {
      return res.status(400).json({ error: 'Choose the table to copy from.' });
    }
    if (fromSessionId === session.id) {
      return res.status(400).json({ error: 'Choose a different table to copy from.' });
    }
    if (!isMember(fromSessionId, req.user.id) || !isSessionAdmin(fromSessionId, req.user.id)) {
      return res.status(404).json({ error: 'Session not found.' });
    }
    const uniqueIds = [...new Set(entryIds.filter((id) => Number.isInteger(id) && id > 0))];
    if (uniqueIds.length === 0) return res.status(400).json({ error: 'Choose at least one entry to copy.' });
    if (uniqueIds.length > 50) return res.status(400).json({ error: 'Copy at most 50 entries at a time.' });

    const count = db.prepare('SELECT COUNT(*) AS n FROM library_entries WHERE session_id = ?').get(session.id).n;
    if (count + uniqueIds.length > MAX_ENTRIES_PER_SESSION) {
      return res.status(409).json({ error: `A table can hold ${MAX_ENTRIES_PER_SESSION} library entries. Remove some first.` });
    }

    const sources = [];
    for (const entryId of uniqueIds) {
      const source = db.prepare('SELECT kind, name, data FROM library_entries WHERE id = ? AND session_id = ?')
        .get(entryId, fromSessionId);
      if (!source) return res.status(404).json({ error: 'Library entry not found.' });
      sources.push(source);
    }

    const copied = [];
    const stamp = nowStamp();
    for (const source of sources) {
      const info = db.prepare(`
        INSERT INTO library_entries (session_id, kind, name, data, author_id, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(session.id, source.kind, source.name, source.data, req.user.id, stamp);
      const saved = loadOwned(session.id, Number(info.lastInsertRowid));
      copied.push(entryJson(saved, req.user.id, true));
    }
    for (const entry of copied) publish(session.id, { type: 'library', entry });
    res.json({ entries: copied });
  });

  app.delete('/api/admin/sessions/:id/library', requireAuth, requireSiteAdmin, (req, res) => {
    const session = db.prepare('SELECT id FROM sessions WHERE id = ?').get(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    const removed = db.prepare('DELETE FROM library_entries WHERE session_id = ?').run(session.id);
    console.log('Site admin cleared a campaign library', { sessionId: session.id, removed: removed.changes, adminId: req.user.id });
    publish(session.id, { type: 'library-cleared' });
    res.json({ ok: true, removed: removed.changes });
  });
}

module.exports = { registerLibraryRoutes };
