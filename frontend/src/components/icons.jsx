const Icon = ({ children, className = '' }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 ${/\bsize-/.test(className) ? '' : 'size-6'} ${className}`} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
)
export const CalendarIcon = (p) => <Icon {...p}><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 2.8v4M16 2.8v4" /></Icon>
export const PersonIcon = (p) => <Icon {...p}><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6" /></Icon>
export const BackIcon = (p) => <Icon {...p}><path d="M15 5l-7 7 7 7" /></Icon>
export const NextIcon = (p) => <Icon {...p}><path d="M9 5l7 7-7 7" /></Icon>
export const PlusIcon = (p) => <Icon {...p}><path d="M12 5v14M5 12h14" /></Icon>
export const MinusIcon = (p) => <Icon {...p}><path d="M5 12h14" /></Icon>
export const CloseIcon = (p) => <Icon {...p}><path d="M6 6l12 12M18 6L6 18" /></Icon>
export const SearchIcon = (p) => <Icon {...p}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></Icon>
export const InfoIcon = (p) => <Icon {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 11.5v4.5M12 8v.01" /></Icon>
export const PencilIcon = (p) => <Icon {...p}><path d="M4.5 19.5l1-4L16 5l3 3L8.5 18.5z" /></Icon>
export const CheckIcon = (p) => <Icon {...p}><path d="M5 12.5l4.5 4.5L19 7.5" /></Icon>
export const ChevronIcon = (p) => <Icon {...p}><path d="M6 9.5l6 6 6-6" /></Icon>
export const HomeIcon = (p) => <Icon {...p}><path d="M4 11l8-7 8 7v8.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" /><path d="M9.5 20v-6h5v6" /></Icon>
export const TrendIcon = (p) => <Icon {...p}><path d="M4 17l5.5-6 4 3.5L20 7" /><path d="M15 7h5v5" /></Icon>
export const FlatIcon = (p) => <Icon {...p}><path d="M4 12h16M16 8l4 4-4 4" /></Icon>
export const TapeIcon = (p) => <Icon {...p}><rect x="3" y="8" width="18" height="8" rx="2" /><path d="M7.5 8v3M12 8v4M16.5 8v3" /></Icon>
export const PlayIcon = (p) => <Icon {...p}><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" /></Icon>
export const MedalIcon = (p) => <Icon {...p}><circle cx="12" cy="15" r="5.5" /><path d="M9 10L6 3.5M15 10l3-6.5M10.5 15l1.200 1.200 2-2.400" /></Icon>
export const UpIcon = (p) => <Icon {...p}><path d="M6 14.500l6-6 6 6" /></Icon>
export const MoreIcon = (p) => <Icon {...p}><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.200" /></Icon>
export const SwapIcon = (p) => <Icon {...p}><path d="M4.500 8.500h14M14.500 4.500l4 4-4 4M19.500 15.500h-14M9.500 11.500l-4 4 4 4" /></Icon>
export const SortIcon = (p) => <Icon {...p}><path d="M8 19.500v-15M4.500 8L8 4.500 11.500 8M16 4.500v15M12.500 16l3.500 3.500 3.500-3.500" /></Icon>
export const GripIcon = (p) => <Icon {...p}><path d="M5 9h14M5 15h14" /></Icon>
export const ListIcon = (p) => <Icon {...p}><path d="M9.500 6.500h10M9.500 12h10M9.500 17.500h10M4.500 6.500h.01M4.500 12h.01M4.500 17.500h.01" /></Icon>
export const MailIcon = (p) => <Icon {...p}><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="M4.5 8l7.5 5.5L19.5 8" /></Icon>
export const PeopleIcon = (p) => <Icon {...p}><circle cx="9" cy="8.5" r="3.5" /><path d="M3 19.5c.5-3.5 2.800-5 6-5s5.5 1.5 6 5M15.5 5.300a3.5 3.5 0 0 1 0 6.400M17.800 15c1.900.7 2.900 2.200 3.200 4.5" /></Icon>
export const KeyIcon = (p) => <Icon {...p}><circle cx="8" cy="15.5" r="4" /><path d="M11 12.5L19.5 4M16 7.5l3 3" /></Icon>
export const PawIcon = ({ className = 'size-6' }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="currentColor">
    <ellipse cx="4.6" cy="11" rx="2.200" ry="2.800" /><ellipse cx="9.200" cy="5.800" rx="2.300" ry="3" /><ellipse cx="14.800" cy="5.800" rx="2.300" ry="3" /><ellipse cx="19.400" cy="11" rx="2.200" ry="2.800" />
    <path d="M12 11c-3.200 0-6 3.500-6 6.200 0 1.800 1.300 2.800 2.900 2.800 1.200 0 2-.5 3.100-.5s1.900.5 3.100.5c1.600 0 2.900-1 2.900-2.800 0-2.700-2.800-6.200-6-6.200z" />
  </svg>
)
export const StarIcon = ({ filled, className = 'size-6' }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill={filled ? 'var(--color-butter)' : 'none'} stroke={filled ? '#8a6410' : 'currentColor'} strokeWidth="2" strokeLinejoin="round">
    <path d="M12 3.5l2.600 5.300 5.900.9-4.300 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800-4.300-4.100 5.900-.9z" />
  </svg>
)
