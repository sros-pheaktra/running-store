import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

interface KitHotspot {
  id: string;
  title: string; // kept for aria-label & mobile chips
  subtitle: string;
  to: string;
  dot: { x: number; y: number };
  elbow: { x: number; y: number };
  card: { x: number; y: number };
  /** Exact % point where the SVG line meets the card edge */
  lineEnd: { x: number; y: number };
  align: 'left' | 'right';
}

const HOTSPOTS: KitHotspot[] = [
  {
    id: 'sun-glasses',
    title: 'ACCESSORIES',
    subtitle: 'Sun Glasses',
    to: '/catalog?department=accessories',
    dot: { x: 30.2, y: 12.8 },
    elbow: { x: 20.2, y: 12.2 },
    card: { x: 20.5, y: 12.5 },
    lineEnd: { x: 20.2, y: 12.2 },
    align: 'left',
  },
  {
    id: 'road-apparel',
    title: 'APPAREL',
    subtitle: 'Singlets & Tops',
    to: '/catalog?department=apparel&nature=singlet',
    dot: { x: 30.2, y: 31.8 },
    elbow: { x: 23.2, y: 27.2 },
    card: { x: 14.5, y: 26.5 },
    lineEnd: { x: 14.5, y: 26.5 },
    align: 'left',
  },
  {
    id: 'footwear',
    title: 'FOOTWEAR',
    subtitle: 'Road Racing Shoes',
    to: '/catalog?department=footwear',
    dot: { x: 27.4, y: 88.5 },
    elbow: { x: 22.8, y: 85.2 },
    card: { x: 14.5, y: 84.5 },
    lineEnd: { x: 14.5, y: 84.5 },
    align: 'left',
  },
  {
    id: 'accessories-vest',
    title: 'ACCESSORIES',
    subtitle: 'Hydration Vests',
    to: '/catalog?department=accessories&nature=hydration',
    dot: { x: 54.4, y: 34.1 },
    elbow: { x: 56.2, y: 23.5 },
    card: { x: 58.0, y: 23.5 },
    lineEnd: { x: 58.0, y: 23.5 },
    align: 'right',
  },
  {
    id: 'support-tights',
    title: 'SUPPORT',
    subtitle: 'Tights & Compression',
    to: '/catalog?department=support',
    dot: { x: 54.4, y: 67.4 },
    elbow: { x: 56.2, y: 74.0 },
    card: { x: 58.0, y: 74.0 },
    lineEnd: { x: 58.0, y: 74.0 },
    align: 'right',
  },
  {
    id: 'training-tops',
    title: 'APPAREL',
    subtitle: 'Tech Tees',
    to: '/catalog?department=apparel&nature=tee',
    dot: { x: 69.1, y: 30.2 },
    elbow: { x: 76.5, y: 23.5 },
    card: { x: 78.2, y: 23.5 },
    lineEnd: { x: 78.2, y: 23.5 },
    align: 'right',
  },
  {
    id: 'training-shorts',
    title: 'APPAREL',
    subtitle: 'Trail & Running Shorts',
    to: '/catalog?department=apparel&nature=shorts',
    dot: { x: 70.6, y: 60.7 },
    elbow: { x: 76.5, y: 68.5 },
    card: { x: 78.2, y: 68.5 },
    lineEnd: { x: 78.2, y: 68.5 },
    align: 'right',
  },
];

interface RunnerKitSectionProps {
  imageSrc?: string;
}

