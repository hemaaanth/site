import { type RefObject, useEffect, useId, useRef } from "react";

import styles from "./about.module.css";

const beadRadius = 4.6;
const columnWidth = 4.4;
const separation = 18;
const emptyAt = 0.995;

export function LiquidSpine({
  listRef,
  count,
}: {
  listRef: RefObject<HTMLOListElement>;
  count: number;
}) {
  const filterId = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const trackRef = useRef<SVGLineElement>(null);
  const columnRef = useRef<SVGRectElement>(null);
  const headRef = useRef<SVGCircleElement>(null);
  const milestones = Array.from({ length: count }, (_, index) => index);

  useEffect(() => {
    const list = listRef.current;
    const svg = svgRef.current;
    const track = trackRef.current;
    const column = columnRef.current;
    const head = headRef.current;
    if (!list || !svg || !track || !column || !head) return;

    const labels = Array.from(
      list.querySelectorAll<HTMLElement>(":scope > li > h2"),
    );
    const wells = svg.querySelectorAll<SVGCircleElement>("[data-liquid-well]");
    const beads = svg.querySelectorAll<SVGCircleElement>("[data-liquid-bead]");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let frame = 0;
    let dirty = true;
    let maxScroll = 0;
    let centers: number[] = [];

    function paint() {
      frame = 0;
      if (dirty) {
        const bounds = svg.getBoundingClientRect();
        centers = labels.map((label, index) => {
          const rect = label.getBoundingClientRect();
          const y = rect.top + rect.height / 2 - bounds.top;
          wells[index].setAttribute("cy", String(y));
          beads[index].setAttribute("cy", String(y));
          return y;
        });

        track.setAttribute("y1", String(centers[0]));
        track.setAttribute("y2", String(centers[centers.length - 1]));
        column.setAttribute("x", String((bounds.width - columnWidth) / 2));
        maxScroll = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight,
        );
        dirty = false;
      }

      const progress =
        !motion.matches && maxScroll
          ? Math.max(0, Math.min(1, window.scrollY / maxScroll))
          : 0;
      const first = centers[0];
      const last = centers[centers.length - 1];
      const headY = first + progress * (last - first);
      const empty = progress >= emptyAt;
      const headRadius =
        progress > 0.96 ? beadRadius * ((1 - progress) / 0.04) : beadRadius;

      column.setAttribute("y", String(headY));
      column.setAttribute(
        "height",
        String(empty ? 0 : Math.max(0, last - headY)),
      );
      head.setAttribute("cy", String(headY));
      head.setAttribute("r", String(empty ? 0 : headRadius));

      beads.forEach((bead, index) => {
        const distance = Math.max(0, headY - centers[index]);
        const radius = empty
          ? 0
          : beadRadius * Math.max(0, 1 - distance / separation);
        bead.setAttribute("r", String(radius));
      });

      svg.dataset.measured = "true";
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
    }

    function resize() {
      dirty = true;
      schedule();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(document.documentElement);
    observer.observe(svg);
    Array.from(list.children).forEach((milestone) =>
      observer.observe(milestone),
    );
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", resize);
    motion.addEventListener("change", schedule);
    paint();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", resize);
      motion.removeEventListener("change", schedule);
      cancelAnimationFrame(frame);
      delete svg.dataset.measured;
    };
  }, [count, listRef]);

  return (
    <svg
      ref={svgRef}
      className={styles.liquidSpine}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <filter
          id={filterId}
          x="-50%"
          y="-10%"
          width="200%"
          height="120%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation="2.7" result="blur" />
          <feColorMatrix
            in="blur"
            mode="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 21 -8.5"
            result="goo"
          />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </defs>
      <g stroke="var(--track)" strokeWidth="1.25">
        <line
          ref={trackRef}
          x1="50%"
          x2="50%"
          y1="0"
          y2="0"
          strokeLinecap="round"
        />
        {milestones.map((index) => (
          <circle
            key={index}
            data-liquid-well=""
            cx="50%"
            cy="0"
            r="4.5"
            fill="var(--page)"
          />
        ))}
      </g>
      <g fill="var(--current)" filter={`url(#${filterId})`}>
        {/* Give the filter room even when the only liquid left is one bead. */}
        <rect width="100%" height="100%" fill="transparent" />
        <rect
          ref={columnRef}
          data-liquid-column=""
          width={columnWidth}
          height="0"
          rx={columnWidth / 2}
        />
        <circle ref={headRef} data-liquid-head="" cx="50%" cy="0" r="0" />
        {milestones.map((index) => (
          <circle key={index} data-liquid-bead="" cx="50%" cy="0" r="0" />
        ))}
      </g>
    </svg>
  );
}
