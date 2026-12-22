const Icon = ({ children, className = 'size-6' }) => (
  <svg aria-hidden viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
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
