const express = require("express");
const router = express.Router();
const store = require("../store");

// Register user's public keys
router.post("/register", (req, res) => {
  const { userId, x25519PublicKey, ed25519PublicKey, dilithiumPublicKey } =
    req.body || {};

  if (!userId) {
    return res.status(400).json({ error: "userId is required" });
  }

  if (!x25519PublicKey || !ed25519PublicKey || !dilithiumPublicKey) {
    return res.status(400).json({ error: "All public keys are required" });
  }

  store.users[userId] = {
    userId,
    x25519PublicKey,
    ed25519PublicKey,
    dilithiumPublicKey,
    registeredAt: new Date().toISOString(),
  };

  console.log(`✅ Registered user: ${userId}`);
  console.log(`   X25519:    ${x25519PublicKey.substring(0, 16)}...`);
  console.log(`   Ed25519:   ${ed25519PublicKey.substring(0, 16)}...`);
  console.log(
    `   Dilithium: ${dilithiumPublicKey.substring(0, 16)}... (${dilithiumPublicKey.length / 2} bytes)`,
  );

  return res.json({ success: true, userId });
});

// List all registered users (public keys only)
router.get("/users", (req, res) => {
  const users = Object.values(store.users).map((u) => ({
    userId: u.userId,
    x25519PublicKey: u.x25519PublicKey,
    ed25519PublicKey: u.ed25519PublicKey,
    dilithiumPublicKey: u.dilithiumPublicKey,
    registeredAt: u.registeredAt,
  }));
  return res.json(users);
});

// Get a specific user's public keys
router.get("/:userId", (req, res) => {
  const user = store.users[req.params.userId];
  if (!user) {
    return res.status(404).json({ error: "User not found" });
  }
  return res.json(user);
});

module.exports = router;
