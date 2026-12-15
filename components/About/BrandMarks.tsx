import { useId } from "react";

import styles from "./about.module.css";

function GoldskyOrb() {
  const gradient = useId();

  return (
    <>
      <defs>
        <radialGradient id={gradient} cx="50%" cy="39%" r="62%">
          <stop stopColor="#ffe99b" />
          <stop offset=".55" stopColor="#ffad48" />
          <stop offset="1" stopColor="#e45d24" />
        </radialGradient>
      </defs>
      <circle cx="8" cy="8" r="8" fill={`url(#${gradient})`} />
      <path d="M3.6 8a4.4 4.4 0 1 1 8.8 0Z" fill="#fff6d9" />
      <path d="M3.6 8h8.8a4.4 4.4 0 0 1-8.8 0Z" fill="#ffd575" />
    </>
  );
}

const marks = {
  goldsky: <GoldskyOrb />,
  groceryhero: (
    <>
      <path
        fill="currentColor"
        d="M8.4 5.1c-1.5-.1-2.3-.7-3.9-.4.5.7.1 1.3-.7 1.5C2.3 6.6 2.2 8 .6 8.8c1.1 1 2.6 1.1 3.7.3C5.4 8.3 6 7 7.4 7.3l1.3-.8Z"
      />
      <path
        d="M7.2 4h1.4l1.3 6.9h4.6M9 5.4h6.3l-.8 4H9.7m.7-2h4.5"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.15"
      />
      <circle cx="10.5" cy="12.7" r=".9" fill="currentColor" />
      <circle cx="13.9" cy="12.7" r=".9" fill="currentColor" />
    </>
  ),
  helika: (
    <path
      d="M8 1v14M8 5l2.5-2M8 6.3l4.5-2.5M8 7.4l6-1.6M2.2 8h11.6M8 8.7 2 10.3M8 9.8l-4.5 2.5M8 11.1l-2.5 2"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.05"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  conduit: (
    <path
      d="M14.8 6.9h-2.5V4.2H9.9V2.1H6.1v2.1H3.5v2.7H1.2v3h2.3v2.6h2.6v1.9h3.8v-1.9h2.6V9.9h2.3m-2.5-2.1H9.5V6.7H6.6v3h2.9V8.6h2.8"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  novisto: (
    <path
      d="M2 2.2h3.2v1.2a5.4 5.4 0 0 1 8.8 4.2v6.6h-3.4V7.6c0-2-1.7-3.2-3.4-2.3L2 8.9Zm0 9 3.4-2.4v5.4H2Z"
      fill="currentColor"
    />
  ),
  diagram: (
    <>
      <path
        d="M1 9.5c1.7-1 3.5-.6 3.7.9.2 1.4-1.4 2.9-2.9 2.8-1.5-.1-2-2.6-.8-3.7Z"
        fill="#f66a23"
      />
      <path
        d="M4.4 9c.3-1.8 1.8-3.2 4-4.1l2.7 8.4c-3.8.1-7.1-.9-6.7-4.3Z"
        fill="#8584ec"
      />
      <path
        d="M9.7 8c1.9-.7 5.8.1 5.8 1.9 0 1.2-.9 2.9-1.8 2.7-1.6-.4-4.2-2.9-4.2-3.9Z"
        fill="var(--text)"
      />
      <ellipse
        cx="9.9"
        cy="6.7"
        rx="1"
        ry=".7"
        transform="rotate(24 9.9 6.7)"
        fill="#c74b3b"
      />
    </>
  ),
  wef: (
    <path
      d="M6.2 1.6a6.5 6.5 0 0 0-4.3 6.1 6.6 6.6 0 0 0 6.8 6.5c2.1 0 4.1-.7 5.6-2"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
    />
  ),
  deloitte: (
    <>
      <path
        d="M1.1 2.8h4.4c3.6 0 5.7 1.8 5.7 5.1 0 3.4-2.1 5.3-5.7 5.3H1.1Zm3 2.5v5.4h1.2c1.8 0 2.8-.9 2.8-2.8 0-1.8-1-2.6-2.8-2.6Z"
        fill="var(--text)"
        fillRule="evenodd"
      />
      <circle cx="13.8" cy="11.7" r="1.6" fill="#86bc25" />
    </>
  ),
  reach: (
    <path
      d="M2.5 2h5.7a3.5 3.5 0 0 1 1.3 6.8l3.7 5.2H9.8L6.5 9.1H5.3V14H2.5Zm2.8 2.4v2.3h2.8a1.15 1.15 0 0 0 0-2.3Z"
      fill="currentColor"
      fillRule="evenodd"
    />
  ),
};

export type AboutBrand = keyof typeof marks;

export function BrandMark({ brand }: { brand: AboutBrand }) {
  return (
    <svg
      className={styles.mark}
      width="14"
      height="14"
      viewBox="0 0 16 16"
      aria-hidden="true"
    >
      {marks[brand]}
    </svg>
  );
}
