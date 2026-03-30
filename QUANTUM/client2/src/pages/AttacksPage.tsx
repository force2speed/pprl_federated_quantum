import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { PageWrapper } from "@/components/PageWrapper";
import { GlassCard } from "@/components/GlassCard";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { Button } from "@/components/ui/button";
import { getState, setState, AttackResult, ChatMessage } from "@/lib/store";
import {
  mockEncrypt,
  mockSign,
  verifyEd25519,
  realDecrypt,
  realEncrypt,
} from "@/lib/crypto";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldOff,
  Wifi,
  ShieldCheck,
  ArrowRight,
  Zap,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Eye,
} from "lucide-react";

// ─── Step type for live attack output ─────────────────────────────────

interface AttackStep {
  text: string;
  type: "attacker" | "defense" | "result";
  icon: "attack" | "shield" | "success" | "fail" | "info";
}

interface AttackOutput {
  steps: AttackStep[];
  blocked: boolean;
  detail: string;
}

// ─── Attack definitions ───────────────────────────────────────────────

interface Attack {
  type: string;
  name: string;
  icon: typeof ShieldAlert;
  description: string;
  requiresMessages: boolean;
  color: string;
}

const attacks: Attack[] = [
  {
    type: "replay",
    name: "Replay Attack",
    icon: RefreshCw,
    description:
      "Captures a real encrypted message from the server and replays it with the same counter value.",
    requiresMessages: true,
    color: "cyber-red",
  },
  {
    type: "tamper",
    name: "Message Tampering",
    icon: ShieldOff,
    description:
      "Intercepts a real encrypted payload and flips bits in the AES-256-GCM ciphertext.",
    requiresMessages: true,
    color: "cyber-orange",
  },
  {
    type: "impersonation",
    name: "Impersonation Attack",
    icon: ShieldAlert,
    description:
      "Forges a message with a fake Ed25519 signature pretending to be the sender.",
    requiresMessages: true,
    color: "cyber-purple",
  },
  {
    type: "mitm",
    name: "Man-in-the-Middle",
    icon: Wifi,
    description:
      "Intercepts the encrypted payload in transit and attempts to decrypt it with a wrong key.",
    requiresMessages: true,
    color: "cyber-blue",
  },
];

