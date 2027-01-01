export function Sparkline({ values, up }: { values: number[]; up: boolean }) {
  if (values.length < 2) {
    return <div className="h-8 w-20 skel" />;
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * 80;
      const y = 28 - ((v - min) / span) * 24;
      return `${x},${y}`;
    })
    .join(" ");
  return (
    <svg width="80" height="32" viewBox="0 0 80 32">
      <polyline fill="none" stroke={up ? "#0ecb81" : "#f6465d"} strokeWidth="1.5" points={pts} />
    </svg>
  );
}
