import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { PageWrapper } from "@/components/PageWrapper";
import { GlassCard } from "@/components/GlassCard";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { Button } from "@/components/ui/button";
import { getState } from "@/lib/store";
import {
  MessageSquare, ShieldCheck, Swords, Radio, Send, Key, Zap, Activity,
} from "lucide-react";

export default function DashboardPage() {
  const [state, setState2] = useState(getState());
  const navigate = useNavigate();

  useEffect(() => {
    const handler = () => setState2(getState());
    window.addEventListener("app-state-change", handler);
    return () => window.removeEventListener("app-state-change", handler);
  }, []);

  if (!state.currentUser) {
    return (
      <PageWrapper>
        <div className="container mx-auto max-w-4xl px-4 py-20 text-center">
          <GlassCard className="max-w-md mx-auto">
            <h2 className="text-xl font-bold font-display mb-4">Not Registered</h2>
            <p className="text-muted-foreground mb-6">Please register first to access the dashboard.</p>
            <Link to="/register">
              <Button className="bg-primary text-primary-foreground">Register Now</Button>
            </Link>
          </GlassCard>
        </div>
      </PageWrapper>
    );
  }

  const stats = [
    { label: "Messages Sent", value: state.stats.messagesSent, icon: Send, color: "text-cyber-blue", bg: "bg-cyber-blue/10" },
    { label: "Messages Received", value: state.stats.messagesReceived, icon: MessageSquare, color: "text-cyber-green", bg: "bg-cyber-green/10" },
    { label: "Attacks Blocked", value: state.stats.attacksBlocked, icon: ShieldCheck, color: "text-cyber-red", bg: "bg-cyber-red/10" },
    { label: "Active Sessions", value: state.stats.activeSessions, icon: Radio, color: "text-cyber-purple", bg: "bg-cyber-purple/10" },
  ];

  const quickActions = [
    { label: "New Message", icon: Send, to: "/chat", color: "bg-cyber-blue/10 text-cyber-blue hover:bg-cyber-blue/20" },
    { label: "View Keys", icon: Key, to: "/keys", color: "bg-cyber-purple/10 text-cyber-purple hover:bg-cyber-purple/20" },
    { label: "Run Attack Sim", icon: Swords, to: "/attacks", color: "bg-cyber-red/10 text-cyber-red hover:bg-cyber-red/20" },
    { label: "Discovery", icon: Activity, to: "/discovery", color: "bg-cyber-orange/10 text-cyber-orange hover:bg-cyber-orange/20" },
  ];

  const securityScore = Math.min(100, 30 + state.stats.messagesSent * 5 + state.stats.attacksBlocked * 10);

  return (
    <PageWrapper>
      <div className="container mx-auto max-w-6xl px-4 py-8">
        {/* Welcome */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold font-display mb-2">
            Welcome, <span className="gradient-text">{state.currentUser.userId}</span>
          </h1>
          <p className="text-muted-foreground text-sm flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyber-green animate-pulse" />
            Session active · Hybrid encryption enabled
          </p>
        </motion.div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {stats.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
            >
              <GlassCard hover>
                <div className={`p-2 rounded-lg ${s.bg} w-fit mb-3`}>
                  <s.icon className={`h-5 w-5 ${s.color}`} />
                </div>
                <AnimatedCounter value={s.value} />
                <p className="text-xs text-muted-foreground mt-1">{s.label}</p>
              </GlassCard>
            </motion.div>
          ))}
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Quick Actions */}
          <div className="lg:col-span-2">
            <GlassCard>
              <h3 className="font-display font-bold mb-4 flex items-center gap-2">
                <Zap className="h-4 w-4 text-primary" /> Quick Actions
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {quickActions.map((a) => (
                  <Button
                    key={a.label}
                    variant="ghost"
                    className={`justify-start gap-2 h-12 ${a.color}`}
                    onClick={() => navigate(a.to)}
                  >
                    <a.icon className="h-4 w-4" />
                    {a.label}
                  </Button>
                ))}
              </div>
            </GlassCard>
          </div>

          {/* Security Score */}
          <GlassCard>
            <h3 className="font-display font-bold mb-4 flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" /> Security Score
            </h3>
            <div className="flex items-center justify-center py-4">
              <div className="relative w-28 h-28">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="42" stroke="hsl(230, 15%, 20%)" strokeWidth="8" fill="none" />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    stroke="url(#scoreGradient)"
                    strokeWidth="8"
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={`${securityScore * 2.64} 264`}
                  />
                  <defs>
                    <linearGradient id="scoreGradient">
                      <stop offset="0%" stopColor="hsl(240, 70%, 65%)" />
                      <stop offset="100%" stopColor="hsl(150, 70%, 50%)" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-2xl font-bold font-mono">{securityScore}</span>
                </div>
              </div>
            </div>
            <p className="text-center text-xs text-muted-foreground">
              {securityScore < 50 ? "Run more operations to increase" : securityScore < 80 ? "Good progress!" : "Excellent security!"}
            </p>
          </GlassCard>
        </div>

        {/* Recent Activity */}
        <GlassCard className="mt-6">
          <h3 className="font-display font-bold mb-4">Recent Activity</h3>
          {state.messages.length === 0 && state.attacks.length === 0 ? (
            <p className="text-muted-foreground text-sm text-center py-8">
              No activity yet. Start by sending a message or running an attack simulation.
            </p>
          ) : (
            <div className="space-y-2">
              {[...state.messages.slice(-3).reverse(), ...state.attacks.slice(-2).reverse()].map((item, i) => (
                <div key={i} className="flex items-center gap-3 p-3 rounded-lg bg-background/30">
                  <div className="w-2 h-2 rounded-full bg-primary" />
                  <span className="text-sm text-muted-foreground">
                    {"content" in item ? `Message: ${(item as any).content?.substring(0, 40)}...` : `Attack: ${(item as any).type}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </PageWrapper>
  );
}
