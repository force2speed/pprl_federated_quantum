import { motion } from "framer-motion";
import { PageWrapper } from "@/components/PageWrapper";
import { GlassCard } from "@/components/GlassCard";
import {
  KeyRound, Server, ArrowLeftRight, Lock, Shield, Send, CheckCircle, Unlock,
  Eye, Fingerprint, UserCheck, Clock, ArrowUpRight, ShieldCheck,
} from "lucide-react";

const steps = [
  {
    step: 1,
    title: "Key Generation",
    desc: "Generate 3 key pairs: X25519 (key exchange), Ed25519 (classical signature), Dilithium (post-quantum signature)",
    icon: KeyRound,
    color: "text-cyber-blue",
    bg: "bg-cyber-blue/10",
  },
  {
    step: 2,
    title: "Key Registration",
    desc: "Public keys are registered with the server. Server stores only public keys — never private keys.",
    icon: Server,
    color: "text-cyber-green",
    bg: "bg-cyber-green/10",
  },
  {
    step: 3,
    title: "Hybrid Key Exchange",
    desc: "X25519 ECDH + Kyber-1024 KEM → Combined via HKDF-SHA256 → 256-bit session key",
    icon: ArrowLeftRight,
    color: "text-cyber-purple",
    bg: "bg-cyber-purple/10",
  },
  {
    step: 4,
    title: "Encryption",
    desc: "Message encrypted with AES-256-GCM using session key. Counter value provides replay protection.",
    icon: Lock,
    color: "text-cyber-blue",
    bg: "bg-cyber-blue/10",
  },
  {
    step: 5,
    title: "Dual Signing",
    desc: "Ciphertext signed with BOTH Ed25519 (classical) AND Dilithium (post-quantum) signatures.",
    icon: Shield,
    color: "text-cyber-orange",
    bg: "bg-cyber-orange/10",
  },
  {
    step: 6,
    title: "Server Relay",
    desc: "Server relays encrypted + signed message. Server cannot read contents (zero-knowledge).",
    icon: Send,
    color: "text-cyber-green",
    bg: "bg-cyber-green/10",
  },
  {
    step: 7,
    title: "Verification",
    desc: "Recipient verifies BOTH signatures (Ed25519 + Dilithium). Both must pass for acceptance.",
    icon: CheckCircle,
    color: "text-cyber-purple",
    bg: "bg-cyber-purple/10",
  },
  {
    step: 8,
    title: "Decryption",
    desc: "Message decrypted with AES-256-GCM using the shared session key derived from hybrid exchange.",
    icon: Unlock,
    color: "text-cyber-blue",
    bg: "bg-cyber-blue/10",
  },
];

const securityProperties = [
  { name: "Confidentiality", desc: "AES-256-GCM encryption ensures only intended recipient can read messages", icon: Eye, color: "text-cyber-blue" },
  { name: "Integrity", desc: "GCM authentication tag + dual signatures detect any message tampering", icon: Shield, color: "text-cyber-green" },
  { name: "Authentication", desc: "Ed25519 + Dilithium dual signatures verify sender identity", icon: UserCheck, color: "text-cyber-purple" },
  { name: "Non-repudiation", desc: "Digital signatures provide undeniable proof of message origin", icon: Fingerprint, color: "text-cyber-orange" },
  { name: "Freshness", desc: "Monotonic counter prevents replay of old messages", icon: Clock, color: "text-cyber-pink" },
  { name: "Forward Secrecy", desc: "Session key derivation ensures past messages stay secure if keys are compromised", icon: ArrowUpRight, color: "text-cyber-blue" },
  { name: "Post-Quantum Security", desc: "Kyber + Dilithium provide protection against quantum computer attacks", icon: ShieldCheck, color: "text-cyber-purple" },
];

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.1 } },
};
const item = {
  hidden: { opacity: 0, x: -30 },
  show: { opacity: 1, x: 0, transition: { duration: 0.4 } },
};

