/** Original artwork supplied by Novatecx; preserve proportions and colors. */
export function Brand({ compact = false }: { compact?: boolean }) {
  return <img className={compact ? 'novatecx-symbol' : 'novatecx-logo'} src={compact ? '/brand/novatecx-symbol.png' : '/brand/novatecx-logo.png'} alt="Novatecx Systems" width={compact ? 1749 : 4500} height={compact ? 1749 : 982} />;
}
