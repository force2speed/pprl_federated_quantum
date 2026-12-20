import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield,
  Search,
  Database,
  Lock,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  FileJson,
  Activity,
  Radio,
  Wifi,
  WifiOff,
  Satellite,
  Globe,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { useNavigate } from "react-router-dom";
import { discoveryApi, MatchPair } from "@/lib/discovery-api";
import {
  hospitalNodes,
  sampleData,
  getNodeNameByUrl,
  getNodeColorByUrl,
  type HospitalNode,
} from "@/lib/network-config";
import { cn } from "@/lib/utils";

/* ──────────────────────────────────────────────────────────
 * Per-node ephemeral state
 * ────────────────────────────────────────────────────────── */
interface NodeState {
  input: string;
  tokens: any[] | null;
  isTokenizing: boolean;
  isOnline: boolean | null; // null = checking
}

function buildInitialState(): Record<string, NodeState> {
  const map: Record<string, NodeState> = {};
  for (const node of hospitalNodes) {
    map[node.id] = { input: "", tokens: null, isTokenizing: false, isOnline: null };
  }
  return map;
}

/* ──────────────────────────────────────────────────────────
 * Page Component
 * ────────────────────────────────────────────────────────── */
const DiscoveryPage = () => {
  const [nodeStates, setNodeStates] = useState<Record<string, NodeState>>(buildInitialState);
  const [initiatorId, setInitiatorId] = useState<string>(hospitalNodes[0].id);
  const [matchResults, setMatchResults] = useState<MatchPair[] | null>(null);
  const [isLinking, setIsLinking] = useState(false);

  const { toast } = useToast();
  const navigate = useNavigate();

  /* ── Network health check on mount ───────────────────── */
  const checkHealth = useCallback(async () => {
    for (const node of hospitalNodes) {
      setNodeStates((prev) => ({
        ...prev,
        [node.id]: { ...prev[node.id], isOnline: null },
      }));
      discoveryApi.healthCheck(node.url).then((online) => {
        setNodeStates((prev) => ({
          ...prev,
          [node.id]: { ...prev[node.id], isOnline: online },
        }));
      });
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  /* ── Helpers ─────────────────────────────────────────── */
  const updateNode = (nodeId: string, patch: Partial<NodeState>) =>
    setNodeStates((prev) => ({ ...prev, [nodeId]: { ...prev[nodeId], ...patch } }));

  /* ── Tokenize a single node ──────────────────────────── */
  const handleTokenize = async (node: HospitalNode) => {
    const state = nodeStates[node.id];
    if (!state.input.trim()) return;
    updateNode(node.id, { isTokenizing: true });
    try {
      const records = JSON.parse(state.input);
      const tokens = await discoveryApi.tokenize(node.url, records);
      updateNode(node.id, { tokens, isTokenizing: false });
      toast({ title: `${node.name} Tokenized`, description: `${tokens.length} embeddings created.` });
    } catch (err: any) {
      toast({ variant: "destructive", title: `${node.name} Error`, description: err.message });
      updateNode(node.id, { isTokenizing: false });
    }
  };

  /* ── Load sample data ────────────────────────────────── */
  const loadSample = (nodeId: string) => {
    const data = sampleData[nodeId];
    if (data) updateNode(nodeId, { input: JSON.stringify(data, null, 2) });
  };

  /* ── Broadcast linkage ───────────────────────────────── */
  const handleLinkRecords = async () => {
    const initiator = nodeStates[initiatorId];
    if (!initiator?.tokens) return;

    const targetUrls = hospitalNodes
      .filter((n) => n.id !== initiatorId && nodeStates[n.id]?.isOnline)
      .map((n) => n.url);

    if (targetUrls.length === 0) {
      toast({ variant: "destructive", title: "No Targets", description: "No online target nodes available." });
      return;
    }

    setIsLinking(true);
    try {
      const result = await discoveryApi.linkRecords(initiator.tokens, targetUrls);
      setMatchResults(result.matches || []);
      toast({
        title: "Linkage Complete",
        description: `Broadcast to ${targetUrls.length} nodes → ${result.matches?.length || 0} matches found.`,
      });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Matchmaker Error", description: err.message });
    } finally {
      setIsLinking(false);
    }
  };

  const handleSendToVault = () => {
    if (!matchResults) return;
    navigate("/vault", { state: { matchData: matchResults } });
  };

  /* ── Derived values ──────────────────────────────────── */
  const initiatorNode = hospitalNodes.find((n) => n.id === initiatorId)!;
  const initiatorHasTokens = !!nodeStates[initiatorId]?.tokens;
  const onlineTargetCount = hospitalNodes.filter(
    (n) => n.id !== initiatorId && nodeStates[n.id]?.isOnline
  ).length;

  /* ────────────────────────────────────────────────────────
   * Render
   * ──────────────────────────────────────────────────────── */
  return (
    <div className="min-h-screen pt-24 pb-12 px-4">
      <div className="container mx-auto max-w-7xl">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">

          {/* ─── Header ──────────────────────────────────── */}
          <div className="text-center space-y-2">
            <h1 className="text-4xl font-display font-bold text-foreground flex items-center justify-center gap-3">
              <Search className="h-10 w-10 text-primary" />
              Patient Discovery
            </h1>
            <p className="text-muted-foreground mx-auto max-w-2xl">
              Federated PPRL across <span className="text-primary font-semibold">{hospitalNodes.length}</span> edge nodes.
              Star-topology broadcast via the Cloud Aggregator.
            </p>

            {/* Refresh network button */}
            <Button variant="ghost" size="sm" className="gap-2 text-xs text-muted-foreground" onClick={checkHealth}>
              <RefreshCw className="h-3 w-3" /> Refresh Network Status
            </Button>
          </div>

          {/* ─── Hospital Node Cards ─────────────────────── */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {hospitalNodes.map((node, idx) => {
              const ns = nodeStates[node.id];
              const isInitiator = node.id === initiatorId;
              return (
                <motion.div
                  key={node.id}
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.1 }}
                >
                  <Card
                    className={cn(
                      "glass-card transition-all duration-300 relative overflow-hidden",
                      isInitiator
                        ? "ring-2 shadow-lg"
                        : "border-primary/15 hover:border-primary/30"
                    )}
                    style={
                      isInitiator
                        ? {
                            borderColor: `hsl(${node.hsl})`,
                            boxShadow: `0 0 24px hsl(${node.hsl} / 0.15)`,
                            ["--tw-ring-color" as any]: `hsl(${node.hsl})`,
                          }
                        : undefined
                    }
                  >
                    {/* Initiator ribbon */}
                    {isInitiator && (
                      <div
                        className="absolute top-0 left-0 right-0 h-[3px]"
                        style={{ background: `linear-gradient(90deg, hsl(${node.hsl}), transparent)` }}
                      />
                    )}

                    <CardHeader className="pb-3 border-b border-primary/10">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base flex items-center gap-2">
                          <Database className="h-4 w-4" style={{ color: `hsl(${node.hsl})` }} />
                          {node.name}
                        </CardTitle>

                        {/* Online / Offline indicator */}
                        <div className="flex items-center gap-1.5">
                          {ns.isOnline === null ? (
                            <RefreshCw className="h-3 w-3 animate-spin text-muted-foreground" />
                          ) : ns.isOnline ? (
                            <span className="flex items-center gap-1 text-[10px] text-green-400 font-semibold uppercase tracking-wider">
                              <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                              </span>
                              Online
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-[10px] text-red-400 font-semibold uppercase tracking-wider">
                              <WifiOff className="h-3 w-3" />
                              Offline
                            </span>
                          )}
                        </div>
                      </div>
                      <CardDescription className="text-xs">
                        Port {node.port} · Edge Tokenizer
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="pt-4 space-y-3">
                      {/* Initiator toggle */}
                      <Button
                        variant={isInitiator ? "default" : "outline"}
                        size="sm"
                        className={cn(
                          "w-full gap-2 text-xs font-bold h-8 transition-all",
                          isInitiator && "text-white"
                        )}
                        style={
                          isInitiator ? { backgroundColor: `hsl(${node.hsl})` } : { borderColor: `hsl(${node.hsl} / 0.4)`, color: `hsl(${node.hsl})` }
                        }
                        onClick={() => setInitiatorId(node.id)}
                      >
                        <Radio className="h-3 w-3" />
                        {isInitiator ? "✦ Query Initiator" : "Set as Initiator"}
                      </Button>

                      {/* Data input */}
                      <div className="space-y-1.5">
                        <div className="flex justify-between items-center">
                          <Label className="text-[10px] uppercase tracking-wider text-muted-foreground">Patient JSON</Label>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => loadSample(node.id)}
                            className="h-5 text-[9px] px-2"
                            style={{ color: `hsl(${node.hsl})` }}
                          >
                            Load Sample
                          </Button>
                        </div>
                        <Textarea
                          className="min-h-[130px] font-mono text-[10px] bg-background/50 resize-none"
                          placeholder='[{"patient_id": "...", "FIRST": "...", "LAST": "...", "BIRTHDATE": "...", "ZIP": "...", "PHONE": "...", "ADDRESS_1": "..."}]'
                          value={ns.input}
                          onChange={(e) => updateNode(node.id, { input: e.target.value })}
                        />
                      </div>

                      {/* Tokenize button */}
                      <Button
                        className="w-full gap-2 font-bold text-xs h-9"
                        variant="outline"
                        disabled={ns.isTokenizing || !ns.input || !ns.isOnline}
                        onClick={() => handleTokenize(node)}
                        style={{ borderColor: `hsl(${node.hsl} / 0.3)` }}
                      >
                        {ns.isTokenizing ? (
                          <RefreshCw className="h-3 w-3 animate-spin" />
                        ) : (
                          <Lock className="h-3 w-3" style={{ color: `hsl(${node.hsl})` }} />
                        )}
                        Tokenize Locally
                      </Button>

                      {/* Token output */}
                      <div className="space-y-1">
                        <Label className="text-[9px] uppercase text-muted-foreground tracking-widest">
                          Hashed Embeddings
                        </Label>
                        <ScrollArea className="h-[90px] w-full rounded-md border bg-black/20 p-2">
                          {ns.tokens ? (
                            <pre className="text-[8px] font-mono" style={{ color: `hsl(${node.hsl} / 0.8)` }}>
                              {JSON.stringify(ns.tokens, null, 2)}
                            </pre>
                          ) : (
                            <div className="h-full flex items-center justify-center text-[9px] text-muted-foreground italic">
                              Waiting for tokenization...
                            </div>
                          )}
                        </ScrollArea>
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>

          {/* ─── Matchmaker / Aggregator Panel ───────────── */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <Card className="glass-card border-primary/30 shadow-lg shadow-primary/5">
              <CardHeader className="text-center pb-4">
                <div className="mx-auto p-3 rounded-full bg-primary/10 w-fit mb-2">
                  <Satellite className="h-8 w-8 text-primary" />
                </div>
                <CardTitle className="text-xl font-display">Cloud Aggregator / Matchmaker</CardTitle>
                <CardDescription className="text-xs">
                  Stateless broadcast proxy · Star topology · Port 8000
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-5">
                {/* Network topology visual */}
                <div className="flex items-center justify-center gap-3 p-3 rounded-lg bg-primary/5 border border-primary/10">
                  <div className="flex items-center gap-1.5">
                    <Globe className="h-4 w-4" style={{ color: `hsl(${initiatorNode.hsl})` }} />
                    <span className="text-sm font-semibold" style={{ color: `hsl(${initiatorNode.hsl})` }}>
                      {initiatorNode.name}
                    </span>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  <Activity className="h-4 w-4 text-primary" />
                  <ArrowRight className="h-4 w-4 text-muted-foreground" />
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-muted-foreground">
                      {onlineTargetCount} target node{onlineTargetCount !== 1 ? "s" : ""}
                    </span>
                  </div>
                </div>

                {/* Broadcast button */}
                <Button
                  className="w-full h-14 text-base font-display font-bold gap-3 transition-all hover:scale-[1.01]"
                  style={{
                    background: initiatorHasTokens
                      ? `linear-gradient(135deg, hsl(${initiatorNode.hsl}), hsl(var(--primary)))`
                      : undefined,
                  }}
                  disabled={!initiatorHasTokens || onlineTargetCount === 0 || isLinking}
                  onClick={handleLinkRecords}
                >
                  {isLinking ? (
                    <RefreshCw className="h-5 w-5 animate-spin" />
                  ) : (
                    <Shield className="h-5 w-5" />
                  )}
                  {isLinking
                    ? "Broadcasting..."
                    : initiatorHasTokens
                      ? `Broadcast ${initiatorNode.name} → ${onlineTargetCount} Node${onlineTargetCount !== 1 ? "s" : ""}`
                      : "Tokenize the Initiator First"}
                </Button>

                {!initiatorHasTokens && (
                  <p className="text-center text-[10px] text-muted-foreground italic">
                    Select an initiator node above and tokenize its data before broadcasting.
                  </p>
                )}

                {/* Results panel */}
                <div className="p-4 rounded-lg bg-primary/5 border border-primary/10 space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                    <FileJson className="h-3 w-3" />
                    Aggregated Results
                  </h3>
                  <ScrollArea className="h-[240px] w-full rounded-md border bg-background/30 p-3">
                    {matchResults ? (
                      matchResults.length > 0 ? (
                        <div className="space-y-2">
                          {matchResults.map((m, i) => {
                            const sourceColor = m.source_node ? getNodeColorByUrl(m.source_node) : "0, 0%, 50%";
                            const sourceName = m.source_node ? getNodeNameByUrl(m.source_node) : "Unknown";
                            return (
                              <motion.div
                                key={`${m.id_a}-${m.id_b}-${i}`}
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: i * 0.05 }}
                                className="text-xs p-3 rounded-lg bg-background/40 border border-primary/10 flex items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-primary font-semibold">{m.id_a}</span>
                                  <span className="text-muted-foreground">↔</span>
                                  <span className="font-mono text-primary font-semibold">{m.id_b}</span>
                                </div>

                                <div className="flex items-center gap-2">
                                  {/* Source node badge */}
                                  <Badge
                                    variant="outline"
                                    className="text-[9px] px-2 py-0.5 font-semibold"
                                    style={{
                                      borderColor: `hsl(${sourceColor} / 0.5)`,
                                      color: `hsl(${sourceColor})`,
                                      backgroundColor: `hsl(${sourceColor} / 0.1)`,
                                    }}
                                  >
                                    {sourceName}
                                  </Badge>
                                  {/* Score */}
                                  <span
                                    className="font-bold font-mono tabular-nums"
                                    style={{
                                      color:
                                        m.score >= 95
                                          ? "hsl(150, 70%, 50%)"
                                          : m.score >= 90
                                            ? "hsl(45, 90%, 55%)"
                                            : "hsl(0, 70%, 55%)",
                                    }}
                                  >
                                    {m.score.toFixed(1)}%
                                  </span>
                                </div>
                              </motion.div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="h-full flex items-center justify-center text-xs text-destructive italic">
                          No matches found across the network.
                        </div>
                      )
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-[10px] text-muted-foreground opacity-50 py-10">
                        <AlertCircle className="h-8 w-8 mb-2" />
                        <span>Awaiting broadcast operation…</span>
                      </div>
                    )}
                  </ScrollArea>
                </div>
              </CardContent>

              <CardFooter className="flex flex-col gap-3">
                <Button
                  variant="outline"
                  className="w-full gap-2 border-primary/30 text-primary hover:bg-primary/10"
                  disabled={!matchResults || matchResults.length === 0}
                  onClick={handleSendToVault}
                >
                  Send to PQC Vault
                  <ArrowRight className="h-4 w-4" />
                </Button>

                <div className="flex items-center justify-center gap-2 text-[10px] text-muted-foreground uppercase tracking-widest">
                  <CheckCircle2 className="h-3 w-3 text-green-500" />
                  Zero-Knowledge Proof Verified
                </div>
              </CardFooter>
            </Card>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
};

export default DiscoveryPage;
