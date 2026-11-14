"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import styles from "./Demo.module.css";

// The 3D room touches window, so it only ever renders in the browser.
const TeamRoom = dynamic(() => import("@/components/team-room/TeamRoom"), { ssr: false });

const SIZES = ["Just me", "2–4", "5–10", "11+"] as const;
type Size = (typeof SIZES)[number];
// how many chairs each size's room has; the room grows if the invites outnumber them
const SEATS = [1, 4, 10, 16];
const MOST = SEATS[SEATS.length - 1];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AVATAR_COLORS = ["#7c5cf6", "#22a37a", "#e07a3f", "#3b82f6", "#d6457a", "#cea500"];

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
 * Arc's onboarding room, on its own. Two things from the real flow, together:
 * step 02's team size, which rebuilds the room, and step 04's invites, which
 * seat people in it. Made to run inside a card as much as on its own page,
 * so everything sits in one panel over the room's floor.
 */
export function Demo() {
  const id = useId();
  const [size, setSize] = useState<Size>("2–4");
  const [invites, setInvites] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [font, setFont] = useState<string | undefined>(undefined);
  // The room keeps clear of the panel, however tall the invites make it.
  const panel = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState(200);

  useEffect(() => setFont(appFont()), []);
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSpace(Math.round(entry.contentRect.height) + 44));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const headcount = 1 + invites.length;
  const chosenTier = SIZES.indexOf(size);
  const neededTier = SEATS.findIndex((n) => n >= headcount);
  const tier = Math.max(chosenTier, neededTier === -1 ? SEATS.length - 1 : neededTier);
  const full = headcount >= MOST;

  function add(e?: FormEvent) {
    e?.preventDefault();
    // paste a few at once: commas, semicolons, spaces or new lines all split
    const entries = input.split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!entries.length) return;
    const bad = entries.filter((x) => !EMAIL_RE.test(x));
    const taken = new Set(invites);
    const fresh = [...new Set(entries.filter((x) => EMAIL_RE.test(x) && !taken.has(x)))];
    const room = Math.max(0, MOST - headcount);
    const added = fresh.slice(0, room);
    const overflow = fresh.slice(added.length);
    if (added.length) setInvites((list) => [...list, ...added]);
    setInput([...overflow, ...bad].join(", "));
    setError(
      overflow.length
        ? `The room seats ${MOST}, you included.`
        : bad.length === 1
          ? `“${bad[0]}” doesn’t look like an email.`
          : bad.length > 1
            ? `${bad.length} of those don’t look like emails.`
            : !fresh.length
              ? "Already invited."
              : null,
    );
  }

  function remove(email: string) {
    setInvites((list) => list.filter((x) => x !== email));
  }

  return (
    <div className={styles.stage}>
      <TeamRoom
        firmName="Harrington & Co"
        tier={tier}
        seated={headcount}
        fontFamily={font}
        className={styles.room}
        style={{ bottom: space }}
      />

      <div ref={panel} className={styles.panel}>
        <div className={styles.row}>
          <span id={`${id}-size`} className={styles.label}>
            Team size
          </span>
          <div className={styles.sizes} role="radiogroup" aria-labelledby={`${id}-size`}>
            {SIZES.map((s) => (
              <label key={s} className={styles.size}>
                <input
                  type="radio"
                  name={`${id}-size`}
                  value={s}
                  checked={size === s}
                  onChange={() => setSize(s)}
                  className="sr-only"
                />
                {s}
              </label>
            ))}
          </div>
        </div>

        <form className={styles.row} onSubmit={add} noValidate>
          <label htmlFor={`${id}-email`} className={styles.label}>
            Invite by email
          </label>
          <div className={styles.inviteRow}>
            <div className={styles.control} data-invalid={!!error}>
              <input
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
                placeholder={full ? "The room is full" : "name@company.com"}
                disabled={full && !input}
                aria-invalid={!!error}
                aria-describedby={`${id}-hint`}
              />
            </div>
            <button type="submit" className={styles.invite} disabled={!input.trim() || full}>
              Invite
            </button>
          </div>
          <p id={`${id}-hint`} className={error ? styles.error : styles.hint} role={error ? "alert" : undefined}>
            {error ?? "Tip: paste a few at once, separated by commas."}
          </p>
        </form>

        <div className={styles.seats}>
          <div className={styles.stack} aria-hidden>
            <span className={styles.avatar} data-you>
              You
            </span>
            {invites.slice(0, 5).map((email, i) => (
              <span key={email} className={styles.avatar} style={{ background: AVATAR_COLORS[i % AVATAR_COLORS.length] }}>
                {initials(email)}
              </span>
            ))}
            {invites.length > 5 && (
              <span className={styles.avatar} data-more>
                +{invites.length - 5}
              </span>
            )}
          </div>
          <p className={styles.count}>{invites.length ? `${headcount} people at the table` : "Just you at the table"}</p>
          {invites.length > 0 && (
            <ul className={styles.chips} aria-label="Invited">
              {invites.map((email) => (
                <li key={email} className={styles.chip}>
                  <span className={styles.chipEmail} title={email}>
                    {email}
                  </span>
                  <button type="button" className={styles.remove} onClick={() => remove(email)} aria-label={`Remove ${email}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/icons/close.svg" alt="" width={8} height={8} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
