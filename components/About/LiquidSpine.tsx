import { type RefObject, useEffect, useId, useRef } from "react";

import styles from "./about.module.css";

export const beadRadius = 4.9;
export const columnWidth = 2.2;
const trackWidth = 1.25;
const springRate = 21;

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
  const neckRef = useRef<SVGPathElement>(null);
  const milestones = Array.from({ length: count }, (_, index) => index);

  useEffect(() => {
    const list = listRef.current;
    const svg = svgRef.current;
    const track = trackRef.current;
    const column = columnRef.current;
    const head = headRef.current;
    const neck = neckRef.current;
    if (!list || !svg || !track || !column || !head || !neck) return;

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
    let position: number | undefined;
    let velocity = 0;
    let previousTime = 0;

    function paint(time: number) {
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
        const x = bounds.width / 2;
        column.setAttribute("x", String(x - columnWidth / 2));
        neck.setAttribute("transform", `translate(${x})`);
        maxScroll = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight,
        );
        dirty = false;
      }

      const first = centers[0];
      const last = centers[centers.length - 1];
      let progress = 0;
      if (!motion.matches && maxScroll > 0) {
        const scrollY = window.scrollY;
        progress =
          maxScroll - scrollY <= 2 ? 1 : Math.max(0, scrollY / maxScroll);
      }
      const target = first + progress * (last - first);

      if (position === undefined || motion.matches) {
        position = target;
        velocity = 0;
      } else {
        // Integrate a critically damped spring so its response is independent of frame rate.
        const dt = Math.max(0, time - previousTime) / 1000;
        const offset = position - target;
        const slope = velocity + springRate * offset;
        const decay = Math.exp(-springRate * dt);
        position = target + (offset + slope * dt) * decay;
        velocity = (velocity - springRate * slope * dt) * decay;
      }
      previousTime = time;

      const moving =
        Math.abs(position - target) > 0.08 || Math.abs(velocity) > 1;
      if (!moving) {
        position = target;
        velocity = 0;
      }

      const headY = last - position <= 0.5 ? last : Math.max(first, position);
      const height = last - headY;
      const stretch = 14 + 18 * Math.min(1, Math.max(0, velocity) / 850);
      const previousBead = centers.findLast((center) => center < headY);
      const gap = headY - (previousBead ?? headY);
      const peel = Math.max(0, (gap / stretch - 0.5) * 2);
      const neckLength =
        height > 0 && gap < stretch ? gap * (1 - peel * peel) : 0;

      column.setAttribute("y", String(headY));
      column.setAttribute("height", String(height));
      head.setAttribute("cy", String(headY));
      head.setAttribute("r", String(height > 0 ? beadRadius : 0));
      // The neck follows the bead at first, then retracts into the moving head.
      const tip = headY - neckLength;
      const curve = headY - neckLength * 0.55;
      neck.setAttribute(
        "d",
        neckLength > 0
          ? `M -2.2 ${headY} Q -0.75 ${curve} -0.6 ${tip} H 0.6 Q 0.75 ${curve} 2.2 ${headY} Z`
          : "",
      );

      beads.forEach((bead, index) => {
        const distance = Math.max(0, headY - centers[index]);
        const radius =
          beadRadius * Math.max(0, 1 - (distance / stretch) ** 1.4);
        bead.setAttribute("r", String(radius));
        wells[index].setAttribute("opacity", String(Math.min(1, distance / 2)));
      });

      svg.dataset.measured = "true";
      if (moving) frame = requestAnimationFrame(paint);
    }

    function schedule() {
      if (frame || motion.matches) return;
      previousTime = performance.now();
      frame = requestAnimationFrame(paint);
    }

    function resize() {
      dirty = true;
      position = undefined;
      if (motion.matches) paint(performance.now());
      else schedule();
    }

    function changeMotion() {
      cancelAnimationFrame(frame);
      position = undefined;
      paint(performance.now());
    }

    const observer = new ResizeObserver(resize);
    observer.observe(document.documentElement);
    observer.observe(svg);
    Array.from(list.children).forEach((milestone) =>
      observer.observe(milestone),
    );
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", resize);
    motion.addEventListener("change", changeMotion);
    paint(performance.now());

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", resize);
      motion.removeEventListener("change", changeMotion);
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
          <feGaussianBlur
            in="SourceGraphic"
            stdDeviation="1 2.4"
            result="blur"
          />
          <feColorMatrix
            in="blur"
            mode="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11.5"
            result="goo"
          />
          <feComposite in="SourceGraphic" in2="goo" operator="over" />
        </filter>
      </defs>
      <g stroke="var(--track)" strokeWidth={trackWidth}>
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
            r={beadRadius - trackWidth / 2}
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
        <path ref={neckRef} data-liquid-neck="" />
        <circle ref={headRef} data-liquid-head="" cx="50%" cy="0" r="0" />
        {milestones.map((index) => (
          <circle key={index} data-liquid-bead="" cx="50%" cy="0" r="0" />
        ))}
      </g>
    </svg>
  );
}
