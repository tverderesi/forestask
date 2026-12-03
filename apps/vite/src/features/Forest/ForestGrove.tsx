const spriteOrder = [1, 2, 3, 4, 0] as const;

export function ForestGrove({ count }: { count: number }) {
  return (
    <div
      className="flex min-h-32 flex-wrap items-end justify-evenly gap-1 overflow-hidden rounded-2xl bg-gradient-to-t from-success/20 to-base-200 px-3 py-4"
      aria-hidden="true"
    >
      {count === 0 && <span className="self-center text-sm">Your first tree is waiting to grow.</span>}
      {Array.from({ length: count }, (_, i) => (
        <img
          key={i}
          src={`${import.meta.env.BASE_URL}media/trees/${spriteOrder[i % spriteOrder.length]}.png`}
          alt=""
          className="forest-sprite h-20 w-auto object-contain sm:h-24"
          style={{ marginBottom: [0, 8, 3, 12][i % 4] }}
        />
      ))}
    </div>
  );
}
