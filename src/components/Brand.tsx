import { cn } from '../lib/cn';

export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn('logo-mark', className)}
      style={{ width: size, height: size, fontSize: size * 0.54 }}
      aria-hidden="true"
    >
      墨
      <span className="logo-mark__dot" />
    </span>
  );
}

export function Brand({
  compact = false,
  subtitle = 'YUNMO BLOG STUDIO',
  className,
}: {
  compact?: boolean;
  subtitle?: string;
  className?: string;
}) {
  return (
    <div className={cn('brand', compact && 'brand--compact', className)}>
      <LogoMark size={compact ? 34 : 40} />
      <div className="brand__text">
        <strong>云墨博客工作台</strong>
        <span>{subtitle}</span>
      </div>
    </div>
  );
}
