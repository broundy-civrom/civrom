// Illustrations (lot 4) : affichage dans les questions et les cours, agrandissement avec zoom.
// Le fichier est lu dans la base locale : l'affichage fonctionne hors ligne. Tant que le fichier
// n'est pas arrivé (synchronisation en cours), la description textuelle s'affiche à sa place.

import React, { useEffect, useRef, useState } from "react";
import { useStore } from "./store";
import { getBlob } from "../db/repo";
import type { FigureRef } from "../core/types";

const urlCache = new Map<string, string>(); // empreinte → adresse locale de l'image

function useBlobUrl(sha: string | undefined, refreshKey: unknown): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(sha ? urlCache.get(sha) : null);
  useEffect(() => {
    let alive = true;
    if (!sha) return void setUrl(null);
    const cached = urlCache.get(sha);
    if (cached) return void setUrl(cached);
    setUrl(undefined);
    getBlob(sha)
      .then((b) => {
        if (!alive) return;
        if (!b) return setUrl(null);
        const u = URL.createObjectURL(new Blob([b.data], { type: b.mime }));
        urlCache.set(sha, u);
        setUrl(u);
      })
      .catch(() => alive && setUrl(null));
    return () => {
      alive = false;
    };
  }, [sha, refreshKey]);
  return url;
}

export function Figure({ figure, variant = "course" }: { figure: FigureRef; variant?: "question" | "course" }) {
  const { data } = useStore();
  const asset = data.content.assets.get(figure.asset_id);
  const url = useBlobUrl(asset?.sha256, data);
  const [open, setOpen] = useState(false);
  const caption = figure.caption ?? asset?.caption;

  if (!asset)
    return <div className={`figure figure-${variant} figure-missing`} role="img" aria-label="Illustration introuvable">Illustration introuvable ({figure.asset_id})</div>;

  return (
    <figure className={`figure figure-${variant}`} data-asset={asset.id}>
      {url ? (
        <button type="button" className="figure-zoom" onClick={() => setOpen(true)} aria-label={`Agrandir l'illustration : ${asset.alt}`}>
          <img src={url} alt={asset.alt} width={asset.width} height={asset.height} loading="lazy" decoding="async" />
          <span className="figure-hint" aria-hidden="true">Agrandir</span>
        </button>
      ) : (
        <div className="figure-missing" role="img" aria-label={asset.alt}>
          <div>{asset.alt}</div>
          {url === null && <div className="faint" style={{ fontSize: "0.8rem", marginTop: 6 }}>Illustration en attente de synchronisation</div>}
        </div>
      )}
      {(caption || asset.credit) && (
        <figcaption>
          {caption}
          {asset.credit && <span className="faint">{caption ? " — " : ""}{asset.credit}</span>}
        </figcaption>
      )}
      {open && url && <Lightbox src={url} alt={asset.alt} caption={caption} onClose={() => setOpen(false)} />}
    </figure>
  );
}

const MIN = 1;
const MAX = 6;
const clamp = (v: number) => Math.min(MAX, Math.max(MIN, v));

/** Image en plein écran : pincement / molette / boutons pour zoomer, glisser pour se déplacer, double-tap pour basculer. */
export function Lightbox({ src, alt, caption, onClose }: { src: string; alt: string; caption?: string; onClose: () => void }) {
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; scale: number } | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "+" || e.key === "=") zoom(1.4);
      if (e.key === "-") zoom(1 / 1.4);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const zoom = (factor: number) =>
    setScale((s) => {
      const n = clamp(s * factor);
      if (n === 1) setPos({ x: 0, y: 0 });
      return n;
    });
  const reset = () => {
    setScale(1);
    setPos({ x: 0, y: 0 });
  };
  const dist = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={`Illustration agrandie : ${alt}`}>
      <div className="lightbox-bar">
        <button type="button" className="btn btn-sm" onClick={() => zoom(1 / 1.4)} aria-label="Dézoomer">−</button>
        <span className="mono lightbox-scale" aria-live="polite">{Math.round(scale * 100)} %</span>
        <button type="button" className="btn btn-sm" onClick={() => zoom(1.4)} aria-label="Zoomer">+</button>
        <button type="button" className="btn btn-sm" onClick={reset}>Ajuster</button>
        <span className="grow" />
        <button type="button" ref={closeRef} className="btn btn-sm" onClick={onClose}>Fermer</button>
      </div>
      <div
        className="lightbox-stage"
        onWheel={(e) => zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15)}
        onDoubleClick={() => (scale > 1 ? reset() : setScale(2.5))}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size === 2) pinch.current = { dist: dist(), scale };
        }}
        onPointerMove={(e) => {
          const prev = pointers.current.get(e.pointerId);
          if (!prev) return;
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (pointers.current.size === 2 && pinch.current) {
            const n = clamp((pinch.current.scale * dist()) / pinch.current.dist);
            setScale(n);
            if (n === 1) setPos({ x: 0, y: 0 });
          } else if (pointers.current.size === 1 && scale > 1) {
            setPos((p) => ({ x: p.x + e.clientX - prev.x, y: p.y + e.clientY - prev.y }));
          }
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          if (pointers.current.size < 2) pinch.current = null;
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          pinch.current = null;
        }}
      >
        <img src={src} alt={alt} draggable={false} style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})` }} />
      </div>
      {caption && <div className="lightbox-caption">{caption}</div>}
    </div>
  );
}
