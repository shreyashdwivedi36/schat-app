const fs = require('fs');
const path = require('path');

let dbInstance = null;

if (process.env.TURSO_DATABASE_URL) {
  const { createClient } = require('@libsql/client');
  const client = createClient({
    url: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN
  });

  async function initTurso() {
    try {
      await client.execute(`PRAGMA foreign_keys = ON;`);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT UNIQUE NOT NULL,
          email TEXT UNIQUE NOT NULL,
          password TEXT NOT NULL,
          avatar TEXT DEFAULT '⚡',
          bio TEXT DEFAULT 'Hey there! I am using SChat.',
          push_subscription TEXT DEFAULT NULL,
          muted_chats TEXT DEFAULT '[]',
          is_banned INTEGER DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS media_hashes (
          hash TEXT PRIMARY KEY,
          url TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS channels (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT UNIQUE NOT NULL,
          description TEXT DEFAULT '',
          created_by INTEGER DEFAULT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          recipient_id INTEGER DEFAULT NULL,
          channel TEXT DEFAULT 'global',
          username TEXT NOT NULL,
          avatar TEXT DEFAULT '⚡',
          content TEXT NOT NULL,
          is_blurred INTEGER DEFAULT 0,
          is_edited INTEGER DEFAULT 0,
          is_pinned INTEGER DEFAULT 0,
          reactions TEXT DEFAULT '{}',
          expires_at DATETIME DEFAULT NULL,
          status TEXT DEFAULT 'sent',
          reply_to_id INTEGER DEFAULT NULL,
          reply_to_user TEXT DEFAULT NULL,
          reply_to_text TEXT DEFAULT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users (id)
        );
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS user_sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          session_id TEXT UNIQUE NOT NULL,
          user_id INTEGER NOT NULL,
          device TEXT DEFAULT 'Unknown Device',
          browser TEXT DEFAULT 'Unknown Browser',
          ip_address TEXT DEFAULT '127.0.0.1',
          last_active DATETIME DEFAULT CURRENT_TIMESTAMP,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users (id)
        );
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS contacts (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          requester_id INTEGER NOT NULL,
          recipient_id INTEGER NOT NULL,
          status TEXT DEFAULT 'pending',
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(requester_id, recipient_id),
          FOREIGN KEY (requester_id) REFERENCES users (id) ON DELETE CASCADE,
          FOREIGN KEY (recipient_id) REFERENCES users (id) ON DELETE CASCADE
        );
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS device_tokens (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id INTEGER NOT NULL,
          endpoint TEXT NOT NULL UNIQUE,
          p256dh TEXT,
          auth TEXT,
          user_agent TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          last_active DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        );
      `);
      await client.execute(`
        CREATE TABLE IF NOT EXISTS blocked_users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          blocker_id INTEGER NOT NULL,
          blocked_id INTEGER NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(blocker_id, blocked_id),
          FOREIGN KEY (blocker_id) REFERENCES users (id) ON DELETE CASCADE,
          FOREIGN KEY (blocked_id) REFERENCES users (id) ON DELETE CASCADE
        );
      `);
      const columns = await client.execute('PRAGMA table_info(messages)');
      if (!columns.rows.some(column => column.name === 'client_temp_id')) {
        await client.execute('ALTER TABLE messages ADD COLUMN client_temp_id TEXT');
      }
      await client.execute('CREATE UNIQUE INDEX IF NOT EXISTS idx_message_retry ON messages(user_id, client_temp_id)');
      await client.execute(`CREATE INDEX IF NOT EXISTS idx_device_tokens_user ON device_tokens(user_id);`);
      await client.execute(`CREATE INDEX IF NOT EXISTS idx_device_tokens_endpoint ON device_tokens(endpoint);`);
      await client.execute(`CREATE INDEX IF NOT EXISTS idx_messages_user_recip ON messages(user_id, recipient_id, status);`);
      console.log('⚡ Connected to Turso (libSQL) Cloud Database successfully.');
    } catch (err) {
      console.error('Turso Database Init Error:', err);
    }
  }
  const readyPromise = initTurso();

  dbInstance = {
    ready: readyPromise,
    async run(sql, params = []) {
      const res = await client.execute({ sql, args: params });
      return { 
        id: res.lastInsertRowid !== undefined ? Number(res.lastInsertRowid) : null, 
        changes: res.rowsAffected 
      };
    },
    async get(sql, params = []) {
      const res = await client.execute({ sql, args: params });
      return res.rows[0] ? { ...res.rows[0] } : null;
    },
    async all(sql, params = []) {
      const res = await client.execute({ sql, args: params });
      return res.rows.map(row => ({ ...row }));
    }
  };
} else if (process.env.DATABASE_URL) {
  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    idleTimeoutMillis: 10000,
    max: 10
  });

  async function initPg() {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          is_banned INTEGER DEFAULT 0,
          id SERIAL PRIMARY KEY,
          username VARCHAR(255) UNIQUE NOT NULL,
          email VARCHAR(255) UNIQUE NOT NULL,
          password VARCHAR(255) NOT NULL,
          avatar TEXT DEFAULT '⚡',
          bio VARCHAR(255) DEFAULT 'Hey there! I am using SChat.',
          push_subscription TEXT DEFAULT NULL,
          muted_chats TEXT DEFAULT '[]',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS media_hashes (
          hash VARCHAR(64) PRIMARY KEY,
          url TEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        ALTER TABLE media_hashes ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
        CREATE TABLE IF NOT EXISTS channels (
          id SERIAL PRIMARY KEY,
          name VARCHAR(50) UNIQUE NOT NULL,
          description TEXT DEFAULT '',
          created_by INTEGER DEFAULT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS messages (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL,
          recipient_id INTEGER DEFAULT NULL,
          channel VARCHAR(50) DEFAULT 'global',
          username VARCHAR(255) NOT NULL,
          avatar TEXT DEFAULT '⚡',
          content TEXT NOT NULL,
          is_blurred INTEGER DEFAULT 0,
          is_edited INTEGER DEFAULT 0,
          is_pinned INTEGER DEFAULT 0,
          reactions TEXT DEFAULT '{}',
          expires_at TIMESTAMP DEFAULT NULL,
          status VARCHAR(20) DEFAULT 'sent',
          reply_to_id INTEGER DEFAULT NULL,
          reply_to_user VARCHAR(255) DEFAULT NULL,
          reply_to_text TEXT DEFAULT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users (id)
        );
                CREATE TABLE IF NOT EXISTS user_sessions (
          id SERIAL PRIMARY KEY,
          session_id VARCHAR(64) UNIQUE NOT NULL,
          user_id INTEGER NOT NULL,
          device VARCHAR(100) DEFAULT 'Unknown Device',
          browser VARCHAR(100) DEFAULT 'Unknown Browser',
          ip_address VARCHAR(45) DEFAULT '127.0.0.1',
          last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users (id)
        );
        CREATE TABLE IF NOT EXISTS contacts (
          id SERIAL PRIMARY KEY,
          requester_id INTEGER NOT NULL,
          recipient_id INTEGER NOT NULL,
          status VARCHAR(20) DEFAULT 'pending',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(requester_id, recipient_id)
        );
                CREATE TABLE IF NOT EXISTS device_tokens (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL,
          endpoint TEXT NOT NULL UNIQUE,
          p256dh TEXT,
          auth TEXT,
          user_agent TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          last_active TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        );
                CREATE INDEX IF NOT EXISTS idx_device_tokens_user ON device_tokens(user_id);
        CREATE INDEX IF NOT EXISTS idx_device_tokens_endpoint ON device_tokens(endpoint);
        CREATE INDEX IF NOT EXISTS idx_messages_user_recip_status ON messages(user_id, recipient_id, status);
        CREATE TABLE IF NOT EXISTS blocked_users (
          id SERIAL PRIMARY KEY,
          blocker_id INTEGER NOT NULL,
          blocked_id INTEGER NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(blocker_id, blocked_id)
        );
      `);
      try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS bio VARCHAR(255) DEFAULT 'Hey there! I am using SChat.';`); } catch(e){}
      try { await pool.query(`ALTER TABLE users ALTER COLUMN avatar TYPE TEXT;`); } catch(e){}
      try { await pool.query(`ALTER TABLE users ALTER COLUMN bio TYPE TEXT;`); } catch(e){}
      try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_banned INTEGER DEFAULT 0;`); } catch(e){}
      try { await pool.query(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS recipient_id INTEGER DEFAULT NULL;`); } catch(e){}
      try { await pool.query(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS channel VARCHAR(50) DEFAULT 'global';`); } catch(e){}
      try { await pool.query(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_blurred INTEGER DEFAULT 0;`); } catch(e){}
      try { await pool.query(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_edited INTEGER DEFAULT 0;`); } catch(e){}
      try { await pool.query(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_pinned INTEGER DEFAULT 0;`); } catch(e){}
      try { await pool.query(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS reactions TEXT DEFAULT '{}';`); } catch(e){}
      try { await pool.query(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP DEFAULT NULL;`); } catch(e){}
      try { await pool.query(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'sent';`); } catch(e){}
      try { await pool.query(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_id INTEGER DEFAULT NULL;`); } catch(e){}
      try { await pool.query(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_user VARCHAR(255) DEFAULT NULL;`); } catch(e){}
      try { await pool.query(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_text TEXT DEFAULT NULL;`); } catch(e){}
      try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS push_subscription TEXT DEFAULT NULL;`); } catch(e){}
      try { await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS muted_chats TEXT DEFAULT '[]';`); } catch(e){}
      await pool.query('ALTER TABLE messages ADD COLUMN IF NOT EXISTS client_temp_id VARCHAR(64)');
      await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS idx_message_retry ON messages(user_id, client_temp_id)');
      console.log('Connected to PostgreSQL Database cleanly with all 9 features.');
    } catch (err) {
      console.error('PostgreSQL Init Error:', err);
    }
  }
  const readyPromise = initPg();

  dbInstance = {
    ready: readyPromise,
    async run(sql, params = []) {
      let paramIndex = 1;
      const pgSql = sql.replace(/\?/g, () => `$${paramIndex++}`);
      const isInsert = pgSql.trim().toUpperCase().startsWith('INSERT');
      const finalSql = isInsert ? `${pgSql} RETURNING id` : pgSql;
      
      const res = await pool.query(finalSql, params);
      return { id: res.rows[0] ? res.rows[0].id : null, changes: res.rowCount };
    },
    async get(sql, params = []) {
      let paramIndex = 1;
      const pgSql = sql.replace(/\?/g, () => `$${paramIndex++}`);
      const res = await pool.query(pgSql, params);
      return res.rows[0] || null;
    },
    async all(sql, params = []) {
      let paramIndex = 1;
      const pgSql = sql.replace(/\?/g, () => `$${paramIndex++}`);
      const res = await pool.query(pgSql, params);
      return res.rows;
    }
  };
} else {
  // Pure JSON File fallback for zero-dependency local dev
  const fallbackPath = path.join(__dirname, 'db_fallback.json');
    let data = { users: [], messages: [], channels: [], blocked_users: [], user_sessions: [], contacts: [], lastUserId: 0, lastMsgId: 0, lastChanId: 0, lastSessionId: 0, lastContactId: 0 };

  if (fs.existsSync(fallbackPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(fallbackPath, 'utf8'));
      data.users = raw.users || [];
      data.messages = raw.messages || [];
      data.channels = raw.channels || [];
      data.blocked_users = raw.blocked_users || [];
      data.user_sessions = raw.user_sessions || [];
      // Deduplicate sessions keeping latest per session_id
      const uniqueSessionsMap = new Map();
      (data.user_sessions || []).forEach(s => {
        if (!uniqueSessionsMap.has(s.session_id) || new Date(s.last_active) > new Date(uniqueSessionsMap.get(s.session_id).last_active)) {
          uniqueSessionsMap.set(s.session_id, s);
        }
      });
      data.user_sessions = Array.from(uniqueSessionsMap.values());
      data.contacts = raw.contacts || [];
      data.lastContactId = raw.lastContactId || data.contacts.reduce((n, c) => Math.max(n, c.id || 0), 0);
      data.lastSessionId = raw.lastSessionId || data.user_sessions.reduce((n, row) => Math.max(n, row.id || 0), 0);
      data.lastUserId = raw.lastUserId || data.users.length;
      data.lastMsgId = raw.lastMsgId || data.messages.length;
      data.lastChanId = raw.lastChanId || data.channels.length;
    } catch (e) {}
  }

  function projectUser(sql, user) {
    if (!user) return null;
    const columns = sql.slice(7, sql.indexOf(' FROM users')).trim();
    if (columns === '*') return { ...user };
    return Object.fromEntries(columns.split(',').map(field => field.trim()).map(key => [key, user[key]]));
  }
  const saveData = () => fs.writeFileSync(fallbackPath, JSON.stringify(data, null, 2), 'utf8');

  dbInstance = {
    ready: Promise.resolve(),
    async run(sql, params = []) {
      if (sql.includes('INSERT INTO users')) {
        const [username, email, password, avatar, bio] = params;
        data.lastUserId += 1;
        const newUser = {
          id: data.lastUserId,
          username,
          email,
          password,
          avatar: avatar || '⚡',
          bio: bio || 'Hey there! I am using SChat.',
          is_banned: 0,
          created_at: new Date().toISOString()
        };
        data.users.push(newUser);
        saveData();
        return { id: newUser.id, changes: 1 };
      }
      if (sql.includes('INSERT INTO messages')) {
        const colMatch = sql.match(/INSERT INTO messages\s*\(([^)]+)\)/i);
        data.lastMsgId += 1;
        const newMsg = {
          id: data.lastMsgId,
          user_id: null,
          recipient_id: null,
          channel: 'global',
          username: '',
          avatar: '⚡',
          content: '',
          is_blurred: 0,
          is_edited: 0,
          is_pinned: 0,
          reactions: '{}',
          expires_at: null,
          status: 'sent',
          reply_to_id: null,
          reply_to_user: null,
          reply_to_text: null,
          created_at: new Date().toISOString()
        };

        if (colMatch && colMatch[1]) {
          const cols = colMatch[1].split(',').map(c => c.trim());
          cols.forEach((col, idx) => {
            if (params[idx] !== undefined) {
              newMsg[col] = params[idx];
            }
          });
        } else {
          const [user_id, recipient_id, channel, username, avatar, content, is_blurred, expires_at, status, reply_to_id, reply_to_user, reply_to_text] = params;
          if (user_id !== undefined) newMsg.user_id = user_id;
          if (recipient_id !== undefined) newMsg.recipient_id = recipient_id;
          if (channel !== undefined) newMsg.channel = channel;
          if (username !== undefined) newMsg.username = username;
          if (avatar !== undefined) newMsg.avatar = avatar;
          if (content !== undefined) newMsg.content = content;
          if (is_blurred !== undefined) newMsg.is_blurred = is_blurred;
          if (expires_at !== undefined) newMsg.expires_at = expires_at;
          if (status !== undefined) newMsg.status = status;
          if (reply_to_id !== undefined) newMsg.reply_to_id = reply_to_id;
          if (reply_to_user !== undefined) newMsg.reply_to_user = reply_to_user;
          if (reply_to_text !== undefined) newMsg.reply_to_text = reply_to_text;
        }

        if (newMsg.client_temp_id && data.messages.some(m =>
          m.user_id === newMsg.user_id && m.client_temp_id === newMsg.client_temp_id)) {
          return { changes: 0 };
        }
        data.messages.push(newMsg);
        saveData();
        return { id: newMsg.id, changes: 1 };
      }
      if (sql.includes('UPDATE messages SET content = ?')) {
        const [content, id, user_id] = params;
        const msg = data.messages.find(m => Number(m.id) === Number(id) && (user_id === undefined || Number(m.user_id) === Number(user_id)));
        if (msg) {
          msg.content = content;
          msg.is_edited = 1;
          saveData();
          return { changes: 1 };
        }
        return { changes: 0 };
      }
      if (sql.includes('UPDATE messages SET reactions = ?')) {
        const [reactions, id] = params;
        const msg = data.messages.find(m => Number(m.id) === Number(id));
        if (msg) {
          msg.reactions = reactions;
          saveData();
          return { changes: 1 };
        }
        return { changes: 0 };
      }
      if (sql.includes('UPDATE messages SET is_pinned')) {
        const id = params[params.length - 1];
        const isPinned = sql.includes('is_pinned = 1') ? 1 : (sql.includes('is_pinned = 0') ? 0 : Number(params[0]));
        const msg = data.messages.find(m => Number(m.id) === Number(id));
        if (msg) {
          msg.is_pinned = isPinned;
          saveData();
          return { changes: 1 };
        }
        return { changes: 0 };
      }
      if (sql.includes('UPDATE messages SET status')) {
        let status = 'delivered';
        if (sql.includes("status = 'delivered'")) {
          status = 'delivered';
        } else if (sql.includes("status = 'read'")) {
          status = 'read';
        } else if (params && typeof params[0] === 'string') {
          status = params[0];
        }

        let changes = 0;
        if (sql.includes('WHERE id IN') && sql.includes('AND recipient_id = ?')) {
          const ids = new Set(params.slice(0, -1).map(Number));
          for (const m of data.messages) {
            if (!ids.has(Number(m.id)) || Number(m.recipient_id) !== Number(params.at(-1))) continue;
            if (m.status === 'read' || m.status === status) continue;
            m.status = status;
            changes++;
          }
        } else if (sql.includes('WHERE id IN')) {
          const ids = (params || []).map(Number);
          data.messages.forEach(m => {
            if (ids.includes(Number(m.id))) {
              m.status = status;
              changes++;
            }
          });
        } else if (sql.includes('recipient_id = ? AND status = ?')) {
          const [newStatus, recipientId, oldStatus] = params;
          data.messages.forEach(m => {
            if (Number(m.recipient_id) === Number(recipientId) && m.status === oldStatus) {
              m.status = newStatus;
              changes++;
            }
          });
        } else if (sql.includes('user_id = ? AND recipient_id = ? AND status != ?')) {
          const [newStatus, userId, recipientId, diffStatus] = params;
          data.messages.forEach(m => {
            if (Number(m.user_id) === Number(userId) && Number(m.recipient_id) === Number(recipientId) && m.status !== diffStatus) {
              m.status = newStatus;
              changes++;
            }
          });
        } else if (sql.includes('WHERE id = ?')) {
          const id = Number(params[params.length - 1]);
          const msg = data.messages.find(m => Number(m.id) === id);
          if (msg && (!sql.includes("AND status = 'sent'") || msg.status === 'sent')) {
            msg.status = status;
            changes++;
          }
        }
        if (changes > 0) saveData();
        return { changes };
      }
                  if (sql.includes('UPDATE user_sessions SET')) {
        const [last_active, ip_address, device, browser, id] = params;
        const sess = (data.user_sessions || []).find(s => Number(s.id) === Number(id));
        if (sess) {
          sess.last_active = last_active;
          sess.ip_address = ip_address;
          sess.device = device;
          sess.browser = browser;
          saveData();
          return { changes: 1 };
        }
        return { changes: 0 };
      }
      if (sql.includes('UPDATE users SET avatar = ? WHERE id = ?')) {
        const [avatar, id] = params;
        const user = data.users.find(u => Number(u.id) === Number(id));
        if (user) {
          user.avatar = avatar;
          saveData();
          return { changes: 1 };
        }
        return { changes: 0 };
      }
      if (sql.includes('INSERT INTO user_sessions')) {
        const [session_id, user_id, device, browser, ip_address] = params;
        data.lastSessionId += 1;
        const newSession = {
          id: data.lastSessionId,
          session_id,
          user_id: Number(user_id),
          device: device || 'Desktop',
          browser: browser || 'Browser',
          ip_address: ip_address || '127.0.0.1',
          last_active: new Date().toISOString(),
          created_at: new Date().toISOString()
        };
        data.user_sessions.push(newSession);
        saveData();
        return { id: newSession.id, changes: 1 };
      }
      if (sql.includes('DELETE FROM user_sessions WHERE session_id = ? AND user_id = ?')) {
        const [session_id, user_id] = params;
        const initLen = data.user_sessions.length;
        data.user_sessions = data.user_sessions.filter(s => !(s.session_id === session_id && Number(s.user_id) === Number(user_id)));
        saveData();
        return { changes: initLen - data.user_sessions.length };
      }
      if (sql.includes('DELETE FROM user_sessions WHERE user_id = ? AND session_id != ?')) {
        const [user_id, keep_session_id] = params;
        const initLen = data.user_sessions.length;
        data.user_sessions = data.user_sessions.filter(s => !(Number(s.user_id) === Number(user_id) && s.session_id !== keep_session_id));
        saveData();
        return { changes: initLen - data.user_sessions.length };
      }
      if (sql.includes('DELETE FROM user_sessions WHERE user_id = ?') && !sql.includes('AND')) {
        const [user_id] = params;
        const initLen = data.user_sessions.length;
        data.user_sessions = data.user_sessions.filter(s => Number(s.user_id) !== Number(user_id));
        saveData();
        return { changes: initLen - data.user_sessions.length };
      }
      if (sql.includes('INSERT INTO contacts')) {
        const [requester_id, recipient_id, status] = params;
        data.lastContactId += 1;
        const newContact = {
          id: data.lastContactId,
          requester_id: Number(requester_id),
          recipient_id: Number(recipient_id),
          status: status || 'pending',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        };
        data.contacts.push(newContact);
        saveData();
        return { id: newContact.id, changes: 1 };
      }
      if (sql.includes('UPDATE contacts SET status = ?')) {
        const [status, requester_id, recipient_id] = params;
        const c = data.contacts.find(con => Number(con.requester_id) === Number(requester_id) && Number(con.recipient_id) === Number(recipient_id));
        if (c) {
          c.status = status;
          c.updated_at = new Date().toISOString();
          saveData();
          return { changes: 1 };
        }
        return { changes: 0 };
      }
      if (sql.includes('DELETE FROM contacts WHERE')) {
        const initLen = data.contacts.length;
        if (params.length === 3) {
          const [u1, u2, status] = params;
          data.contacts = data.contacts.filter(c => !(
            Number(c.requester_id) === Number(u1) &&
            Number(c.recipient_id) === Number(u2) &&
            (!status || c.status === status)
          ));
        } else if (params.length === 4 || params.length === 2) {
          const u1 = Number(params[0]);
          const u2 = Number(params[1]);
          data.contacts = data.contacts.filter(c => !(
            (Number(c.requester_id) === u1 && Number(c.recipient_id) === u2) ||
            (Number(c.requester_id) === u2 && Number(c.recipient_id) === u1)
          ));
        }
        saveData();
        return { changes: initLen - data.contacts.length };
      }
      if (sql.includes('INSERT INTO blocked_users')) {
        const [blocker_id, blocked_id] = params;
        data.blocked_users.push({ id: data.blocked_users.length + 1, blocker_id, blocked_id });
        saveData();
        return { changes: 1 };
      }
      if (sql.includes('DELETE FROM blocked_users')) {
        const [blocker_id, blocked_id] = params;
        data.blocked_users = data.blocked_users.filter(b => !(b.blocker_id === blocker_id && b.blocked_id === blocked_id));
        saveData();
        return { changes: 1 };
      }
      if (sql.includes('UPDATE users SET is_banned = ?')) {
        const [is_banned, id] = params;
        const user = data.users.find(u => Number(u.id) === Number(id));
        if (user) {
          user.is_banned = Number(is_banned);
          saveData();
          return { changes: 1 };
        }
        return { changes: 0 };
      }
      if (sql.includes('UPDATE users SET')) {
        const id = params[params.length - 1];
        const u = data.users.find(user => Number(user.id) === Number(id));
        if (u) {
          if (sql.includes('avatar = ?') && sql.includes('bio = ?')) {
            const [avatar, bio] = params;
            if (avatar) u.avatar = avatar;
            if (bio) u.bio = bio;
          } else if (sql.includes('bio = ?')) {
            u.bio = params[0];
          } else if (sql.includes('avatar = ?')) {
            u.avatar = params[0];
          } else if (sql.includes('password = ?')) {
            u.password = params[0];
          } else if (sql.includes('push_subscription = ?')) {
            u.push_subscription = params[0];
          }
          saveData();
          return { changes: 1 };
        }
        return { changes: 0 };
      }
      if (sql.includes('DELETE FROM messages')) {
        const id = params[0];
        const initialLen = data.messages.length;
        data.messages = data.messages.filter(m => m.id !== id);
        saveData();
        return { changes: initialLen - data.messages.length };
      }
    },
    async get(sql, params = []) {
            if (sql.includes('FROM user_sessions WHERE user_id = ? AND session_id = ?')) {
        const [userId, sessionId] = params;
        return (data.user_sessions || []).find(s => Number(s.user_id) === Number(userId) && s.session_id === sessionId) || null;
      }
      if (sql.includes('FROM users WHERE username = ?')) {
        const query = (params[0] || '').toLowerCase();
        return projectUser(sql, data.users.find(u => (u.username && u.username.toLowerCase() === query) || (u.email && u.email.toLowerCase() === query)));
      }
      if (sql.includes('FROM users WHERE email = ?')) {
        const query = (params[0] || '').toLowerCase();
        return projectUser(sql, data.users.find(u => u.email && u.email.toLowerCase() === query));
      }
      if (sql.includes('FROM users WHERE id = ?')) {
        return projectUser(sql, data.users.find(u => Number(u.id) === Number(params[0])));
      }
      if (sql.includes('FROM messages WHERE user_id = ? AND client_temp_id = ?')) {
        return data.messages.find(m => m.user_id === params[0] && m.client_temp_id === params[1]);
      }
      if (sql.includes('FROM messages WHERE id = ?')) {
        return data.messages.find(m => Number(m.id) === Number(params[0])) || null;
      }
      if (sql.includes('FROM blocked_users WHERE')) {
        if (params.length === 4) {
          const [b1, b2, b3, b4] = params;
          return (data.blocked_users || []).find(b => (
            (Number(b.blocker_id) === Number(b1) && Number(b.blocked_id) === Number(b2)) ||
            (Number(b.blocker_id) === Number(b3) && Number(b.blocked_id) === Number(b4))
          )) || null;
        } else if (params.length === 2) {
          const [b1, b2] = params;
          return (data.blocked_users || []).find(b => Number(b.blocker_id) === Number(b1) && Number(b.blocked_id) === Number(b2)) || null;
        }
      }
      if (sql.includes('FROM contacts WHERE')) {
        if (params.length === 5) {
          const [status, u1, u2, u3, u4] = params;
          return data.contacts.find(c => (
            c.status === status && (
              (Number(c.requester_id) === Number(u1) && Number(c.recipient_id) === Number(u2)) ||
              (Number(c.requester_id) === Number(u3) && Number(c.recipient_id) === Number(u4))
            )
          )) || null;
        } else if (params.length === 4) {
          const [u1, u2, u3, u4] = params;
          return data.contacts.find(c => (
            (Number(c.requester_id) === Number(u1) && Number(c.recipient_id) === Number(u2)) ||
            (Number(c.requester_id) === Number(u3) && Number(c.recipient_id) === Number(u4))
          )) || null;
        } else if (params.length === 2) {
          const [u1, u2] = params;
          return data.contacts.find(c => (
            (Number(c.requester_id) === Number(u1) && Number(c.recipient_id) === Number(u2)) ||
            (Number(c.requester_id) === Number(u2) && Number(c.recipient_id) === Number(u1))
          )) || null;
        }
      }
      return null;
    },
    async all(sql, params = []) {
            if (sql.includes('FROM user_sessions WHERE user_id = ?')) {
        const [uId] = params;
        return data.user_sessions.filter(s => Number(s.user_id) === Number(uId));
      }
      if (sql.includes('FROM contacts WHERE')) {
        if (sql.includes('requester_id = ? OR recipient_id = ?')) {
          const uId = Number(params[0]);
          return data.contacts.filter(c => Number(c.requester_id) === uId || Number(c.recipient_id) === uId);
        }
        if (params.length === 4) {
          const [u1, u2, u3, u4] = params;
          return data.contacts.filter(c => (
            (Number(c.requester_id) === Number(u1) && Number(c.recipient_id) === Number(u2)) ||
            (Number(c.requester_id) === Number(u3) && Number(c.recipient_id) === Number(u4))
          ));
        }
        if (params.length === 2) {
          const [u1, u2] = params;
          return data.contacts.filter(c => (
            (Number(c.requester_id) === Number(u1) && Number(c.recipient_id) === Number(u2)) ||
            (Number(c.requester_id) === Number(u2) && Number(c.recipient_id) === Number(u1))
          ));
        }
        if (params.length === 1) {
          const [uId] = params;
          return data.contacts.filter(c => Number(c.requester_id) === Number(uId) || Number(c.recipient_id) === Number(uId));
        }
      }
      if (sql.includes('FROM blocked_users')) {
        const blocker_id = params[0];
        return data.blocked_users.filter(b => b.blocker_id === blocker_id);
      }
      if (sql.includes('FROM users')) {
        return data.users.filter(u => !sql.includes('WHERE id != ?') || u.id !== params[0])
          .map(u => projectUser(sql, u));
      }
      if (sql.includes('FROM messages')) {
        const nowIso = new Date().toISOString();
        if (sql.includes('WHERE expires_at IS NOT NULL')) {
          return data.messages.filter(m => m.expires_at && m.expires_at <= nowIso);
        }
        let validMsgs = data.messages.filter(m => !m.expires_at || m.expires_at > nowIso);
        if (sql.includes('WHERE id IN')) {
          const recipientId = sql.includes('recipient_id = ?') ? Number(params[params.length - 1]) : null;
          const ids = (recipientId ? params.slice(0, -1) : params).map(Number);
          return validMsgs.filter(m => ids.includes(Number(m.id))
            && (!recipientId || Number(m.recipient_id) === recipientId)
            && (!sql.includes("status = 'sent'") || m.status === 'sent')
            && (!sql.includes("status != 'read'") || m.status !== 'read'));
        }
        if (sql.includes('SELECT DISTINCT user_id FROM messages WHERE recipient_id = ?')) {
          const recipientId = Number(params[0]);
          const status = params[1] || 'sent';
          const userIds = [...new Set(validMsgs.filter(m => Number(m.recipient_id) === recipientId && m.status === status).map(m => m.user_id))];
          return userIds.map(uid => ({ user_id: uid }));
        }
        if (sql.includes('content LIKE ?')) {
          const queryStr = (params[0] || '').replace(/%/g, '').toLowerCase();
          validMsgs = validMsgs.filter(m => m.content && m.content.toLowerCase().includes(queryStr));
          if (sql.includes('recipient_id IS NULL OR user_id = ? OR recipient_id = ?')) {
            const uId = Number(params[1]);
            validMsgs = validMsgs.filter(m => !m.recipient_id || Number(m.user_id) === uId || Number(m.recipient_id) === uId);
          }
          return validMsgs.slice(-30);
        }
        if (sql.includes('is_pinned = 1')) {
          return validMsgs.filter(m => m.is_pinned === 1);
        }
        if (params.length === 4) {
          const [u1, u2] = params;
          const matched = validMsgs.filter(m => (Number(m.user_id) === Number(u1) && Number(m.recipient_id) === Number(u2)) || (Number(m.user_id) === Number(u2) && Number(m.recipient_id) === Number(u1)));
          if (sql.includes('ORDER BY id DESC')) {
            return [...matched].slice(-100).reverse();
          }
          return matched.slice(-100);
        } else if (sql.includes('user_id = ? OR recipient_id = ?')) {
          const [uId] = params;
          return validMsgs.filter(m => Number(m.user_id) === Number(uId) || Number(m.recipient_id) === Number(uId));
        } else {
          const matched = validMsgs.filter(m => !m.recipient_id);
          if (sql.includes('ORDER BY id DESC')) {
            return [...matched].slice(-100).reverse();
          }
          return matched.slice(-100);
        }
      }
      return [];
    }
  };
}

// libSQL stores ISO strings, PostgreSQL stores UTC timestamps.
dbInstance.expiryClock = process.env.TURSO_DATABASE_URL
  ? "strftime('%Y-%m-%dT%H:%M:%fZ','now')"
  : "CURRENT_TIMESTAMP AT TIME ZONE 'UTC'";
module.exports = dbInstance;
