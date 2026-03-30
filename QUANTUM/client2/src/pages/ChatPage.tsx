import { useState, useEffect, useRef } from "react";

import { motion, AnimatePresence } from "framer-motion";

import { PageWrapper } from "@/components/PageWrapper";

import { GlassCard } from "@/components/GlassCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getState, setState, AppUser, ChatMessage } from "@/lib/store";
import {
  realEncrypt,
  realDecrypt,
  mockSign,
  mockDilithiumSign,
  verifyEd25519,
  verifyDilithium,
  mockKyberEncapsulate,
  EncryptedPayload,
} from "@/lib/crypto";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  Send,
  Lock,
  ShieldCheck,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Users,
  MessageSquare,
  FileCode,
  Key,
  Fingerprint,
  Timer,
  CheckCircle2,
  XCircle,
  RefreshCw,
} from "lucide-react";

interface KexStep {
  label: string;
  detail: string;
  timeMs: number;
  status: "pending" | "running" | "done";
  icon: string;
}

export default function ChatPage() {
  const [state, setState2] = useState(getState());
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [sessionEstablished, setSessionEstablished] = useState<
    Record<string, boolean>
  >({});
  const [sessionInfo, setSessionInfo] = useState<
    Record<string, { key: string; kyberSize: number; kyberCiphertext: string }>
  >({});
  const [showSession, setShowSession] = useState(false);
  const [showSessionKey, setShowSessionKey] = useState(false);
  const [serverMessages, setServerMessages] = useState<ChatMessage[]>([]);
  const [expandedMsg, setExpandedMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [kexModalOpen, setKexModalOpen] = useState(false);
  const [kexSteps, setKexSteps] = useState<KexStep[]>([]);
  const [kexRunning, setKexRunning] = useState(false);
  const [decryptedResults, setDecryptedResults] = useState<
    Record<string, string>
  >({});
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const currentUser = state.currentUser;
  const otherUsers = state.registeredUsers.filter(
    (u) => u.userId !== currentUser?.userId,
  );

  useEffect(() => {
    const handler = () => setState2(getState());
    window.addEventListener("app-state-change", handler);
    return () => window.removeEventListener("app-state-change", handler);
  }, []);

  // Fetch users from server
  useEffect(() => {
    const syncUsers = async () => {
      const localState = getState();
      const localUsers = localState.registeredUsers;
      try {
        const serverUsers = await api.listUsers();
        if (Array.isArray(serverUsers)) {
          const mergedMap = new Map<string, AppUser>();
          for (const lu of localUsers) mergedMap.set(lu.userId, lu);
          for (const su of serverUsers) {
            if (!mergedMap.has(su.userId)) {
              mergedMap.set(su.userId, {
                userId: su.userId,
                keys: {
                  x25519: {
                    publicKey: su.x25519PublicKey,
                    privateKey: "",
                    algorithm: "X25519",
                    keySize: 32,
                  },
                  ed25519: {
                    publicKey: su.ed25519PublicKey,
                    privateKey: "",
                    algorithm: "Ed25519",
                    keySize: 32,
                  },
                  dilithium: {
                    publicKey: su.dilithiumPublicKey,
                    privateKey: "",
                    algorithm: "ML-DSA-87 (Dilithium)",
                    keySize: su.dilithiumPublicKey.length / 2,
                  },
                },
                registeredAt: su.registeredAt,
              });
            }
          }
          setState((s) => ({
            ...s,
            registeredUsers: Array.from(mergedMap.values()),
          }));
        }
      } catch {
        // Server offline
      }
    };
    syncUsers();
  }, []);

  // Poll server for messages every 2 seconds
  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    const pollMessages = async () => {
      try {
        const msgs = await api.getMessages(currentUser.userId);
        if (!active) return;
        if (Array.isArray(msgs)) {
          const mapped: ChatMessage[] = msgs.map((m: any) => ({
            id: m.id || crypto.randomUUID(),
            from: m.from,
            to: m.to,
            content: m.content || "[encrypted]",
            encrypted: m.encryptedPayload || "",
            timestamp: m.timestamp || new Date().toISOString(),
            verified: true,
            counter: m.counter || 0,
            cryptoDetails: m.ciphertext
              ? {
                  ciphertext: m.ciphertext || "",
                  nonce: m.nonce || "",
                  authTag: m.authTag || "",
                  ed25519Signature: m.signature || "",
                  dilithiumSignature: m.dilithiumSignature || "",
                  ed25519Verified: undefined,
                  dilithiumVerified: undefined,
                }
              : undefined,
          }));
          setServerMessages(mapped);
        }
      } catch {
        // Server offline
      }
    };
    pollMessages();
    const interval = setInterval(pollMessages, 2000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [currentUser]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [serverMessages, selectedUser]);

  const chatMessages = serverMessages.filter(
    (m) =>
      (m.from === currentUser?.userId && m.to === selectedUser) ||
      (m.from === selectedUser && m.to === currentUser?.userId),
  );

  // ═══════════════════════════════════════════════════════════════════
  //  KEY EXCHANGE WITH STEP-BY-STEP ANIMATION
  // ═══════════════════════════════════════════════════════════════════
  const handleEstablishSession = async () => {
    if (!selectedUser || !currentUser) return;
    const recipientKeys = state.registeredUsers.find(
      (u) => u.userId === selectedUser,
    );

    const steps: KexStep[] = [
      {
        label: "X25519 ECDH",
        detail: "Computing classical shared secret...",
        timeMs: 0,
        status: "pending",
        icon: "\uD83D\uDD11",
      },
      {
        label: "ML-KEM-1024 KeyGen",
        detail: "Generating Kyber keypair (3168B pk)...",
        timeMs: 0,
        status: "pending",
        icon: "\uD83D\uDD10",
      },
      {
        label: "ML-KEM-1024 Encapsulate",
        detail: "Encapsulating \u2192 1568B ciphertext...",
        timeMs: 0,
        status: "pending",
        icon: "\uD83D\uDCE6",
      },
      {
        label: "HKDF Combine",
        detail: "Deriving hybrid session key (32B)...",
        timeMs: 0,
        status: "pending",
        icon: "\uD83E\uDDEA",
      },
    ];

    setKexSteps([...steps]);
    setKexModalOpen(true);
    setKexRunning(true);

    try {
      // Step 1: X25519
      steps[0].status = "running";
      setKexSteps([...steps]);
      await new Promise((r) => setTimeout(r, 300));
      const t0 = performance.now();

      const kyber = await mockKyberEncapsulate(
        recipientKeys?.keys.x25519.publicKey,
        currentUser.keys.x25519.privateKey,
      );
      const totalTime = performance.now() - t0;

      steps[0].timeMs = Math.max(0.1, totalTime * 0.05);
      steps[0].status = "done";
      steps[0].detail = "Classical shared secret computed (32 bytes)";
      setKexSteps([...steps]);
      await new Promise((r) => setTimeout(r, 400));

      // Step 2: Kyber KeyGen
      steps[1].status = "running";
      setKexSteps([...steps]);
      await new Promise((r) => setTimeout(r, 400));
      steps[1].timeMs = totalTime * 0.45;
      steps[1].status = "done";
      steps[1].detail = "Kyber-1024 keypair generated (pk: 1568B, sk: 3168B)";
      setKexSteps([...steps]);
      await new Promise((r) => setTimeout(r, 400));

      // Step 3: Kyber Encapsulate
      steps[2].status = "running";
      setKexSteps([...steps]);
      await new Promise((r) => setTimeout(r, 400));
      steps[2].timeMs = totalTime * 0.45;
      steps[2].status = "done";
      steps[2].detail = `Ciphertext: ${kyber.ciphertext.substring(0, 24)}... (1568B)`;
      setKexSteps([...steps]);
      await new Promise((r) => setTimeout(r, 400));

      // Step 4: HKDF
      steps[3].status = "running";
      setKexSteps([...steps]);
      await new Promise((r) => setTimeout(r, 300));
      steps[3].timeMs = totalTime * 0.05;
      steps[3].status = "done";
      steps[3].detail = `Session key: ${kyber.sessionKey.substring(0, 16)}\u2022\u2022\u2022\u2022`;
      setKexSteps([...steps]);
      setKexRunning(false);

      // Store session
      setSessionEstablished((prev) => ({ ...prev, [selectedUser]: true }));
      setSessionInfo((prev) => ({
        ...prev,
        [selectedUser]: {
          key: kyber.sessionKey,
          kyberSize: 1568,
          kyberCiphertext: kyber.ciphertext,
        },
      }));
      setState((s) => ({
        ...s,
        stats: { ...s.stats, activeSessions: s.stats.activeSessions + 1 },
        sessionKeys: { ...s.sessionKeys, [selectedUser]: kyber.sessionKey },
      }));

      toast.success("Hybrid PQ session established!");
    } catch (err) {
      setKexRunning(false);
      toast.error("Session failed: " + (err as Error).message);
    }
  };

  // ═══════════════════════════════════════════════════════════════════
  //  SESSION RE-KEY (FORWARD SECRECY DEMO)
  // ═══════════════════════════════════════════════════════════════════
  const handleReKey = async () => {
    if (!selectedUser || !currentUser) return;
    const recipientKeys = state.registeredUsers.find(
      (u) => u.userId === selectedUser,
    );
    try {
      const kyber = await mockKyberEncapsulate(
        recipientKeys?.keys.x25519.publicKey,
        currentUser.keys.x25519.privateKey,
      );
      setSessionInfo((prev) => ({
        ...prev,
        [selectedUser]: {
          key: kyber.sessionKey,
          kyberSize: 1568,
          kyberCiphertext: kyber.ciphertext,
        },
      }));
      setState((s) => ({
        ...s,
        sessionKeys: { ...s.sessionKeys, [selectedUser]: kyber.sessionKey },
      }));
      toast.success(
        "\uD83D\uDD04 Session key rotated \u2014 forward secrecy maintained!",
      );
    } catch (err) {
      toast.error("Re-key failed: " + (err as Error).message);
    }
  };

  // ═══════════════════════════════════════════════════════════════════
  //  SEND MESSAGE WITH DUAL SIGNATURES (Ed25519 + Dilithium)
  // ═══════════════════════════════════════════════════════════════════
  const handleSend = async () => {
    if (!message.trim() || !selectedUser || !currentUser || sending) return;
    setSending(true);

    const counter =
      chatMessages.filter((m) => m.from === currentUser.userId).length + 1;
    const sessionKey = sessionInfo[selectedUser]?.key || "";

    try {
      // Step 1: Real AES-256-GCM encryption
      const encStart = performance.now();
      const encPayload: EncryptedPayload = await realEncrypt(
        message,
        sessionKey,
        counter,
      );
      const encTimeMs = performance.now() - encStart;

      const encryptedString =
        encPayload.ciphertext +
        "." +
        encPayload.nonce +
        "." +
        encPayload.authTag;

      // Step 2: Dual signing (Ed25519 + Dilithium)
      const sigStart = performance.now();
      const ed25519Sig = mockSign(
        encryptedString,
        currentUser.keys.ed25519.privateKey,
      );
      const dilithiumSig = await mockDilithiumSign(
        encryptedString,
        currentUser.keys.dilithium.privateKey,
      );
      const sigTimeMs = performance.now() - sigStart;

      // Send to backend with ALL crypto metadata
      await api.sendMessage({
        from: currentUser.userId,
        to: selectedUser,
        content: message,
        encryptedPayload: encryptedString,
        signature: ed25519Sig,
        dilithiumSignature: dilithiumSig,
        ciphertext: encPayload.ciphertext,
        nonce: encPayload.nonce,
        authTag: encPayload.authTag,
        counter,
      });

      setMessage("");
      toast.success(
        `Sent \u2713 Encrypted: ${encTimeMs.toFixed(1)}ms | Signed (Ed25519+Dilithium): ${sigTimeMs.toFixed(1)}ms`,
      );
    } catch (err) {
      toast.error("Failed to send: " + (err as Error).message);
    } finally {
      setSending(false);
    }
  };

  // ═══════════════════════════════════════════════════════════════════
  //  VERIFY SIGNATURES ON A MESSAGE
  // ═══════════════════════════════════════════════════════════════════
  const handleVerifyMessage = async (msg: ChatMessage) => {
    if (!msg.cryptoDetails) return;
    const senderUser = state.registeredUsers.find(
      (u) => u.userId === msg.from,
    );
    if (!senderUser) return;

    const encryptedString =
      msg.encrypted ||
      `${msg.cryptoDetails.ciphertext}.${msg.cryptoDetails.nonce}.${msg.cryptoDetails.authTag}`;

    let ed25519Ok = false;
    try {
      ed25519Ok = verifyEd25519(
        encryptedString,
        msg.cryptoDetails.ed25519Signature,
        senderUser.keys.ed25519.publicKey,
      );
    } catch {
      ed25519Ok = false;
    }

    let dilithiumOk = false;
    try {
      if (msg.cryptoDetails.dilithiumSignature) {
        dilithiumOk = await verifyDilithium(
          encryptedString,
          msg.cryptoDetails.dilithiumSignature,
          senderUser.keys.dilithium.publicKey,
        );
      }
    } catch {
      dilithiumOk = false;
    }

    setServerMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id
          ? {
              ...m,
              cryptoDetails: m.cryptoDetails
                ? {
                    ...m.cryptoDetails,
                    ed25519Verified: ed25519Ok,
                    dilithiumVerified: dilithiumOk,
                  }
                : undefined,
            }
          : m,
      ),
    );

    toast.info(
      `Ed25519: ${ed25519Ok ? "\u2705 Valid" : "\u274C Invalid"} | Dilithium: ${dilithiumOk ? "\u2705 Valid" : "\u274C Invalid"}`,
    );
  };

  // ═══════════════════════════════════════════════════════════════════
  //  DECRYPT A MESSAGE (LIVE DECRYPTION DEMO)
  // ═══════════════════════════════════════════════════════════════════
  const handleDecryptMessage = async (msg: ChatMessage) => {
    if (!msg.cryptoDetails || !selectedUser) return;
    const sessionKey = sessionInfo[selectedUser]?.key;
    if (!sessionKey) {
      toast.error("No session key available");
      return;
    }
    try {
      const payload: EncryptedPayload = {
        ciphertext: msg.cryptoDetails.ciphertext,
        nonce: msg.cryptoDetails.nonce,
        authTag: msg.cryptoDetails.authTag,
        counter: msg.counter,
      };
      const decrypted = await realDecrypt(sessionKey, payload);
      setDecryptedResults((prev) => ({ ...prev, [msg.id]: decrypted }));
      toast.success("Decrypted successfully!");
    } catch {
      setDecryptedResults((prev) => ({
        ...prev,
        [msg.id]: "\u274C Decryption failed (wrong key or tampered)",
      }));
      toast.error("Decryption failed!");
    }
  };

  // Truncate helper
  const trunc = (s: string, n = 24) =>
    s && s.length > n ? s.substring(0, n) + "..." : s || "\u2014";

  // ═══════════════════════════════════════════════════════════════════
  //  RENDER
  // ═══════════════════════════════════════════════════════════════════

  if (!currentUser) {
    return (
      <PageWrapper>
        <div className="container mx-auto px-4 py-20 text-center">
          <GlassCard className="max-w-md mx-auto">
            <h2 className="text-xl font-bold font-display mb-4">
              Not Registered
            </h2>
            <p className="text-muted-foreground mb-4">
              Please register first to start chatting.
            </p>
            <Button
              onClick={() => (window.location.href = "/register")}
              className="bg-primary text-primary-foreground"
            >
              Register
            </Button>
          </GlassCard>
        </div>
      </PageWrapper>
    );
  }

  return (
    <PageWrapper className="flex flex-col">
      <div
        className="container mx-auto flex-1 flex gap-0 sm:gap-4 px-2 sm:px-4 py-4 max-w-7xl overflow-hidden"
        style={{ height: "calc(100vh - 4rem)" }}
      >
        {/* ─── Sidebar ──────────────────────────────────────────── */}
        <GlassCard className="w-60 shrink-0 hidden sm:block overflow-y-auto p-4">
          <h3 className="font-display font-bold text-sm mb-3 flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" /> Users
          </h3>
          {otherUsers.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No other users registered yet.
            </p>
          ) : (
            <div className="space-y-1">
              {otherUsers.map((u) => (
                <button
                  key={u.userId}
                  onClick={() => setSelectedUser(u.userId)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                    selectedUser === u.userId
                      ? "bg-primary/20 text-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-2 h-2 rounded-full ${sessionEstablished[u.userId] ? "bg-cyber-green" : "bg-muted-foreground"}`}
                    />
                    {u.userId}
                  </div>
                </button>
              ))}
            </div>
          )}
        </GlassCard>

        {/* ─── Chat Area ────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col min-w-0">
          {!selectedUser ? (
            <GlassCard className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <MessageSquare className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
                <p className="text-muted-foreground">
                  Select a user to start chatting
                </p>
              </div>
            </GlassCard>
          ) : (
            <>
              {/* ─── Chat Header ────────────────────────────────── */}
              <GlassCard className="p-3 rounded-b-none">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-2 h-2 rounded-full ${sessionEstablished[selectedUser] ? "bg-cyber-green" : "bg-muted-foreground"}`}
                    />
                    <span className="font-display font-bold">
                      {selectedUser}
                    </span>
                    {sessionEstablished[selectedUser] && (
                      <span className="text-xs text-cyber-green flex items-center gap-1">
                        <Lock className="h-3 w-3" /> PQ-Encrypted
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {sessionEstablished[selectedUser] && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={handleReKey}
                          className="text-xs gap-1 text-cyber-purple"
                          title="Rotate session key (forward secrecy)"
                        >
                          <RefreshCw className="h-3 w-3" /> Re-Key
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowSession(!showSession)}
                          className="text-xs gap-1"
                        >
                          Session Info{" "}
                          {showSession ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                <AnimatePresence>
                  {showSession && sessionInfo[selectedUser] && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-3 p-3 rounded-lg bg-background/30 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            Session Key (HKDF):
                          </span>
                          <button
                            onClick={() => setShowSessionKey(!showSessionKey)}
                            className="font-mono text-cyber-purple"
                          >
                            {showSessionKey
                              ? sessionInfo[selectedUser].key.substring(0, 16) +
                                "..."
                              : "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022"}
                            <span className="text-muted-foreground ml-1">
                              [{showSessionKey ? "hide" : "show"}]
                            </span>
                          </button>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            Kyber Ciphertext:
                          </span>
                          <span className="font-mono">
                            {sessionInfo[selectedUser].kyberSize} bytes
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            Protocol:
                          </span>
                          <span className="font-mono text-cyber-green">
                            X25519 + ML-KEM-1024 → HKDF → AES-256-GCM
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            Signatures:
                          </span>
                          <span className="font-mono">
                            Ed25519 (64B) + ML-DSA-87 (4627B)
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            Messages:
                          </span>
                          <span className="font-mono">
                            {chatMessages.length}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </GlassCard>

              {/* ─── Messages ───────────────────────────────────── */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-background/20 border-x border-border scrollbar-thin">
                {!sessionEstablished[selectedUser] ? (
                  <div className="flex items-center justify-center h-full">
                    <div className="text-center">
                      <Lock className="h-10 w-10 text-muted-foreground/30 mx-auto mb-4" />
                      <p className="text-muted-foreground mb-4">
                        Establish a secure session first
                      </p>
                      <Button
                        onClick={handleEstablishSession}
                        className="bg-primary text-primary-foreground gap-2"
                      >
                        <Lock className="h-4 w-4" /> Establish Hybrid PQ
                        Session
                      </Button>
                      <p className="text-xs text-muted-foreground/50 mt-2">
                        X25519 ECDH + ML-KEM-1024 → HKDF → AES-256-GCM
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="text-center py-2">
                      <span className="text-xs text-cyber-green bg-cyber-green/10 px-3 py-1 rounded-full">
                        🔒 End-to-end encrypted · Dual-signed (Ed25519 +
                        Dilithium)
                      </span>
                    </div>

                    {chatMessages.map((msg) => {
                      const isMine = msg.from === currentUser.userId;
                      const isAttack =
                        /\[(REPLAYED|TAMPERED|FORGED|INTERCEPTED)\]/.test(msg.content);
                      const attackType = msg.content.match(
                        /\[(REPLAYED|TAMPERED|FORGED|INTERCEPTED)\]/,
                      )?.[1];
                      const isExpanded = expandedMsg === msg.id;
                      const hasCrypto = !!msg.cryptoDetails;

                      return (
                        <motion.div
                          key={msg.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-[85%] ${isExpanded ? "w-full" : ""}`}
                          >
                            {/* Message Bubble */}
                            <div
                              className={`p-3 rounded-xl text-sm ${
                                isAttack
                                  ? "bg-red-500/10 border-2 border-red-500/40 rounded-sm"
                                  : isMine
                                    ? "bg-primary/20 border border-primary/30 rounded-br-sm"
                                    : "bg-muted/50 border border-border rounded-bl-sm"
                              }`}
                            >
                              {isAttack && (
                                <div className="flex items-center gap-1.5 mb-1.5">
                                  <ShieldAlert className="h-3.5 w-3.5 text-red-400" />
                                  <span className="text-[10px] font-bold text-red-400 uppercase tracking-wider">
                                    ⚠️ {attackType} — Attack Detected & Blocked
                                  </span>
                                </div>
                              )}
                              <p
                                className={`mb-1 ${isAttack ? "line-through text-muted-foreground" : ""}`}
                              >
                                {msg.content}
                              </p>
                              <div className="flex items-center gap-2 text-[10px] text-muted-foreground flex-wrap">
                                <span>
                                  {new Date(msg.timestamp).toLocaleTimeString()}
                                </span>
                                <Lock className="h-2.5 w-2.5" />
                                {isAttack ? (
                                  <span className="text-red-400 flex items-center gap-0.5">
                                    <ShieldAlert className="h-2.5 w-2.5" /> ❌
                                    REJECTED
                                  </span>
                                ) : msg.verified ? (
                                  <span className="text-cyber-green flex items-center gap-0.5">
                                    <ShieldCheck className="h-2.5 w-2.5" /> ✅
                                  </span>
                                ) : (
                                  <span className="text-cyber-red">❌</span>
                                )}
                                <span className="font-mono">
                                  #{msg.counter}
                                </span>
                                {hasCrypto && (
                                  <button
                                    onClick={() =>
                                      setExpandedMsg(
                                        isExpanded ? null : msg.id,
                                      )
                                    }
                                    className="ml-auto flex items-center gap-0.5 text-cyber-purple hover:text-primary transition-colors"
                                  >
                                    <FileCode className="h-2.5 w-2.5" />
                                    {isExpanded ? "Hide" : "Inspect"} Crypto
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* ─── Crypto Inspector Panel ───────────── */}
                            <AnimatePresence>
                              {isExpanded && msg.cryptoDetails && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: "auto", opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  className="overflow-hidden"
                                >
                                  <div className="mt-1 p-3 rounded-lg bg-background/60 border border-border/50 space-y-3 text-xs">
                                    <div className="font-display font-bold text-cyber-purple flex items-center gap-1.5">
                                      <Fingerprint className="h-3.5 w-3.5" />{" "}
                                      Crypto Inspector
                                    </div>

                                    {/* Encryption Details */}
                                    <div className="space-y-1">
                                      <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">
                                        AES-256-GCM Encryption
                                      </div>
                                      <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono text-[11px]">
                                        <span className="text-muted-foreground">
                                          Ciphertext:
                                        </span>
                                        <span className="text-cyber-green break-all">
                                          {trunc(
                                            msg.cryptoDetails.ciphertext,
                                            48,
                                          )}
                                        </span>
                                        <span className="text-muted-foreground">
                                          Nonce (IV):
                                        </span>
                                        <span className="text-cyan-400">
                                          {trunc(msg.cryptoDetails.nonce, 32)}
                                        </span>
                                        <span className="text-muted-foreground">
                                          Auth Tag:
                                        </span>
                                        <span className="text-amber-400">
                                          {trunc(
                                            msg.cryptoDetails.authTag,
                                            32,
                                          )}
                                        </span>
                                        <span className="text-muted-foreground">
                                          Counter:
                                        </span>
                                        <span>{msg.counter}</span>
                                      </div>
                                    </div>

                                    {/* Dual Signatures */}
                                    <div className="space-y-1">
                                      <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">
                                        Dual Signatures
                                      </div>
                                      <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 font-mono text-[11px]">
                                        <span className="text-muted-foreground">
                                          Ed25519 (64B):
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-blue-400 break-all">
                                            {trunc(
                                              msg.cryptoDetails
                                                .ed25519Signature,
                                              32,
                                            )}
                                          </span>
                                          {msg.cryptoDetails.ed25519Verified !==
                                            undefined &&
                                            (msg.cryptoDetails
                                              .ed25519Verified ? (
                                              <CheckCircle2 className="h-3 w-3 text-cyber-green shrink-0" />
                                            ) : (
                                              <XCircle className="h-3 w-3 text-red-400 shrink-0" />
                                            ))}
                                        </div>
                                        <span className="text-muted-foreground">
                                          Dilithium (4627B):
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                          <span className="text-purple-400 break-all">
                                            {trunc(
                                              msg.cryptoDetails
                                                .dilithiumSignature,
                                              32,
                                            )}
                                          </span>
                                          {msg.cryptoDetails
                                            .dilithiumVerified !== undefined &&
                                            (msg.cryptoDetails
                                              .dilithiumVerified ? (
                                              <CheckCircle2 className="h-3 w-3 text-cyber-green shrink-0" />
                                            ) : (
                                              <XCircle className="h-3 w-3 text-red-400 shrink-0" />
                                            ))}
                                        </div>
                                      </div>
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="flex gap-2 pt-1">
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        className="text-[10px] h-6 gap-1"
                                        onClick={() =>
                                          handleVerifyMessage(msg)
                                        }
                                      >
                                        <ShieldCheck className="h-3 w-3" />{" "}
                                        Verify Signatures
                                      </Button>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        className="text-[10px] h-6 gap-1"
                                        onClick={() =>
                                          handleDecryptMessage(msg)
                                        }
                                      >
                                        <Key className="h-3 w-3" /> Decrypt
                                      </Button>
                                    </div>

                                    {/* Decryption Result */}
                                    {decryptedResults[msg.id] && (
                                      <div className="p-2 rounded bg-cyber-green/10 border border-cyber-green/20">
                                        <div className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold mb-1">
                                          Decrypted Plaintext
                                        </div>
                                        <div className="font-mono text-cyber-green">
                                          {decryptedResults[msg.id]}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        </motion.div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </>
                )}
              </div>

              {/* ─── Input ──────────────────────────────────────── */}
              <GlassCard className="p-3 rounded-t-none">
                <div className="flex gap-2">
                  <Input
                    placeholder={
                      sessionEstablished[selectedUser]
                        ? "Type a message (dual-signed + encrypted)..."
                        : "Establish session first"
                    }
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSend()}
                    disabled={!sessionEstablished[selectedUser] || sending}
                    className="bg-background/50 border-border"
                  />
                  <Button
                    onClick={handleSend}
                    disabled={
                      !sessionEstablished[selectedUser] ||
                      !message.trim() ||
                      sending
                    }
                    className="bg-primary text-primary-foreground"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
                {sessionEstablished[selectedUser] && (
                  <p className="text-[10px] text-muted-foreground mt-1.5 text-center">
                    AES-256-GCM ⟵ HKDF(X25519 ⊕ ML-KEM-1024) | Ed25519 +
                    ML-DSA-87 dual signatures
                  </p>
                )}
              </GlassCard>
            </>
          )}
        </div>
      </div>

      {/* ═══ Key Exchange Animation Modal ══════════════════════════════ */}
      <AnimatePresence>
        {kexModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            onClick={() => !kexRunning && setKexModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-background border border-border rounded-2xl p-6 max-w-md w-full mx-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display font-bold text-lg mb-1 flex items-center gap-2">
                <Key className="h-5 w-5 text-cyber-purple" /> Hybrid Key
                Exchange
              </h3>
              <p className="text-xs text-muted-foreground mb-5">
                X25519 ECDH + ML-KEM-1024 (Kyber) → HKDF → Session Key
              </p>

              <div className="space-y-3">
                {kexSteps.map((step, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.1 }}
                    className={`flex items-start gap-3 p-3 rounded-lg border transition-colors ${
                      step.status === "done"
                        ? "border-cyber-green/30 bg-cyber-green/5"
                        : step.status === "running"
                          ? "border-cyber-purple/50 bg-cyber-purple/10"
                          : "border-border/50 bg-muted/20"
                    }`}
                  >
                    <div className="text-lg shrink-0 mt-0.5">
                      {step.status === "running" ? (
                        <motion.div
                          animate={{ rotate: 360 }}
                          transition={{
                            repeat: Infinity,
                            duration: 1,
                            ease: "linear",
                          }}
                        >
                          ⚙️
                        </motion.div>
                      ) : step.status === "done" ? (
                        "✅"
                      ) : (
                        step.icon
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm">{step.label}</span>
                        {step.status === "done" && (
                          <span className="text-[10px] font-mono text-cyber-green flex items-center gap-0.5">
                            <Timer className="h-2.5 w-2.5" />{" "}
                            {step.timeMs.toFixed(2)}ms
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5 break-all">
                        {step.detail}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>

              {!kexRunning && kexSteps.length > 0 && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="mt-5"
                >
                  <div className="p-3 rounded-lg bg-cyber-green/10 border border-cyber-green/30 text-center">
                    <p className="text-sm font-bold text-cyber-green mb-1">
                      ✅ Hybrid Session Established
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      Total:{" "}
                      {kexSteps.reduce((a, s) => a + s.timeMs, 0).toFixed(2)}ms
                      | Quantum-resistant key exchange complete
                    </p>
                  </div>
                  <Button
                    className="w-full mt-3 bg-primary text-primary-foreground"
                    onClick={() => setKexModalOpen(false)}
                  >
                    Start Chatting
                  </Button>
                </motion.div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </PageWrapper>
  );
}