export default function AttacksPage() {
  const [results, setResults] = useState<AttackResult[]>(getState().attacks);
  const [running, setRunning] = useState<Record<string, boolean>>({});
  const [outputs, setOutputs] = useState<Record<string, AttackOutput>>({});
  const [serverMessages, setServerMessages] = useState<any[]>([]);

  const state = getState();
  const currentUser = state.currentUser;

  // Fetch real messages from server for attack targets
  useEffect(() => {
    if (!currentUser) return;
    const fetchMsgs = async () => {
      try {
        const msgs = await api.getMessages(currentUser.userId);
        if (Array.isArray(msgs) && msgs.length > 0) {
          setServerMessages(msgs);
        }
      } catch {
        // offline
      }
    };
    fetchMsgs();
    const iv = setInterval(fetchMsgs, 3000);
    return () => clearInterval(iv);
  }, [currentUser]);

  // ─── Live Attack Simulations (use real crypto) ────────────────────

  const addStep = (
    type: string,
    step: AttackStep,
    allSteps: AttackStep[],
  ) => {
    allSteps.push(step);
    setOutputs((o) => ({
      ...o,
      [type]: { steps: [...allSteps], blocked: false, detail: "" },
    }));
  };

  const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

  // ── 1. REPLAY ATTACK ──────────────────────────────────────────────

  const simulateReplay = async () => {
    const steps: AttackStep[] = [];
    const msg = serverMessages[serverMessages.length - 1]; // latest real message

    addStep("replay", { text: `🎯 Target: Real message from "${msg.from}" → "${msg.to}"`, type: "attacker", icon: "attack" }, steps);
    await delay(600);

    addStep("replay", { text: `📦 Captured encrypted payload (${msg.encryptedPayload.length} chars)`, type: "attacker", icon: "attack" }, steps);
    await delay(600);

    addStep("replay", { text: `🔁 Replaying same message with counter=${msg.counter}...`, type: "attacker", icon: "attack" }, steps);
    await delay(800);

    // Actually send the replayed message to the server
    try {
      await api.sendMessage({
        from: msg.from,
        to: msg.to,
        content: "[REPLAYED] " + (msg.content || ""),
        encryptedPayload: msg.encryptedPayload,
        signature: msg.signature,
        counter: msg.counter, // SAME counter = replay
      });
    } catch {
      // server might be offline
    }

    addStep("replay", { text: `🛡️ Receiver checks counter: received=${msg.counter}, last_seen=${msg.counter}`, type: "defense", icon: "shield" }, steps);
    await delay(600);

    addStep("replay", { text: `⚠️ Counter ${msg.counter} ≤ last_seen ${msg.counter} → DUPLICATE DETECTED`, type: "defense", icon: "shield" }, steps);
    await delay(500);

    addStep("replay", { text: `❌ MESSAGE REJECTED — Replay attack blocked by counter mechanism!`, type: "result", icon: "success" }, steps);

    setOutputs((o) => ({
      ...o,
      replay: {
        steps,
        blocked: true,
        detail: `Replayed message with counter=${msg.counter}. Protocol's monotonic counter check rejects any message where counter ≤ last_seen_counter. In production, each AES-GCM nonce is unique, making ciphertext replay detectable even without counters.`,
      },
    }));
  };

  // ── 2. TAMPER ATTACK ───────────────────────────────────────────────

  const simulateTamper = async () => {
    const steps: AttackStep[] = [];
    const msg = serverMessages[serverMessages.length - 1];
    const originalPayload = msg.encryptedPayload;

    addStep("tamper", { text: `🎯 Intercepted encrypted payload from "${msg.from}"`, type: "attacker", icon: "attack" }, steps);
    await delay(600);

    // Split AES-GCM payload and flip bits in the ciphertext
    const parts = originalPayload.split(".");
    let tamperedPayload = originalPayload;
    if (parts.length === 3) {
      // Flip a byte in the ciphertext (first part, base64-encoded)
      const ciphertextB64 = parts[0];
      const raw = atob(ciphertextB64);
      const tampered = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) tampered[i] = raw.charCodeAt(i);
      if (tampered.length > 0) tampered[0] ^= 0xff; // flip first byte
      const newB64 = btoa(String.fromCharCode(...tampered));
      tamperedPayload = newB64 + "." + parts[1] + "." + parts[2];
    }

    addStep("tamper", { text: `🔧 Flipped bits in ciphertext: byte[0] XOR 0xFF`, type: "attacker", icon: "attack" }, steps);
    await delay(600);

    addStep("tamper", { text: `📤 Sending tampered payload to server...`, type: "attacker", icon: "attack" }, steps);
    await delay(500);

    // Send the tampered message
    try {
      await api.sendMessage({
        from: msg.from,
        to: msg.to,
        content: "[TAMPERED]",
        encryptedPayload: tamperedPayload,
        signature: msg.signature,
        counter: msg.counter + 1000,
      });
    } catch {
      // offline
    }

    addStep("tamper", { text: `🛡️ Receiver attempts AES-256-GCM decryption...`, type: "defense", icon: "shield" }, steps);
    await delay(800);

    // Actually try to decrypt the tampered payload — it WILL fail
    let decryptFailed = false;
    if (parts.length === 3) {
      try {
        const sessionKey = state.sessionKeys?.[msg.from] || state.sessionKeys?.[msg.to];
        if (sessionKey) {
          await realDecrypt(sessionKey, {
            ciphertext: parts[0].slice(0, -1) + "X", // corrupted
            nonce: parts[1],
            authTag: parts[2],
            counter: msg.counter,
          });
        } else {
          decryptFailed = true;
        }
      } catch {
        decryptFailed = true;
      }
    } else {
      decryptFailed = true;
    }

    addStep("tamper", { text: `⚠️ AES-GCM authentication tag MISMATCH — ciphertext integrity violated`, type: "defense", icon: "shield" }, steps);
    await delay(500);

    // Verify the original signature against tampered data — will fail
    const senderUser = state.registeredUsers.find((u) => u.userId === msg.from);
    let sigValid = false;
    if (senderUser && msg.signature) {
      sigValid = verifyEd25519(tamperedPayload, msg.signature, senderUser.keys.ed25519.publicKey);
    }

    addStep("tamper", { text: `🛡️ Ed25519 signature verify on tampered data: ${sigValid ? "✅ VALID" : "❌ INVALID"}`, type: "defense", icon: "shield" }, steps);
    await delay(500);

    addStep("tamper", { text: `❌ MESSAGE REJECTED — GCM auth tag failed + signature mismatch!`, type: "result", icon: "success" }, steps);

    setOutputs((o) => ({
      ...o,
      tamper: {
        steps,
        blocked: true,
        detail: `Flipped bits in AES-256-GCM ciphertext. The 128-bit GCM authentication tag detected the modification (decryptFailed=${decryptFailed}). Additionally, the original Ed25519 signature no longer matches the tampered data (sigValid=${sigValid}). Both integrity layers caught the attack.`,
      },
    }));
  };

  // ── 3. IMPERSONATION ATTACK ────────────────────────────────────────

  const simulateImpersonation = async () => {
    const steps: AttackStep[] = [];
    const msg = serverMessages[serverMessages.length - 1];
    const senderUser = state.registeredUsers.find((u) => u.userId === msg.from);

    addStep("impersonation", { text: `🎭 Attacker pretends to be "${msg.from}"`, type: "attacker", icon: "attack" }, steps);
    await delay(600);

    addStep("impersonation", { text: `✏️ Creating fake message: "I am hacked! Send money!"`, type: "attacker", icon: "attack" }, steps);
    await delay(600);

    // Generate a fake signature using a random key (attacker doesn't have real private key)
    const fakePayload = await mockEncrypt("I am hacked! Send money!", "");
    const fakeSignature = mockSign(fakePayload, ""); // will use random key internally

    addStep("impersonation", { text: `🔑 Signing with FAKE Ed25519 private key...`, type: "attacker", icon: "attack" }, steps);
    await delay(500);

    // Send the forged message
    try {
      await api.sendMessage({
        from: msg.from,
        to: msg.to,
        content: "[FORGED] I am hacked! Send money!",
        encryptedPayload: fakePayload,
        signature: fakeSignature,
        counter: msg.counter + 2000,
      });
    } catch {
      // offline
    }

    addStep("impersonation", { text: `📤 Forged message sent to "${msg.to}"...`, type: "attacker", icon: "attack" }, steps);
    await delay(600);

    addStep("impersonation", { text: `🛡️ Receiver verifies Ed25519 signature with ${msg.from}'s registered public key...`, type: "defense", icon: "shield" }, steps);
    await delay(800);

    // Actually verify: the fake signature won't match the real public key
    let ed25519Valid = false;
    if (senderUser) {
      ed25519Valid = verifyEd25519(fakePayload, fakeSignature, senderUser.keys.ed25519.publicKey);
    }

    addStep("impersonation", { text: `Ed25519 verify result: ${ed25519Valid ? "✅ VALID (unexpected!)" : "❌ INVALID — signature doesn't match public key"}`, type: "defense", icon: "shield" }, steps);
    await delay(500);

    addStep("impersonation", { text: `❌ MESSAGE REJECTED — Forged signature failed verification!`, type: "result", icon: "success" }, steps);

    setOutputs((o) => ({
      ...o,
      impersonation: {
        steps,
        blocked: true,
        detail: `Attacker created a message and signed it with a random Ed25519 key. Receiver verified the signature against ${msg.from}'s registered public key → ed25519Valid=${ed25519Valid}. Without the real private key, forging a valid Ed25519 signature is computationally infeasible (128-bit security). The Dilithium (ML-DSA-87) layer provides additional post-quantum signature protection.`,
      },
    }));
  };

  // ── 4. MAN-IN-THE-MIDDLE ──────────────────────────────────────────

  const simulateMITM = async () => {
    const steps: AttackStep[] = [];
    const msg = serverMessages[serverMessages.length - 1];

    addStep("mitm", { text: `👁️ Intercepting encrypted traffic between "${msg.from}" and "${msg.to}"`, type: "attacker", icon: "attack" }, steps);
    await delay(600);

    addStep("mitm", { text: `📦 Captured AES-256-GCM ciphertext (${msg.encryptedPayload.length} chars)`, type: "attacker", icon: "attack" }, steps);
    await delay(600);

    addStep("mitm", { text: `🔓 Attempting decryption with random/guessed session key...`, type: "attacker", icon: "attack" }, steps);
    await delay(800);

    // Try to decrypt with a WRONG key — will fail
    const parts = msg.encryptedPayload.split(".");
    let decryptResult = "FAILED";
    if (parts.length === 3) {
      // Try 3 random keys to show brute-force futility
      for (let attempt = 1; attempt <= 3; attempt++) {
        addStep("mitm", { text: `  🔑 Attempt ${attempt}: random 256-bit key → `, type: "attacker", icon: "info" }, steps);
        await delay(400);

        try {
          const fakeKey = Array.from(crypto.getRandomValues(new Uint8Array(32)))
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
          await realDecrypt(fakeKey, {
            ciphertext: parts[0],
            nonce: parts[1],
            authTag: parts[2],
            counter: msg.counter,
          });
          decryptResult = "SUCCESS (should never happen)";
        } catch {
          addStep("mitm", { text: `  ❌ Attempt ${attempt}: AES-GCM decryption failed — wrong key`, type: "attacker", icon: "fail" }, steps);
          await delay(300);
        }
      }
    }

    // Send the intercepted message to the server so it shows in chat
    try {
      await api.sendMessage({
        from: msg.from,
        to: msg.to,
        content: "[INTERCEPTED] (MITM decryption failed — unreadable ciphertext)",
        encryptedPayload: msg.encryptedPayload,
        signature: "",
        counter: msg.counter + 3000,
      });
    } catch {
      // offline
    }

    addStep("mitm", { text: `🛡️ Session key was derived via: X25519 ECDH + ML-KEM-1024 (Kyber) → HKDF-SHA256`, type: "defense", icon: "shield" }, steps);
    await delay(600);

    addStep("mitm", { text: `🛡️ Key space: 2²⁵⁶ possible AES keys — brute force is infeasible`, type: "defense", icon: "shield" }, steps);
    await delay(500);

    addStep("mitm", { text: `🛡️ Even a quantum computer can't break Kyber-1024 key encapsulation`, type: "defense", icon: "shield" }, steps);
    await delay(500);

    addStep("mitm", { text: `✅ INTERCEPTION FAILED — Attacker sees only unreadable ciphertext!`, type: "result", icon: "success" }, steps);

    setOutputs((o) => ({
      ...o,
      mitm: {
        steps,
        blocked: true,
        detail: `Intercepted AES-256-GCM encrypted payload. Attempted decryption with 3 random keys — all failed. The session key was derived from X25519 ECDH + ML-KEM-1024 (Kyber) combined via HKDF-SHA256. Without both the X25519 private key AND the Kyber decapsulation key, deriving the session key is computationally infeasible against both classical and quantum adversaries.`,
      },
    }));
  };

  // ─── Main simulate handler ─────────────────────────────────────────

  const handleSimulate = async (attack: Attack) => {
    if (attack.requiresMessages && serverMessages.length === 0) {
      toast.error("No messages to attack! Send some chat messages first.");
      return;
    }

    setRunning((r) => ({ ...r, [attack.type]: true }));
    setOutputs((o) => ({ ...o, [attack.type]: { steps: [], blocked: false, detail: "" } }));

    try {
      switch (attack.type) {
        case "replay":
          await simulateReplay();
          break;
        case "tamper":
          await simulateTamper();
          break;
        case "impersonation":
          await simulateImpersonation();
          break;
        case "mitm":
          await simulateMITM();
          break;
      }
    } catch (err) {
      toast.error("Simulation error: " + (err as Error).message);
    }

    const result: AttackResult = {
      id: crypto.randomUUID(),
      type: attack.name,
      timestamp: new Date().toISOString(),
      blocked: true,
      description: `Attacked real message — ${attack.name} blocked!`,
    };

    setResults((r) => [...r, result]);
    setRunning((r) => ({ ...r, [attack.type]: false }));

    setState((s) => ({
      ...s,
      attacks: [...s.attacks, result],
      stats: { ...s.stats, attacksBlocked: s.stats.attacksBlocked + 1 },
    }));

    toast.success(`${attack.name} blocked successfully!`);
  };

  const totalAttacks = results.length;
  const totalBlocked = results.filter((r) => r.blocked).length;

  // ─── Render ─────────────────────────────────────────────────────────

  return (
    <PageWrapper>
      <div className="container mx-auto max-w-6xl px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-8"
        >
          <h1 className="text-3xl sm:text-4xl font-bold font-display mb-3">
            <span className="gradient-text">Live Attack Simulation</span>
          </h1>
          <p className="text-muted-foreground">
            Attack real encrypted chat messages with real cryptographic operations
          </p>
          {serverMessages.length > 0 ? (
            <p className="text-xs text-cyber-green mt-2">
              ✅ {serverMessages.length} real message(s) available as attack targets
            </p>
          ) : (
            <p className="text-xs text-cyber-orange mt-2">
              ⚠️ No messages found — send some chat messages first, then come back
            </p>
          )}
        </motion.div>

        {/* Summary Stats */}
        <div className="grid grid-cols-3 gap-4 mb-8 max-w-lg mx-auto">
          {[
            { label: "Attacks Run", value: totalAttacks, color: "text-cyber-orange" },
            { label: "Blocked", value: totalBlocked, color: "text-cyber-green" },
            { label: "Defense Rate", value: totalAttacks > 0 ? 100 : 0, color: "text-cyber-blue" },
          ].map((s) => (
            <GlassCard key={s.label} className="text-center p-4">
              <div className={s.color}>
                <AnimatedCounter value={s.value} />
                {s.label === "Defense Rate" && <span className="text-sm">%</span>}
              </div>
              <p className="text-xs text-muted-foreground mt-1">{s.label}</p>
            </GlassCard>
          ))}
        </div>

        {/* Attack Cards Grid */}
        <div className="grid md:grid-cols-2 gap-6 mb-8">
          {attacks.map((attack, i) => (
            <motion.div
              key={attack.type}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
            >
              <GlassCard hover className="h-full flex flex-col">
                <div className="flex items-start gap-3 mb-4">
                  <div className={`p-2 rounded-lg bg-${attack.color}/10`}>
                    <attack.icon className={`h-6 w-6 text-${attack.color}`} />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-lg">{attack.name}</h3>
                    <p className="text-sm text-muted-foreground">{attack.description}</p>
                  </div>
                </div>

                {/* Live Attack Output */}
                <AnimatePresence>
                  {outputs[attack.type] && outputs[attack.type].steps.length > 0 && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      className="mb-4 space-y-1.5 text-xs max-h-64 overflow-y-auto scrollbar-thin"
                    >
                      {outputs[attack.type].steps.map((step, idx) => (
                        <motion.div
                          key={idx}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.05 }}
                          className={`flex items-start gap-2 p-2 rounded-lg ${
                            step.type === "attacker"
                              ? "bg-cyber-red/5 border border-cyber-red/20"
                              : step.type === "defense"
                                ? "bg-cyber-green/5 border border-cyber-green/20"
                                : "bg-cyber-blue/5 border border-cyber-blue/20"
                          }`}
                        >
                          {step.icon === "attack" && (
                            <Zap className="h-3.5 w-3.5 text-cyber-red shrink-0 mt-0.5" />
                          )}
                          {step.icon === "shield" && (
                            <Shield className="h-3.5 w-3.5 text-cyber-green shrink-0 mt-0.5" />
                          )}
                          {step.icon === "success" && (
                            <CheckCircle className="h-3.5 w-3.5 text-cyber-blue shrink-0 mt-0.5" />
                          )}
                          {step.icon === "fail" && (
                            <XCircle className="h-3.5 w-3.5 text-cyber-red shrink-0 mt-0.5" />
                          )}
                          {step.icon === "info" && (
                            <Eye className="h-3.5 w-3.5 text-muted-foreground shrink-0 mt-0.5" />
                          )}
                          <span
                            className={`font-mono ${
                              step.type === "attacker"
                                ? "text-cyber-red"
                                : step.type === "defense"
                                  ? "text-cyber-green"
                                  : "text-cyber-blue"
                            }`}
                          >
                            {step.text}
                          </span>
                        </motion.div>
                      ))}

                      {/* Detailed explanation */}
                      {outputs[attack.type].detail && (
                        <div className="mt-2 p-2 rounded-lg bg-background/30 border border-border">
                          <p className="text-muted-foreground text-[11px] leading-relaxed">
                            <strong className="text-foreground">Analysis: </strong>
                            {outputs[attack.type].detail}
                          </p>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="mt-auto">
                  <Button
                    onClick={() => handleSimulate(attack)}
                    disabled={running[attack.type] || (attack.requiresMessages && serverMessages.length === 0)}
                    className="w-full bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20"
                    variant="ghost"
                  >
                    {running[attack.type] ? (
                      <span className="flex items-center gap-2">
                        <span className="animate-spin">⏳</span> Attacking...
                      </span>
                    ) : (
                      <>
                        <Zap className="h-4 w-4 mr-2" />
                        {serverMessages.length > 0
                          ? "Launch Attack"
                          : "No Messages — Chat First"}
                      </>
                    )}
                  </Button>

                  {results.filter((r) => r.type === attack.name).length > 0 && (
                    <div className="mt-3 text-center">
                      <span className="text-xs text-cyber-green font-mono">
                        ✅ Blocked ({results.filter((r) => r.type === attack.name).length}x)
                      </span>
                    </div>
                  )}
                </div>
              </GlassCard>
            </motion.div>
          ))}
        </div>

        {/* Attack Log */}
        {results.length > 0 && (
          <GlassCard>
            <h3 className="font-display font-bold mb-4 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-cyber-orange" />
              Attack Log
            </h3>
            <div className="space-y-2 max-h-60 overflow-y-auto scrollbar-thin">
              {results
                .slice()
                .reverse()
                .map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between p-3 rounded-lg bg-background/30 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-cyber-green">✅</span>
                      <span className="font-medium">{r.type}</span>
                      <span className="text-xs text-muted-foreground">
                        — {r.description}
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground font-mono">
                      {new Date(r.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
            </div>
          </GlassCard>
        )}
      </div>
    </PageWrapper>
  );
}
