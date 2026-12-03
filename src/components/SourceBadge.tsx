import React from 'react';
import {
  Award,
  GraduationCap,
  Newspaper,
  Radio,
  Mic,
  Podcast,
  User,
} from 'lucide-react';
import type { ListeningTrack } from '../types/listening';
import { getSourceDisplayInfo } from '../types/listening';

interface SourceBadgeProps {
  track: Pick<ListeningTrack, 'source' | 'sourceCategory'>;
  compact?: boolean;
  className?: string;
}

export const SourceBadge: React.FC<SourceBadgeProps> = ({
  track,
  compact = false,
  className = '',
}) => {
  const info = getSourceDisplayInfo(track);

  const renderIcon = () => {
    const iconClass = compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0';
    switch (info.iconKey) {
      case 'award':
        return <Award className={iconClass} strokeWidth={1.75} />;
      case 'graduation':
        return <GraduationCap className={iconClass} strokeWidth={1.75} />;
      case 'newspaper':
        return <Newspaper className={iconClass} strokeWidth={1.75} />;
      case 'radio':
        return <Radio className={iconClass} strokeWidth={1.75} />;
      case 'mic':
        return <Mic className={iconClass} strokeWidth={1.75} />;
      case 'podcast':
        return <Podcast className={iconClass} strokeWidth={1.75} />;
      default:
        return <User className={iconClass} strokeWidth={1.75} />;
    }
  };

  return (
    <span
      className={`inline-flex items-center gap-1 border font-medium tracking-tight ${
        compact
          ? 'text-[10px] px-1.5 py-0.5 rounded-md'
          : 'text-[11px] px-2.5 py-0.5 rounded-full'
      } ${info.badgeClass} ${className}`}
      title={info.label}
    >
      {renderIcon()}
      <span className="truncate max-w-[140px]">
        {compact ? info.shortLabel : info.label}
      </span>
    </span>
  );
};
