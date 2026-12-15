import { ArrowUpRight, FileText } from "lucide-react";
import { Children, type ReactNode } from "react";
import { useWebHaptics } from "web-haptics/react";

import { BrandMark, type AboutBrand } from "./BrandMarks";
import styles from "./about.module.css";

const brands = {
  goldsky: ["Goldsky", "https://goldsky.com"],
  groceryhero: ["GroceryHero", "https://getgroceryhero.com"],
  helika: ["Helika", "https://helika.io"],
  conduit: ["Conduit", "https://conduit.fi"],
  novisto: ["Novisto", "https://novisto.com"],
  diagram: ["Diagram", "https://diagram.ca"],
  wef: ["World Economic Forum", "https://www.weforum.org"],
  deloitte: [
    "Monitor Deloitte",
    "https://www.deloitte.com/global/en/services/consulting/services/monitor-deloitte.html",
  ],
  reach: ["REACH Diagnostics", "https://reach25.org"],
} satisfies Record<AboutBrand, [string, string]>;

export function AboutLink({ brand }: { brand: AboutBrand }) {
  const { trigger } = useWebHaptics();
  const [label, href] = brands[brand];

  return (
    <a
      className={`${styles.link} ${styles.pill}`}
      data-brand={brand}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trigger()}
    >
      <BrandMark brand={brand} />
      {label}
      <ArrowUpRight className={styles.arrow} size={10} aria-hidden="true" />
    </a>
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
      className={`${styles.link} ${styles.report}`}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trigger()}
    >
      <FileText className={styles.mark} size={14} aria-hidden="true" />
      <span>{children}</span>
      <span className={styles.reportMeta}>
        PDF{" "}
        <ArrowUpRight className={styles.arrow} size={12} aria-hidden="true" />
      </span>
    </a>
  );
}

export function AboutTimeline({ children }: { children: ReactNode }) {
  const milestones = Children.toArray(children);

  return (
    <ol
      className={styles.timeline}
      role="list"
      data-spine={milestones.length > 1 || undefined}
      style={{
        gridTemplateRows: milestones.length
          ? `repeat(${milestones.length}, auto)`
          : undefined,
      }}
    >
      {milestones}
    </ol>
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
        <time dateTime={year}>
          {year}
          {current && "–now"}
        </time>
      </h2>
      <span
        className={styles.node}
        data-current={current || undefined}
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
