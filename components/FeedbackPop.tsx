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
          initial={{ opacity: 0, y: 4, scale: 0.85 }}
          animate={{ opacity: 1, y: -18, scale: 1 }}
          exit={{ opacity: 0, y: -30 }}
          transition={{ duration: 0.35 }}
          className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-30 px-2 py-0.5 rounded-md bg-teal-700 text-white text-[11px] font-bold font-mono tabular-nums whitespace-nowrap shadow"
        >
          {feedback.text}
        </motion.span>
      )}
    </AnimatePresence>
  );
}
