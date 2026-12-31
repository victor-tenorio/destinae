import type { ReactNode } from 'react';
import { ChevronDown, type LucideIcon } from 'lucide-react';

interface DisclosureProps {
  title: string;
  icon?: LucideIcon;
  note?: ReactNode;
  children: ReactNode;
}

export function Disclosure({ title, icon: Icon, note, children }: DisclosureProps) {
  return (
    <details className="disclosure">
      <summary>
        {Icon && <Icon size={19} aria-hidden="true" />}
        <span className="summary-label">
          {title}
          {note && <span className="meta">{note}</span>}
        </span>
        <ChevronDown className="chevron" size={18} aria-hidden="true" />
      </summary>
      <div className="detail-body">{children}</div>
    </details>
  );
}
