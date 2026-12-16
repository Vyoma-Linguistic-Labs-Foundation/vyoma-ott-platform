import {
  Check, X, Star, Lock, Sparkles, Gem, Gamepad2, ScrollText, Crown, Gift, Printer, PartyPopper, LockOpen,
  TriangleAlert, Timer, BookOpen, GraduationCap, Target, RefreshCw, Zap, KeyRound, Play, Flower2, Palette,
  Trophy, CalendarDays, ThumbsUp, ShieldCheck, PenLine, Pencil, CreditCard, Flame, Headphones, Mic, Rocket,
  FolderOpen, Library, Film, LockKeyhole, Coins, Baby, Handshake, Lightbulb, MessageCircle, Link2, Eye, User,
  Landmark, Tv, Bell, Siren, Tag, Circle, HandHeart, Plus, Download, Plug, Search, Heart, FileText, Layers,
  Users, Cake, Spool, Mail, ArrowRight, ClipboardList, Map as MapIcon, MapPin, House, Briefcase, PersonStanding, Globe,
  SkipForward, Signal, Smartphone, Bot, ChartColumn, Pause, VolumeX, Volume2, Compass, ListOrdered, NotebookPen,
  Pin, Save, ShoppingCart, Scale, CircleX, Clapperboard, ChevronUp, ChevronDown, Trash2, Video, Sprout, Hand,
  Inbox, Hourglass, Clock, ThumbsDown, TrendingUp, Settings, AlarmClock, MailOpen, Folder, Ban, Package, MessageSquare,
  CalendarRange, TrendingDown, Phone, Radiation, Puzzle, Hash, Wrench, Award, Brain, Footprints, TreePine, Truck,
  OctagonX, Megaphone, EyeOff,
  type LucideIcon,
} from 'lucide-react';

/**
 * One Lucide icon per emoji, so the site shows the same icon style everywhere (including icons
 * stored as emoji in the database, e.g. homepage channels). Unknown values render as plain text.
 */
