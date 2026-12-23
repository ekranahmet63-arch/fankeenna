import React from 'react';
import { motion } from 'motion/react';
import { Award, Calendar } from 'lucide-react';
import { formatDisplayDate, type WinnerRecord } from '../../types/festival';

interface WinnerSpotlightProps {
  winner: WinnerRecord;
  compact?: boolean;
}

export const WinnerSpotlight: React.FC<WinnerSpotlightProps> = ({ winner, compact = false }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="relative overflow-hidden rounded-2xl p-[3px] fankeenna-border-gradient"
    >
      <div className="bg-white rounded-[13px]">
        <div className={compact ? 'p-6 sm:p-8' : 'p-8 sm:p-12'}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-orange-600 tracking-wide mb-2">
                <Award className="w-4 h-4" />
                <span>FANKEENNA FILM FESTIVAL</span>
              </div>
              <p className="font-display text-3xl sm:text-4xl font-extrabold text-neutral-950 tracking-tight">
                CONGRATULATIONS!
              </p>
              <p className="font-display text-xl sm:text-2xl font-bold text-green-700 mt-1">
                YOU ARE THE WINNER!
              </p>
            </div>

            <div className="md:text-right border-t md:border-t-0 pt-5 md:pt-0 border-neutral-100">
              <p className="text-sm font-semibold text-neutral-500 mb-1">Selected Session Winner</p>
              <p className="font-display text-2xl sm:text-3xl font-extrabold text-neutral-950">
                {winner.winnerName}
              </p>
              <div className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-neutral-700">
                <Calendar className="w-4 h-4 text-orange-500" />
                <span>{winner.sessionTitle}</span>
                <span aria-hidden="true">·</span>
                <span>{formatDisplayDate(winner.sessionDate)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};
