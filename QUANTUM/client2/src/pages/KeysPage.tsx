import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { PageWrapper } from "@/components/PageWrapper";
import { GlassCard } from "@/components/GlassCard";
import { Button } from "@/components/ui/button";
import { getState } from "@/lib/store";
import { fingerprint } from "@/lib/crypto";
import { toast } from "sonner";
import { Key, Lock, Shield, Copy, Download, RefreshCw } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend,
} from "recharts";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

const keySizeComparison = [
  { name: "RSA-2048", publicKey: 256, color: "hsl(0, 70%, 55%)" },
  { name: "X25519", publicKey: 32, color: "hsl(220, 90%, 60%)" },
  { name: "Kyber-1024", publicKey: 1568, color: "hsl(260, 60%, 55%)" },
];

const sigSizeComparison = [
  { name: "RSA-2048", signature: 256, color: "hsl(0, 70%, 55%)" },
  { name: "Ed25519", signature: 64, color: "hsl(150, 70%, 50%)" },
  { name: "Dilithium", signature: 4627, color: "hsl(260, 60%, 55%)" },
];

export default function KeysPage() {
  const [state, setState2] = useState(getState());
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [showRegenDialog, setShowRegenDialog] = useState(false);

  useEffect(() => {
    const handler = () => setState2(getState());
    window.addEventListener("app-state-change", handler);
    return () => window.removeEventListener("app-state-change", handler);
  }, []);

  const currentUser = state.currentUser;

  if (!currentUser) {
    return (
      <PageWrapper>
        <div className="container mx-auto px-4 py-20 text-center">
          <GlassCard className="max-w-md mx-auto">
            <h2 className="text-xl font-bold font-display mb-4">Not Registered</h2>
            <p className="text-muted-foreground mb-4">Register first to view keys.</p>
            <Button onClick={() => window.location.href = "/register"} className="bg-primary text-primary-foreground">Register</Button>
          </GlassCard>
        </div>
      </PageWrapper>
    );
  }

  const keyCards = [
    {
      id: "x25519",
      name: "X25519",
      icon: Lock,
      desc: "Elliptic Curve Diffie-Hellman Key Exchange",
      info: "Used for classical key exchange. Combined with Kyber for hybrid key encapsulation.",
      publicKey: currentUser.keys.x25519.publicKey,
      size: currentUser.keys.x25519.keySize,
      color: "text-cyber-blue",
      bg: "bg-cyber-blue/10",
    },
    {
      id: "ed25519",
      name: "Ed25519",
      icon: Shield,
      desc: "Edwards-curve Digital Signature Algorithm",
      info: "Classical digital signature providing authentication and non-repudiation.",
      publicKey: currentUser.keys.ed25519.publicKey,
      size: currentUser.keys.ed25519.keySize,
      color: "text-cyber-green",
      bg: "bg-cyber-green/10",
    },
    {
      id: "dilithium",
      name: "ML-DSA-87 (Dilithium)",
      icon: Key,
      desc: "Post-Quantum Digital Signature (NIST FIPS 204)",
      info: "Lattice-based signature scheme resistant to quantum computer attacks.",
      publicKey: currentUser.keys.dilithium.publicKey,
      size: currentUser.keys.dilithium.keySize,
      color: "text-cyber-purple",
      bg: "bg-cyber-purple/10",
    },
  ];

  const copyKey = (key: string) => {
    navigator.clipboard.writeText(key);
    toast.success("Key copied!");
  };

  const exportKeys = () => {
    const data = {
      userId: currentUser.userId,
      x25519: { publicKey: currentUser.keys.x25519.publicKey, size: currentUser.keys.x25519.keySize },
      ed25519: { publicKey: currentUser.keys.ed25519.publicKey, size: currentUser.keys.ed25519.keySize },
      dilithium: { publicKey: fingerprint(currentUser.keys.dilithium.publicKey), size: currentUser.keys.dilithium.keySize },
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${currentUser.userId}_keys.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Keys exported!");
  };

  return (
    <PageWrapper>
      <div className="container mx-auto max-w-5xl px-4 py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-12">
          <h1 className="text-3xl sm:text-4xl font-bold font-display mb-3">
            <span className="gradient-text">Key Management</span>
          </h1>
          <p className="text-muted-foreground">View and manage your cryptographic key pairs</p>
        </motion.div>

        {/* Action buttons */}
        <div className="flex justify-center gap-3 mb-8">
          <Button onClick={exportKeys} variant="outline" className="gap-2 border-primary/30 text-foreground">
            <Download className="h-4 w-4" /> Export JSON
          </Button>
          <Button onClick={() => setShowRegenDialog(true)} variant="outline" className="gap-2 border-cyber-orange/30 text-cyber-orange">
            <RefreshCw className="h-4 w-4" /> Regenerate
          </Button>
        </div>

        {/* Key Cards */}
        <div className="space-y-4 mb-12">
          {keyCards.map((kc, i) => (
            <motion.div key={kc.id} initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.15 }}>
              <GlassCard hover className="cursor-pointer" onClick={() => setExpandedKey(expandedKey === kc.id ? null : kc.id)}>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-lg ${kc.bg}`}>
                      <kc.icon className={`h-5 w-5 ${kc.color}`} />
                    </div>
                    <div>
                      <h3 className={`font-display font-bold ${kc.color}`}>{kc.name}</h3>
                      <p className="text-xs text-muted-foreground">{kc.desc}</p>
                      <div className="flex gap-4 mt-2 text-xs">
                        <span>Fingerprint: <code className="font-mono text-foreground">{fingerprint(kc.publicKey)}</code></span>
                        <span>Size: <code className="font-mono text-foreground">{kc.size} bytes</code></span>
                      </div>
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" onClick={(e) => { e.stopPropagation(); copyKey(kc.publicKey); }}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>

                {expandedKey === kc.id && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} className="mt-4 overflow-hidden">
                    <div className="p-3 rounded-lg bg-background/30 space-y-2">
                      <p className="text-xs text-muted-foreground">{kc.info}</p>
                      <div>
                        <span className="text-xs text-muted-foreground">Public Key (hex):</span>
                        <p className="font-mono text-[10px] text-foreground/70 break-all mt-1">
                          {kc.publicKey.substring(0, 128)}{kc.publicKey.length > 128 ? "..." : ""}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                )}
              </GlassCard>
            </motion.div>
          ))}
        </div>

        {/* Charts */}
        <div className="grid md:grid-cols-2 gap-6">
          <GlassCard>
            <h3 className="font-display font-bold mb-4 text-center">Public Key Sizes (bytes)</h3>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={keySizeComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 15%, 20%)" />
                <XAxis dataKey="name" tick={{ fill: "hsl(220, 10%, 55%)", fontSize: 11 }} />
                <YAxis tick={{ fill: "hsl(220, 10%, 55%)", fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: "hsl(230,20%,12%)", border: "1px solid hsl(230,15%,25%)", borderRadius: "8px", color: "hsl(220,20%,92%)" }} />
                <Bar dataKey="publicKey" name="Public Key" radius={[4, 4, 0, 0]}>
                  {keySizeComparison.map((e, i) => <Cell key={i} fill={e.color} fillOpacity={0.8} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </GlassCard>

          <GlassCard>
            <h3 className="font-display font-bold mb-4 text-center">Signature Sizes (bytes)</h3>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={sigSizeComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 15%, 20%)" />
                <XAxis dataKey="name" tick={{ fill: "hsl(220, 10%, 55%)", fontSize: 11 }} />
                <YAxis tick={{ fill: "hsl(220, 10%, 55%)", fontSize: 11 }} />
                <Tooltip contentStyle={{ backgroundColor: "hsl(230,20%,12%)", border: "1px solid hsl(230,15%,25%)", borderRadius: "8px", color: "hsl(220,20%,92%)" }} />
                <Bar dataKey="signature" name="Signature" radius={[4, 4, 0, 0]}>
                  {sigSizeComparison.map((e, i) => <Cell key={i} fill={e.color} fillOpacity={0.8} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </GlassCard>
        </div>
      </div>

      <Dialog open={showRegenDialog} onOpenChange={setShowRegenDialog}>
        <DialogContent className="glass-card border-border">
          <DialogHeader>
            <DialogTitle className="font-display">Regenerate Keys?</DialogTitle>
            <DialogDescription>This will generate new key pairs and invalidate all existing sessions.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRegenDialog(false)}>Cancel</Button>
            <Button className="bg-destructive text-destructive-foreground" onClick={() => { setShowRegenDialog(false); toast.info("Key regeneration would happen here"); }}>
              Regenerate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageWrapper>
  );
}
