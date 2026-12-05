'use client';

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';

export interface FeedbackPopData {
  text: string;
  seq: number;
}

interface FeedbackPopProps {
  feedback?: FeedbackPopData;
}

export default function FeedbackPop({ feedback }: FeedbackPopProps) {
  return (
    <AnimatePresence>
      {feedback && (
        <motion.span
          key={feedback.seq}
          initial={{ opacity: 0, y: 4, scale: 0.95 }}
          animate={{ opacity: 1, y: -18, scale: 1 }}
          exit={{
            opacity: 0,
            y: -28,
            scale: 0.97,
            transition: { duration: 0.19, ease: [0.22, 1, 0.36, 1] },
          }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-30 px-2 py-0.5 rounded-[var(--radius-inner)] bg-[var(--accent)] text-white text-xs font-bold tabular-nums whitespace-nowrap shadow-[0_4px_12px_rgba(15,23,42,0.18)]"
        >
          {feedback.text}
        </motion.span>
      )}
    </AnimatePresence>
  );
}
