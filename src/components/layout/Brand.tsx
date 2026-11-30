import { motion } from "framer-motion";
import { Link } from "react-router-dom";

const MotionLink = motion.create(Link);

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <MotionLink
      to="/"
      aria-label="Pantiss One home"
      className="focus-ring flex shrink-0 items-center rounded-md"
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      transition={{ type: "spring", stiffness: 420, damping: 28 }}
    >
      <PlatformLogo compact={compact} />
    </MotionLink>
  );
}

export function PlatformLogo({ compact = false }: { compact?: boolean }) {
  return (
    <img
      src={compact ? "/pantiss-mark-transparent.png" : "/pantiss-logo.png"}
      alt="Pantiss — Group of Non-Profits"
      className={compact ? "size-10 shrink-0 object-contain" : "h-11 w-auto max-w-[140px] object-contain"}
      draggable={false}
    />
  );
}
