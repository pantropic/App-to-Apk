import {
  Calculator,
  Calendar,
  Camera,
  FileText,
  FolderOpen,
  Globe,
  Image,
  MapPin,
  MessageCircle,
  Music,
  Package,
  Play,
  Podcast,
  Send,
  Sparkles,
} from 'lucide-react';
import type { AppGlyphKey } from '../types/apk';

interface AppIconGlyphProps {
  glyph: AppGlyphKey;
  accentBg: string;
  accentFg: string;
  size?: 'sm' | 'md' | 'lg';
}

export function AppIconGlyph({
  glyph,
  accentBg,
  accentFg,
  size = 'md',
}: AppIconGlyphProps) {
  const containerSize =
    size === 'sm'
      ? 'w-10 h-10 rounded-[12px]'
      : size === 'lg'
        ? 'w-14 h-14 rounded-[18px]'
        : 'w-11 h-11 rounded-[14px]';

  const iconSize = size === 'sm' ? 18 : size === 'lg' ? 26 : 20;

  const renderGlyph = () => {
    const props = { size: iconSize, strokeWidth: 2, 'aria-hidden': true as const };
    switch (glyph) {
      case 'signal':
        return <MessageCircle {...props} />;
      case 'vlc':
        return <Play {...props} />;
      case 'firefox':
        return <Globe {...props} />;
      case 'obsidian':
        return <Sparkles {...props} />;
      case 'telegram':
        return <Send {...props} />;
      case 'spotify':
        return <Music {...props} />;
      case 'files':
        return <FolderOpen {...props} />;
      case 'gallery':
        return <Image {...props} />;
      case 'calculator':
        return <Calculator {...props} />;
      case 'camera':
        return <Camera {...props} />;
      case 'maps':
        return <MapPin {...props} />;
      case 'notes':
        return <FileText {...props} />;
      case 'podcast':
        return <Podcast {...props} />;
      case 'calendar':
        return <Calendar {...props} />;
      case 'package':
      default:
        return <Package {...props} />;
    }
  };

  return (
    <div
      className={`${containerSize} shrink-0 flex items-center justify-center shadow-xs`}
      style={{ backgroundColor: accentBg, color: accentFg }}
      aria-hidden="true"
    >
      {renderGlyph()}
    </div>
  );
}