export function RunnerKitSection({
  imageSrc = './home/runners-kit.png',
}: RunnerKitSectionProps) {
  const [activeId, setActiveId] = useState<string | null>(null);

  return (
    <section
    aria-labelledby="kit-section-heading"
    className="mx-auto w-full max-w-[100rem] px-4 py-10 sm:px-6"
    >
        <div className="overflow-hidden rounded-2xl">
            {/* Header */}
            <div className="px-4 pt-6 text-center sm:px-8 sm:pt-8">
            <h2
                id="kit-section-heading"
                className="text-3xl font-black tracking-tight text-brand-black sm:text-5xl lg:text-6xl"
            >
                GEAR UP FOR EVERY RUN
            </h2>
            <p className="mt-1 text-xs font-medium text-stone-600 sm:text-sm">
                See How Runners Style
            </p>
            </div>

            {/* Desktop / Tablet Interactive Diagram */}
            <div className="relative mx-auto mt-4 aspect-[16/9] w-full select-none">
            <img
                src={imageSrc}
                alt="Three runners wearing road racing, hydration vest, and trail training kits"
                className="h-full w-full object-contain object-bottom"
            />

            {/* Leader lines — only visible on hover */}
            <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden h-full w-full md:block"
            >
            {HOTSPOTS.map((spot) => {
                const isHighlighted = activeId === spot.id;

                return (
                <polyline
                    key={spot.id}
                    points={`${spot.dot.x},${spot.dot.y} ${spot.elbow.x},${spot.elbow.y} ${spot.lineEnd.x},${spot.lineEnd.y}`}
                    fill="none"
                    stroke="#111111"
                    strokeWidth="0.35"
                    vectorEffect="non-scaling-stroke"
                    className={`transition-opacity duration-200 ${
                    isHighlighted ? 'opacity-100' : 'opacity-0'
                    }`}
                />
                );
            })}
            </svg>

            {/* Pins + Callout Cards */}
            <div className="hidden md:block">
            {HOTSPOTS.map((spot) => {
                const isHighlighted = activeId === spot.id;

                return (
                <div key={spot.id}>
                    {/* Hotspot Pin (always visible) */}
                    <Link
                    to={spot.to}
                    onMouseEnter={() => setActiveId(spot.id)}
                    onMouseLeave={() => setActiveId(null)}
                    onFocus={() => setActiveId(spot.id)}
                    onBlur={() => setActiveId(null)}
                    aria-label={`${spot.title} — ${spot.subtitle}`}
                    style={{ left: `${spot.dot.x}%`, top: `${spot.dot.y}%` }}
                    className={`group absolute z-10 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-stone-800 bg-white/90 shadow transition ${
                        isHighlighted
                        ? 'scale-125 border-brand-black ring-4 ring-brand-volt/60'
                        : 'hover:scale-110'
                    }`}
                    >
                    <span className="h-2 w-2 rounded-full bg-stone-800 group-hover:bg-brand-black" />
                    </Link>

                    {/* Callout Card — only visible when dot is hovered */}
                    <Link
                    to={spot.to}
                    onMouseEnter={() => setActiveId(spot.id)}
                    onMouseLeave={() => setActiveId(null)}
                    style={{ left: `${spot.card.x}%`, top: `${spot.card.y}%` }}
                    className={`absolute z-20 -translate-y-1/2 rounded-lg border border-brand-black bg-white/95 px-3 py-1.5 shadow-md backdrop-blur transition-all duration-200 ${
                        spot.align === 'left'
                        ? '-translate-x-full text-right'
                        : 'text-left'
                    } ${
                        isHighlighted
                        ? 'pointer-events-auto scale-100 opacity-100'
                        : 'pointer-events-none scale-95 opacity-0'
                    }`}
                    >
                    <span className="block whitespace-nowrap text-xs font-semibold text-stone-800">
                        {spot.subtitle}
                    </span>
                    </Link>
                </div>
                );
            })}
            </div>
            </div>

            {/* Mobile Category Chips */}
            <div className="grid grid-cols-2 gap-2 border-t border-stone-200/80 bg-white/80 p-3 md:hidden">
            {HOTSPOTS.map((spot) => (
                <Link
                key={spot.id}
                to={spot.to}
                className="flex items-center justify-between rounded-lg border border-stone-200 bg-white px-3 py-2 text-left transition hover:border-brand-black"
                >
                <span className="text-xs font-semibold text-stone-800">
                    {spot.subtitle}
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-stone-600" />
                </Link>
            ))}
            </div>
        </div>
    </section>
  );
}