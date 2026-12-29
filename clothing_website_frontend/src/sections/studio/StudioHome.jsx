/**
 * The Studio (ADR 0021): a normally scrolling storefront with 3D props
 * floating between the sections, a needle stitching a black thread down the
 * page, tilting photo cards and editorial serif type.
 *
 * Server-rendered and complete without JS or WebGL. Anchors for the 3D world:
 * [data-prop] (which prop, depth, scale, spin) and [data-stitch] (the thread
 * passes through; data-loop ties a small loop). Photos are plain <img>s and
 * are never covered (law 4): captions sit under them, not on them.
 */

import Link from "next/link";
import { Dock } from "@/features/dock/Dock.jsx";
import { sellsOnSite } from "@/lib/delivery.js";
import { StudioEngine } from "@/scenes/studio/index.js";
import { VisitCard } from "@/sections/VisitCard.jsx";
import { imgSources } from "@/ui/img.js";
import { Price } from "@/ui/Price.jsx";
import { display, text } from "./fonts.js";
import s from "./StudioHome.module.css";

/** @typedef {import("@/lib/contracts.js").Img} Img */

/**
 * @param {{ img: Img | null | undefined, alt: string, eager?: boolean, sizes?: string }} props
 */
function Photo({ img, alt, eager = false }) {
  if (!img) return <span className={s.noPhoto}>Photo coming</span>;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- plain <img>: never processed (law 4)
    <img
      {...imgSources(img.url, "(max-width: 63.99rem) 90vw, 45vw")}
      alt={img.alt || alt}
      width={img.w ?? undefined}
      height={img.h ?? undefined}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : "auto"}
      decoding="async"
      data-garment-img
    />
  );
}

/**
 * Where the thread runs in a section: down one side margin, then across the
 * gap under the section (tying a loop mid-way) to the other side, so it never
 * crosses type or photos.
 * @param {{ side: "left" | "right", from?: string }} props
 */
function Stitch({ side, from = "3%" }) {
  const near = side === "left" ? "1.6%" : "98.4%";
  const far = side === "left" ? "98.4%" : "1.6%";
  return (
    <>
      <span className={s.anchor} style={{ top: from, left: near }} data-stitch="0" />
      <span className={s.anchor} style={{ top: "90%", left: near }} data-stitch="0.2" />
      <span className={s.anchor} style={{ top: "98%", left: "50%" }} data-stitch="-0.3" data-loop />
      <span className={s.anchor} style={{ top: "100%", left: far }} data-stitch="0" />
    </>
  );
}

/**
 * @param {{ world: import("@/worlds/schema.js").World, host: string,
 *           data: NonNullable<Awaited<ReturnType<typeof import("@/lib/studio-data.js").studioData>>> }} props
 */
