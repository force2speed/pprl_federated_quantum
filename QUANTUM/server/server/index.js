const express = require("express");
const cors = require("cors");
const keysRouter = require("./routes/keys");
const commandsRouter = require("./routes/commands");
const store = require("./store");

const app = express();

app.use(cors());
app.use(express.json({ limit: "10mb" })); // Dilithium keys are large

// Health check route
app.get("/", (req, res) => {
  res.json({
    status: "OK",
    message: "Post-Quantum Secure Relay Server Running 🚀",
    registeredUsers: Object.keys(store.users).length,
    totalMessages: Object.values(store.commands).reduce(
      (a, b) => a + b.length,
      0,
    ),
    timestamp: Date.now(),
  });
});

// Mount routes
app.use("/keys", keysRouter);
app.use("/command", commandsRouter);

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`🔐 Server running on http://localhost:${PORT}`);
});
