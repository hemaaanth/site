import { ArrowUpRight, FileText } from "lucide-react";
import { Children, type ReactNode, useEffect, useRef } from "react";
import { useWebHaptics } from "web-haptics/react";

import { LinkPill } from "../LinkPill";

import { BrandMark, type AboutBrand } from "./BrandMarks";
import styles from "./about.module.css";

const brands = {
  goldsky: {
    label: "Goldsky",
    href: "https://goldsky.com",
    accent: "#a34712",
    accentDark: "#c0825e",
  },
  groceryhero: {
    label: "GroceryHero",
    href: "https://getgroceryhero.com",
    accent: "#24734c",
    accentDark: "#6aa085",
  },
  helika: {
    label: "Helika",
    href: "https://helika.io",
    accent: "#a32974",
    accentDark: "#ee7bb8",
  },
  conduit: {
    label: "Conduit",
    href: "https://conduit.fi",
    accent: "#0341d9",
    accentDark: "#547ee5",
  },
  novisto: {
    label: "Novisto",
    href: "https://novisto.com",
    accent: "#1b2669",
    accentDark: "#aebafc",
  },
  diagram: {
    label: "Diagram",
    href: "https://diagram.ca",
    accent: "#4842a5",
    accentDark: "#837ec2",
  },
  wef: {
    label: "World Economic Forum",
    href: "https://www.weforum.org",
    accent: "#0057b8",
    accentDark: "#528dcf",
  },
  deloitte: {
    label: "Monitor Deloitte",
    href: "https://www.deloitte.com/global/en/services/consulting/services/monitor-deloitte.html",
    accent: "#49701b",
    accentDark: "#b7d980",
  },
  reach: {
    label: "REACH Diagnostics",
    href: "https://reach25.org",
    accent: "#167568",
    accentDark: "#78c9ba",
  },
} satisfies Record<
  AboutBrand,
  { label: string; href: string; accent: string; accentDark: string }
>;

export function AboutLink({ brand }: { brand: AboutBrand }) {
  const { label, ...link } = brands[brand];

  return (
    <LinkPill {...link} data-brand={brand} icon={<BrandMark brand={brand} />}>
      {label}
    </LinkPill>
  );
}

export function AboutReport({
  children,
  href,
}: {
  children: ReactNode;
  href: string;
}) {
  const { trigger } = useWebHaptics();

  return (
    <a
      className={styles.report}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trigger()}
    >
      <FileText
        className={styles.mark}
        size={14}
        aria-hidden="true"
        focusable="false"
      />
      <span>{children}</span>
      <span className={styles.reportMeta}>
        PDF{" "}
        <ArrowUpRight
          className={styles.arrow}
          size={12}
          aria-hidden="true"
          focusable="false"
        />
      </span>
    </a>
  );
}

export function AboutTimeline({ children }: { children: ReactNode }) {
  const milestones = Children.toArray(children);
  const listRef = useRef<HTMLOListElement>(null);
  const fillRef = useRef<HTMLSpanElement>(null);
  const count = milestones.length;

  useEffect(() => {
    const list = listRef.current;
    const fill = fillRef.current;
    if (!list || !fill) return;

    const dots = Array.from(
      list.querySelectorAll<HTMLElement>(`.${styles.node}`),
    );
    if (dots.length < 2) return;

    let frame = 0;
    let needsMeasure = true;
    let maxScroll = 0;
    let thresholds: number[] = [];

    function update() {
      frame = 0;
      if (needsMeasure) {
        const centers = dots.map((dot) => {
          const rect = dot.getBoundingClientRect();
          return rect.top + rect.height / 2;
        });
        const first = centers[0];
        const distance = centers[centers.length - 1] - first;
        if (distance <= 0) return;

        thresholds = centers.map((center, i) => {
          if (i === 0) return 0.02;
          if (i === centers.length - 1) return 0.985;
          return (center - first) / distance;
        });
        fill.style.height = `${distance}px`;
        maxScroll = Math.max(
          0,
          document.documentElement.scrollHeight - window.innerHeight,
        );
        list.dataset.rewind = "true";
        needsMeasure = false;
      }

      const progress =
        maxScroll > 0
          ? Math.max(0, Math.min(1, window.scrollY / maxScroll))
          : 0;

      fill.style.transform = `scaleY(${1 - progress})`;

      dots.forEach((dot, i) => {
        const isFilled =
          i === 0 ? progress <= thresholds[i] : progress < thresholds[i];
        if (isFilled && !dot.hasAttribute("data-filled")) {
          dot.dataset.filled = "true";
        } else if (!isFilled && dot.hasAttribute("data-filled")) {
          delete dot.dataset.filled;
        }
      });
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    function resize() {
      needsMeasure = true;
      schedule();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(document.documentElement);
    Array.from(list.children).forEach((row) => observer.observe(row));
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", resize);
    update();

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(frame);
    };
  }, [count]);

  return (
    <div className={styles.timelineFrame}>
      <ol
        ref={listRef}
        className={styles.timeline}
        role="list"
        data-spine={count > 1 || undefined}
        style={{
          gridTemplateRows: count ? `repeat(${count}, auto)` : undefined,
        }}
      >
        {milestones}
      </ol>
      {count > 1 && (
        <span ref={fillRef} className={styles.spineFill} aria-hidden="true" />
      )}
    </div>
  );
}

export function AboutMilestone({
  year,
  current = false,
  lead,
  children,
}: {
  year: string;
  current?: boolean;
  lead: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className={styles.milestone}>
      <h2 className={styles.year}>
        <time dateTime={year}>{year}</time>
        {current && "–now"}
      </h2>
      <span
        className={styles.node}
        data-current={current || undefined}
        data-filled="true"
        aria-hidden="true"
      />
      <div className={styles.narrative}>
        <p className={styles.lead}>{lead}</p>
        {children}
      </div>
    </li>
  );
}

export function AboutReports({ children }: { children: ReactNode }) {
  return <div className={styles.reports}>{children}</div>;
}
