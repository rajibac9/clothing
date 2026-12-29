"use client";

/**
 * The QR code an unpaid order waits for (ADR 0038). Most shoppers are on the
 * phone their bank app is on, so the code can be saved as a picture for the app
 * to open. The page asks "has it arrived?" every few seconds, and at once when
 * the shopper comes back from the bank app; the server alone knows the answer.
 */

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { formatNPR } from "@/lib/npr.js";
import { post } from "./post.js";
import styles from "./PayByQr.module.css";

const ASK_EVERY_MS = 5_000;
const DOT = 12; // pixels for each square of the saved picture

/** @typedef {import("@/lib/contracts.js").PayCode & { ends: number }} Shown */

/** @param {number} seconds */
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Black on white, whatever the shop's colours. @param {Shown} code @param {string} name */
async function save(code, name) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = code.size * DOT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(DOT, DOT);
  ctx.fillStyle = "black";
  ctx.fill(new Path2D(code.path));
  const blob = await new Promise((/** @type {BlobCallback} */ done) => canvas.toBlob(done, "image/png"));
  if (!blob) return;
  const file = new File([blob], `${name}.png`, { type: "image/png" });
  // on a phone the share sheet can put it among the photos, where bank apps look
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => {}); // closed without choosing
    return;
  }
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** @param {{ order: string, number: string, turned: boolean, demo: boolean }} props `turned`: the shop writes light on dark, and a code must be dark on light */
export function PayByQr({ order, number, turned, demo }) {
  const router = useRouter();
  const [code, setCode] = useState(/** @type {Shown | null} */ (null));
  const [problem, setProblem] = useState(/** @type {string | null} */ (null));
  const [left, setLeft] = useState(0);

  const show = useCallback(async () => {
    setProblem(null);
    try {
      const { seconds, ...made } = await post("pay", { order });
      setCode({ ...made, ends: Date.now() + seconds * 1000 });
      setLeft(seconds);
    } catch (e) {
      const { error, message } = /** @type {import("./post.js").Refusal} */ (e);
      if (error === "not_waiting") return router.refresh(); // paid or gone meanwhile
      setProblem(message ?? "The code could not be loaded. Check your connection and try again.");
    }
  }, [order, router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the first code is asked for once the page is open
    void show();
  }, [show]);

  useEffect(() => {
    if (!code) return;
    const tick = setInterval(() => setLeft(Math.max(0, Math.round((code.ends - Date.now()) / 1000))), 1000);
    return () => clearInterval(tick);
  }, [code]);

  useEffect(() => {
    let live = true;
    let asking = false;
    const ask = async () => {
      if (asking || document.visibilityState !== "visible") return;
      asking = true;
      const stage = await post("paid", { order }).then((o) => o.stage, () => "unpaid");
      asking = false;
      if (live && stage !== "unpaid") router.refresh();
    };
    const timer = setInterval(ask, ASK_EVERY_MS);
    document.addEventListener("visibilitychange", ask);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ask);
    };
  }, [order, router]);

  const over = code !== null && left === 0;
  return (
    <section className={styles.pay} aria-label="Pay by QR">
      <noscript>Showing the code needs JavaScript. The shop can also help you on WhatsApp.</noscript>
      {code && !over ? (
        <>
          <div className={styles.code} data-tone={turned ? "ink" : undefined}>
            <svg viewBox={`0 0 ${code.size} ${code.size}`} role="img" aria-label={`QR code to pay ${formatNPR(code.amount)}`} shapeRendering="crispEdges">
              <path d={code.path} fill="currentColor" />
            </svg>
          </div>
          <div className={styles.how}>
            <p className={styles.amount}>{formatNPR(code.amount)}</p>
            <ol>
              <li>Scan the code with your bank or wallet app. The amount is already in it.</li>
              <li>Pay, and come back to this page. It changes by itself when the payment arrives.</li>
            </ol>
            <button type="button" className={styles.button} onClick={() => save(code, number)}>
              Save the code as a picture
            </button>
            <p className={styles.small}>Paying on this phone? Save it, then open it from your photos in the app’s scanner. A screenshot works too.</p>
            <p className={styles.small}>
              This code works for <span className={styles.clock}>{clock(left)}</span> more.
            </p>
            {demo ? <p className={styles.small}>In this demo shop the code pays itself after a few seconds.</p> : null}
          </div>
        </>
      ) : over || problem ? (
        <div className={styles.how}>
          <p role="alert">{problem ?? "That code has run out. If you already paid with it, stay here: your payment still counts."}</p>
          <button type="button" className={styles.button} onClick={show}>
            {problem ? "Try again" : "Show a new code"}
          </button>
        </div>
      ) : (
        <p role="status">Making your code…</p>
      )}
    </section>
  );
}
