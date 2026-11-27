'use client';

import React from 'react';
import { AnnouncementTheme } from '@/types';

interface BannerThemeDecorationsProps {
  theme: AnnouncementTheme;
}

export default function BannerThemeDecorations({ theme }: BannerThemeDecorationsProps) {
  // Christmas Pine & Holly Theme (Deep Pine + Evergreen Sprigs + Scarlet Berries + Gold Starlight)
  if (theme === 'christmas_pine') {
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden select-none" aria-hidden="true">
        {/* Ambient radial lighting for depth */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-white/10 via-transparent to-transparent opacity-60" />

        {/* ================= LEFT BOTANICAL CLUSTER ================= */}
        <div className="absolute -left-2 sm:left-0 top-0 bottom-0 w-28 sm:w-44 md:w-56 h-full flex items-center">
          <svg
            viewBox="0 0 160 52"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full object-contain object-left opacity-95 drop-shadow-sm"
            preserveAspectRatio="xMinYMid meet"
          >
            <defs>
              <linearGradient id="pineGrad1" x1="0" y1="0" x2="160" y2="52" gradientUnits="userSpaceOnUse">
                <stop stopColor="#38A169" />
                <stop offset="0.6" stopColor="#22543D" />
                <stop offset="1" stopColor="#1C4532" />
              </linearGradient>
              <linearGradient id="hollyGrad1" x1="20" y1="10" x2="60" y2="40" gradientUnits="userSpaceOnUse">
                <stop stopColor="#48BB78" />
                <stop offset="0.5" stopColor="#276749" />
                <stop offset="1" stopColor="#1C4532" />
              </linearGradient>
              <radialGradient id="berryRed1" cx="40%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#FEB2B2" />
                <stop offset="25%" stopColor="#E53E3E" />
                <stop offset="70%" stopColor="#C53030" />
                <stop offset="100%" stopColor="#742A2A" />
              </radialGradient>
              <radialGradient id="goldGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FAF089" stopOpacity="0.9" />
                <stop offset="60%" stopColor="#ECC94B" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#D69E2E" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Pine Needle Branches (Main Fronds) */}
            <path d="M-10 26 C15 24 45 20 75 14" stroke="#22543D" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M-5 28 C25 30 55 36 90 40" stroke="#1C4532" strokeWidth="2" strokeLinecap="round" />

            {/* Pine Needles Fan 1 */}
            <g stroke="#38A169" strokeWidth="1.4" strokeLinecap="round" opacity="0.9">
              <line x1="8" y1="24" x2="14" y2="12" />
              <line x1="14" y1="23" x2="22" y2="10" />
              <line x1="20" y1="22" x2="30" y2="9" />
              <line x1="26" y1="21" x2="38" y2="8" />
              <line x1="32" y1="20" x2="46" y2="7" />
              <line x1="38" y1="19" x2="54" y2="6" />
              <line x1="44" y1="18" x2="62" y2="6" />
              <line x1="50" y1="17" x2="70" y2="7" />
            </g>

            {/* Pine Needles Fan 2 (Lower Sprig) */}
            <g stroke="#2F855A" strokeWidth="1.3" strokeLinecap="round" opacity="0.85">
              <line x1="12" y1="29" x2="20" y2="42" />
              <line x1="20" y1="31" x2="32" y2="44" />
              <line x1="28" y1="33" x2="44" y2="46" />
              <line x1="36" y1="34" x2="56" y2="46" />
              <line x1="46" y1="36" x2="68" y2="47" />
              <line x1="58" y1="37" x2="82" y2="46" />
            </g>

            {/* Holly Leaf 1 (Top) */}
            <path
              d="M28 22 C26 16 22 14 26 8 C29 10 33 11 36 6 C41 10 44 10 48 6 C50 11 54 13 58 12 C55 17 55 21 58 24 C53 22 49 23 46 26 C43 22 39 22 36 26 C33 22 30 23 28 22 Z"
              fill="url(#hollyGrad1)"
              stroke="#48BB78"
              strokeWidth="0.8"
            />
            {/* Holly Leaf Central Vein */}
            <path d="M26 21 Q40 18 56 13" stroke="#68D391" strokeWidth="0.8" strokeLinecap="round" opacity="0.75" />

            {/* Holly Leaf 2 (Bottom angle) */}
            <path
              d="M32 25 C32 31 29 33 34 38 C37 36 40 35 44 39 C47 35 50 35 54 38 C55 33 58 31 62 31 C58 27 57 23 60 19 C55 21 52 20 48 18 C46 22 43 22 39 19 C38 23 35 23 32 25 Z"
              fill="url(#pineGrad1)"
              stroke="#38A169"
              strokeWidth="0.8"
              opacity="0.9"
            />

            {/* Cluster of 3 Scarlet Winter Berries */}
            <g filter="drop-shadow(0 1px 2px rgba(0,0,0,0.4))">
              {/* Berry 1 */}
              <circle cx="34" cy="24" r="5" fill="url(#berryRed1)" />
              <circle cx="32.5" cy="22.5" r="1.3" fill="#FFFFFF" opacity="0.8" />

              {/* Berry 2 */}
              <circle cx="42" cy="27" r="5.5" fill="url(#berryRed1)" />
              <circle cx="40.5" cy="25" r="1.4" fill="#FFFFFF" opacity="0.85" />

              {/* Berry 3 */}
              <circle cx="40" cy="19" r="4.5" fill="url(#berryRed1)" />
              <circle cx="38.5" cy="17.5" r="1.2" fill="#FFFFFF" opacity="0.8" />
            </g>

            {/* Floating Gold Sparkle Stars */}
            {/* Star 1 */}
            <path
              d="M82 14 Q82 17 85 17 Q82 17 82 20 Q82 17 79 17 Q82 17 82 14 Z"
              fill="#FAF089"
              className="animate-pulse"
            />
            {/* Star 2 */}
            <path
              d="M102 32 Q102 34 104 34 Q102 34 102 36 Q102 34 100 34 Q102 34 102 32 Z"
              fill="#ECC94B"
              opacity="0.9"
            />
            {/* Starlight Dots */}
            <circle cx="70" cy="28" r="1.2" fill="#FAF089" opacity="0.8" />
            <circle cx="92" cy="18" r="1.5" fill="#ECC94B" opacity="0.75" />
            <circle cx="118" cy="24" r="1" fill="#FAF089" opacity="0.6" />
          </svg>
        </div>

        {/* ================= RIGHT BOTANICAL CLUSTER (FLIPPED) ================= */}
        <div className="absolute -right-2 sm:right-0 top-0 bottom-0 w-28 sm:w-44 md:w-56 h-full flex items-center justify-end">
          <svg
            viewBox="0 0 160 52"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full object-contain object-right opacity-95 drop-shadow-sm transform -scale-x-100"
            preserveAspectRatio="xMaxYMid meet"
          >
            {/* Pine Needle Branches */}
            <path d="M-10 26 C15 24 45 20 75 14" stroke="#22543D" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M-5 28 C25 30 55 36 90 40" stroke="#1C4532" strokeWidth="2" strokeLinecap="round" />

            {/* Pine Needles Fan */}
            <g stroke="#38A169" strokeWidth="1.4" strokeLinecap="round" opacity="0.9">
              <line x1="8" y1="24" x2="14" y2="12" />
              <line x1="14" y1="23" x2="22" y2="10" />
              <line x1="20" y1="22" x2="30" y2="9" />
              <line x1="26" y1="21" x2="38" y2="8" />
              <line x1="32" y1="20" x2="46" y2="7" />
              <line x1="38" y1="19" x2="54" y2="6" />
              <line x1="44" y1="18" x2="62" y2="6" />
              <line x1="50" y1="17" x2="70" y2="7" />
            </g>

            <g stroke="#2F855A" strokeWidth="1.3" strokeLinecap="round" opacity="0.85">
              <line x1="12" y1="29" x2="20" y2="42" />
              <line x1="20" y1="31" x2="32" y2="44" />
              <line x1="28" y1="33" x2="44" y2="46" />
              <line x1="36" y1="34" x2="56" y2="46" />
              <line x1="46" y1="36" x2="68" y2="47" />
            </g>

            {/* Holly Leaf */}
            <path
              d="M28 22 C26 16 22 14 26 8 C29 10 33 11 36 6 C41 10 44 10 48 6 C50 11 54 13 58 12 C55 17 55 21 58 24 C53 22 49 23 46 26 C43 22 39 22 36 26 C33 22 30 23 28 22 Z"
              fill="url(#hollyGrad1)"
              stroke="#48BB78"
              strokeWidth="0.8"
            />
            <path d="M26 21 Q40 18 56 13" stroke="#68D391" strokeWidth="0.8" strokeLinecap="round" opacity="0.75" />

            {/* Berries Cluster */}
            <circle cx="34" cy="24" r="5" fill="url(#berryRed1)" />
            <circle cx="32.5" cy="22.5" r="1.3" fill="#FFFFFF" opacity="0.8" />
            <circle cx="42" cy="27" r="5.5" fill="url(#berryRed1)" />
            <circle cx="40.5" cy="25" r="1.4" fill="#FFFFFF" opacity="0.85" />
            <circle cx="40" cy="19" r="4.5" fill="url(#berryRed1)" />
            <circle cx="38.5" cy="17.5" r="1.2" fill="#FFFFFF" opacity="0.8" />

            {/* Sparkles */}
            <path
              d="M78 16 Q78 19 81 19 Q78 19 78 22 Q78 19 75 19 Q78 19 78 16 Z"
              fill="#FAF089"
              className="animate-pulse"
            />
            <circle cx="95" cy="28" r="1.3" fill="#ECC94B" opacity="0.8" />
            <circle cx="112" cy="18" r="1.1" fill="#FAF089" opacity="0.7" />
          </svg>
        </div>
      </div>
    );
  }

  // Christmas Cranberry & Gold Theme (Rich Burgundy + Winter Holly & Gold Starlight)
  if (theme === 'christmas_cranberry') {
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden select-none" aria-hidden="true">
        {/* Soft golden starlight ambient vignette */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-amber-300/10 via-transparent to-black/30" />

        {/* LEFT BOTANICAL OVERLAY */}
        <div className="absolute -left-2 sm:left-0 top-0 bottom-0 w-28 sm:w-44 md:w-56 h-full flex items-center">
          <svg
            viewBox="0 0 160 52"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full object-contain object-left opacity-90 drop-shadow-sm"
          >
            <defs>
              <linearGradient id="cranHolly1" x1="0" y1="0" x2="60" y2="40" gradientUnits="userSpaceOnUse">
                <stop stopColor="#38A169" />
                <stop offset="0.6" stopColor="#1C4532" />
                <stop offset="1" stopColor="#0F2D21" />
              </linearGradient>
              <radialGradient id="goldPearl" cx="35%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#FFFFF0" />
                <stop offset="40%" stopColor="#F6E05E" />
                <stop offset="85%" stopColor="#D69E2E" />
                <stop offset="100%" stopColor="#975A16" />
              </radialGradient>
            </defs>

            {/* Frosted Evergreen Sprig */}
            <path d="M-5 24 C20 22 50 18 80 12" stroke="#22543D" strokeWidth="2" strokeLinecap="round" />
            <g stroke="#48BB78" strokeWidth="1.3" strokeLinecap="round" opacity="0.85">
              <line x1="10" y1="23" x2="18" y2="10" />
              <line x1="18" y1="21" x2="28" y2="9" />
              <line x1="26" y1="20" x2="38" y2="8" />
              <line x1="36" y1="18" x2="50" y2="7" />
              <line x1="48" y1="16" x2="64" y2="7" />
            </g>

            {/* Holly Leaves with Gold Leaf Edge */}
            <path
              d="M26 22 C24 16 20 14 24 8 C27 10 31 11 34 6 C39 10 42 10 46 6 C48 11 52 13 56 12 C53 17 53 21 56 24 C51 22 47 23 44 26 C41 22 37 22 34 26 C31 22 28 23 26 22 Z"
              fill="url(#cranHolly1)"
              stroke="#D69E2E"
              strokeWidth="0.75"
            />

            {/* Festive Golden Baubles / Pearls */}
            <circle cx="36" cy="24" r="4.5" fill="url(#goldPearl)" />
            <circle cx="34.8" cy="22.5" r="1.2" fill="#FFFFFF" opacity="0.9" />
            <circle cx="44" cy="26" r="5" fill="url(#goldPearl)" />
            <circle cx="42.8" cy="24.5" r="1.3" fill="#FFFFFF" opacity="0.9" />

            {/* Starlight Constellation */}
            <path d="M72 16 Q72 19 75 19 Q72 19 72 22 Q72 19 69 19 Q72 19 72 16 Z" fill="#ECC94B" className="animate-pulse" />
            <path d="M96 30 Q96 32 98 32 Q96 32 96 34 Q96 32 94 32 Q96 32 96 30 Z" fill="#FAF089" opacity="0.85" />
            <circle cx="86" cy="26" r="1.2" fill="#FAF089" opacity="0.8" />
            <circle cx="110" cy="18" r="1.4" fill="#ECC94B" opacity="0.7" />
          </svg>
        </div>

        {/* RIGHT BOTANICAL OVERLAY (FLIPPED) */}
        <div className="absolute -right-2 sm:right-0 top-0 bottom-0 w-28 sm:w-44 md:w-56 h-full flex items-center justify-end">
          <svg
            viewBox="0 0 160 52"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full object-contain object-right opacity-90 drop-shadow-sm transform -scale-x-100"
          >
            <path d="M-5 24 C20 22 50 18 80 12" stroke="#22543D" strokeWidth="2" strokeLinecap="round" />
            <g stroke="#48BB78" strokeWidth="1.3" strokeLinecap="round" opacity="0.85">
              <line x1="10" y1="23" x2="18" y2="10" />
              <line x1="18" y1="21" x2="28" y2="9" />
              <line x1="26" y1="20" x2="38" y2="8" />
              <line x1="36" y1="18" x2="50" y2="7" />
            </g>
            <path
              d="M26 22 C24 16 20 14 24 8 C27 10 31 11 34 6 C39 10 42 10 46 6 C48 11 52 13 56 12 C53 17 53 21 56 24 C51 22 47 23 44 26 C41 22 37 22 34 26 C31 22 28 23 26 22 Z"
              fill="url(#cranHolly1)"
              stroke="#D69E2E"
              strokeWidth="0.75"
            />
            <circle cx="36" cy="24" r="4.5" fill="url(#goldPearl)" />
            <circle cx="44" cy="26" r="5" fill="url(#goldPearl)" />
            <path d="M72 16 Q72 19 75 19 Q72 19 72 22 Q72 19 69 19 Q72 19 72 16 Z" fill="#ECC94B" className="animate-pulse" />
            <circle cx="86" cy="26" r="1.2" fill="#FAF089" opacity="0.8" />
          </svg>
        </div>
      </div>
    );
  }

  // Golden New Year / Celebration Theme (Midnight Sky + Champagne Sparkles + Starbursts)
  if (theme === 'golden_new_year') {
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden select-none" aria-hidden="true">
        {/* Golden champagne aura */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-amber-400/15 via-transparent to-transparent opacity-80" />

        {/* LEFT CELEBRATION STARBURSTS */}
        <div className="absolute left-0 top-0 bottom-0 w-32 sm:w-48 h-full flex items-center">
          <svg viewBox="0 0 140 52" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full opacity-90">
            {/* Grand Starburst 1 */}
            <g transform="translate(30, 26)">
              <path d="M0 -14 Q0 0 14 0 Q0 0 0 14 Q0 0 -14 0 Q0 0 0 -14 Z" fill="#ECC94B" className="animate-pulse" />
              <path d="M0 -8 Q0 0 8 0 Q0 0 0 8 Q0 0 -8 0 Q0 0 0 -8 Z" fill="#FFFDF0" />
            </g>

            {/* Sparkle 2 */}
            <g transform="translate(65, 14)">
              <path d="M0 -9 Q0 0 9 0 Q0 0 0 9 Q0 0 -9 0 Q0 0 0 -9 Z" fill="#FAF089" />
            </g>

            {/* Sparkle 3 */}
            <g transform="translate(95, 34)">
              <path d="M0 -7 Q0 0 7 0 Q0 0 0 7 Q0 0 -7 0 Q0 0 0 -7 Z" fill="#ECC94B" opacity="0.85" />
            </g>

            {/* Stardust particles */}
            <circle cx="15" cy="14" r="1.5" fill="#FAF089" opacity="0.8" />
            <circle cx="48" cy="38" r="1.8" fill="#ECC94B" opacity="0.75" />
            <circle cx="80" cy="22" r="1.3" fill="#FFFDF0" opacity="0.9" />
            <circle cx="115" cy="16" r="1.6" fill="#D69E2E" opacity="0.7" />
          </svg>
        </div>

        {/* RIGHT CELEBRATION STARBURSTS (FLIPPED) */}
        <div className="absolute right-0 top-0 bottom-0 w-32 sm:w-48 h-full flex items-center justify-end">
          <svg viewBox="0 0 140 52" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full opacity-90 transform -scale-x-100">
            <g transform="translate(30, 26)">
              <path d="M0 -14 Q0 0 14 0 Q0 0 0 14 Q0 0 -14 0 Q0 0 0 -14 Z" fill="#ECC94B" className="animate-pulse" />
              <path d="M0 -8 Q0 0 8 0 Q0 0 0 8 Q0 0 -8 0 Q0 0 0 -8 Z" fill="#FFFDF0" />
            </g>
            <g transform="translate(65, 14)">
              <path d="M0 -9 Q0 0 9 0 Q0 0 0 9 Q0 0 -9 0 Q0 0 0 -9 Z" fill="#FAF089" />
            </g>
            <circle cx="15" cy="14" r="1.5" fill="#FAF089" opacity="0.8" />
            <circle cx="80" cy="22" r="1.3" fill="#FFFDF0" opacity="0.9" />
          </svg>
        </div>
      </div>
    );
  }

  // Fresh Farm Harvest Theme (Midnight Pine + Golden Grain Ears + Botanical Leaves)
  if (theme === 'harvest_green') {
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden select-none" aria-hidden="true">
        {/* Soft harvest sunbeam wash */}
        <div className="absolute inset-0 bg-gradient-to-r from-emerald-900/40 via-transparent to-emerald-900/40" />

        {/* LEFT HARVEST BOTANICALS */}
        <div className="absolute left-0 top-0 bottom-0 w-28 sm:w-44 h-full flex items-center">
          <svg viewBox="0 0 140 52" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full opacity-85">
            {/* Grain / Wheat Stalk 1 */}
            <path d="M-5 35 C20 32 45 26 70 14" stroke="#D69E2E" strokeWidth="2" strokeLinecap="round" />
            {/* Grain Grains along stalk */}
            <g fill="#ECC94B" stroke="#B7791F" strokeWidth="0.5">
              <ellipse cx="25" cy="29" rx="3.5" ry="2" transform="rotate(-35 25 29)" />
              <ellipse cx="32" cy="26" rx="3.5" ry="2" transform="rotate(25 32 26)" />
              <ellipse cx="39" cy="23" rx="3.5" ry="2" transform="rotate(-35 39 23)" />
              <ellipse cx="46" cy="20" rx="3.5" ry="2" transform="rotate(25 46 20)" />
              <ellipse cx="53" cy="18" rx="3.5" ry="2" transform="rotate(-35 53 18)" />
              <ellipse cx="60" cy="16" rx="3.5" ry="2" transform="rotate(25 60 16)" />
              <ellipse cx="68" cy="14" rx="3.5" ry="1.8" transform="rotate(-15 68 14)" />
            </g>

            {/* Organic Farm Leaves */}
            <path
              d="M10 24 C14 16 24 15 32 18 C30 25 24 28 10 24 Z"
              fill="#2F855A"
              stroke="#48BB78"
              strokeWidth="0.8"
              opacity="0.9"
            />
            <path
              d="M26 34 C32 38 42 36 46 30 C40 28 32 28 26 34 Z"
              fill="#276749"
              stroke="#38A169"
              strokeWidth="0.8"
              opacity="0.85"
            />
            {/* Sunlit particles */}
            <circle cx="85" cy="22" r="1.3" fill="#FAF089" opacity="0.8" />
            <circle cx="100" cy="32" r="1.1" fill="#ECC94B" opacity="0.7" />
          </svg>
        </div>

        {/* RIGHT HARVEST BOTANICALS (FLIPPED) */}
        <div className="absolute right-0 top-0 bottom-0 w-28 sm:w-44 h-full flex items-center justify-end">
          <svg viewBox="0 0 140 52" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full opacity-85 transform -scale-x-100">
            <path d="M-5 35 C20 32 45 26 70 14" stroke="#D69E2E" strokeWidth="2" strokeLinecap="round" />
            <g fill="#ECC94B" stroke="#B7791F" strokeWidth="0.5">
              <ellipse cx="25" cy="29" rx="3.5" ry="2" transform="rotate(-35 25 29)" />
              <ellipse cx="32" cy="26" rx="3.5" ry="2" transform="rotate(25 32 26)" />
              <ellipse cx="39" cy="23" rx="3.5" ry="2" transform="rotate(-35 39 23)" />
              <ellipse cx="46" cy="20" rx="3.5" ry="2" transform="rotate(25 46 20)" />
              <ellipse cx="53" cy="18" rx="3.5" ry="2" transform="rotate(-35 53 18)" />
            </g>
            <path
              d="M10 24 C14 16 24 15 32 18 C30 25 24 28 10 24 Z"
              fill="#2F855A"
              stroke="#48BB78"
              strokeWidth="0.8"
              opacity="0.9"
            />
            <circle cx="85" cy="22" r="1.3" fill="#FAF089" opacity="0.8" />
          </svg>
        </div>
      </div>
    );
  }

  // Classic fallback themes (Clean subtle leaf watermark)
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden select-none opacity-20" aria-hidden="true">
      <div className="absolute -left-6 top-1/2 -translate-y-1/2 w-28 h-28 bg-white/5 rounded-full blur-xl" />
      <div className="absolute -right-6 top-1/2 -translate-y-1/2 w-28 h-28 bg-white/5 rounded-full blur-xl" />
    </div>
  );
}
