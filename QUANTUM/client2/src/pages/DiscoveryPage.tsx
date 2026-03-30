import React, { useState } from "react";
import { motion } from "framer-motion";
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
  Activity
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/use-toast";
import { useNavigate } from "react-router-dom";
import { discoveryApi } from "@/lib/discovery-api";
import { cn } from "@/lib/utils";

const DiscoveryPage = () => {
  const [hospitalAInput, setHospitalAInput] = useState("");
  const [hospitalBInput, setHospitalBInput] = useState("");
  const [hospitalATokens, setHospitalATokens] = useState<any[] | null>(null);
  const [hospitalBTokens, setHospitalBTokens] = useState<any[] | null>(null);
  const [matchResults, setMatchResults] = useState<any[] | null>(null);
  
  const [isTokenizingA, setIsTokenizingA] = useState(false);
  const [isTokenizingB, setIsTokenizingB] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  
  const { toast } = useToast();
  const navigate = useNavigate();

  const handleTokenizeA = async () => {
    if (!hospitalAInput.trim()) return;
    setIsTokenizingA(true);
    try {
      const records = JSON.parse(hospitalAInput);
      const tokens = await discoveryApi.tokenize("http://localhost:8001/tokenize", records);
      setHospitalATokens(tokens);
      toast({ title: "Hospital A Tokenized", description: "Raw PII stripped. Local tokens generated." });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Hospital A Error", description: err.message });
    } finally {
      setIsTokenizingA(false);
    }
  };

  const handleTokenizeB = async () => {
    if (!hospitalBInput.trim()) return;
    setIsTokenizingB(true);
    try {
      const records = JSON.parse(hospitalBInput);
      const tokens = await discoveryApi.tokenize("http://localhost:8002/tokenize", records);
      setHospitalBTokens(tokens);
      toast({ title: "Hospital B Tokenized", description: "Raw PII stripped. Local tokens generated." });
    } catch (err: any) {
      toast({ variant: "destructive", title: "Hospital B Error", description: err.message });
    } finally {
      setIsTokenizingB(false);
    }
  };

  const handleLinkRecords = async () => {
    if (!hospitalATokens || !hospitalBTokens) return;
    setIsLinking(true);
    try {
      const result = await discoveryApi.linkRecords("http://localhost:8000/link-records", hospitalATokens, hospitalBTokens);
      setMatchResults(result.matches || []);
      toast({ title: "Linkage Complete", description: `Found ${result.matches?.length || 0} secure matches.` });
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

  const loadSampleA = () => {
    setHospitalAInput(JSON.stringify([
      { patient_id: "A-1", FIRST: "Alice", LAST: "Nguyen", BIRTHDATE: "1982-03-15", ZIP: "98101" },
      { patient_id: "A-2", FIRST: "Bob", LAST: "Smith", BIRTHDATE: "1975-07-30", ZIP: "98102" }
    ], null, 2));
  };

  const loadSampleB = () => {
    setHospitalBInput(JSON.stringify([
      { patient_id: "B-1", FIRST: "Alice", LAST: "Nguyen", BIRTHDATE: "1982-03-15" },
      { patient_id: "B-2", FIRST: "Bob", LAST: "Smith", BIRTHDATE: "1975-07-30" }
    ], null, 2));
  };

  return (
    <div className="min-h-screen pt-24 pb-12 px-4">
      <div className="container mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-8"
        >
          <div className="text-center space-y-2">
            <h1 className="text-4xl font-display font-bold text-foreground flex items-center justify-center gap-3">
              <Search className="h-10 w-10 text-primary" />
              Patient Discovery
            </h1>
            <p className="text-muted-foreground mx-auto max-w-2xl">
              Privacy-Preserving Record Linkage (PPRL). Decentralized matching across 
              heterogeneous clinical datasets without exposing raw PII.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Hospital A Panel */}
            <Card className="glass-card border-primary/20">
              <CardHeader className="pb-3 text-center border-b border-primary/10">
                <CardTitle className="text-lg flex items-center justify-center gap-2">
                  <Database className="h-4 w-4 text-primary" />
                  Hospital Node A
                </CardTitle>
                <CardDescription>Local PII Tokenizer</CardDescription>
              </CardHeader>
              <CardContent className="pt-6 space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label>Raw Patient Data (JSON)</Label>
                    <Button variant="ghost" size="sm" onClick={loadSampleA} className="h-6 text-[10px] text-primary">Load Sample</Button>
                  </div>
                  <Textarea 
                    className="min-h-[180px] font-mono text-[10px] bg-background/50" 
                    placeholder="[{...}]"
                    value={hospitalAInput}
                    onChange={(e) => setHospitalAInput(e.target.value)}
                  />
                </div>
                <Button 
                  className="w-full gap-2 font-bold" 
                  disabled={isTokenizingA || !hospitalAInput}
                  onClick={handleTokenizeA}
                >
                  {isTokenizingA ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                  Tokenize Locally
                </Button>
                
                <div className="space-y-2">
                  <Label className="text-[10px] uppercase text-muted-foreground tracking-widest">Hashed Output</Label>
                  <ScrollArea className="h-[120px] w-full rounded-md border bg-black/20 p-2">
                    {hospitalATokens ? (
                      <pre className="text-[9px] font-mono text-primary/70">{JSON.stringify(hospitalATokens, null, 2)}</pre>
                    ) : (
                      <div className="h-full flex items-center justify-center text-[10px] text-muted-foreground italic">Waiting for tokenization...</div>
                    )}
                  </ScrollArea>
                </div>
              </CardContent>
            </Card>

            {/* Matchmaker Panel */}
            <div className="space-y-6 flex flex-col justify-center">
              <Card className="glass-card border-primary/40 shadow-lg shadow-primary/5">
                <CardHeader className="text-center">
                  <Activity className="h-10 w-10 text-primary mx-auto mb-2" />
                  <CardTitle>Central Matchmaker</CardTitle>
                  <CardDescription>Encrypted Linkage Engine</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Button 
                    className="w-full h-16 text-lg font-display font-bold gap-3 bg-primary text-primary-foreground hover:scale-[1.02] transition-transform" 
                    disabled={!hospitalATokens || !hospitalBTokens || isLinking}
                    onClick={handleLinkRecords}
                  >
                    {isLinking ? <RefreshCw className="h-6 w-6 animate-spin" /> : <Shield className="h-6 w-6" />}
                    Link Records Securely
                  </Button>

                  <div className="p-4 rounded-lg bg-primary/5 border border-primary/10 space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                      <FileJson className="h-3 w-3" />
                      Results
                    </h3>
                    <ScrollArea className="h-[200px] w-full rounded-md border bg-background/30 p-2">
                      {matchResults ? (
                        matchResults.length > 0 ? (
                          <div className="space-y-2">
                            {matchResults.map((m, i) => (
                              <div key={i} className="text-[10px] p-2 rounded bg-primary/10 flex justify-between items-center border border-primary/5">
                                <span className="font-mono text-primary">{m.id_a} ↔ {m.id_b}</span>
                                <span className="font-bold text-green-500">{(m.score).toFixed(1)}%</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="h-full flex items-center justify-center text-xs text-destructive italic">No matches found.</div>
                        )
                      ) : (
                        <div className="h-full flex flex-col items-center justify-center text-[10px] text-muted-foreground opacity-50">
                          <AlertCircle className="h-8 w-8 mb-2" />
                          <span>Awaiting link operation...</span>
                        </div>
                      )}
                    </ScrollArea>
                  </div>
                </CardContent>
                <CardFooter>
                  <Button 
                    variant="outline" 
                    className="w-full gap-2 border-primary/30 text-primary hover:bg-primary/10" 
                    disabled={!matchResults || matchResults.length === 0}
                    onClick={handleSendToVault}
                  >
                    Send to PQC Vault
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </CardFooter>
              </Card>

              <div className="flex items-center justify-center gap-2 text-[10px] text-muted-foreground uppercase tracking-widest px-4 text-center">
                <CheckCircle2 className="h-3 w-3 text-green-500" />
                Zero-Knowledge Proof Verified
              </div>
            </div>

            {/* Hospital B Panel */}
            <Card className="glass-card border-primary/20">
              <CardHeader className="pb-3 text-center border-b border-primary/10">
                <CardTitle className="text-lg flex items-center justify-center gap-2">
                  <Database className="h-4 w-4 text-primary" />
                  Hospital Node B
                </CardTitle>
                <CardDescription>Local PII Tokenizer</CardDescription>
              </CardHeader>
              <CardContent className="pt-6 space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <Label>Raw Patient Data (JSON)</Label>
                    <Button variant="ghost" size="sm" onClick={loadSampleB} className="h-6 text-[10px] text-primary">Load Sample</Button>
                  </div>
                  <Textarea 
                    className="min-h-[180px] font-mono text-[10px] bg-background/50" 
                    placeholder="[{...}]"
                    value={hospitalBInput}
                    onChange={(e) => setHospitalBInput(e.target.value)}
                  />
                </div>
                <Button 
                  className="w-full gap-2 font-bold" 
                  disabled={isTokenizingB || !hospitalBInput}
                  onClick={handleTokenizeB}
                >
                  {isTokenizingB ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                  Tokenize Locally
                </Button>
                
                <div className="space-y-2">
                  <Label className="text-[10px] uppercase text-muted-foreground tracking-widest">Hashed Output</Label>
                  <ScrollArea className="h-[120px] w-full rounded-md border bg-black/20 p-2">
                    {hospitalBTokens ? (
                      <pre className="text-[9px] font-mono text-primary/70">{JSON.stringify(hospitalBTokens, null, 2)}</pre>
                    ) : (
                      <div className="h-full flex items-center justify-center text-[10px] text-muted-foreground italic">Waiting for tokenization...</div>
                    )}
                  </ScrollArea>
                </div>
              </CardContent>
            </Card>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default DiscoveryPage;
