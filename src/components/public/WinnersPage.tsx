import React from 'react';
import { Award } from 'lucide-react';
import type { WinnerRecord } from '../../types/festival';
import { WinnerSpotlight } from './WinnerSpotlight';

interface WinnersPageProps {
  publishedWinners: WinnerRecord[];
  onNavigate: (path: string) => void;
}

export const WinnersPage: React.FC<WinnersPageProps> = ({ publishedWinners, onNavigate }) => {
  return (
    <div className="bg-white py-14 sm:py-20">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="pb-8 border-b border-neutral-200">
          <p className="text-sm font-bold text-green-700 tracking-wide mb-2">
            Community Audience Draw
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-[52px] font-extrabold text-neutral-950 tracking-tight leading-[1.08]">
            Winner Announcements
          </h1>
          <p className="mt-3 text-[17px] sm:text-[18px] font-medium text-neutral-700 max-w-2xl leading-relaxed">
            Each Thursday evening in December 2026, one participating audience member is randomly
            selected from everyone who submitted at least one film rating.
          </p>
        </div>

        {publishedWinners.length > 0 ? (
          <div className="mt-10 space-y-6">
            {publishedWinners.map((winner) => (
              <WinnerSpotlight key={winner.id} winner={winner} />
            ))}
          </div>
        ) : (
          <div className="mt-12 border border-neutral-200 rounded-2xl p-10 bg-neutral-50 text-center max-w-xl mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-white border border-neutral-200 flex items-center justify-center mx-auto mb-5 text-orange-600">
              <Award className="w-7 h-7" />
            </div>
            <h2 className="font-display text-2xl sm:text-[28px] font-bold text-neutral-950">
              No Winner Announcements Published Yet
            </h2>
            <p className="mt-3 text-[17px] font-medium text-neutral-700 leading-relaxed">
              Winners are drawn after each Thursday&apos;s voting closes and published here by
              Fankeenna administrators.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="mt-7 px-6 py-3.5 rounded-xl bg-neutral-950 text-white text-[15px] font-bold hover:bg-neutral-800 transition-colors"
            >
              Return Home
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
