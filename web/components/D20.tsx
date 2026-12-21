"use client";

import { useRef, useState } from "react";

// Front view of an icosahedron: hexagon outline, centre face, and the edges that meet it.
const HEX = "100,6 181,53 181,147 100,194 19,147 19,53";
const FACE = "100,46 151,134 49,134";
const EDGES = [
  [100, 46, 19, 53], [100, 46, 100, 6], [100, 46, 181, 53],
  [151, 134, 181, 53], [151, 134, 181, 147], [151, 134, 100, 194],
  [49, 134, 100, 194], [49, 134, 19, 147], [49, 134, 19, 53],
];

type Props = {
  className?: string;
  /** Called with the face it lands on, once the roll settles. */
  onResult?: (face: number) => void;
};

/** A d20 you can actually roll. The only animation on the sign-in page, and only when pressed. */
export function D20({ className = "", onResult }: Props) {
  const [face, setFace] = useState(20);
  const [rolling, setRolling] = useState(false);
  const [spin, setSpin] = useState(0);
  const [rolled, setRolled] = useState(false);
  const timer = useRef<number | null>(null);

  function roll() {
    if (rolling) return;
    setRolled(true);
    const result = 1 + Math.floor(Math.random() * 20);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setFace(result);
      onResult?.(result);
      return;
    }
    setRolling(true);
    setSpin((s) => s + 1);
    let ticks = 0;
    timer.current = window.setInterval(() => {
      ticks += 1;
      if (ticks < 9) {
        setFace(1 + Math.floor(Math.random() * 20));
        return;
      }
      if (timer.current) window.clearInterval(timer.current);
      setFace(result);
      setRolling(false);
      onResult?.(result);
    }, 62);
  }

  const crit = rolled && !rolling && face === 20;
  const fumble = rolled && !rolling && face === 1;

  return (
    <div className={`d20 ${className}`}>
      <button
        type="button"
        className="d20-button"
        onClick={roll}
        aria-label="Roll a d20"
        aria-describedby="d20-result"
      >
        <svg
          viewBox="0 0 200 200"
          className="d20-svg"
          style={{ transform: `rotate(${spin * 360}deg)` }}
          aria-hidden="true"
        >
          <polygon points={HEX} className="d20-body" />
          <polygon points={FACE} className="d20-face" />
          {EDGES.map(([x1, y1, x2, y2], i) => (
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="d20-edge" />
          ))}
          <text
            x="100"
            y="118"
            textAnchor="middle"
            className={`d20-num ${crit ? "is-crit" : ""} ${fumble ? "is-fumble" : ""}`}
          >
            {face}
          </text>
        </svg>
      </button>
      <p id="d20-result" className="d20-caption" aria-live="polite">
        {!rolled ? "Press it to roll." : rolling ? "\u00a0" : crit ? "Natural 20." : fumble ? "Natural 1. It happens." : `You rolled ${face}.`}
      </p>
    </div>
  );
}