const MAP: Record<string, { Icon: LucideIcon; color?: string; fill?: boolean }> = {
  '✓': { Icon: Check }, '✔': { Icon: Check }, '✅': { Icon: Check },
  '✕': { Icon: X }, '✖': { Icon: X }, '✗': { Icon: X }, '❌': { Icon: CircleX },
  '⭐': { Icon: Star, fill: true }, '★': { Icon: Star, fill: true }, '☆': { Icon: Star }, '🌟': { Icon: Sparkles },
  '✨': { Icon: Sparkles }, '🔒': { Icon: Lock }, '🔓': { Icon: LockOpen }, '🔐': { Icon: LockKeyhole }, '🔑': { Icon: KeyRound },
  '💎': { Icon: Gem }, '👑': { Icon: Crown }, '🎮': { Icon: Gamepad2 }, '📜': { Icon: ScrollText }, '🎁': { Icon: Gift },
  '🖨': { Icon: Printer }, '🎉': { Icon: PartyPopper }, '⚠': { Icon: TriangleAlert }, '🚨': { Icon: Siren },
  '⏱': { Icon: Timer }, '📖': { Icon: BookOpen }, '📚': { Icon: Library }, '🎓': { Icon: GraduationCap },
  '🎯': { Icon: Target }, '🔄': { Icon: RefreshCw }, '⚡': { Icon: Zap }, '▶': { Icon: Play }, '⏸': { Icon: Pause },
  '⏭': { Icon: SkipForward }, '🌸': { Icon: Flower2 }, '🎨': { Icon: Palette }, '🏆': { Icon: Trophy },
  '📅': { Icon: CalendarDays }, '👍': { Icon: ThumbsUp }, '🛡': { Icon: ShieldCheck }, '✍': { Icon: PenLine },
  '✏': { Icon: Pencil }, '💳': { Icon: CreditCard }, '🔥': { Icon: Flame }, '🪔': { Icon: Flame }, '🎧': { Icon: Headphones },
  '🎙': { Icon: Mic }, '🚀': { Icon: Rocket }, '📂': { Icon: FolderOpen }, '📽': { Icon: Film }, '🎬': { Icon: Clapperboard },
  '🎥': { Icon: Video }, '📺': { Icon: Tv }, '🪙': { Icon: Coins }, '💰': { Icon: Coins }, '👦': { Icon: Baby },
  '👶': { Icon: Baby }, '🧒': { Icon: Baby }, '🧸': { Icon: Baby }, '🤝': { Icon: Handshake }, '💡': { Icon: Lightbulb },
  '💬': { Icon: MessageCircle }, '🔗': { Icon: Link2 }, '👁': { Icon: Eye }, '👤': { Icon: User }, '🧓': { Icon: User },
  '🏛': { Icon: Landmark }, '🔔': { Icon: Bell }, '🏷': { Icon: Tag }, '🙏': { Icon: HandHeart }, '➕': { Icon: Plus },
  '⬇': { Icon: Download }, '🔌': { Icon: Plug }, '🔍': { Icon: Search }, '❤': { Icon: Heart, fill: true },
  '📄': { Icon: FileText }, '🎴': { Icon: Layers }, '👩': { Icon: Users }, '👨': { Icon: Users }, '👭': { Icon: Users },
  '👬': { Icon: Users }, '🧑': { Icon: Users }, '👥': { Icon: Users }, '🎂': { Icon: Cake }, '🧵': { Icon: Spool },
  '🕉': { Icon: Sparkles }, '📧': { Icon: Mail }, '✉': { Icon: Mail }, '👉': { Icon: ArrowRight }, '📋': { Icon: ClipboardList },
  '🗺': { Icon: MapIcon }, '📍': { Icon: MapPin }, '🏡': { Icon: House }, '💼': { Icon: Briefcase }, '🧘': { Icon: PersonStanding },
  '🌍': { Icon: Globe }, '📶': { Icon: Signal }, '📲': { Icon: Smartphone }, '🤖': { Icon: Bot }, '📊': { Icon: ChartColumn },
  '🔇': { Icon: VolumeX }, '🔊': { Icon: Volume2 }, '🧭': { Icon: Compass }, '📑': { Icon: ListOrdered }, '📝': { Icon: NotebookPen },
  '📌': { Icon: Pin }, '💾': { Icon: Save }, '🛒': { Icon: ShoppingCart }, '⚖': { Icon: Scale }, '🔼': { Icon: ChevronUp },
  '🔽': { Icon: ChevronDown }, '🗑': { Icon: Trash2 }, '🌱': { Icon: Sprout }, '👋': { Icon: Hand }, '➔': { Icon: ArrowRight },
  '📥': { Icon: Inbox }, '⏳': { Icon: Hourglass }, '🌐': { Icon: Globe }, '🕒': { Icon: Clock }, '👎': { Icon: ThumbsDown },
  '📈': { Icon: TrendingUp }, '📉': { Icon: TrendingDown }, '⚙': { Icon: Settings }, '⏰': { Icon: AlarmClock }, '📭': { Icon: MailOpen },
  '📁': { Icon: Folder }, '✎': { Icon: Pencil }, '🚫': { Icon: Ban }, '📦': { Icon: Package }, '🗨': { Icon: MessageSquare },
  '💥': { Icon: Zap }, '🗓': { Icon: CalendarRange }, '📆': { Icon: CalendarDays }, '📞': { Icon: Phone }, '☢': { Icon: Radiation },
  '🧩': { Icon: Puzzle }, '📱': { Icon: Smartphone }, '🔢': { Icon: Hash }, '🛠': { Icon: Wrench }, '🎖': { Icon: Award },
  '🧠': { Icon: Brain }, '👣': { Icon: Footprints }, '🌲': { Icon: TreePine }, '🚚': { Icon: Truck }, '🛑': { Icon: OctagonX },
  '📣': { Icon: Megaphone }, '👁‍🗨': { Icon: EyeOff },
  '🟢': { Icon: Circle, color: '#22c55e', fill: true }, '🟡': { Icon: Circle, color: '#eab308', fill: true },
  '🔴': { Icon: Circle, color: '#ef4444', fill: true }, '⚪': { Icon: Circle, color: '#e5e7eb', fill: true },
};

const strip = (s: string) => s.replace(/️/g, '').trim();

export function hasEmojiIcon(value: string | null | undefined): boolean {
  return Boolean(value && MAP[strip(value)]);
}

/** Lucide icon for an emoji. Sized to the surrounding text (1em) unless `size` is given. */
export default function EmojiIcon({
  char, size = '1em', color, strokeWidth = 2, style, className, label,
}: {
  char: string | null | undefined;
  size?: number | string;
  color?: string;
  strokeWidth?: number;
  style?: React.CSSProperties;
  className?: string;
  /** Only for icons that carry meaning on their own (no text next to them). */
  label?: string;
}) {
  if (!char) return null;
  const entry = MAP[strip(char)];
  if (!entry) return <span className={className} style={style}>{char}</span>;
  const { Icon } = entry;
  const c = color ?? entry.color;
  return (
    <Icon
      size={size}
      color={c ?? 'currentColor'}
      fill={entry.fill ? (c ?? 'currentColor') : 'none'}
      strokeWidth={strokeWidth}
      className={className}
      style={{ verticalAlign: '-0.14em', flexShrink: 0, ...style }}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    />
  );
}
