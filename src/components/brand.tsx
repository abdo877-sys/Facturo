import Link from "next/link";

/** Le « ticket » Facturo : une facture au bord perforé. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={(size * 32) / 28} viewBox="0 0 28 32" aria-hidden>
      <path d="M2 4.5 5.5 2 9 4.5 12.5 2 16 4.5 19.5 2 23 4.5 26 2v28H2V4.5Z" fill="#1c47f5" />
      <path d="M7 12h14M7 17h14M7 22h8" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ light = false, href = "/" }: { light?: boolean; href?: string }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight ${light ? "text-white" : "text-port-950"}`}>
      <Mark />
      Facturo
    </Link>
  );
}
