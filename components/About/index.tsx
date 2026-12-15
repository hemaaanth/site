import { ArrowUpRight, FileText } from "lucide-react";
import { Children, type ReactNode, useRef } from "react";
import { useWebHaptics } from "web-haptics/react";

import { ContentSection } from "../Layouts";
import { LinkPill } from "../LinkPill";

import { BrandMark, type AboutBrand } from "./BrandMarks";
import { beadRadius, columnWidth, LiquidSpine } from "./LiquidSpine";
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
  const count = milestones.length;

  return (
    <ContentSection>
      <div className={`list-content-wide ${styles.timelineFrame}`}>
        {count > 1 && <LiquidSpine listRef={listRef} count={count} />}
        <ol ref={listRef} className={styles.timeline} role="list">
          {milestones}
        </ol>
      </div>
    </ContentSection>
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
      <svg
        className={styles.fallbackSpine}
        aria-hidden="true"
        focusable="false"
      >
        <line
          x1="50%"
          x2="50%"
          y1="0"
          y2="100%"
          stroke="currentColor"
          strokeWidth={columnWidth}
        />
        <circle cx="50%" cy="0" r={beadRadius} fill="currentColor" />
      </svg>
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
