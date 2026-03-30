import { useState } from "react";
import { motion } from "framer-motion";
import { PageWrapper } from "@/components/PageWrapper";
import { GlassCard } from "@/components/GlassCard";
import { Button } from "@/components/ui/button";
import { generateX25519, generateEd25519, generateDilithium, mockEncrypt, mockSign, mockDilithiumSign, mockKyberEncapsulate, mockECDH, benchmarkOperation } from "@/lib/crypto";
import { Zap, Play } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend,
} from "recharts";

interface BenchResult {
  name: string;
  time: number;
  category: string;
  color: string;
}

export default function BenchmarksPage() {
  const [results, setResults] = useState<BenchResult[]>([]);
  const [running, setRunning] = useState(false);

  const runBenchmarks = async () => {
    setRunning(true);
    setResults([]);

    const benchmarks: BenchResult[] = [];

    const ops: { name: string; fn: () => unknown | Promise<unknown>; category: string; color: string; iters: number }[] = [
      { name: "X25519 KeyGen", fn: generateX25519, category: "Key Generation", color: "hsl(220, 90%, 60%)", iters: 500 },
      { name: "Ed25519 KeyGen", fn: generateEd25519, category: "Key Generation", color: "hsl(150, 70%, 50%)", iters: 500 },
      { name: "Dilithium KeyGen", fn: () => generateDilithium(), category: "Key Generation", color: "hsl(260, 60%, 55%)", iters: 10 },
      { name: "AES-256-GCM Enc", fn: () => mockEncrypt("Hello world test message", ""), category: "Encryption", color: "hsl(220, 90%, 60%)", iters: 200 },
      { name: "Ed25519 Sign", fn: () => { const k = generateEd25519(); mockSign("data", k.privateKey); }, category: "Signing", color: "hsl(150, 70%, 50%)", iters: 500 },
      { name: "Dilithium Sign", fn: async () => { const k = await generateDilithium(); await mockDilithiumSign("data", k.privateKey); }, category: "Signing", color: "hsl(260, 60%, 55%)", iters: 5 },
      { name: "X25519 ECDH", fn: mockECDH, category: "Key Exchange", color: "hsl(220, 90%, 60%)", iters: 500 },
      { name: "Kyber Encaps", fn: () => mockKyberEncapsulate(), category: "Key Exchange", color: "hsl(260, 60%, 55%)", iters: 10 },
    ];

    for (const op of ops) {
      await new Promise((r) => setTimeout(r, 100));
      const time = await benchmarkOperation(op.name, op.fn as () => unknown, op.iters);
      const result = { name: op.name, time: parseFloat(time.toFixed(4)), category: op.category, color: op.color };
      benchmarks.push(result);
      setResults([...benchmarks]);
    }

    setRunning(false);
  };

  const overheadData = results.length > 0 ? [
    { name: "Classical Only", time: results.filter(r => !r.name.includes("Dilithium") && !r.name.includes("Kyber")).reduce((a, b) => a + b.time, 0), color: "hsl(220, 90%, 60%)" },
    { name: "Post-Quantum Only", time: results.filter(r => r.name.includes("Dilithium") || r.name.includes("Kyber")).reduce((a, b) => a + b.time, 0), color: "hsl(260, 60%, 55%)" },
    { name: "Hybrid (Both)", time: results.reduce((a, b) => a + b.time, 0), color: "hsl(330, 70%, 60%)" },
  ] : [];

  return (
    <PageWrapper>
      <div className="container mx-auto max-w-5xl px-4 py-8">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-12">
          <h1 className="text-3xl sm:text-4xl font-bold font-display mb-3">
            <span className="gradient-text">Performance Benchmarks</span>
          </h1>
          <p className="text-muted-foreground">Measure cryptographic operation performance</p>
        </motion.div>

        <div className="text-center mb-8">
          <Button
            onClick={runBenchmarks}
            disabled={running}
            size="lg"
            className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2"
          >
            {running ? (
              <><span className="animate-spin">⚡</span> Running...</>
            ) : (
              <><Play className="h-4 w-4" /> Run Benchmarks</>
            )}
          </Button>
        </div>

        {results.length > 0 && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8">
            {/* Main Chart */}
            <GlassCard>
              <h3 className="font-display font-bold mb-4 flex items-center gap-2">
                <Zap className="h-4 w-4 text-primary" /> Operation Times (ms)
              </h3>
              <ResponsiveContainer width="100%" height={350}>
                <BarChart data={results} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 15%, 20%)" />
                  <XAxis dataKey="name" tick={{ fill: "hsl(220, 10%, 55%)", fontSize: 10 }} angle={-20} textAnchor="end" height={60} />
                  <YAxis tick={{ fill: "hsl(220, 10%, 55%)", fontSize: 11 }} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(230,20%,12%)", border: "1px solid hsl(230,15%,25%)", borderRadius: "8px", color: "hsl(220,20%,92%)" }} />
                  <Bar dataKey="time" name="Time (ms)" radius={[4, 4, 0, 0]}>
                    {results.map((e, i) => <Cell key={i} fill={e.color} fillOpacity={0.8} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </GlassCard>

            {/* Results Table */}
            <GlassCard>
              <h3 className="font-display font-bold mb-4">Detailed Results</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left p-3 font-display">Operation</th>
                      <th className="text-left p-3 font-display">Category</th>
                      <th className="text-right p-3 font-display">Time (ms)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((r) => (
                      <tr key={r.name} className="border-b border-border/50 last:border-0">
                        <td className="p-3 font-mono text-xs">{r.name}</td>
                        <td className="p-3 text-muted-foreground">{r.category}</td>
                        <td className="p-3 text-right font-mono" style={{ color: r.color }}>{r.time.toFixed(4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlassCard>

            {/* Overhead Comparison */}
            {overheadData.length > 0 && (
              <GlassCard>
                <h3 className="font-display font-bold mb-4">Classical vs Post-Quantum Overhead</h3>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={overheadData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(230, 15%, 20%)" />
                    <XAxis dataKey="name" tick={{ fill: "hsl(220, 10%, 55%)", fontSize: 11 }} />
                    <YAxis tick={{ fill: "hsl(220, 10%, 55%)", fontSize: 11 }} />
                    <Tooltip contentStyle={{ backgroundColor: "hsl(230,20%,12%)", border: "1px solid hsl(230,15%,25%)", borderRadius: "8px", color: "hsl(220,20%,92%)" }} />
                    <Bar dataKey="time" name="Total Time (ms)" radius={[4, 4, 0, 0]}>
                      {overheadData.map((e, i) => <Cell key={i} fill={e.color} fillOpacity={0.8} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </GlassCard>
            )}
          </motion.div>
        )}

        {results.length === 0 && !running && (
          <GlassCard className="text-center py-16">
            <Zap className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <p className="text-muted-foreground">Click "Run Benchmarks" to measure cryptographic operation times</p>
          </GlassCard>
        )}
      </div>
    </PageWrapper>
  );
}
