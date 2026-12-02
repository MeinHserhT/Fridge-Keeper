'use client';

import React from 'react';
import type { FoodIconKey } from '@/lib/types';

interface FoodIllustrationProps {
  iconKey: FoodIconKey;
  emoji: string;
  mode?: 'illustrated' | 'emoji';
  size?: number;
  className?: string;
}

const STROKE = '#1E293B';

function FoodIllustration({
  iconKey,
  emoji,
  mode = 'illustrated',
  size = 46,
  className = '',
}: FoodIllustrationProps) {
  if (mode === 'emoji') {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex items-center justify-center select-none leading-none ${className}`}
        style={{ width: size, height: size, fontSize: Math.round(size * 0.72) }}
      >
        {emoji || '📦'}
      </span>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {renderCartoonGraphic(iconKey)}
    </svg>
  );
}

function renderCartoonGraphic(key: FoodIconKey): React.ReactNode {
  switch (key) {
    case 'milk':
      return (
        <g>
          <path d="M18 22L24 12H40L46 22V54C46 56.2 44.2 58 42 58H22C19.8 58 18 56.2 18 54V22Z" fill="#FFFFFF" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M24 12H40V8H24V12Z" fill="#E0F2FE" stroke={STROKE} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M18 22H46" stroke={STROKE} strokeWidth="2.4" />
          <rect x="22" y="30" width="20" height="16" rx="3" fill="#38BDF8" stroke={STROKE} strokeWidth="2.2" />
          <circle cx="32" cy="38" r="4" fill="#FFFFFF" />
        </g>
      );
    case 'cheese':
      return (
        <g>
          <path d="M10 34L48 16L54 28V48C54 50 52 52 50 52H14C11.8 52 10 50.2 10 48V34Z" fill="#FACC15" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M10 34H54" stroke={STROKE} strokeWidth="2.4" />
          <circle cx="23" cy="43" r="4" fill="#EAB308" stroke={STROKE} strokeWidth="2" />
          <circle cx="38" cy="41" r="3" fill="#EAB308" stroke={STROKE} strokeWidth="2" />
          <circle cx="46" cy="46" r="2.2" fill="#EAB308" />
        </g>
      );
    case 'butter':
      return (
        <g>
          <rect x="10" y="38" width="44" height="12" rx="4" fill="#E2E8F0" stroke={STROKE} strokeWidth="2.4" />
          <rect x="16" y="22" width="32" height="18" rx="4" fill="#FDE047" stroke={STROKE} strokeWidth="2.6" />
          <path d="M22 28H34" stroke="#FEF9C3" strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case 'yogurt':
      return (
        <g>
          <path d="M15 24H49L44 54C43.7 55.8 42.1 57 40.3 57H23.7C21.9 57 20.3 55.8 20 54L15 24Z" fill="#FFFFFF" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <rect x="12" y="18" width="40" height="7" rx="3.5" fill="#F472B6" stroke={STROKE} strokeWidth="2.4" />
          <rect x="20" y="34" width="24" height="12" rx="3" fill="#FCE7F3" stroke={STROKE} strokeWidth="2" />
          <circle cx="32" cy="40" r="3.5" fill="#EC4899" />
        </g>
      );
    case 'eggs':
      return (
        <g>
          <rect x="8" y="32" width="48" height="20" rx="5" fill="#E7CBA9" stroke={STROKE} strokeWidth="2.6" />
          <ellipse cx="20" cy="29" rx="6.5" ry="8.5" fill="#FFFBEB" stroke={STROKE} strokeWidth="2.4" />
          <ellipse cx="32" cy="29" rx="6.5" ry="8.5" fill="#FEF3C7" stroke={STROKE} strokeWidth="2.4" />
          <ellipse cx="44" cy="29" rx="6.5" ry="8.5" fill="#FFFBEB" stroke={STROKE} strokeWidth="2.4" />
          <path d="M8 38H56" stroke={STROKE} strokeWidth="2.2" />
        </g>
      );
    case 'beef':
      return (
        <g>
          <path d="M14 34C14 22 25 14 39 16C50 18 54 27 52 38C50 48 40 53 28 52C19 51 14 44 14 34Z" fill="#DC2626" stroke={STROKE} strokeWidth="2.6" />
          <path d="M18 35C18 26 26 20 37 21C45 22 48 28 46 37C44 44 37 47 28 46C21 45 18 41 18 35Z" fill="#EF4444" />
          <circle cx="30" cy="31" r="5" fill="#FEF2F2" stroke={STROKE} strokeWidth="2.2" />
          <path d="M37 29C40 31 41 36 39 40" stroke="#FECACA" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      );
    case 'chicken':
      return (
        <g>
          <path d="M22 18C32 12 46 16 50 26C54 36 47 46 37 46C31 46 26 43 22 40L15 47C13 49 10 49 9 46C8 44 10 41 12 40L18 34C15 28 16 21 22 18Z" fill="#F59E0B" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="11" cy="48" r="3.5" fill="#FFFBEB" stroke={STROKE} strokeWidth="2.2" />
          <circle cx="15" cy="51" r="3.5" fill="#FFFBEB" stroke={STROKE} strokeWidth="2.2" />
          <path d="M32 24C37 22 42 25 44 29" stroke="#FEF3C7" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      );
    case 'fish':
      return (
        <g>
          <path d="M12 34C18 22 33 18 46 26L56 18V46L46 38C33 46 18 42 12 34Z" fill="#FB923C" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M24 23C27 29 27 37 24 41" stroke="#FED7AA" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M32 23C35 29 35 37 32 41" stroke="#FED7AA" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="19" cy="31" r="2.2" fill={STROKE} />
        </g>
      );
    case 'shrimp':
      return (
        <g>
          <path d="M44 20C32 14 18 20 16 32C14 43 24 52 36 50C43 49 46 43 44 38C42 33 34 34 33 38" fill="#FB7185" stroke={STROKE} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M44 20L52 16M44 20L50 26" stroke="#F43F5E" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="38" cy="24" r="2" fill={STROKE} />
        </g>
      );
    case 'tofu':
      return (
        <g>
          <rect x="14" y="20" width="36" height="30" rx="5" fill="#FEF9C3" stroke={STROKE} strokeWidth="2.6" />
          <path d="M14 34H50M32 20V50" stroke="#D97706" strokeWidth="1.8" strokeDasharray="3 3" />
        </g>
      );
    case 'apple':
      return (
        <g>
          <path d="M32 22C24 16 14 22 14 34C14 46 22 55 30 55C31.5 55 32 54 32 54C32 54 32.5 55 34 55C42 55 50 46 50 34C50 22 40 16 32 22Z" fill="#EF4444" stroke={STROKE} strokeWidth="2.6" />
          <path d="M32 21V12" stroke="#78350F" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M32 15C38 11 43 13 42 18C38 19 34 18 32 15Z" fill="#22C55E" stroke={STROKE} strokeWidth="2" />
          <path d="M22 29C20 33 20 38 22 41" stroke="#FCA5A5" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      );
    case 'banana':
      return (
        <g>
          <path d="M16 44C28 48 44 40 48 20C50 18 52 19 52 22C50 44 34 56 15 50C12 49 12 44 16 44Z" fill="#FACC15" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M47 20L50 14" stroke="#78350F" strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case 'orange':
      return (
        <g>
          <circle cx="32" cy="36" r="18" fill="#FB923C" stroke={STROKE} strokeWidth="2.6" />
          <path d="M32 18V12" stroke="#78350F" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M32 15C38 11 44 13 42 18C38 19 34 18 32 15Z" fill="#22C55E" stroke={STROKE} strokeWidth="2" />
          <circle cx="24" cy="30" r="2" fill="#FED7AA" />
          <circle cx="22" cy="36" r="1.4" fill="#FED7AA" />
        </g>
      );
    case 'berries':
      return (
        <g>
          <path d="M18 28C18 22 46 22 46 28C46 40 37 54 32 54C27 54 18 40 18 28Z" fill="#F43F5E" stroke={STROKE} strokeWidth="2.6" />
          <path d="M22 24L32 16L42 24L36 27L32 23L28 27L22 24Z" fill="#22C55E" stroke={STROKE} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="27" cy="34" r="1.4" fill="#FEF08A" />
          <circle cx="35" cy="33" r="1.4" fill="#FEF08A" />
          <circle cx="31" cy="42" r="1.4" fill="#FEF08A" />
        </g>
      );
    case 'tomato':
      return (
        <g>
          <ellipse cx="32" cy="37" rx="19" ry="16" fill="#EF4444" stroke={STROKE} strokeWidth="2.6" />
          <path d="M24 22L32 26L40 22L35 28L32 24L29 28L24 22Z" fill="#16A34A" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M32 23V16" stroke="#16A34A" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M21 33C19 37 20 41 22 44" stroke="#FCA5A5" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      );
    case 'broccoli':
      return (
        <g>
          <path d="M27 36H37L39 54H25L27 36Z" fill="#86EFAC" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="22" cy="28" r="9" fill="#16A34A" stroke={STROKE} strokeWidth="2.4" />
          <circle cx="42" cy="28" r="9" fill="#16A34A" stroke={STROKE} strokeWidth="2.4" />
          <circle cx="32" cy="22" r="10" fill="#22C55E" stroke={STROKE} strokeWidth="2.4" />
        </g>
      );
    case 'carrot':
      return (
        <g>
          <path d="M22 24C22 18 42 18 42 24L35 55C34.4 57 29.6 57 29 55L22 24Z" fill="#F97316" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M32 19L26 10M32 19V9M32 19L38 10" stroke="#16A34A" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M26 30H33M28 38H34" stroke="#C2410C" strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 'greens':
      return (
        <g>
          <ellipse cx="24" cy="34" rx="11" ry="16" transform="rotate(-18 24 34)" fill="#22C55E" stroke={STROKE} strokeWidth="2.4" />
          <ellipse cx="40" cy="34" rx="11" ry="16" transform="rotate(18 40 34)" fill="#16A34A" stroke={STROKE} strokeWidth="2.4" />
          <ellipse cx="32" cy="32" rx="11" ry="18" fill="#4ADE80" stroke={STROKE} strokeWidth="2.4" />
          <path d="M32 22V52" stroke="#15803D" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    case 'onion':
      return (
        <g>
          <path d="M32 16C36 22 48 27 48 39C48 48 41 54 32 54C23 54 16 48 16 39C16 27 28 22 32 16Z" fill="#C084FC" stroke={STROKE} strokeWidth="2.6" />
          <path d="M32 16V10" stroke="#16A34A" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M32 22C27 30 27 44 32 52M32 22C37 30 37 44 32 52" stroke="#A855F7" strokeWidth="2" />
        </g>
      );
    case 'mushroom':
      return (
        <g>
          <path d="M25 34H39V52C39 54 37 56 35 56H29C27 56 25 54 25 52V34Z" fill="#FDE68A" stroke={STROKE} strokeWidth="2.6" />
          <path d="M12 36C12 22 21 14 32 14C43 14 52 22 52 36H12Z" fill="#D6D3D1" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="24" cy="25" r="3" fill="#A8A29E" />
          <circle cx="38" cy="23" r="2.5" fill="#A8A29E" />
        </g>
      );
    case 'juice':
      return (
        <g>
          <rect x="18" y="20" width="28" height="38" rx="4" fill="#FDBA74" stroke={STROKE} strokeWidth="2.6" />
          <path d="M26 20V14L34 10" stroke={STROKE} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="32" cy="39" r="8" fill="#F97316" stroke={STROKE} strokeWidth="2.2" />
        </g>
      );
    case 'water':
      return (
        <g>
          <rect x="26" y="8" width="12" height="6" rx="2" fill="#0284C7" stroke={STROKE} strokeWidth="2.2" />
          <path d="M24 14H40L44 24V54C44 56 42 58 40 58H24C22 58 20 56 20 54V24L24 14Z" fill="#BAE6FD" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <rect x="20" y="30" width="24" height="14" fill="#38BDF8" stroke={STROKE} strokeWidth="2" />
        </g>
      );
    case 'soda':
      return (
        <g>
          <rect x="18" y="14" width="28" height="44" rx="6" fill="#EF4444" stroke={STROKE} strokeWidth="2.6" />
          <path d="M18 22H46M18 48H46" stroke={STROKE} strokeWidth="2.2" />
          <rect x="22" y="10" width="20" height="4" rx="2" fill="#CBD5E1" stroke={STROKE} strokeWidth="2" />
          <path d="M24 35H40" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      );
    case 'sauce':
      return (
        <g>
          <rect x="27" y="8" width="10" height="7" rx="2" fill="#DC2626" stroke={STROKE} strokeWidth="2.2" />
          <path d="M26 15H38L42 28V54C42 56 40 58 38 58H26C24 58 22 56 22 54V28L26 15Z" fill="#991B1B" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <rect x="24" y="32" width="16" height="14" rx="2" fill="#FEF3C7" stroke={STROKE} strokeWidth="2" />
        </g>
      );
    case 'ice_cream':
      return (
        <g>
          <path d="M14 26H50L46 54C45.7 55.8 44.1 57 42.3 57H21.7C19.9 57 18.3 55.8 18 54L14 26Z" fill="#FDF2F8" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <rect x="12" y="20" width="40" height="8" rx="4" fill="#38BDF8" stroke={STROKE} strokeWidth="2.4" />
          <circle cx="32" cy="41" r="8" fill="#F472B6" stroke={STROKE} strokeWidth="2" />
        </g>
      );
    case 'frozen_food':
      return (
        <g>
          <rect x="10" y="16" width="44" height="38" rx="6" fill="#BAE6FD" stroke={STROKE} strokeWidth="2.6" />
          <rect x="16" y="22" width="32" height="26" rx="3" fill="#FFFFFF" stroke={STROKE} strokeWidth="2" />
          <path d="M32 27V43M24 35H40M26.5 29.5L37.5 40.5M37.5 29.5L26.5 40.5" stroke="#0284C7" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    case 'rice':
      return (
        <g>
          <path d="M16 18L20 12H44L48 18V52C48 55 45 57 42 57H22C19 57 16 55 16 52V18Z" fill="#FEF3C7" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M16 18H48" stroke={STROKE} strokeWidth="2.2" />
          <circle cx="32" cy="38" r="10" fill="#F59E0B" stroke={STROKE} strokeWidth="2.2" />
          <path d="M26 40C28 35 36 35 38 40H26Z" fill="#FFFFFF" />
        </g>
      );
    case 'pasta':
      return (
        <g>
          <rect x="16" y="12" width="32" height="44" rx="4" fill="#FDE047" stroke={STROKE} strokeWidth="2.6" />
          <rect x="21" y="22" width="22" height="24" rx="2" fill="#FEF9C3" stroke={STROKE} strokeWidth="2" />
          <path d="M26 24V44M32 24V44M38 24V44" stroke="#CA8A04" strokeWidth="2.2" />
        </g>
      );
    case 'noodles':
      return (
        <g>
          <path d="M14 24H50L45 54C44.7 55.8 43.1 57 41.3 57H22.7C20.9 57 19.3 55.8 19 54L14 24Z" fill="#EF4444" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <rect x="12" y="18" width="40" height="7" rx="3" fill="#FDE047" stroke={STROKE} strokeWidth="2.4" />
          <path d="M22 38C25 34 29 42 32 38C35 34 39 42 42 38" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
        </g>
      );
    case 'bread':
      return (
        <g>
          <path d="M12 32C12 20 20 14 32 14C44 14 52 20 52 32V48C52 51 49 54 46 54H18C15 54 12 51 12 48V32Z" fill="#D97706" stroke={STROKE} strokeWidth="2.6" />
          <path d="M18 34C18 25 24 20 32 20C40 20 46 25 46 34V48H18V34Z" fill="#FDE68A" stroke={STROKE} strokeWidth="2" />
          <path d="M24 20L27 25M34 19L37 24" stroke="#92400E" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    case 'cereal':
      return (
        <g>
          <rect x="14" y="12" width="36" height="44" rx="4" fill="#FB923C" stroke={STROKE} strokeWidth="2.6" />
          <circle cx="32" cy="36" r="10" fill="#FFFBEB" stroke={STROKE} strokeWidth="2.2" />
          <circle cx="29" cy="34" r="2.2" fill="#D97706" />
          <circle cx="35" cy="35" r="2.2" fill="#D97706" />
          <circle cx="32" cy="39" r="2.2" fill="#F59E0B" />
        </g>
      );
    case 'canned':
      return (
        <g>
          <rect x="16" y="16" width="32" height="40" rx="5" fill="#CBD5E1" stroke={STROKE} strokeWidth="2.6" />
          <rect x="16" y="24" width="32" height="24" fill="#EF4444" stroke={STROKE} strokeWidth="2.2" />
          <ellipse cx="32" cy="16" rx="16" ry="4" fill="#E2E8F0" stroke={STROKE} strokeWidth="2.4" />
          <circle cx="32" cy="36" r="6" fill="#FEF2F2" />
        </g>
      );
    case 'chips':
      return (
        <g>
          <path d="M16 14H48L45 54H19L16 14Z" fill="#A855F7" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="32" cy="34" r="9" fill="#FDE047" stroke={STROKE} strokeWidth="2.2" />
        </g>
      );
    case 'oil':
      return (
        <g>
          <rect x="27" y="8" width="10" height="7" rx="2" fill="#3F6212" stroke={STROKE} strokeWidth="2.2" />
          <path d="M26 15H38L44 28V54C44 56 42 58 40 58H24C22 58 20 56 20 54V28L26 15Z" fill="#A3E635" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <rect x="23" y="34" width="18" height="14" rx="2" fill="#FEF9C3" stroke={STROKE} strokeWidth="2" />
        </g>
      );
    case 'spices':
      return (
        <g>
          <rect x="20" y="12" width="24" height="8" rx="3" fill="#94A3B8" stroke={STROKE} strokeWidth="2.4" />
          <rect x="18" y="20" width="28" height="36" rx="6" fill="#F59E0B" stroke={STROKE} strokeWidth="2.6" />
          <rect x="22" y="30" width="20" height="14" rx="2" fill="#FFFBEB" stroke={STROKE} strokeWidth="2" />
        </g>
      );
    case 'coffee':
      return (
        <g>
          <rect x="16" y="14" width="32" height="42" rx="5" fill="#78350F" stroke={STROKE} strokeWidth="2.6" />
          <ellipse cx="32" cy="36" rx="7" ry="10" fill="#D97706" stroke={STROKE} strokeWidth="2.2" />
          <path d="M32 27C30 33 34 39 32 45" stroke={STROKE} strokeWidth="2" />
        </g>
      );
    case 'cleaning':
      return (
        <g>
          <path d="M24 12H40L44 18H36V24H28V18H20L24 12Z" fill="#0284C7" stroke={STROKE} strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M22 24H42L46 54C46 56 44 58 42 58H22C20 58 18 56 18 54L22 24Z" fill="#38BDF8" stroke={STROKE} strokeWidth="2.6" strokeLinejoin="round" />
          <rect x="24" y="34" width="16" height="14" rx="2" fill="#FFFFFF" stroke={STROKE} strokeWidth="2" />
        </g>
      );
    case 'box':
    default:
      return (
        <g>
          <rect x="12" y="18" width="40" height="36" rx="5" fill="#E2C29B" stroke={STROKE} strokeWidth="2.6" />
          <path d="M12 28H52M32 18V28" stroke={STROKE} strokeWidth="2.4" />
          <rect x="24" y="34" width="16" height="10" rx="2" fill="#FFFFFF" stroke={STROKE} strokeWidth="2" />
        </g>
      );
  }
}

export default React.memo(FoodIllustration);

