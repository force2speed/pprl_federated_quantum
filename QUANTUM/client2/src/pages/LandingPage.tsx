import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { ParticleBackground } from "@/components/ParticleBackground";
import { GlassCard } from "@/components/GlassCard";
import { Shield, Lock, Zap, ArrowRight, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
} from "recharts";

const keySizeData = [
  { name: "RSA-2048", publicKey: 256, signature: 256, fill: "hsl(0, 70%, 55%)" },
  { name: "X25519", publicKey: 32, signature: 0, fill: "hsl(220, 90%, 60%)" },
  { name: "Ed25519", publicKey: 32, signature: 64, fill: "hsl(150, 70%, 50%)" },
  { name: "Kyber-1024", publicKey: 1568, signature: 0, fill: "hsl(260, 60%, 55%)" },
  { name: "Dilithium", publicKey: 2592, signature: 4627, fill: "hsl(330, 70%, 60%)" },
];

const comparisonData = [
  { category: "Key Exchange", classical: "ECDH (X25519)", postQuantum: "Kyber-1024 (ML-KEM)", status: "Hybrid" },
  { category: "Digital Signature", classical: "Ed25519", postQuantum: "Dilithium (ML-DSA-87)", status: "Dual" },
  { category: "Encryption", classical: "AES-256-GCM", postQuantum: "AES-256-GCM", status: "Quantum-Safe" },
  { category: "Key Derivation", classical: "HKDF-SHA256", postQuantum: "HKDF-SHA256", status: "Quantum-Safe" },
];

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.15 } },
};
const item = {
  hidden: { opacity: 0, y: 30 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5 } },
};

