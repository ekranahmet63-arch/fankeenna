import React from 'react';
import { type FestivalSettings, OFFICIAL_LOGO_IMAGE } from '../../types/festival';

interface PublicFooterProps {
  settings: FestivalSettings;
  onNavigate: (path: string) => void;
}

export const PublicFooter: React.FC<PublicFooterProps> = ({ settings, onNavigate }) => {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    settings.address
  )}`;

  const socialItems = [
    {
      label: 'Instagram',
      href: 'https://www.instagram.com/fankeenna/',
      circleClass: 'bg-[#43966C] text-white hover:brightness-95',
      icon: (
        <svg
          className="w-6 h-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="18" height="18" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
        </svg>
      ),
    },
    {
      label: 'Facebook',
      href: 'https://www.facebook.com/fankeenna/',
      circleClass: 'bg-[#F9D030] text-[#1A1A1A] hover:brightness-95',
      icon: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.6V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H7.5v3h2.8v8h3.2z" />
        </svg>
      ),
    },
    {
      label: 'TikTok',
      href: 'https://www.tiktok.com/@fankeenna',
      circleClass: 'bg-[#DE7633] text-white hover:brightness-95',
      icon: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.81a8.26 8.26 0 0 0 4.83 1.56V6.93a4.83 4.83 0 0 1-1.07-.24z" />
        </svg>
      ),
    },
    {
      label: 'X',
      href: 'https://x.com/fankeenna',
      circleClass: 'bg-[#D73642] text-white hover:brightness-95',
      icon: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
    },
  ];

  return (
    <footer
      className="w-full p-[10px] sm:p-[14px] lg:p-[20px] font-sans overflow-x-hidden"
      style={{
        background:
          'linear-gradient(90deg, #E89D34 0%, #DE6B32 22%, #D53642 42%, #299366 68%, #ECC935 100%)',
      }}
    >
      <div className="w-full bg-white px-6 py-10 sm:px-10 sm:py-14 lg:px-24 lg:py-20">
        <div className="max-w-[1440px] mx-auto">
          {/* Two-Half Desktop Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            {/* LEFT HALF: Prominent Official Logo & Bold Tagline */}
            <div className="lg:col-span-6 flex flex-col items-start pt-2 lg:pt-8">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
                aria-label="Fankeenna Home"
              >
                <img
                  src={OFFICIAL_LOGO_IMAGE}
                  alt="Fankeenna Film Fest logo"
                  referrerPolicy="no-referrer"
                  className="w-[180px] sm:w-[220px] lg:w-[280px] max-w-full h-auto object-contain rounded-xl"
                />
              </button>

              <p className="mt-8 lg:mt-11 text-[18px] sm:text-[20px] font-extrabold text-[#141414] leading-snug">
                {settings.tagline}
              </p>
            </div>

            {/* RIGHT HALF: Four Information Groups in Two Columns */}
            <div className="lg:col-span-6 lg:pl-8 grid grid-cols-1 sm:grid-cols-2 gap-10 sm:gap-12 lg:gap-16">
              {/* FIRST COLUMN: Visit + Explore */}
              <div className="space-y-10 sm:space-y-12">
                <div>
                  <h2 className="font-sans text-[20px] font-extrabold text-[#141414] mb-4">
                    Visit
                  </h2>
                  <div className="text-[18px] font-medium text-[#1F1F1F] leading-[1.6]">
                    <p>Airport Road</p>
                    <p>Behind Gacalle Hotel</p>
                    <p>Calaamadaha, Hargeisa</p>
                  </div>
                  <p className="mt-5 text-[18px] font-medium text-[#1F1F1F]">
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-[#1F1F1F] decoration-[1.5px] underline-offset-4 hover:text-orange-600 hover:decoration-orange-600 transition-colors"
                    >
                      Open in Google Maps
                    </a>
                  </p>
                </div>

                <div>
                  <h2 className="font-sans text-[20px] font-extrabold text-[#141414] mb-4">
                    Explore
                  </h2>
                  <ul className="space-y-3 text-[18px] font-medium text-[#1F1F1F]">
                    <li>
                      <a
                        href={settings.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-orange-600 transition-colors"
                      >
                        What we do
                      </a>
                    </li>
                    <li>
                      <a
                        href={settings.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-orange-600 transition-colors"
                      >
                        Our space
                      </a>
                    </li>
                    <li>
                      <a
                        href={settings.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-orange-600 transition-colors"
                      >
                        Behind the curtain
                      </a>
                    </li>
                    <li>
                      <a
                        href={settings.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-orange-600 transition-colors"
                      >
                        Support Fankeenna
                      </a>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => onNavigate('/')}
                        className="text-left hover:text-orange-600 transition-colors"
                      >
                        Fankeenna Film Fest
                      </button>
                    </li>
                  </ul>
                </div>
              </div>

              {/* SECOND COLUMN: Contact + Follow */}
              <div className="space-y-10 sm:space-y-12">
                <div>
                  <h2 className="font-sans text-[20px] font-extrabold text-[#141414] mb-4">
                    Contact
                  </h2>
                  <ul className="space-y-3 text-[18px] font-medium text-[#1F1F1F]">
                    <li>
                      <a
                        href={`mailto:${settings.email}?subject=${encodeURIComponent(
                          'Message for Fankeenna'
                        )}`}
                        className="hover:text-orange-600 transition-colors"
                      >
                        Send us a message
                      </a>
                    </li>
                    <li>
                      <a
                        href={`mailto:${settings.email}`}
                        className="hover:text-orange-600 transition-colors break-all"
                      >
                        {settings.email}
                      </a>
                    </li>
                    <li>
                      <a
                        href={`tel:${settings.phone.replace(/\s+/g, '')}`}
                        className="hover:text-orange-600 transition-colors tabular-nums"
                      >
                        {settings.phone}
                      </a>
                    </li>
                    <li>{settings.socialHandle}</li>
                  </ul>
                </div>

                <div>
                  <h2 className="font-sans text-[20px] font-extrabold text-[#141414] mb-4">
                    Follow
                  </h2>
                  <div className="flex flex-wrap items-center gap-3">
                    {socialItems.map((item) => (
                      <a
                        key={item.label}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={item.label}
                        title={item.label}
                        className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shadow-[0_4px_10px_rgba(0,0,0,0.14)] transition-transform duration-150 hover:scale-105 ${item.circleClass}`}
                      >
                        {item.icon}
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Divider and Copyright */}
          <div className="mt-14 lg:mt-20 pt-6 border-t border-[#EAE2D3] flex items-center justify-end text-[16px] font-medium text-[#525252]">
            <p>© 2026 Fankeenna</p>
          </div>
        </div>
      </div>
    </footer>
  );
};
