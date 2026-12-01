"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import styles from "./Demo.module.css";

// The 3D room touches window, so it only ever renders in the browser.
const TeamRoom = dynamic(() => import("@/components/team-room/TeamRoom"), { ssr: false });

const SIZES = ["Just me", "2–4", "5–10", "11+"] as const;
type Size = (typeof SIZES)[number];
// how many chairs each size's room has, and so the most people that size can
// hold, you included: Just me takes no invites, 2–4 up to three, and so on
const SEATS = [1, 4, 10, 16];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AVATAR_COLORS = ["#7c5cf6", "#22a37a", "#e07a3f", "#3b82f6", "#d6457a", "#cea500"];
const SHOWN = 6;

/** "amara.okafor@…" → "AO", "kola@…" → "KO" */
function initials(email: string) {
  const local = email.split("@")[0];
  const parts = local.split(/[._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0][0] + parts[1][0] : local.slice(0, 2);
  return letters.toUpperCase();
}

// next/font registers Geist under its own name, exposed on <html> as --font-geist-sans;
// the name stand draws on a canvas, so it needs that name spelled out.
function appFont() {
  if (typeof document === "undefined") return undefined;
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-geist-sans").trim();
  return family ? `${family}, system-ui, sans-serif` : undefined;
}

/**
 * Arc's onboarding room, on its own, in the real flow's two steps: pick a
 * team size and the room rebuilds; then invite people by email and they
 * take their seats. The controls are one slim bar along the bottom, so the
 * room has the rest of the frame — it runs inside a portfolio card as much
 * as on its own page.
 */
export function Demo() {
  const id = useId();
  const [step, setStep] = useState<1 | 2>(1);
  const [size, setSize] = useState<Size>("Just me");
  const [invites, setInvites] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  // a note, not a mistake: emails past the team size were left out
  const [soft, setSoft] = useState(false);
  const [font, setFont] = useState<string | undefined>(undefined);
  const email = useRef<HTMLInputElement>(null);
  // The room ends above the bar, however tall the step makes it, and fills
  // more of a small frame (the portfolio card) than of a whole window.
  const bar = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState(96);
  const [zoom, setZoom] = useState(1);

  useEffect(() => setFont(appFont()), []);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const fit = () => {
      setSpace(Math.round(window.innerHeight - el.getBoundingClientRect().top));
      setZoom(window.innerHeight < 640 ? 1.05 : 1);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);
  useEffect(() => {
    if (step === 2) email.current?.focus({ preventScroll: true });
  }, [step]);

  const headcount = 1 + invites.length;
  const tier = SIZES.indexOf(size);
  const cap = SEATS[tier];
  const full = headcount >= cap;

  // A smaller size than before drops whoever no longer fits.
  function pick(next: Size) {
    setSize(next);
    const room = SEATS[SIZES.indexOf(next)] - 1;
    setInvites((list) => list.slice(0, room));
    setError(null);
  }

  function add(e?: FormEvent) {
    e?.preventDefault();
    // paste a few at once: commas, semicolons, spaces or new lines all split
    const entries = input.split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!entries.length) return;
    const bad = entries.filter((x) => !EMAIL_RE.test(x));
    const taken = new Set(invites);
    const fresh = [...new Set(entries.filter((x) => EMAIL_RE.test(x) && !taken.has(x)))];
    const room = Math.max(0, cap - headcount);
    const added = fresh.slice(0, room);
    const dropped = fresh.length - added.length;
    if (added.length) setInvites((list) => [...list, ...added]);
    // anything past the team size goes; only the bad ones stay to be fixed
    setInput(bad.join(", "));
    setSoft(!!dropped && !bad.length);
    setError(
      dropped
        ? `A ${size} team seats ${cap}, you included, so ${dropped === 1 ? "one email was" : `${dropped} emails were`} left out.`
        : bad.length === 1
          ? `“${bad[0]}” doesn’t look like an email.`
          : bad.length > 1
            ? `${bad.length} of those don’t look like emails.`
            : !fresh.length
              ? "Already invited."
              : null,
    );
  }

  function remove(who: string) {
    setInvites((list) => list.filter((x) => x !== who));
  }

  return (
    // Pinned inline as well as in the CSS module: inside the portfolio's
    // card the frame can lay out before the stylesheet lands, and the stage
    // then jumped from 59px to full height, a layout shift the portfolio's
    // Lighthouse score paid for.
    <div className={styles.stage} style={{ position: "fixed", inset: 0, overflow: "hidden" }}>
      <TeamRoom
        firmName="Harrington & Co"
        tier={tier}
        seated={headcount}
        fontFamily={font}
        zoom={zoom}
        shift={0.03}
        className={styles.room}
        // the wrapper sets position: relative inline, so this has to as well
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: space }}
      />

      <div ref={bar} className={styles.bar}>
        <div className={styles.head}>
          <span className={styles.step}>
            <span className={styles.stepNum}>{step} of 2</span>
            {step === 1 ? "How big is your team?" : "Bring your team in"}
          </span>
          {step === 2 && (
            <button type="button" className={styles.back} onClick={() => setStep(1)}>
              Back
            </button>
          )}
        </div>

        {step === 1 ? (
          <div className={styles.line} key="size">
            <div className={styles.sizes} role="radiogroup" aria-label="Team size">
              {SIZES.map((s) => (
                <label key={s} className={styles.size}>
                  <input
                    type="radio"
                    name={`${id}-size`}
                    value={s}
                    checked={size === s}
                    onChange={() => pick(s)}
                    className="sr-only"
                  />
                  {s}
                </label>
              ))}
            </div>
            <button type="button" className={styles.primary} onClick={() => setStep(2)}>
              Next
            </button>
          </div>
        ) : (
          <div key="invite" className={styles.inviteStep}>
            <form className={styles.line} onSubmit={add} noValidate>
              <div className={styles.control} data-invalid={!!error && !soft}>
                <label htmlFor={`${id}-email`} className="sr-only">
                  Invite by email
                </label>
                <input
                  ref={email}
                  id={`${id}-email`}
                  className={styles.input}
                  type="text"
                  inputMode="email"
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    if (error) setError(null);
                  }}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={
                    size === "Just me"
                      ? "Just you: pick a bigger team to invite"
                      : full
                        ? `Your ${size} team is full`
                        : "Emails, separated by commas"
                  }
                  disabled={full && !input}
                  aria-invalid={!!error && !soft}
                  aria-describedby={error ? `${id}-error` : undefined}
                />
              </div>
              <button type="submit" className={styles.primary} disabled={!input.trim() || full}>
                Invite
              </button>
            </form>

            {error ? (
              <p id={`${id}-error`} className={soft ? styles.note : styles.error} role={soft ? "status" : "alert"}>
                {error}
              </p>
            ) : (
              <div className={styles.seats}>
                <div className={styles.stack}>
                  <span className={styles.avatar} data-you aria-hidden>
                    You
                  </span>
                  {invites.slice(0, SHOWN).map((who, i) => (
                    <button
                      key={who}
                      type="button"
                      className={styles.avatar}
                      style={{ background: AVATAR_COLORS[i % AVATAR_COLORS.length] }}
                      onClick={() => remove(who)}
                      title={`${who} · click to remove`}
                      aria-label={`Remove ${who}`}
                    >
                      {initials(who)}
                    </button>
                  ))}
                  {invites.length > SHOWN && (
                    <span className={styles.avatar} data-more aria-hidden>
                      +{invites.length - SHOWN}
                    </span>
                  )}
                </div>
                <p className={styles.count} aria-live="polite">
                  {size === "Just me"
                    ? "Just you at the table"
                    : `${headcount} of ${cap} seats taken`}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