export default function LandingPage() {
  return (
    <div className="min-h-screen relative overflow-hidden">
      <ParticleBackground />

      {/* Hero */}
      <section className="relative z-10 flex flex-col items-center justify-center min-h-screen px-4 text-center">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", duration: 0.8 }}
          className="mb-8"
        >
          <div className="w-20 h-20 rounded-2xl bg-primary/20 flex items-center justify-center cyber-glow mx-auto">
            <Shield className="h-10 w-10 text-primary" />
          </div>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.6 }}
          className="text-4xl sm:text-6xl lg:text-7xl font-bold font-display leading-tight mb-6 max-w-4xl"
        >
          <span className="gradient-text">Post-Quantum</span>
          <br />
          Secure Messaging
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.5 }}
          className="text-lg sm:text-xl text-muted-foreground max-w-2xl mb-4"
        >
          Hybrid Cryptography: X25519 + Kyber-1024 | Ed25519 + Dilithium
        </motion.p>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.5 }}
          className="text-sm text-muted-foreground/70 font-mono mb-10"
        >
          NIST FIPS 203 & 204 Compliant · End-to-End Encrypted · Zero-Knowledge Server
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.5 }}
          className="flex gap-4"
        >
          <Link to="/register">
            <Button size="lg" className="bg-primary hover:bg-primary/90 gap-2 font-semibold text-primary-foreground">
              Get Started <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link to="/about">
            <Button size="lg" variant="outline" className="border-primary/30 text-foreground hover:bg-primary/10">
              How It Works
            </Button>
          </Link>
        </motion.div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 1.2 }}
          className="absolute bottom-8 animate-bounce"
        >
          <div className="w-6 h-10 rounded-full border-2 border-muted-foreground/30 flex items-start justify-center p-1">
            <div className="w-1.5 h-3 rounded-full bg-muted-foreground/50" />
          </div>
        </motion.div>
      </section>

      {/* Why Post-Quantum */}
      <section className="relative z-10 py-24 px-4">
        <div className="container mx-auto max-w-6xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="text-center mb-16"
          >
            <h2 className="text-3xl sm:text-4xl font-bold font-display mb-4">
              Why <span className="gradient-text">Post-Quantum?</span>
            </h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              Quantum computers threaten to break the cryptography that secures our digital world.
            </p>
          </motion.div>

          <motion.div
            variants={container}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true }}
            className="grid md:grid-cols-3 gap-6"
          >
            {[
              {
                icon: AlertTriangle,
                title: "Quantum Threat",
                desc: "Shor's algorithm can break RSA and ECC in polynomial time on a quantum computer. Harvest-now-decrypt-later attacks are already happening.",
                color: "text-cyber-red",
              },
              {
                icon: Lock,
                title: "Hybrid Approach",
                desc: "We combine classical (X25519, Ed25519) with post-quantum (Kyber, Dilithium) algorithms. If one breaks, the other still protects you.",
                color: "text-cyber-blue",
              },
              {
                icon: Zap,
                title: "NIST Standardized",
                desc: "Using NIST FIPS 203 (ML-KEM/Kyber) and FIPS 204 (ML-DSA/Dilithium) — the finalized post-quantum standards.",
                color: "text-cyber-green",
              },
            ].map((card) => (
              <motion.div key={card.title} variants={item}>
                <GlassCard hover className="h-full">
                  <card.icon className={`h-8 w-8 ${card.color} mb-4`} />
                  <h3 className="text-xl font-bold font-display mb-3">{card.title}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">{card.desc}</p>
                </GlassCard>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Algorithm Comparison Table */}
      <section className="relative z-10 py-24 px-4">
        <div className="container mx-auto max-w-4xl">
          <motion.h2
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-3xl font-bold font-display text-center mb-12"
          >
            Algorithm Comparison
          </motion.h2>

          <GlassCard className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left p-4 font-display">Category</th>
                    <th className="text-left p-4 font-display text-cyber-blue">Classical</th>
                    <th className="text-left p-4 font-display text-cyber-purple">Post-Quantum</th>
                    <th className="text-left p-4 font-display">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisonData.map((row) => (
                    <tr key={row.category} className="border-b border-border/50 last:border-0">
                      <td className="p-4 font-medium">{row.category}</td>
                      <td className="p-4 font-mono text-xs text-cyber-blue">{row.classical}</td>
                      <td className="p-4 font-mono text-xs text-cyber-purple">{row.postQuantum}</td>
                      <td className="p-4">
                        <span className="px-2 py-1 rounded-full text-xs font-medium bg-cyber-green/10 text-cyber-green">
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </div>
      </section>

      {/* Key Sizes Chart */}
      <section className="relative z-10 py-24 px-4">
        <div className="container mx-auto max-w-4xl">
          <motion.h2
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-3xl font-bold font-display text-center mb-4"
          >
            Key & Signature Sizes
          </motion.h2>
          <p className="text-center text-muted-foreground mb-12">Size comparison in bytes</p>

          <GlassCard>
            <ResponsiveContainer width="100%" height={350}>
              <BarChart data={keySizeData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 15%, 20%)" />
                <XAxis dataKey="name" tick={{ fill: "hsl(220, 10%, 55%)", fontSize: 12 }} />
                <YAxis tick={{ fill: "hsl(220, 10%, 55%)", fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(230, 20%, 12%)",
                    border: "1px solid hsl(230, 15%, 25%)",
                    borderRadius: "8px",
                    color: "hsl(220, 20%, 92%)",
                  }}
                />
                <Bar dataKey="publicKey" name="Public Key (bytes)" radius={[4, 4, 0, 0]}>
                  {keySizeData.map((entry, i) => (
                    <Cell key={i} fill={entry.fill} fillOpacity={0.8} />
                  ))}
                </Bar>
                <Bar dataKey="signature" name="Signature (bytes)" radius={[4, 4, 0, 0]}>
                  {keySizeData.map((entry, i) => (
                    <Cell key={i} fill={entry.fill} fillOpacity={0.4} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </GlassCard>
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-border py-12 px-4">
        <div className="container mx-auto max-w-4xl text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <Shield className="h-5 w-5 text-primary" />
            <span className="font-display font-bold gradient-text">PQ-Secure Messaging</span>
          </div>
          <p className="text-muted-foreground text-sm mb-2">
            A Post-Quantum Cryptography Research Project
          </p>
          <p className="text-muted-foreground/50 text-xs">
            Built with X25519 · Ed25519 · ML-KEM (Kyber-1024) · ML-DSA (Dilithium) · AES-256-GCM
          </p>
        </div>
      </footer>
    </div>
  );
}