export default function AboutPage() {
  return (
    <PageWrapper>
      <div className="container mx-auto max-w-5xl px-4 py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-16">
          <h1 className="text-3xl sm:text-4xl font-bold font-display mb-3">
            <span className="gradient-text">How It Works</span>
          </h1>
          <p className="text-muted-foreground">Step-by-step protocol flow and security properties</p>
        </motion.div>

        {/* Protocol Flow */}
        <div className="mb-20">
          <h2 className="text-2xl font-bold font-display text-center mb-10">Protocol Flow</h2>
          <motion.div variants={container} initial="hidden" whileInView="show" viewport={{ once: true }} className="space-y-4">
            {steps.map((s, i) => (
              <motion.div key={s.step} variants={item}>
                <GlassCard hover className="flex items-start gap-4">
                  <div className="flex flex-col items-center gap-2">
                    <div className={`w-10 h-10 rounded-xl ${s.bg} flex items-center justify-center shrink-0`}>
                      <s.icon className={`h-5 w-5 ${s.color}`} />
                    </div>
                    {i < steps.length - 1 && (
                      <div className="w-px h-4 bg-border" />
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-mono text-muted-foreground">Step {s.step}</span>
                      <h3 className="font-display font-bold">{s.title}</h3>
                    </div>
                    <p className="text-sm text-muted-foreground">{s.desc}</p>
                  </div>
                </GlassCard>
              </motion.div>
            ))}
          </motion.div>
        </div>

        {/* Security Properties */}
        <div className="mb-20">
          <h2 className="text-2xl font-bold font-display text-center mb-10">Security Properties</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {securityProperties.map((prop, i) => (
              <motion.div
                key={prop.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
              >
                <GlassCard hover className="h-full">
                  <prop.icon className={`h-6 w-6 ${prop.color} mb-3`} />
                  <h3 className="font-display font-bold mb-1">{prop.name}</h3>
                  <p className="text-xs text-muted-foreground">{prop.desc}</p>
                </GlassCard>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Federated Matchmaker */}
        <div className="mb-20">
          <h2 className="text-2xl font-bold font-display text-center mb-10">Zero-Trust Semantic AI (PPRL)</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <GlassCard hover className="h-full">
              <h3 className="font-display font-bold mb-3 text-cyber-green">Federated Edge Tokenization</h3>
              <p className="text-sm text-muted-foreground">
                Raw demographic PII never leaves the hospital edge node. Records are tokenized using a Semantic Denoising Autoencoder (SDAE) into anonymous 16-Dimensional hyperspherical coordinates. The SDAE natively resists column-drops and typos through dynamic Field-Drop Augmentation.
              </p>
            </GlassCard>
            <GlassCard hover className="h-full">
              <h3 className="font-display font-bold mb-3 text-cyber-blue">Matchmaker Proxy</h3>
              <p className="text-sm text-muted-foreground">
                The centralized Python Hub (Matchmaker) remains architecturally stateless. It simply routes incoming dense AI vectors to available PyTorch nodes across the federated network.
              </p>
            </GlassCard>
            <GlassCard hover className="h-full sm:col-span-2 text-center">
              <h3 className="font-display font-bold mb-3 text-cyber-purple">Continuous Zero-Knowledge Linking</h3>
              <p className="text-sm text-muted-foreground">
                Cosine Similarities between vectors are computed purely algorithmically. If the similarity passes a robust &gt;85% threshold, records are linked automatically while the math intrinsically proves the patient identities are identical, without ever exposing the underlying demographic keys.
              </p>
            </GlassCard>
          </div>
        </div>

        {/* Technology Stack */}
        <div className="mb-20">
          <h2 className="text-2xl font-bold font-display text-center mb-10">Technology Stack</h2>
          <GlassCard>
            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              {[
                { label: "Key Exchange", value: "X25519 (Curve25519) + ML-KEM (Kyber-1024)" },
                { label: "Digital Signatures", value: "Ed25519 + ML-DSA-87 (Dilithium)" },
                { label: "Symmetric Encryption", value: "AES-256-GCM" },
                { label: "Key Derivation", value: "HKDF-SHA256" },
                { label: "Federated Matchmaker", value: "Semantic Denoising Autoencoder (SDAE)" },
                { label: "AI Framework", value: "PyTorch + Scikit-Learn TF-IDF" },
                { label: "Frontend", value: "React + TypeScript + Tailwind CSS" },
                { label: "Backend", value: "FastAPI Edge Nodes + Node.js Kyber Relay" },
                { label: "Standards", value: "NIST FIPS 203 (ML-KEM), FIPS 204 (ML-DSA)" },
                { label: "Replay Protection", value: "Monotonic counter per session" },
              ].map((t) => (
                <div key={t.label} className="flex justify-between p-3 rounded-lg bg-background/30">
                  <span className="text-muted-foreground">{t.label}</span>
                  <span className="font-mono text-xs text-foreground text-right">{t.value}</span>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>

        {/* NIST Reference */}
        <GlassCard className="text-center mb-12">
          <h3 className="font-display font-bold mb-3">NIST Post-Quantum Standards</h3>
          <p className="text-sm text-muted-foreground mb-2">
            This project implements algorithms from the NIST Post-Quantum Cryptography Standardization process.
          </p>
          <div className="flex justify-center gap-4 text-xs font-mono text-primary">
            <span>FIPS 203 (ML-KEM)</span>
            <span>•</span>
            <span>FIPS 204 (ML-DSA)</span>
          </div>
        </GlassCard>

        {/* Team */}
        <GlassCard className="text-center">
          <h3 className="font-display font-bold mb-3">Project Team</h3>
          <p className="text-sm text-muted-foreground">
            Third Year Project — Post-Quantum Secure Messaging Protocol
          </p>
          <p className="text-xs text-muted-foreground/50 mt-2">
            Department of Computer Science & Engineering
          </p>
        </GlassCard>
      </div>
    </PageWrapper>
  );
}
