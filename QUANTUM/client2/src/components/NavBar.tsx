import { Link, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { Shield, Home, UserPlus, LayoutDashboard, MessageSquare, Swords, Key, Timer, Database, Info, Archive, Search } from "lucide-react";
import { cn } from "@/lib/utils";

const links = [
  { to: "/", label: "Home", icon: Home },
  { to: "/register", label: "Register", icon: UserPlus },
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/chat", label: "Chat", icon: MessageSquare },
  { to: "/attacks", label: "Attacks", icon: Swords },
  { to: "/keys", label: "Keys", icon: Key },
  { to: "/benchmarks", label: "Benchmarks", icon: Timer },
  { to: "/dataset", label: "Dataset", icon: Database },
  { to: "/discovery", label: "Patient Discovery", icon: Search },
  { to: "/vault", label: "Secure Vault", icon: Archive },
  { to: "/about", label: "About", icon: Info },
];

export function NavBar() {
  const location = useLocation();

  return (
    <motion.nav
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="fixed top-0 left-0 right-0 z-50 glass-card rounded-none border-x-0 border-t-0"
    >
      <div className="container mx-auto flex items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center gap-2 font-display font-bold text-lg">
          <Shield className="h-5 w-5 text-primary" />
          <span className="gradient-text hidden sm:inline">PQ-Secure</span>
        </Link>

        <div className="flex items-center gap-1 overflow-x-auto scrollbar-thin">
          {links.map(({ to, label, icon: Icon }) => {
            const active = location.pathname === to;
            return (
              <Link
                key={to}
                to={to}
                className={cn(
                  "relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap",
                  active
                    ? "text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {active && (
                  <motion.div
                    layoutId="nav-active"
                    className="absolute inset-0 rounded-lg bg-primary"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.4 }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  <Icon className="h-4 w-4" />
                  <span className="hidden md:inline">{label}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </motion.nav>
  );
}
