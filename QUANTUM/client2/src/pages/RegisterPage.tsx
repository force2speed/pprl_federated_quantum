import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import { PageWrapper } from "@/components/PageWrapper";
import { GlassCard } from "@/components/GlassCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { generateAllKeys, fingerprint, KeySet } from "@/lib/crypto";
import { getState, setState, AppUser } from "@/lib/store";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Key, Shield, Lock, UserPlus, Check, Copy, Users } from "lucide-react";

export default function RegisterPage() {
  const [username, setUsername] = useState("");
  const [keys, setKeys] = useState<KeySet | null>(null);
  const [generating, setGenerating] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [step, setStep] = useState(0); // 0=input, 1=keys generated, 2=registered
  const [registeredUsers, setRegisteredUsers] = useState<AppUser[]>([]);
  const [serverOnline, setServerOnline] = useState(false);
  const navigate = useNavigate();

  const fetchUsers = async () => {
    const localState = getState();
    const localUsers = localState.registeredUsers;
    let serverOnlineNow = false;

    // Try fetching from server
    try {
      const serverUsers = await api.listUsers();
      if (Array.isArray(serverUsers)) {
        serverOnlineNow = true;
        setServerOnline(true);

        // Build a merged list: start with local users, add any server-only users
        const mergedMap = new Map<string, AppUser>();

        // Add all local users first (they have private keys)
        for (const lu of localUsers) {
          mergedMap.set(lu.userId, lu);
        }

        // Add server users that we don't have locally
        for (const su of serverUsers) {
          if (!mergedMap.has(su.userId)) {
            mergedMap.set(su.userId, {
              userId: su.userId,
              keys: {
                x25519: { publicKey: su.x25519PublicKey, privateKey: "", algorithm: "X25519", keySize: 32 },
                ed25519: { publicKey: su.ed25519PublicKey, privateKey: "", algorithm: "Ed25519", keySize: 32 },
                dilithium: { publicKey: su.dilithiumPublicKey, privateKey: "", algorithm: "ML-DSA-87 (Dilithium)", keySize: su.dilithiumPublicKey.length / 2 },
                kyber: { publicKey: su.kyberPublicKey, privateKey: "", algorithm: "ML-KEM-1024 (Kyber)", keySize: su.kyberPublicKey.length / 2 },
              },
              registeredAt: su.registeredAt,
            });
          }
        }

        const merged = Array.from(mergedMap.values());
        setRegisteredUsers(merged);
        setState((s) => ({ ...s, registeredUsers: merged }));
        return;
      }
    } catch {
      // Server not available
    }

    // Fallback: just use local data
    if (!serverOnlineNow) {
      setRegisteredUsers(localUsers);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleGenerate = async () => {
    if (!username.trim()) {
      toast.error("Please enter a username");
      return;
    }
    setGenerating(true);
    try {
      const k = await generateAllKeys();
      setKeys(k);
      setStep(1);
      toast.success("Key pairs generated successfully!");
    } catch (err) {
      toast.error("Key generation failed: " + (err as Error).message);
    } finally {
      setGenerating(false);
    }
  };

  const handleRegister = async () => {
    if (!keys) return;
    setRegistering(true);

    try {
      const result = await api.registerKeys({
        userId: username,
        x25519PublicKey: keys.x25519.publicKey,
        ed25519PublicKey: keys.ed25519.publicKey,
        dilithiumPublicKey: keys.dilithium.publicKey,
        kyberPublicKey: keys.kyber.publicKey,
      });
      if (result.success) {
        toast.success("Keys registered on server!");
      }
    } catch {
      toast.warning("Server offline — keys saved locally only");
    }

    const user: AppUser = {
      userId: username,
      keys,
      registeredAt: new Date().toISOString(),
    };

    setState((s) => ({
      ...s,
      currentUser: user,
      registeredUsers: [...s.registeredUsers.filter((u) => u.userId !== username), user],
    }));

    setStep(2);
    setRegistering(false);
    await fetchUsers(); // Refresh from server
    toast.success("Registered successfully!");
  };

  const handleRegisterAnother = () => {
    setUsername("");
    setKeys(null);
    setStep(0);
    fetchUsers(); // Refresh user list
  };

  const copyKey = (key: string) => {
    navigator.clipboard.writeText(key);
    toast.success("Copied to clipboard!");
  };

  const keyCards = keys
    ? [
        {
          name: "X25519",
          icon: Lock,
          desc: "Elliptic Curve Key Exchange",
          publicKey: keys.x25519.publicKey,
          size: keys.x25519.keySize,
          color: "text-cyber-blue",
          bg: "bg-cyber-blue/10",
        },
        {
          name: "Ed25519",
          icon: Shield,
          desc: "Classical Digital Signature",
          publicKey: keys.ed25519.publicKey,
          size: keys.ed25519.keySize,
          color: "text-cyber-green",
          bg: "bg-cyber-green/10",
        },
        {
          name: "ML-DSA-87 (Dilithium)",
          icon: Key,
          desc: "Post-Quantum Digital Signature",
          publicKey: keys.dilithium.publicKey,
          size: keys.dilithium.keySize,
          color: "text-cyber-purple",
          bg: "bg-cyber-purple/10",
        },
        {
          name: "ML-KEM-1024 (Kyber)",
          icon: Lock,
          desc: "Post-Quantum Key Encapsulation",
          publicKey: keys.kyber.publicKey,
          size: keys.kyber.keySize,
          color: "text-cyber-blue",
          bg: "bg-cyber-blue/10",
        },
      ]
    : [];

  return (
    <PageWrapper>
      <div className="container mx-auto max-w-4xl px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-12"
        >
          <h1 className="text-3xl sm:text-4xl font-bold font-display mb-3">
            <span className="gradient-text">User Registration</span>
          </h1>
          <p className="text-muted-foreground">Generate cryptographic key pairs and register</p>
        </motion.div>

        {/* Username Input */}
        <GlassCard className="max-w-md mx-auto mb-8">
          <div className="flex gap-3">
            <Input
              placeholder="Enter username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={step > 0}
              className="bg-background/50 border-border"
            />
            <Button
              onClick={handleGenerate}
              disabled={generating || step > 0}
              className="bg-primary text-primary-foreground hover:bg-primary/90 whitespace-nowrap"
            >
              {generating ? "Generating..." : "Generate Keys"}
            </Button>
          </div>
        </GlassCard>

        {/* Generated Keys */}
        <AnimatePresence>
          {step >= 1 && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              className="space-y-4 mb-8"
            >
              {keyCards.map((kc, i) => (
                <motion.div
                  key={kc.name}
                  initial={{ opacity: 0, x: -40 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.2 }}
                >
                  <GlassCard hover>
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className={`p-2 rounded-lg ${kc.bg}`}>
                          <kc.icon className={`h-5 w-5 ${kc.color}`} />
                        </div>
                        <div className="min-w-0">
                          <h3 className={`font-display font-bold ${kc.color}`}>{kc.name}</h3>
                          <p className="text-xs text-muted-foreground mb-2">{kc.desc}</p>
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs text-muted-foreground">Fingerprint:</span>
                            <code className="text-xs font-mono text-foreground">{fingerprint(kc.publicKey)}</code>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">Key size:</span>
                            <span className="text-xs font-mono text-foreground">{kc.size} bytes</span>
                          </div>
                        </div>
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => copyKey(kc.publicKey)} className="shrink-0">
                        <Copy className="h-4 w-4" />
                      </Button>
                    </div>
                  </GlassCard>
                </motion.div>
              ))}

              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6 }}
                className="text-center pt-4"
              >
                <Button
                  size="lg"
                  onClick={handleRegister}
                  disabled={registering || step >= 2}
                  className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2"
                >
                  {step >= 2 ? (
                    <>
                      <Check className="h-4 w-4" /> Registered!
                    </>
                  ) : registering ? (
                    "Registering..."
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" /> Register Keys
                    </>
                  )}
                </Button>

                {step >= 2 && (
                  <div className="flex gap-3 mt-4 justify-center">
                    <Button
                      variant="outline"
                      onClick={handleRegisterAnother}
                      className="gap-2 border-primary/30 text-foreground"
                    >
                      <UserPlus className="h-4 w-4" /> Register Another User
                    </Button>
                    <Button
                      onClick={() => navigate("/chat")}
                      className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2"
                    >
                      Go to Chat →
                    </Button>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Registered Users */}
        {registeredUsers.length > 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}>
            <GlassCard>
              <div className="flex items-center gap-2 mb-4">
                <Users className="h-5 w-5 text-primary" />
                <h3 className="font-display font-bold">Registered Users ({registeredUsers.length})</h3>
              </div>

              {registeredUsers.length < 2 && (
                <div className="mb-4 p-3 rounded-lg bg-cyber-orange/10 border border-cyber-orange/20 text-sm text-cyber-orange">
                  ⚠️ Register at least <strong>2 users</strong> to start a secure chat session.
                </div>
              )}

              <div className="space-y-2">
                {registeredUsers.map((u) => (
                  <div key={u.userId} className="flex items-center justify-between p-3 rounded-lg bg-background/30">
                    <span className="font-medium">{u.userId}</span>
                    <span className="text-xs text-muted-foreground font-mono">
                      {new Date(u.registeredAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>

              {registeredUsers.length >= 2 && step >= 2 && (
                <div className="mt-4 text-center">
                  <Button
                    onClick={() => navigate("/chat")}
                    className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2"
                  >
                    Start Chatting →
                  </Button>
                </div>
              )}
            </GlassCard>
          </motion.div>
        )}
      </div>
    </PageWrapper>
  );
}
