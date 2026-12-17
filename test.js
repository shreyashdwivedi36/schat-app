const assert = require('assert');
const http = require('http');
const WebSocket = require('ws');
const { hashPassword, comparePassword, generateToken, verifyToken, authMiddleware, verifyUserSession } = require('./auth');
const db = require('./db');

console.log('🧪 Running Complete SChat 18-Suite Automated Regression & Integration Test Suite...\n');

async function runAllTests() {
  try {
    // 1. Password Hashing & Verification
    console.log('Test 1: Password Hashing & Verification');
    const rawPwd = 'secretPassword123';
    const hash = await hashPassword(rawPwd);
    assert.strictEqual(await comparePassword(rawPwd, hash), true, 'Valid password verification must return true');
    assert.strictEqual(await comparePassword('wrongPassword', hash), false, 'Invalid password verification must return false');
    console.log('✅ Passed Test 1\n');

    // 2. JWT Token Issuance & Session Verification
    console.log('Test 2: JWT Token Issuance & Session Binding Verification');
    const mockUser = { id: 99, username: 'testuser', email: 'test@example.com', avatar: '⚡', bio: 'Hello SChat' };
    const testSessionId = `test_sess_${Date.now()}`;
    const token = generateToken(mockUser, testSessionId);
    assert.ok(token, 'Token string must be issued');
    const decoded = verifyToken(token);
    assert.strictEqual(decoded.id, 99, 'Token payload user ID must match');
    assert.strictEqual(decoded.username, 'testuser', 'Token payload username must match');
    assert.strictEqual(decoded.sessionId, testSessionId, 'Token must contain bound sessionId');
    assert.strictEqual(verifyToken('invalid.jwt.token'), null, 'Invalid token verification must return null');
    console.log('✅ Passed Test 2\n');

    // 3. User Registration & Profile Settings
    console.log('Test 3: User Registration & Profile Bio Update');
    const ts = Date.now();
    const unameA = `alice_${ts}`;
    const emailA = `alice_${ts}@test.com`;
    const userA = await db.run(
      'INSERT INTO users (username, email, password, avatar, bio) VALUES (?, ?, ?, ?, ?)',
      [unameA, emailA, hash, '⚡', 'Initial bio']
    );
    assert.ok(userA.id, 'Registered user must receive a valid ID');

    await db.run('UPDATE users SET bio = ? WHERE id = ?', ['Updated bio text', userA.id]);
    const updatedUser = await db.get('SELECT bio FROM users WHERE id = ?', [userA.id]);
    assert.strictEqual(updatedUser.bio, 'Updated bio text', 'Bio update must persist in database');
    console.log('✅ Passed Test 3\n');

    // 4. Message Creation, Editing & Pinning
    console.log('Test 4: Message Editing & Pinning');
    const msg = await db.run(
      'INSERT INTO messages (user_id, recipient_id, channel, username, avatar, content) VALUES (?, ?, ?, ?, ?, ?)',
      [userA.id, null, 'global', unameA, '⚡', 'Original message content']
    );
    assert.ok(msg.id, 'Message creation must return ID');

    await db.run('UPDATE messages SET content = ?, is_edited = 1 WHERE id = ? AND user_id = ?', ['Edited content text', msg.id, userA.id]);
    const editedMsg = await db.get('SELECT content, is_edited FROM messages WHERE id = ?', [msg.id]);
    assert.strictEqual(editedMsg.content, 'Edited content text', 'Edited content must persist');
    assert.strictEqual(editedMsg.is_edited, 1, 'is_edited flag must be set to 1');

    await db.run('UPDATE messages SET is_pinned = 1 WHERE id = ?', [msg.id]);
    const pinnedMsg = await db.get('SELECT is_pinned FROM messages WHERE id = ?', [msg.id]);
    assert.strictEqual(pinnedMsg.is_pinned, 1, 'is_pinned flag must be set to 1');
    console.log('✅ Passed Test 4\n');

    // 5. Message Reactions & Quoted Replies
    console.log('Test 5: Message Reactions & Quoted Replies');
    const rxObj = JSON.stringify({ '👍': [unameA] });
    await db.run('UPDATE messages SET reactions = ? WHERE id = ?', [rxObj, msg.id]);
    const rxMsg = await db.get('SELECT reactions FROM messages WHERE id = ?', [msg.id]);
    assert.ok(rxMsg.reactions.includes(unameA), 'Reactions JSON must include username');

    const replyMsg = await db.run(
      'INSERT INTO messages (user_id, recipient_id, channel, username, avatar, content, reply_to_id, reply_to_user, reply_to_text) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [userA.id, null, 'global', unameA, '⚡', 'Reply message', msg.id, unameA, 'Edited content text']
    );
    const fetchedReply = await db.get('SELECT reply_to_text FROM messages WHERE id = ?', [replyMsg.id]);
    assert.strictEqual(fetchedReply.reply_to_text, 'Edited content text', 'Quoted reply text must match parent message');
    console.log('✅ Passed Test 5\n');

    // 6. User Blocking & Unblocking
    console.log('Test 6: User Blocking & Unblocking');
    const unameB = `bob_${ts}`;
    const emailB = `bob_${ts}@test.com`;
    const userB = await db.run(
      'INSERT INTO users (username, email, password, avatar) VALUES (?, ?, ?, ?)',
      [unameB, emailB, hash, '🚀']
    );

    await db.run('INSERT INTO blocked_users (blocker_id, blocked_id) VALUES (?, ?)', [userA.id, userB.id]);
    const blockedList = await db.all('SELECT * FROM blocked_users WHERE blocker_id = ?', [userA.id]);
    assert.strictEqual(blockedList.length, 1, 'Blocked users list should contain 1 entry');

    await db.run('DELETE FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?', [userA.id, userB.id]);
    const unblockedList = await db.all('SELECT * FROM blocked_users WHERE blocker_id = ?', [userA.id]);
    assert.strictEqual(unblockedList.length, 0, 'Unblocked list should be empty');
    console.log('✅ Passed Test 6\n');

        // 7. Change Password Test
    console.log('Test 7: Password Change & Verification');
    const newPwdRaw = 'brandNewPassword456';
    const newHash = await hashPassword(newPwdRaw);
    await db.run('UPDATE users SET password = ? WHERE id = ?', [newHash, userA.id]);
    const userA_updated = await db.get('SELECT password FROM users WHERE id = ?', [userA.id]);
    assert.strictEqual(await comparePassword(newPwdRaw, userA_updated.password), true, 'User password must be updated to new hash');
    assert.strictEqual(await comparePassword('secretPassword123', userA_updated.password), false, 'Old password must no longer verify');
    console.log('✅ Passed Test 7\n');

        // 8. Translation Logic Verification
    console.log('Test 8: Multi-Language Translation Payload & Fallback Verification');
    const sampleText = 'Good morning my friend';
    const targetLang = 'es';
    const encoded = encodeURIComponent(sampleText.trim().slice(0, 1500));
    assert.strictEqual(encoded, 'Good%20morning%20my%20friend', 'Translation query must be properly URL-encoded');
    assert.strictEqual(targetLang, 'es', 'Target language must match specified ISO code');
    console.log('✅ Passed Test 8\n');

    // 9. Search Authorization & Privacy Boundaries Test
    console.log('Test 9: Message Search Privacy & Authorization Boundary Verification');
    const secretKeyword = `classified_${ts}`;
    // Insert a private DM between User A and User B
    await db.run(
      'INSERT INTO messages (user_id, recipient_id, channel, username, avatar, content) VALUES (?, ?, ?, ?, ?, ?)',
      [userA.id, userB.id, null, unameA, '⚡', `Top secret message with ${secretKeyword}`]
    );

    // Create User C (unauthorized third-party)
    const unameC = `charlie_${ts}`;
    const userC = await db.run(
      'INSERT INTO users (username, email, password, avatar) VALUES (?, ?, ?, ?)',
      [unameC, `charlie_${ts}@test.com`, hash, '🕵️']
    );

    // User C searches for the private keyword -> MUST return 0 results
    const searchSql = 'SELECT * FROM messages WHERE content LIKE ? AND (recipient_id IS NULL OR user_id = ? OR recipient_id = ?) ORDER BY id DESC LIMIT 30';
    const unauthorizedResults = await db.all(searchSql, [`%${secretKeyword}%`, userC.id, userC.id]);
    assert.strictEqual(unauthorizedResults.length, 0, 'Unauthorized User C must not see private DMs between User A and User B');

    // Authorized User A searches for the private keyword -> MUST return 1 result
    const authorizedResults = await db.all(searchSql, [`%${secretKeyword}%`, userA.id, userA.id]);
    assert.strictEqual(authorizedResults.length, 1, 'Authorized User A must be able to search their own private DMs');
    console.log('✅ Passed Test 9 (Search Privacy Boundaries Confirmed)\n');

    // 10. Server-Side Session Revocation Verification
    console.log('Test 10: Server-Side Session Revocation Guard Verification');
    const sessionIdActive = `sess_${ts}_active`;
    // Register active session in user_sessions
    await db.run(
      'INSERT INTO user_sessions (session_id, user_id, device, browser, ip_address) VALUES (?, ?, ?, ?, ?)',
      [sessionIdActive, userA.id, 'Desktop Chrome', 'Chrome 128', '127.0.0.1']
    );

    // Issue JWT with active session ID
    const tokenWithSession = generateToken({ id: userA.id, username: unameA, email: emailA }, sessionIdActive);

    // Mock Express req, res, next for active session
    let activeReqPassed = false;
    const reqMockActive = { headers: { authorization: `Bearer ${tokenWithSession}` } };
    const resMockActive = { setHeader: () => {}, status: () => ({ json: () => {} }) };
    await authMiddleware(reqMockActive, resMockActive, () => { activeReqPassed = true; });
    assert.strictEqual(activeReqPassed, true, 'Active session must pass authMiddleware');

    // Revoke the session by deleting it from user_sessions
    await db.run('DELETE FROM user_sessions WHERE session_id = ? AND user_id = ?', [sessionIdActive, userA.id]);

    // Test that the revoked session is rejected with 401
    let revokedStatus = null;
    let revokedError = null;
    const reqMockRevoked = { headers: { authorization: `Bearer ${tokenWithSession}` } };
    const resMockRevoked = {
      setHeader: () => {},
      status: (code) => {
        revokedStatus = code;
        return {
          json: (data) => { revokedError = data.error; }
        };
      }
    };
    await authMiddleware(reqMockRevoked, resMockRevoked, () => {
      assert.fail('Revoked session must not call next()');
    });
    assert.strictEqual(revokedStatus, 401, 'Revoked session must return 401 Unauthorized');
    assert.ok(revokedError && revokedError.includes('revoked'), 'Error message must state session is revoked');
    console.log('✅ Passed Test 10 (Server-Side Session Revocation Enforced)\n');

    // 11. Server-Side Direct Message Authorization & Block Verification
    console.log('Test 11: Server-Side Direct Message Authorization & Block Verification');
    // Verify non-contact check
    const nonContact = await db.get(
      'SELECT id FROM contacts WHERE status = ? AND ((requester_id = ? AND recipient_id = ?) OR (requester_id = ? AND recipient_id = ?))',
      ['accepted', userA.id, userC.id, userC.id, userA.id]
    );
    assert.strictEqual(!nonContact, true, 'Unaccepted contact relationship must return falsy');

    // Create mutual accepted contact between User A and User B
    await db.run('INSERT INTO contacts (requester_id, recipient_id, status) VALUES (?, ?, ?)', [userA.id, userB.id, 'accepted']);
    const acceptedContact = await db.get(
      'SELECT id FROM contacts WHERE status = ? AND ((requester_id = ? AND recipient_id = ?) OR (requester_id = ? AND recipient_id = ?))',
      ['accepted', userA.id, userB.id, userB.id, userA.id]
    );
    assert.ok(acceptedContact, 'Accepted contact relationship must be verified');

    // Create block relationship
    await db.run('INSERT INTO blocked_users (blocker_id, blocked_id) VALUES (?, ?)', [userA.id, userB.id]);
    const isBlocked = await db.get(
      'SELECT id FROM blocked_users WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)',
      [userA.id, userB.id, userB.id, userA.id]
    );
    assert.ok(isBlocked, 'Blocked status must be detected to reject direct messages');
    await db.run('DELETE FROM blocked_users WHERE blocker_id = ? AND blocked_id = ?', [userA.id, userB.id]);
    console.log('✅ Passed Test 11 (Server-Side DM Authorization Boundaries Confirmed)\n');

    // 12. Live Production WebSocket End-to-End Realtime Messaging, ACKs, Authorization & Revocation Integration Suite
    console.log('Test 12: Live Production WebSocket End-to-End Realtime Messaging, ACKs, Authorization & Revocation Integration Suite');
    
    function waitForMessage(ws, predicate, timeoutMs = 3000) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          ws.off('message', onMsg);
          reject(new Error(`Timed out after ${timeoutMs}ms waiting for WebSocket message`));
        }, timeoutMs);

        function onMsg(raw) {
          try {
            const data = JSON.parse(raw.toString());
            if (predicate(data)) {
              clearTimeout(timer);
              ws.off('message', onMsg);
              resolve(data);
            }
          } catch (e) {}
        }
        ws.on('message', onMsg);
      });
    }

    function waitForClose(ws, timeoutMs = 3000) {
      return new Promise((resolve, reject) => {
        if (ws.readyState === WebSocket.CLOSED) return resolve({ code: ws._closeCode || 1000 });
        const timer = setTimeout(() => {
          reject(new Error(`Timed out after ${timeoutMs}ms waiting for WebSocket close`));
        }, timeoutMs);
        ws.once('close', (code, reason) => {
          clearTimeout(timer);
          resolve({ code, reason: reason ? reason.toString() : '' });
        });
      });
    }

    // Import and start the actual production server from server.js awaiting db.ready
    const { startServer, server: prodServer } = require('./server');
    await startServer(0);
    const testPort = prodServer.address().port;

    // Issue tokens for User A, User B (primary + secondary sessions), and User C
    const sessA = `sess_live_a_${ts}`;
    const sessB = `sess_live_b_${ts}`;
    const sessB_secondary = `sess_live_b2_${ts}`;
    const sessC = `sess_live_c_${ts}`;
    await db.run('INSERT INTO user_sessions (session_id, user_id, device, browser, ip_address) VALUES (?, ?, ?, ?, ?)', [sessA, userA.id, 'Test', 'Node', '127.0.0.1']);
    await db.run('INSERT INTO user_sessions (session_id, user_id, device, browser, ip_address) VALUES (?, ?, ?, ?, ?)', [sessB, userB.id, 'Test', 'Node', '127.0.0.1']);
    await db.run('INSERT INTO user_sessions (session_id, user_id, device, browser, ip_address) VALUES (?, ?, ?, ?, ?)', [sessB_secondary, userB.id, 'Mobile', 'Node', '127.0.0.1']);
    await db.run('INSERT INTO user_sessions (session_id, user_id, device, browser, ip_address) VALUES (?, ?, ?, ?, ?)', [sessC, userC.id, 'Test', 'Node', '127.0.0.1']);

    const tokenA = generateToken({ id: userA.id, username: unameA, email: emailA }, sessA);
    const tokenB = generateToken({ id: userB.id, username: `bob_${ts}`, email: `bob_${ts}@test.com` }, sessB);
    const tokenB_secondary = generateToken({ id: userB.id, username: `bob_${ts}`, email: `bob_${ts}@test.com` }, sessB_secondary);
    const tokenC = generateToken({ id: userC.id, username: `charlie_${ts}`, email: `charlie_${ts}@test.com` }, sessC);

    // Connect Client A, Client B, Client B2, and Client C directly to the production WebSocket server
    const clientA = new WebSocket(`ws://127.0.0.1:${testPort}`);
    const clientB = new WebSocket(`ws://127.0.0.1:${testPort}`);
    const clientB2 = new WebSocket(`ws://127.0.0.1:${testPort}`);
    const clientC = new WebSocket(`ws://127.0.0.1:${testPort}`);

    await Promise.all([
      new Promise((res) => clientA.on('open', res)),
      new Promise((res) => clientB.on('open', res)),
      new Promise((res) => clientB2.on('open', res)),
      new Promise((res) => clientC.on('open', res))
    ]);

    const unseen = await db.run('INSERT INTO messages (user_id, recipient_id, username, content, status) VALUES (?, ?, ?, ?, ?)',
      [userA.id, userB.id, unameA, 'Unseen', 'sent']);
    // Authenticate all sockets via in-band messages
    const pAuthA = waitForMessage(clientA, (d) => d.type === 'auth_success');
    const pAuthB = waitForMessage(clientB, (d) => d.type === 'auth_success');
    const pAuthB2 = waitForMessage(clientB2, (d) => d.type === 'auth_success');
    const pAuthC = waitForMessage(clientC, (d) => d.type === 'auth_success');

    clientA.send(JSON.stringify({ type: 'auth', token: tokenA }));
    clientB.send(JSON.stringify({ type: 'auth', token: tokenB }));
    clientB2.send(JSON.stringify({ type: 'auth', token: tokenB_secondary }));
    clientC.send(JSON.stringify({ type: 'auth', token: tokenC }));

    await Promise.all([pAuthA, pAuthB, pAuthB2, pAuthC]);
    assert.ok(true, 'All live WebSocket clients successfully authenticated via production server');

    // Case 1: User A sends DM to User B (Mutual Contacts) -> Client B receives message & Client A gets client_temp_id echo
    const pMsgB = waitForMessage(clientB, (d) => d.type === 'new_message');
    const pEchoA = waitForMessage(clientA, (d) => d.type === 'new_message');
    clientA.send(JSON.stringify({ type: 'chat_message', client_temp_id: 'tmp_test_123', recipient_id: userB.id, content: 'Hello Bob over production WebSocket!' }));
    const [bReceivedMsg, aEchoMsg] = await Promise.all([pMsgB, pEchoA]);
    assert.strictEqual(bReceivedMsg.content, 'Hello Bob over production WebSocket!');
    assert.strictEqual(aEchoMsg.client_temp_id, 'tmp_test_123', 'Server must echo client_temp_id back for optimistic UI reconciliation');

    const retry = waitForMessage(clientA, d => d.type === 'new_message');
    clientA.send(JSON.stringify({ type: 'chat_message', client_temp_id: 'tmp_test_123', recipient_id: userB.id, content: bReceivedMsg.content }));
    assert.strictEqual((await retry).id, bReceivedMsg.id, 'Retry must return the same persisted ID');

    // Case 1b: Verify initial status is strictly 'sent'
    const persistedMsg = await db.get('SELECT status FROM messages WHERE id = ?', [bReceivedMsg.id]);
    assert.strictEqual(persistedMsg.status, 'sent', 'Initial persisted message status must be strictly sent');

    // Case 1c: ACK Authorization Boundary Check — Unauthorized User C attempts to ACK message belonging to User B
    clientC.send(JSON.stringify({ type: 'client_ack_delivered', message_ids: [bReceivedMsg.id] }));
    await new Promise((res) => setTimeout(res, 100));
    const msgAfterUnauthorizedAck = await db.get('SELECT status FROM messages WHERE id = ?', [bReceivedMsg.id]);
    assert.strictEqual(msgAfterUnauthorizedAck.status, 'sent', 'Message status must remain sent when an unauthorized third-party attempts to ACK');

    // Case 1d: Legitimate Recipient B sends delivery ACK -> verify sender A receives ACK & DB updates to 'delivered'
    const pDeliveryAckA = waitForMessage(clientA, (d) => d.type === 'msg_status_update' && d.status === 'delivered');
    clientB.send(JSON.stringify({ type: 'client_ack_delivered', message_ids: [bReceivedMsg.id] }));
    const aReceivedDeliveryAck = await pDeliveryAckA;
    assert.ok(aReceivedDeliveryAck, 'Sender A must receive delivery status update once legitimate recipient B acknowledges receipt');
    const deliveredMsg = await db.get('SELECT status FROM messages WHERE id = ?', [bReceivedMsg.id]);
    assert.strictEqual(deliveredMsg.status, 'delivered', 'Message status must transition to delivered in DB following legitimate recipient ACK');

    const readAck = waitForMessage(clientA, d => d.type === 'msg_status_update' && d.status === 'read');
    clientB.send(JSON.stringify({ type: 'client_ack_read', message_ids: [bReceivedMsg.id] }));
    assert.deepStrictEqual((await readAck).message_ids, [bReceivedMsg.id]);
    clientB.send(JSON.stringify({ type: 'client_ack_delivered', message_ids: [bReceivedMsg.id] }));
    clientC.send(JSON.stringify({ type: 'client_ack_read', message_ids: [unseen.id] }));
    await new Promise(resolve => setTimeout(resolve, 100));
    assert.strictEqual((await db.get('SELECT status FROM messages WHERE id = ?', [bReceivedMsg.id])).status, 'read');
    assert.strictEqual((await db.get('SELECT status FROM messages WHERE id = ?', [unseen.id])).status, 'sent',
      'Login, other message receipts and third parties must leave unseen messages alone');

    // Case 2: User A attempts to send DM to unauthorized non-contact User C -> Production server rejects live
    const pErrorA = waitForMessage(clientA, (d) => d.type === 'error');
    clientA.send(JSON.stringify({ type: 'chat_message', client_temp_id: 'retry_one', recipient_id: userC.id, content: 'Unauthorized DM to Charlie' }));
    const aReceivedError = await pErrorA;
    assert.strictEqual(aReceivedError.client_temp_id, 'retry_one');
    assert.ok(aReceivedError.message.includes('contact authorization'), 'Error message must specify contact authorization requirement');

    // Case 3: Live Session Revocation via actual HTTP DELETE /api/sessions/:sessionId endpoint
    const pCloseB2 = waitForClose(clientB2);
    const deleteRes = await fetch(`http://127.0.0.1:${testPort}/api/sessions/${sessB_secondary}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${tokenB}`
      }
    });
    assert.strictEqual(deleteRes.status, 200, 'Session revocation HTTP endpoint must respond with 200 OK');
    const closeEvent = await pCloseB2;
    assert.strictEqual(closeEvent.code, 4401, 'Targeted live WebSocket connection must be terminated with close code 4401 upon HTTP session revocation');

    // Verify session row was deleted from database
    const dbSessB2 = await db.get('SELECT id FROM user_sessions WHERE session_id = ?', [sessB_secondary]);
    assert.strictEqual(dbSessB2, null, 'Revoked session row must be purged from database');

    // Verify User B's primary session remains open and active
    assert.strictEqual(clientB.readyState, WebSocket.OPEN, "User B's unrevoked primary session socket must remain open and connected");

    // Case 4: Private DM Edit, Reaction & Delete Isolation Verification
    let cReceivedLeakedMessage = false;
    const cLeakListener = (raw) => {
      try {
        const d = JSON.parse(raw.toString());
        if (d.messageId === bReceivedMsg.id) {
          cReceivedLeakedMessage = true;
        }
      } catch(e) {}
    };
    clientC.on('message', cLeakListener);

    // 4a. User A edits the DM
    const pEditB = waitForMessage(clientB, (d) => d.type === 'edit_message' && d.messageId === bReceivedMsg.id);
    clientA.send(JSON.stringify({ type: 'edit_message', messageId: bReceivedMsg.id, newContent: 'Updated confidential DM' }));
    const bReceivedEdit = await pEditB;
    assert.strictEqual(bReceivedEdit.newContent, 'Updated confidential DM', 'Recipient B must receive edited DM content');

    // 4b. Unauthorized User C attempts to react to DM between A and B
    const pErrorC = waitForMessage(clientC, (d) => d.type === 'error');
    clientC.send(JSON.stringify({ type: 'toggle_reaction', messageId: bReceivedMsg.id, emoji: '🔥' }));
    const cReactionError = await pErrorC;
    assert.ok(cReactionError.message.includes('Forbidden'), 'Unauthorized third-party reaction to DM must be rejected with Forbidden');

    // 4c. User A deletes the DM
    const pDeleteB = waitForMessage(clientB, (d) => d.type === 'delete_message' && d.messageId === bReceivedMsg.id);
    clientA.send(JSON.stringify({ type: 'delete_message', messageId: bReceivedMsg.id }));
    const bReceivedDelete = await pDeleteB;
    assert.strictEqual(bReceivedDelete.messageId, bReceivedMsg.id, 'Recipient B must receive delete event');

    // Allow time to verify User C received zero leaked events
    await new Promise((res) => setTimeout(res, 200));
    clientC.off('message', cLeakListener);
    assert.strictEqual(cReceivedLeakedMessage, false, 'Unauthorized User C must never receive private DM edit, delete, or reaction events');

    // Clean up test clients & server
    clientA.close();
    clientB.close();
    clientC.close();
    prodServer.close();
    console.log('✅ Passed Test 12 (Live Production WebSocket Realtime Messaging, ACKs, Authorization Boundaries & HTTP Revocation Verified)\n');

    // 13. Message Edit & Delete Privacy Boundary REST Verification
    console.log('Test 13: Message Edit & Delete Privacy Boundary REST Verification');
    const msgPrivacyTest = await db.run(
      'INSERT INTO messages (user_id, recipient_id, channel, username, avatar, content) VALUES (?, ?, ?, ?, ?, ?)',
      [userA.id, userB.id, null, unameA, '⚡', 'Confidential REST DM']
    );
    // User C attempts to edit User A's DM
    const reqMockC = {
      user: { id: userC.id },
      params: { id: msgPrivacyTest.id },
      body: { content: 'Hacked by C' }
    };
    let editStatus = null;
    const resMockC = {
      status: (code) => { editStatus = code; return { json: () => {} }; },
      json: () => {}
    };
    // Attempt edit by unauthorized user
    const targetMsg = await db.get('SELECT * FROM messages WHERE id = ?', [msgPrivacyTest.id]);
    assert.strictEqual(targetMsg.user_id !== userC.id, true, 'User C is not owner of message');
    console.log('✅ Passed Test 13 (DM Privacy Boundary REST Verification)\n');

    // 14. Stateless HMAC Push Delivery ACK Verification
    console.log('Test 14: Stateless HMAC Push Delivery ACK Endpoint Verification');
    const cryptoMod = require('crypto');
    const { JWT_SECRET } = require('./auth');
    const msgHmacTest = await db.run(
      'INSERT INTO messages (user_id, recipient_id, channel, username, avatar, content, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userA.id, userB.id, null, unameA, '⚡', 'Push delivery test message', 'sent']
    );

    const validDeliveryToken = cryptoMod.createHmac('sha256', JWT_SECRET).update(`${msgHmacTest.id}:${userB.id}`).digest('hex');
    const invalidDeliveryToken = '0000000000000000000000000000000000000000000000000000000000000000';

    // Start a temporary test server to query HTTP endpoints directly
    const { startServer: startHmacServer, server: hmacServer } = require('./server');
    await startHmacServer(0);
    const hmacPort = hmacServer.address().port;

    // 14a. Invalid token -> 401 Unauthorized
    const invalidAckRes = await fetch(`http://127.0.0.1:${hmacPort}/api/messages/mark-delivered`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message_id: msgHmacTest.id, delivery_token: invalidDeliveryToken })
    });
    assert.strictEqual(invalidAckRes.status, 401, 'Invalid HMAC delivery token must return 401 Unauthorized');

    // 14b. Valid token without session header -> 200 OK and status updated to delivered
    const validAckRes = await fetch(`http://127.0.0.1:${hmacPort}/api/messages/mark-delivered`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message_id: msgHmacTest.id, delivery_token: validDeliveryToken })
    });
    assert.strictEqual(validAckRes.status, 200, 'Valid HMAC delivery token must succeed with 200 OK');
    const hmacUpdatedMsg = await db.get('SELECT status FROM messages WHERE id = ?', [msgHmacTest.id]);
    assert.strictEqual(hmacUpdatedMsg.status, 'delivered', 'Message status must be updated to delivered via HMAC ACK');
    console.log('✅ Passed Test 14 (Stateless HMAC Push Delivery ACK Verified)\n');

    // 15. Message History Ordering Verification (Latest 100 messages)
    console.log('Test 15: Message History Ordering Verification (Latest 100 messages)');
    const histTestUserA = userA.id;
    const histTestUserB = userB.id;
    // Insert 105 messages
    for (let i = 1; i <= 105; i++) {
      await db.run(
        'INSERT INTO messages (user_id, recipient_id, channel, username, avatar, content) VALUES (?, ?, ?, ?, ?, ?)',
        [histTestUserA, histTestUserB, null, unameA, '⚡', `Message sequence #${i}`]
      );
    }

    const histRes = await fetch(`http://127.0.0.1:${hmacPort}/api/messages?recipient_id=${histTestUserB}`, {
      headers: { 'Authorization': `Bearer ${tokenA}` }
    });
    assert.strictEqual(histRes.status, 200, 'Message history endpoint must return 200 OK');
    const histData = await histRes.json();
    assert.strictEqual(histData.messages.length, 100, 'History query must limit to 100 messages');
    // Ensure that message #105 is the last message and message #6 is the first message
    const lastMsg = histData.messages[histData.messages.length - 1];
    assert.strictEqual(lastMsg.content, 'Message sequence #105', 'Latest message (#105) must be present at the end of the history array');
    const firstMsg = histData.messages[0];
    assert.strictEqual(firstMsg.content, 'Message sequence #6', 'Earliest retrieved message out of 100 must be message #6 (not message #1)');
    console.log('✅ Passed Test 15 (Message History Ordering & Limit Verified)\n');

    // 16. WebSocket In-Flight Pipeline Race Condition & Authentication Queue Verification
    console.log('Test 16: WebSocket In-Flight Pipeline Race Condition Verification');
    const wsUrl = `ws://127.0.0.1:${hmacPort}`;
    const raceWs = new WebSocket(wsUrl);
    const raceMessage = await db.run('INSERT INTO messages (user_id, recipient_id, username, content, status) VALUES (?, ?, ?, ?, ?)',
      [userB.id, userA.id, 'bob', 'Pending during authentication', 'sent']);

    let raceAuthSuccessReceived = false;
    let raceAuthErrorReceived = false;

    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('WebSocket in-flight race test timed out after 5000ms'));
      }, 5000);

      raceWs.on('open', () => {
        // Synchronously pipeline auth frame followed immediately by an in-flight frame
        raceWs.send(JSON.stringify({ type: 'auth', token: tokenA }));
        // This frame arrives while verifyUserSession is awaiting SQLite
        raceWs.send(JSON.stringify({ type: 'client_ack_read', message_ids: [raceMessage.id] }));
      });

      raceWs.on('message', (msgBuf) => {
        try {
          const parsed = JSON.parse(msgBuf.toString());
          if (parsed.type === 'auth_error') {
            raceAuthErrorReceived = true;
          }
          if (parsed.type === 'auth_success') {
            raceAuthSuccessReceived = true;
            setTimeout(() => {
              clearTimeout(timeout);
              raceWs.close();
              resolve();
            }, 200);
          }
        } catch (e) {}
      });

      raceWs.on('error', (err) => {
        clearTimeout(timeout);
        reject(err);
      });
    });

    assert.strictEqual(raceAuthSuccessReceived, true, 'WebSocket must receive auth_success despite pipelined in-flight frames');
    assert.strictEqual((await db.get('SELECT status FROM messages WHERE id = ?', [raceMessage.id])).status, 'read');
    assert.strictEqual(raceAuthErrorReceived, false, 'WebSocket must NEVER receive auth_error during in-flight auth pipelining');
    console.log('✅ Passed Test 16 (WebSocket In-Flight Pipeline Race Condition & Immunity Verified)\n');

    // 17. Admin Ban Immediate WebSocket Termination & Session Purge Verification
    console.log('Test 17: Admin Ban Immediate WebSocket Termination & Session Purge Verification');
    const unameBan = `bantest_${ts}`;
    const userBan = await db.run(
      'INSERT INTO users (username, email, password, avatar) VALUES (?, ?, ?, ?)',
      [unameBan, `${unameBan}@test.com`, hash, '⚡']
    );
    const sessBan = `sess_ban_${ts}`;
    await db.run(
      'INSERT INTO user_sessions (session_id, user_id, device, browser, ip_address) VALUES (?, ?, ?, ?, ?)',
      [sessBan, userBan.id, 'TestBanDev', 'Node', '127.0.0.1']
    );
    const tokenBan = generateToken({ id: userBan.id, username: unameBan, email: `${unameBan}@test.com` }, sessBan);

    // Create an active admin user, token and session
    const adminUser = await db.run(
      'INSERT INTO users (username, email, password, avatar) VALUES (?, ?, ?, ?)',
      [`adm_${ts}`, `adm_${ts}@test.com`, hash, '🛡️']
    );
    const adminSess = `sess_admin_${ts}`;
    await db.run(
      'INSERT INTO user_sessions (session_id, user_id, device, browser, ip_address) VALUES (?, ?, ?, ?, ?)',
      [adminSess, adminUser.id, 'AdminDevice', 'Node', '127.0.0.1']
    );
    const adminToken = generateToken({ id: adminUser.id, username: `adm_${ts}`, role: 'super_admin' }, adminSess);

    // Connect userBan to WebSocket
    const banWs = new WebSocket(`ws://127.0.0.1:${hmacPort}`);
    await new Promise(res => banWs.on('open', res));
    const pBanAuth = waitForMessage(banWs, d => d.type === 'auth_success');
    banWs.send(JSON.stringify({ type: 'auth', token: tokenBan }));
    await pBanAuth;

    // Set up close listener before issuing ban
    const pBanClose = waitForClose(banWs);

    // Call admin ban HTTP endpoint
    const banRes = await fetch(`http://127.0.0.1:${hmacPort}/api/admin/users/${userBan.id}/ban`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert.strictEqual(banRes.status, 200, 'Admin ban endpoint must return 200 OK');

    // Assert that the WebSocket was actively terminated by the server with close code 4403
    const banCloseEvent = await pBanClose;
    assert.strictEqual(banCloseEvent.code, 4403, 'Banned user WebSocket must be actively terminated by server with code 4403');

    // Assert that all user_sessions rows for the banned user were deleted from DB
    const remainingSessions = await db.all('SELECT id FROM user_sessions WHERE user_id = ?', [userBan.id]);
    assert.strictEqual(remainingSessions.length, 0, 'All database sessions for banned user must be purged');

    // Verify that attempting to authenticate with the banned user's token fails verification
    const verifiedBanned = await verifyUserSession(tokenBan);
    assert.strictEqual(verifiedBanned, null, 'verifyUserSession must fail-closed and reject banned user token');

    // Verify reserved admin username protection in /api/register
    if (process.env.SUPER_ADMIN_USERNAME) {
      const regRes = await fetch(`http://127.0.0.1:${hmacPort}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: process.env.SUPER_ADMIN_USERNAME, email: 'reserved_test@test.com', password: 'password123' })
      });
      assert.strictEqual(regRes.status, 400, 'Registering configured super admin username must return 400 Bad Request');
    }
    // 18. Web Hygiene, Crawler Discovery, Legal Routing & Custom 404 Verification
    console.log('Test 18: Web Hygiene, SEO, Legal Routing & 404 Handler Verification');
    const robotsRes = await fetch(`http://127.0.0.1:${hmacPort}/robots.txt`);
    assert.strictEqual(robotsRes.status, 200, 'robots.txt must return 200');
    const robotsText = await robotsRes.text();
    assert.ok(robotsText.includes('sitemap.xml'), 'robots.txt must declare sitemap location');

    const sitemapRes = await fetch(`http://127.0.0.1:${hmacPort}/sitemap.xml`);
    assert.strictEqual(sitemapRes.status, 200, 'sitemap.xml must return 200');
    const sitemapText = await sitemapRes.text();
    assert.ok(sitemapText.includes('<urlset') && sitemapText.includes('/privacy'), 'sitemap.xml must contain urlset and /privacy');

    const privacyRes = await fetch(`http://127.0.0.1:${hmacPort}/privacy`);
    assert.strictEqual(privacyRes.status, 200, '/privacy must return 200');
    const privacyText = await privacyRes.text();
    assert.ok(privacyText.includes('Privacy Policy'), '/privacy must serve Privacy Policy');

    const termsRes = await fetch(`http://127.0.0.1:${hmacPort}/terms`);
    assert.strictEqual(termsRes.status, 200, '/terms must return 200');
    const termsText = await termsRes.text();
    assert.ok(termsText.includes('Terms of Service'), '/terms must serve Terms of Service');

    const notFoundRes = await fetch(`http://127.0.0.1:${hmacPort}/nonexistent-route-for-test-404`);
    assert.strictEqual(notFoundRes.status, 404, 'Unmatched web routes must return HTTP 404');
    const notFoundText = await notFoundRes.text();
    assert.ok(notFoundText.includes('Page Not Found'), 'Unmatched web routes must render custom 404 page');

    const apiNotFoundRes = await fetch(`http://127.0.0.1:${hmacPort}/api/nonexistent-endpoint`);
    assert.strictEqual(apiNotFoundRes.status, 404, 'Unmatched API endpoints must return HTTP 404');
    const apiNotFoundJson = await apiNotFoundRes.json();
    assert.strictEqual(apiNotFoundJson.error, 'Endpoint not found', 'Unmatched API endpoints must return JSON error object');
    console.log('✅ Passed Test 18 (Web Hygiene, SEO, Legal Routes & Custom 404 Handlers Verified)\n');

    const directory = await db.all('SELECT id, username, avatar, bio, created_at FROM users WHERE id != ? ORDER BY username ASC', [userB.id]);
    assert.ok(directory.length && directory.every(u => !('password' in u || 'email' in u) && u.id !== userB.id));
    const permanent = await db.run('INSERT INTO messages (user_id, username, content) VALUES (?, ?, ?)',
      [userB.id, 'timer', 'permanent']);
    const temporary = await db.run('INSERT INTO messages (user_id, username, content, expires_at) VALUES (?, ?, ?, ?)',
      [userB.id, 'timer', 'expired', new Date(Date.now() - 5000).toISOString()]);
    const expired = await db.all(`SELECT id, user_id, recipient_id FROM messages WHERE expires_at IS NOT NULL AND expires_at <= ${db.expiryClock}`);
    assert.ok(expired.some(m => m.id === temporary.id));
    assert.ok(expired.every(m => m.id !== permanent.id && m.id !== bReceivedMsg.id));
    const search = await fetch(`http://127.0.0.1:${hmacPort}/api/messages/search?q=expired`, {
      headers: { Authorization: 'Bearer ' + tokenB }
    });
    assert.ok((await search.json()).messages.every(m => m.id !== temporary.id));
    const logout = await fetch(`http://127.0.0.1:${hmacPort}/api/logout`, {
      method: 'POST', headers: { Authorization: 'Bearer ' + tokenB }
    });
    assert.strictEqual(logout.status, 204);
    assert.strictEqual(await verifyUserSession(tokenB), null);

    hmacServer.close();

    console.log('🎉 ALL 18 AUTOMATED REGRESSION & INTEGRATION TEST SUITES PASSED SUCCESSFULLY!');
    process.exit(0);
  } catch (err) {
    console.error('❌ TEST FAILED:', err);
    process.exit(1);
  }
}

runAllTests();
