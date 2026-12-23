import React from 'react';
import { OFFICIAL_LOGO_IMAGE } from '../../types/festival';

interface PublicNavbarProps {
  currentPath: string;
  hasPublishedWinners?: boolean;
  onNavigate: (path: string) => void;
}

export const PublicNavbar: React.FC<PublicNavbarProps> = ({
  currentPath,
  hasPublishedWinners = false,
  onNavigate,
}) => {
  const navItems = [
    { label: 'Home', path: '/' },
    { label: 'Films', path: '/films' },
    ...(hasPublishedWinners ? [{ label: 'Winners', path: '/winners' }] : []),
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-neutral-200">
      <div className="h-1.5 w-full fankeenna-ribbon" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 sm:gap-4 md:gap-8 py-2.5 min-h-[88px] md:min-h-[108px]">
          {/* Zone 1: Official Circular Logo */}
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="group ml-4 md:ml-6 flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 rounded-full"
            aria-label="Fankeenna Film Festival Home"
          >
            <span className="block w-[68px] h-[68px] md:w-[88px] md:h-[88px] rounded-full overflow-hidden ring-[3px] ring-white shadow-[0_4px_14px_rgba(0,0,0,0.25)] transition-transform duration-200 ease-out group-hover:scale-105 shrink-0">
              <img
                src={OFFICIAL_LOGO_IMAGE}
                alt="Fankeenna Film Fest logo"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-[50%_37%]"
              />
            </span>
          </button>

          {/* Zone 2: Centered Navigation Links */}
          <nav
            className="flex items-center justify-center gap-2.5 sm:gap-5 md:gap-9 min-w-0 overflow-x-auto"
            aria-label="Primary Navigation"
          >
            {navItems.map((item) => {
              const active = currentPath === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className={`font-display text-[13px] sm:text-[15px] md:text-[17px] font-bold whitespace-nowrap shrink-0 pb-1 border-b-[3px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                    active
                      ? 'text-neutral-950 border-orange-500'
                      : 'text-neutral-700 border-transparent hover:text-neutral-950 hover:border-neutral-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Right Action (Rate Films) */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/vote')}
              className={`inline-flex items-center justify-center px-3 py-2 sm:px-4 sm:py-2.5 md:px-6 md:py-3 text-xs sm:text-sm md:text-[16px] font-bold rounded-xl whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                currentPath === '/vote'
                  ? 'bg-neutral-950 text-white'
                  : 'bg-orange-500 text-white hover:bg-orange-600'
              }`}
            >
              Rate Films
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};

