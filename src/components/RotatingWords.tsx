import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";

const words = ["Invest", "Trade", "Earn"];

const RotatingWords = () => {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((p) => (p + 1) % words.length), 3200);
    return () => clearInterval(t);
  }, []);

  return (
    <span className="relative inline-grid overflow-hidden h-[0.95em] align-baseline [&>*]:col-start-1 [&>*]:row-start-1">
      {/* Invisible copies reserve the width of the longest word, so the rest
          of the headline stays still while the word changes. */}
      {words.map((w) => (
        <span key={w} aria-hidden className="invisible font-bold">{w}</span>
      ))}
      <AnimatePresence mode="wait">
    <motion.span
  key={words[i]}
  initial={{ y: "100%", opacity: 0 }}
  animate={{ y: 0, opacity: 1 }}
  exit={{ y: "-100%", opacity: 0 }}
  transition={{ duration: 0.6, ease: [0.4, 0, 0.2, 1] }}
  className="inline-block text-primary font-bold"
>
  {words[i]}
</motion.span>

      </AnimatePresence>
    </span>
  );
};

export default RotatingWords;
