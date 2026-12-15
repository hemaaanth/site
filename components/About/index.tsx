import { ArrowUpRight, FileText } from "lucide-react";
import Image from "next/image";
import { Children, type ReactNode } from "react";
import { useWebHaptics } from "web-haptics/react";

import styles from "./about.module.css";

const brands = {
  goldsky: ["Goldsky", "https://goldsky.com", "goldsky.svg"],
  groceryhero: ["GroceryHero", "https://getgroceryhero.com", "groceryhero.svg"],
  helika: ["Helika", "https://helika.io", "helika.png"],
  conduit: ["Conduit", "https://conduit.fi", "conduit.svg"],
  novisto: ["Novisto", "https://novisto.com", "novisto.png"],
  diagram: ["Diagram", "https://diagram.ca", "diagram.png"],
  wef: ["World Economic Forum", "https://www.weforum.org", "wef.svg"],
} as const;

export function AboutLink({ brand }: { brand: keyof typeof brands }) {
  const { trigger } = useWebHaptics();
  const [label, href, mark] = brands[brand];

  return (
    <a
      className={`${styles.link} ${styles.pill}`}
      data-brand={brand}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trigger()}
    >
      <span className={styles.tile}>
        <Image
          src={`/images/about/${mark}`}
          alt=""
          width={14}
          height={14}
          unoptimized
        />
      </span>
      {label}
      <ArrowUpRight className={styles.arrow} size={12} aria-hidden="true" />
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
      <span className={styles.tile}>
        <FileText size={15} aria-hidden="true" />
      </span>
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
        <time dateTime={year}>{year}</time>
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
