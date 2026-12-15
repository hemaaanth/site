import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import {
  cloneElement,
  Fragment,
  isValidElement,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type SVGProps,
} from "react";
import { useWebHaptics } from "web-haptics/react";

import styles from "./link-pill.module.css";

interface LinkPillProps extends ComponentPropsWithoutRef<"a"> {
  href: string;
  children: ReactNode;
  icon?: ReactNode;
  accent?: string;
  accentDark?: string;
  external?: boolean;
  haptics?: boolean;
  [attribute: `data-${string}`]: string | number | boolean | undefined;
}

export function LinkPill({
  href,
  children,
  icon,
  accent,
  accentDark,
  external = /^(?:https?:\/\/|mailto:|\/\/)/i.test(href),
  haptics = true,
  className,
  onClick,
  style,
  ...attributes
}: LinkPillProps) {
  const { trigger } = useWebHaptics();
  const decorativeIcon =
    isValidElement<SVGProps<SVGSVGElement>>(icon) && icon.type !== Fragment
      ? cloneElement(icon, { "aria-hidden": true, focusable: false })
      : icon;

  const props = {
    ...attributes,
    className: className ? `${styles.pill} ${className}` : styles.pill,
    "data-icon": icon ? true : undefined,
    onClick: (event: MouseEvent<HTMLAnchorElement>) => {
      onClick?.(event);
      if (haptics && !event.defaultPrevented) trigger();
    },
    style: {
      ...style,
      "--pill-accent-light": accent,
      "--pill-accent-dark": accentDark,
    } as CSSProperties,
  };

  const content = (
    <>
      {icon && (
        <span className={styles.icon} aria-hidden="true">
          {decorativeIcon}
        </span>
      )}
      {children}
      {external && (
        <ArrowUpRight
          className={styles.arrow}
          size={10}
          aria-hidden="true"
          focusable="false"
        />
      )}
    </>
  );

  return external ? (
    <a
      {...props}
      href={href}
      target={/^mailto:/i.test(href) ? undefined : "_blank"}
      rel={
        props.rel ? `noopener noreferrer ${props.rel}` : "noopener noreferrer"
      }
    >
      {content}
    </a>
  ) : (
    <Link {...props} href={href}>
      {content}
    </Link>
  );
}