export function StudioHome({ world, host, data }) {
  const { hero, spotlight, rail, collections, total } = data;
  const words = world.brand.name.split(/\s+/);
  const first = collections[0];
  const shops = world.locations.length;
  const heroImg = hero?.images[0];

  return (
    <div className={`${s.studio} ${display.variable} ${text.variable}`} data-studio>
      <div className={s.backdrop} aria-hidden="true" />
      <div className={s.canvas} data-studio-canvas aria-hidden="true" />

      {/* ---------- hero ---------- */}
      <section className={s.hero} aria-labelledby="studio-title">
        <div className={s.heroText}>
          <p className={s.chip} data-reveal>
            <span className={s.dot} aria-hidden="true" />
            {world.since?.ad ? `Since ${world.since.ad}` : "New season"} · {total} pieces
          </p>
          <h1 id="studio-title" className={s.display}>
            {words.map((w, i) => (
              <span key={i} className={s.word} style={/** @type {any} */ ({ "--i": i })}>
                <span className={i % 2 ? s.italic : undefined}>{w}</span>
              </span>
            ))}
          </h1>
          {world.brand.nameNe ? (
            <p className={s.ne} lang="ne" data-reveal>
              {world.brand.nameNe}
            </p>
          ) : null}
          <p className={s.lede} data-reveal>
            {world.coverLine ?? `${total} pieces, every price on the page. Order ${sellsOnSite(world) ? "online" : "on WhatsApp"} in a minute.`}
          </p>
          <p className={s.ctas} data-reveal>
            {first ? (
              <Link className={s.primary} href={`/collection/${first.slug}`}>
                Shop the collection <span aria-hidden="true">→</span>
              </Link>
            ) : null}
            <Link className={s.ghost} href="/visit">
              Visit the shop
            </Link>
          </p>
        </div>

        {hero ? (
          <figure className={s.heroCard} data-tilt data-reveal>
            <Link href={`/piece/${hero.slug}`} className={s.photo}>
              <Photo img={heroImg} alt={hero.name} eager />
            </Link>
            <figcaption className={s.glass}>
              <span className={s.cardName}>{hero.name}</span>
              <Price amount={hero.price} compareAt={hero.compareAt} vat={world.commerce.vat} />
            </figcaption>
            <span className={s.anchor} style={{ top: "45%", left: "45%" }} data-prop="silk" />
          </figure>
        ) : null}
        <span className={s.anchor} style={{ top: "14%", left: "52%" }} data-prop="button-earth" data-depth="2.6" data-scale="0.7" data-spin="0.4" />
        <span className={s.anchor} style={{ bottom: "16%", left: "46%" }} data-prop="pin" data-depth="3" data-scale="0.8" data-rz="0.9" data-spin="0.2" />
        <Stitch side="left" from="62%" />
      </section>

      {/* ---------- the edit: collections ---------- */}
      {collections.length ? (
        <section className={s.edit} aria-labelledby="studio-edit">
          <header className={s.head} data-reveal>
            <p className={s.kicker}>The edit</p>
            <h2 id="studio-edit" className={s.title}>
              {collections.length} collections, <em>one</em> thread.
            </h2>
          </header>
          <ul className={s.tiles}>
            {collections.slice(0, 3).map((c, i) => (
              <li key={c.slug} className={s.tile} data-size={i === 0 ? "big" : "small"} data-reveal>
                <Link href={`/collection/${c.slug}`} className={s.tileLink} data-tilt>
                  <span className={s.photo}>
                    <Photo img={c.image} alt={c.name} />
                  </span>
                  <span className={s.tileCap}>
                    <span className={s.tileName}>{c.name}</span>
                    <span className={s.count}>
                      {c.count} pieces <span aria-hidden="true">→</span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <span className={s.anchor} style={{ top: "4%", right: "8%" }} data-prop="spool" data-depth="2.2" data-scale="0.9" data-rx="0.5" data-rz="0.5" data-spin="0.25" />
          <Stitch side="right" />
        </section>
      ) : null}

      {/* ---------- on the rail ---------- */}
      {rail.length ? (
        <section className={s.railSec} aria-labelledby="studio-rail">
          <header className={s.head} data-reveal>
            <p className={s.kicker}>On the rail</p>
            <h2 id="studio-rail" className={s.title}>
              Pick it up, <em>turn it over.</em>
            </h2>
          </header>
          <ul className={s.rail} tabIndex={0} aria-label="Pieces on the rail, scroll sideways">
            {rail.map((p, i) => (
              <li key={p.slug} className={s.railItem} data-step={i % 3} data-reveal>
                <Link href={`/piece/${p.slug}`} className={s.card} data-tilt>
                  <span className={s.photo}>
                    <Photo img={p.image} alt={p.name} />
                  </span>
                  <span className={s.cardCap}>
                    <span className={s.cardName}>{p.name}</span>
                    <Price amount={p.price} compareAt={p.compareAt} vat={world.commerce.vat} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <span className={s.anchor} style={{ top: "2%", left: "70%" }} data-prop="hanger" data-depth="2" data-scale="0.85" data-rx="0.1" data-ry="0.2" data-spin="0.35" />
          <Stitch side="left" />
        </section>
      ) : null}

      {/* ---------- spotlight: the full buy panel ---------- */}
      {spotlight ? (
        <section className={s.spot} aria-labelledby="studio-spot">
          <figure className={s.spotPhoto} data-tilt data-reveal>
            <Link href={`/piece/${spotlight.slug}`} className={s.photo}>
              <Photo img={spotlight.images[0]} alt={spotlight.name} />
            </Link>
          </figure>
          <div className={s.spotText} data-reveal>
            <p className={s.kicker}>In the spotlight</p>
            <h2 id="studio-spot" className={s.title}>
              {spotlight.name}
            </h2>
            {spotlight.notes.fabric?.composition ? <p className={s.fabric}>{spotlight.notes.fabric.composition}</p> : null}
            <div className={s.dockCard}>
              <Dock piece={spotlight} world={world} host={host} />
            </div>
          </div>
          <span className={s.anchor} style={{ top: "12%", left: "48%" }} data-prop="button-ink" data-depth="2.8" data-scale="0.6" data-spin="0.5" />
          <span className={s.anchor} style={{ bottom: "14%", left: "44%" }} data-prop="button-ground" data-depth="1.8" data-scale="0.8" data-spin="-0.3" />
          <span className={s.anchor} style={{ top: "30%", right: "4%" }} data-prop="pin-ink" data-depth="2.4" data-scale="0.7" data-rz="-0.8" />
          <Stitch side="right" />
        </section>
      ) : null}

      {/* ---------- the shop in numbers ---------- */}
      <section className={s.story} aria-labelledby="studio-story">
        <h2 id="studio-story" className={s.statement} data-reveal>
          {world.brand.name}, <em>{world.locations[0]?.city ?? "Kathmandu"}</em>
          {world.since?.ad ? ` since ${world.since.ad}.` : "."}
        </h2>
        <ul className={s.stats} data-reveal>
          <li>
            <strong>{total}</strong> pieces on the rail
          </li>
          <li>
            <strong>{shops}</strong> {shops === 1 ? "shop" : "shops"} to try them on
          </li>
          <li>
            <strong>1</strong> message to order
          </li>
        </ul>
        <span className={s.anchor} style={{ top: "10%", left: "12%" }} data-prop="spool-earth" data-depth="2" data-scale="0.8" data-rx="-0.4" data-spin="0.2" />
        <span className={s.anchor} style={{ bottom: "10%", right: "12%" }} data-prop="tape-2" data-depth="1.4" data-scale="0.8" data-spin="0.06" />
        <Stitch side="left" />
      </section>

      {/* ---------- visit ---------- */}
      {world.locations[0] ? (
        <section className={s.visit} aria-label="Visit" data-reveal>
          <div className={s.glassPanel}>
            <VisitCard world={world} location={world.locations[0]} primary headingLevel={2} />
          </div>
        </section>
      ) : null}

      <StudioEngine />
    </div>
  );
}
