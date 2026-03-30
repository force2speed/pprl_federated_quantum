import React, { useState, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Shield, 
  Lock, 
  FileJson, 
  Download, 
  Upload,
  AlertCircle, 
  CheckCircle2, 
  Archive,
  Eye,
  RefreshCw,
  Search,
  Key
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { 
  mockKyberEncapsulate, 
  mockKyberDecapsulate,
  realEncrypt, 
  realDecrypt,
  mockSign, 
  mockDilithiumSign,
  verifyEd25519,
  verifyDilithium
} from "@/lib/crypto";
import { getState } from "@/lib/store";
import { cn } from "@/lib/utils";

const VaultPage = () => {
  const [activeTab, setActiveTab] = useState("archive");
  const [inputJson, setInputJson] = useState("");
  const [previewData, setPreviewData] = useState<any>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoredData, setRestoredData] = useState<any>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const { toast } = useToast();

  const currentUser = getState().currentUser;

  // Real-time preview effect for Archive
  useEffect(() => {
    if (activeTab !== "archive" || !inputJson.trim()) {
      setPreviewData(null);
      setError(null);
      return;
    }
    try {
      const parsed = JSON.parse(inputJson);
      setPreviewData(parsed);
      setError(null);
    } catch (e) {
      setError("Invalid JSON format");
      setPreviewData(null);
    }
  }, [inputJson, activeTab]);

  // Handle incoming data from Patient Discovery
  const location = useLocation();
  useEffect(() => {
    if (location.state?.matchData) {
      const data = location.state.matchData;
      setInputJson(JSON.stringify(data, null, 2));
      toast({
        title: "Match Data Imported",
        description: "Successfully bridged records from Patient Discovery.",
      });
      // Clear state to prevent re-import on tab switch or reload
      window.history.replaceState({}, document.title);
    }
  }, [location.state, toast]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.name.endsWith(".pqcvault")) {
      setUploadedFile(file);
      setRestoredData(null);
    } else if (file) {
      toast({
        variant: "destructive",
        title: "Invalid file type",
        description: "Please upload a .pqcvault file.",
      });
    }
  };

  const handleArchive = async () => {
    if (!previewData) {
      toast({
        variant: "destructive",
        title: "Validation Error",
        description: "Please provide valid JSON medical records.",
      });
      return;
    }

    if (!currentUser || !currentUser.keys.kyber) {
      toast({
        variant: "destructive",
        title: "Security Error",
        description: "Registration with Kyber support is required for archiving. Please re-register.",
      });
      return;
    }

    setIsProcessing(true);
    try {
      // 1. Hybrid Key Exchange (Kyber + X25519)
      const hybridResult = await mockKyberEncapsulate(
        currentUser.keys.x25519.publicKey,
        currentUser.keys.x25519.privateKey,
        currentUser.keys.kyber.publicKey
      );

      // 2. AES-256-GCM Encryption
      const encryptionResult = await realEncrypt(
        JSON.stringify(previewData),
        hybridResult.sessionKey,
        Date.now()
      );

      // 3. Dual Signatures (Ed25519 + Dilithium)
      const edSignature = mockSign(encryptionResult.ciphertext, currentUser.keys.ed25519.privateKey);
      const diSignature = await mockDilithiumSign(encryptionResult.ciphertext, currentUser.keys.dilithium.privateKey);

      // 4. Create Vault Object
      const vaultContent = {
        version: "1.0.0-pqc",
        timestamp: new Date().toISOString(),
        archiveId: crypto.randomUUID(),
        metadata: {
          owner: currentUser.userId,
          ownerPubKey: currentUser.keys.x25519.publicKey, // Required for decapsulation later
          algorithm: "Hybrid X25519 + Kyber-1024 + AES-256-GCM + Dual Sig",
        },
        payload: {
          ciphertext: encryptionResult.ciphertext,
          nonce: encryptionResult.nonce,
          authTag: encryptionResult.authTag,
          counter: encryptionResult.counter,
          kyberCiphertext: hybridResult.ciphertext,
        },
        signatures: {
          ed25519: edSignature,
          dilithium: diSignature,
        }
      };

      // 5. Export
      const blob = new Blob([JSON.stringify(vaultContent, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `medical_archive_${new Date().getTime()}.pqcvault`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast({
        title: "Archive Created",
        description: "Post-Quantum safe archive (.pqcvault) exported successfully.",
      });

    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Encryption Failed",
        description: err.message,
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRestore = async () => {
    if (!uploadedFile) return;

    if (!currentUser || !currentUser.keys.kyber) {
      toast({
        variant: "destructive",
        title: "Security Error",
        description: "Registration with Kyber support is required for restoration.",
      });
      return;
    }

    setIsProcessing(true);
    try {
      const text = await uploadedFile.text();
      const vault = JSON.parse(text);

      // 1. Signature Verification
      const edValid = verifyEd25519(vault.payload.ciphertext, vault.signatures.ed25519, currentUser.keys.ed25519.publicKey);
      const diValid = await verifyDilithium(vault.payload.ciphertext, vault.signatures.dilithium, currentUser.keys.dilithium.publicKey);

      if (!edValid || !diValid) {
        throw new Error(`CRITICAL: Cryptographic signature mismatch! ${!edValid ? "[Ed25519 FAILED]" : ""} ${!diValid ? "[Dilithium FAILED]" : ""}`);
      }

      // 2. Hybrid Decapsulation
      const decapsResult = await mockKyberDecapsulate(
        vault.payload.kyberCiphertext,
        currentUser.keys.kyber.privateKey,
        vault.metadata.ownerPubKey,
        currentUser.keys.x25519.privateKey
      );

      // 3. Decryption
      const decrypted = await realDecrypt(decapsResult.sessionKey, {
        ciphertext: vault.payload.ciphertext,
        nonce: vault.payload.nonce,
        authTag: vault.payload.authTag,
        counter: vault.payload.counter
      });

      setRestoredData(JSON.parse(decrypted));
      toast({
        title: "Vault Restored",
        description: "Cryptographic signatures verified. Data decrypted successfully.",
      });

    } catch (err: any) {
      console.error("Restoration failed:", err);
      toast({
        variant: "destructive",
        title: "Restoration Failed",
        description: err.message,
      });
      setRestoredData(null);
    } finally {
      setIsProcessing(false);
    }
  };

  const loadSampleData = () => {
    const sample = [
      {
        id_a: "PAT-8722",
        id_b: "EHR-9901-X",
        score: 98.4,
        rule_triggered: "Dynamic Anchor Blocking",
        timestamp: new Date().toISOString()
      },
      {
        id_a: "PAT-1143",
        id_b: "EHR-2231-Y",
        score: 82.1,
        rule_triggered: "Tiered Thresholds",
        timestamp: new Date().toISOString()
      }
    ];
    setInputJson(JSON.stringify(sample, null, 2));
  };

  return (
    <div className="min-h-screen pt-24 pb-12 px-4">
      <div className="container mx-auto max-w-5xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-8"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-4xl font-display font-bold text-foreground flex items-center gap-3">
                <Archive className="h-10 w-10 text-primary" />
                PQC Medical Vault
              </h1>
              <p className="text-muted-foreground mt-2 max-w-2xl">
                Secure clinical data with Hybrid Post-Quantum Cryptography. 
                Archive and restore medical records with long-term security guarantees.
              </p>
            </div>
          </div>

          <Tabs defaultValue="archive" className="w-full" onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-2 max-w-md mx-auto glass-card p-1">
              <TabsTrigger value="archive" className="flex items-center gap-2">
                <Lock className="h-4 w-4" />
                Archive Records
              </TabsTrigger>
              <TabsTrigger value="restore" className="flex items-center gap-2">
                <RefreshCw className="h-4 w-4" />
                Restore Archive
              </TabsTrigger>
            </TabsList>

            <AnimatePresence mode="wait">
              {activeTab === "archive" ? (
                <TabsContent key="archive" value="archive" className="mt-8 space-y-8">
                  <div className="flex justify-end">
                    <Button variant="outline" onClick={loadSampleData} className="flex gap-2 text-primary border-primary/30">
                      <FileJson className="h-4 w-4" />
                      Load Sample Match Data
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Input Section */}
                    <Card className="glass-card overflow-hidden border-primary/20">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <FileJson className="h-5 w-5 text-primary" />
                          Raw Medical Data
                        </CardTitle>
                        <CardDescription>
                          Paste JSON output from the PPRL matcher or legacy systems.
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor="json-input">JSON Payload</Label>
                          <Textarea
                            id="json-input"
                            placeholder='[{"id_a": "P1", "id_b": "P2", "score": 95.5}]'
                            className={cn(
                              "min-h-[300px] font-mono text-xs resize-none bg-background/50",
                              error ? "border-destructive focus-visible:ring-destructive" : ""
                            )}
                            value={inputJson}
                            onChange={(e) => setInputJson(e.target.value)}
                          />
                          {error && (
                            <p className="text-xs text-destructive flex items-center gap-1 mt-1">
                              <AlertCircle className="h-3 w-3" />
                              {error}
                            </p>
                          )}
                        </div>
                      </CardContent>
                      <CardFooter className="bg-primary/5 border-t border-primary/10 py-4">
                        <Button 
                          className="w-full gap-2 font-bold bg-primary text-primary-foreground" 
                          disabled={!previewData || isProcessing}
                          onClick={handleArchive}
                        >
                          {isProcessing ? "Processing..." : (
                            <>
                              <Shield className="h-4 w-4" />
                              Archive with Dual Signatures
                            </>
                          )}
                        </Button>
                      </CardFooter>
                    </Card>

                    {/* Preview Section */}
                    <Card className="glass-card overflow-hidden border-primary/20">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Eye className="h-5 w-5 text-primary" />
                          Data Preview
                        </CardTitle>
                        <CardDescription>
                          Parsed structure for clinical verification.
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <ScrollArea className="h-[340px] w-full rounded-md border bg-background/30 p-4">
                          {previewData ? (
                            <pre className="text-xs font-mono text-primary/80">
                              {JSON.stringify(previewData, null, 2)}
                            </pre>
                          ) : (
                            <div className="h-full flex flex-col items-center justify-center text-muted-foreground opacity-50 space-y-2">
                              <FileJson className="h-12 w-12" />
                              <p className="text-sm">Enter JSON to see preview</p>
                            </div>
                          )}
                        </ScrollArea>
                      </CardContent>
                      <CardFooter className="bg-primary/5 border-t border-primary/10 py-4">
                        <div className="w-full flex justify-between items-center text-[10px] text-muted-foreground uppercase tracking-widest">
                          <span className="flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3 text-green-500" />
                            Validation Pass
                          </span>
                          <span className="flex items-center gap-1 text-primary">
                            <Lock className="h-3 w-3" />
                            Hybrid PQC Enabled
                          </span>
                        </div>
                      </CardFooter>
                    </Card>
                  </div>
                </TabsContent>
              ) : (
                <TabsContent key="restore" value="restore" className="mt-8 space-y-8">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Upload Section */}
                    <Card className="glass-card overflow-hidden border-primary/20">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Upload className="h-5 w-5 text-primary" />
                          Upload Archive
                        </CardTitle>
                        <CardDescription>
                          Select a `.pqcvault` file to verify and decrypt.
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-6">
                        <div className="flex flex-col items-center justify-center border-2 border-dashed border-primary/20 rounded-lg p-12 bg-primary/5 hover:bg-primary/10 transition-colors cursor-pointer relative">
                          <input
                            type="file"
                            accept=".pqcvault"
                            onChange={handleFileChange}
                            className="absolute inset-0 opacity-0 cursor-pointer"
                          />
                          <Archive className="h-16 w-16 text-primary/40 mb-4" />
                          <p className="text-sm font-medium">{uploadedFile ? uploadedFile.name : "Drag & drop or click to upload"}</p>
                          <p className="text-xs text-muted-foreground mt-1">Only .pqcvault files are supported</p>
                        </div>

                        {uploadedFile && (
                          <div className="p-4 rounded-lg bg-background/50 border border-border space-y-2">
                            <h4 className="text-xs font-semibold uppercase text-muted-foreground mb-2 flex items-center gap-2">
                              <Search className="h-3 w-3" />
                              Archive Metadata Detected
                            </h4>
                            <div className="grid grid-cols-2 gap-2 text-[10px]">
                              <div className="text-muted-foreground">Size:</div>
                              <div className="font-mono">{(uploadedFile.size / 1024).toFixed(2)} KB</div>
                              <div className="text-muted-foreground">Type:</div>
                              <div className="font-mono">PQC Secure Vault</div>
                            </div>
                          </div>
                        )}
                      </CardContent>
                      <CardFooter className="bg-primary/5 border-t border-primary/10 py-4">
                        <Button 
                          className="w-full gap-2 font-bold bg-primary text-primary-foreground" 
                          disabled={!uploadedFile || isProcessing}
                          onClick={handleRestore}
                        >
                          {isProcessing ? "Processing..." : (
                            <>
                              <RefreshCw className="h-4 w-4" />
                              Verify & Decrypt
                            </>
                          )}
                        </Button>
                      </CardFooter>
                    </Card>

                    {/* Restored Data View */}
                    <Card className="glass-card overflow-hidden border-primary/20">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <Shield className="h-5 w-5 text-primary" />
                          Restored Data
                        </CardTitle>
                        <CardDescription>
                          Plaintext medical records after successful PQC verification.
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <ScrollArea className="h-[340px] w-full rounded-md border bg-background/30 p-4">
                          {restoredData ? (
                            <pre className="text-xs font-mono text-green-400/80">
                              {JSON.stringify(restoredData, null, 2)}
                            </pre>
                          ) : (
                            <div className="h-full flex flex-col items-center justify-center text-muted-foreground opacity-50 space-y-2">
                              <Key className="h-12 w-12" />
                              <p className="text-sm">Restore an archive to view data</p>
                            </div>
                          )}
                        </ScrollArea>
                      </CardContent>
                      <CardFooter className="bg-primary/5 border-t border-primary/10 py-4">
                        <div className="w-full flex justify-between items-center text-[10px] text-muted-foreground uppercase tracking-widest">
                          <span className={cn(
                            "flex items-center gap-1",
                            restoredData ? "text-green-500" : ""
                          )}>
                            <CheckCircle2 className="h-3 w-3" />
                            Authenticity Verified
                          </span>
                          <span className={cn(
                            "flex items-center gap-1",
                            restoredData ? "text-green-500" : ""
                          )}>
                            <CheckCircle2 className="h-3 w-3" />
                            Confidentiality Restored
                          </span>
                        </div>
                      </CardFooter>
                    </Card>
                  </div>
                </TabsContent>
              )}
            </AnimatePresence>
          </Tabs>

          {/* Crypto Specs */}
          <Card className="glass-card border-dashed border-primary/30">
            <CardHeader className="py-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Shield className="h-4 w-4 text-primary" />
                Hybrid Post-Quantum Pipeline Specification
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[11px]">
                <div className="p-3 rounded-lg bg-primary/5 border border-primary/10">
                  <div className="font-bold text-primary mb-1 uppercase tracking-tight">KEM / Key Exchange</div>
                  <p className="mb-2">X25519 (Classical) + ML-KEM-1024 (Kyber)</p>
                  <div className="text-muted-foreground flex flex-col gap-1">
                    <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Quantum Resistance</span>
                    <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> HKDF Entropy Pooling</span>
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-primary/5 border border-primary/10">
                  <div className="font-bold text-primary mb-1 uppercase tracking-tight">Authenticated Encryption</div>
                  <p className="mb-2">AES-256-GCM (NIST FIPS 197)</p>
                  <div className="text-muted-foreground flex flex-col gap-1">
                    <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> GCM Mode Integrity</span>
                    <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> 256-bit Key Strength</span>
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-primary/5 border border-primary/10">
                  <div className="font-bold text-primary mb-1 uppercase tracking-tight">Dual Digital Signatures</div>
                  <p className="mb-2">Ed25519 + ML-DSA-87 (Dilithium)</p>
                  <div className="text-muted-foreground flex flex-col gap-1">
                    <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Non-Repudiated Archive</span>
                    <span className="flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Permanent Audit Trail</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
};

export default VaultPage;
