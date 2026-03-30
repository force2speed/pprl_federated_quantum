import { motion, HTMLMotionProps } from "framer-motion";
import { cn } from "@/lib/utils";

interface GlassCardProps extends HTMLMotionProps<"div"> {
  hover?: boolean;
  glow?: boolean;
}

export function GlassCard({ className, hover = false, glow = false, children, ...props }: GlassCardProps) {
  return (
    <motion.div
      className={cn(
        hover ? "glass-card-hover" : "glass-card",
        glow && "cyber-glow",
        "p-6",
        className
      )}
      {...props}
    >
      {children}
    </motion.div>
  );
}
