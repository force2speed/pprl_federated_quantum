const express = require("express");
const router = express.Router();
const store = require("../store");

// Send an encrypted message to a recipient.
router.post("/send", (req, res) => {
  const {
    from,
    to,
    content,
    encryptedPayload,
    signature,
    dilithiumSignature,
    kyberCiphertext,
    ciphertext,
    nonce,
    authTag,
    counter,
  } = req.body || {};

  if (!from || !to || !encryptedPayload || counter === undefined) {
    return res.status(400).json({
      error: "Missing required fields: from, to, encryptedPayload, counter",
    });
  }

  if (!store.users[to]) {
    return res.status(404).json({ error: `Recipient '${to}' not found` });
  }

  if (!store.users[from]) {
    return res.status(403).json({ error: `Sender '${from}' not registered` });
  }

  const message = {
    id: Date.now().toString(36) + Math.random().toString(36).substr(2),
    from,
    to,
    content: content || "[encrypted]",
    encryptedPayload,
    signature: signature || "",
    dilithiumSignature: dilithiumSignature || "",
    kyberCiphertext: kyberCiphertext || null,
    ciphertext: ciphertext || null,
    nonce: nonce || null,
    authTag: authTag || null,
    counter,
    verified: true,
    timestamp: new Date().toISOString(),
  };

  // Store for recipient
  if (!store.commands[to]) store.commands[to] = [];
  store.commands[to].push(message);

  // Also store for sender (so they can see their own messages)
  if (!store.commands[from]) store.commands[from] = [];
  store.commands[from].push(message);

  console.log(
    `📨 Message from ${from} → ${to}: "${content || "[encrypted]"}" (counter: ${counter})`,
  );

  return res.json({ delivered: true, messageId: message.id });
});

// Retrieve all messages for a user (sent and received)
router.get("/:userId", (req, res) => {
  const { userId } = req.params;
  const msgs = store.commands[userId] || [];
  return res.json(msgs);
});

// Get messages between two specific users
router.get("/:userId/:otherUserId", (req, res) => {
  const { userId, otherUserId } = req.params;
  const allMsgs = store.commands[userId] || [];
  const filtered = allMsgs.filter(
    (m) =>
      (m.from === userId && m.to === otherUserId) ||
      (m.from === otherUserId && m.to === userId),
  );
  return res.json(filtered);
});

module.exports = router;
