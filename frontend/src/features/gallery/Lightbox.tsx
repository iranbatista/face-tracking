import { type Ref, type TouchEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { downloadUrl, photoUrl } from "@/api/client";
import type { FaceHit } from "@/api/types";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useProgressiveSrc } from "@/features/events/useProgressiveSrc";
import { pct } from "@/lib/format";
import { faceZoom, zoomTransform } from "@/lib/geometry";

const FLASH_MS = 2000;
/** Deslize mínimo (px) para passar de foto, e o quanto ele precisa ser mais horizontal que vertical. */
const SWIPE_PX = 50;
const SWIPE_RATIO = 1.5;

type Props<T extends FaceHit> = {
  match: T;
  /** Vizinhos na ordem dos resultados; `null` na ponta da lista. */
  prev?: T | null;
  next?: T | null;
  onGo?: (item: T) => void;
  onClose: () => void;
};

/** Visualizador em tela cheia. O diálogo fica aberto enquanto se passa de uma foto
 *  para outra (setas do teclado, botões laterais ou deslizar no celular); o estado de
 *  cada foto reinicia.
 *  static/index.html:411-431, static/app.js:925-1011 */
export function Lightbox<T extends FaceHit>({ match, prev = null, next = null, onGo, onClose }: Props<T>) {
  const { face_id, photo_id, filename, score } = match;
  const w = match.width ?? undefined;
  const h = match.height ?? undefined;
  const [shown, setShown] = useState(face_id);
  const [where, setWhere] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  // outra foto: "Onde estou?" desliga (o quadro é remontado, então o zoom some junto)
  if (shown !== face_id) {
    setShown(face_id);
    setWhere(false);
    setZoomed(false);
  }

  // o foco volta para quem abriu (o cartão da foto); o Radix não tem gatilho para devolvê-lo
  useLayoutEffect(() => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, []);

  useEffect(() => {
    document.body.classList.add("modal-open");
    return () => document.body.classList.remove("modal-open");
  }, []);

  // ← → passam de foto; com modificador fica para o navegador (ex.: Alt+← = voltar)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const to = e.key === "ArrowLeft" ? prev : e.key === "ArrowRight" ? next : null;
      if (!to || !onGo) return;
      e.preventDefault();
      onGo(to);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [prev, next, onGo]);

  // a vizinha já baixando: passar de foto não mostra a miniatura borrada
  const prevId = prev?.photo_id;
  const nextId = next?.photo_id;
  useEffect(() => {
    for (const id of [prevId, nextId]) if (id !== undefined) new Image().src = photoUrl(id, "medium");
  }, [prevId, nextId]);

  const toggleWhere = () => {
    const on = !where;
    const el = frame.current;
    const zoom = on && w && h ? faceZoom({ bbox: match.bbox, width: w, height: h }) : null;
    if (el && stage.current) {
      el.style.transform = ""; // mede com o transform zerado
      el.style.transform = zoom
        ? zoomTransform(el.getBoundingClientRect(), stage.current.getBoundingClientRect(), zoom)
        : "";
    }
    setZoomed(!!zoom);
    setWhere(on);
  };
  const nav = !!onGo && (prev || next);

  // celular: deslizar para a esquerda = próxima. Dois dedos (pinça) não contam.
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    touch.current = e.touches.length === 1 && t ? { x: t.clientX, y: t.clientY } : null;
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = touch.current;
    const t = e.changedTouches[0];
    touch.current = null;
    if (!start || !t || !onGo) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy) * SWIPE_RATIO) return;
    const to = dx < 0 ? next : prev;
    if (to) onGo(to);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        variant="lightbox"
        aria-describedby={undefined}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          opener.current?.focus();
        }}
        className="flex flex-col"
      >
        <DialogTitle className="sr-only">Foto</DialogTitle>
        <Button
          variant="icon"
          aria-label="Fechar"
          onClick={onClose}
          className="absolute top-[calc(14px+env(safe-area-inset-top))] right-[calc(14px+env(safe-area-inset-right))] z-2"
        >
          <Icon name="close" />
        </Button>
        {/* biome-ignore lint/a11y/noStaticElementInteractions lint/a11y/useKeyWithClickEvents: atalho de mouse/toque; teclado fecha com Esc e pelos botões */}
        <div
          ref={stage}
          data-testid="lb-stage"
          // tocar no espaço vazio em volta da foto fecha
          onClick={(e) => e.target === e.currentTarget && onClose()}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          onTouchCancel={() => {
            touch.current = null;
          }}
          className="relative grid min-h-0 flex-1 place-items-center overflow-hidden px-[72px] pt-6 mobile:px-0 mobile:pt-[calc(64px+env(safe-area-inset-top))] short:px-16 short:pt-2"
        >
          <Frame key={face_id} ref={frame} match={match} where={where} zoomed={zoomed} />
          {nav && (
            <>
              <Button
                variant="icon"
                aria-label="Foto anterior"
                disabled={!prev}
                onClick={() => prev && onGo?.(prev)}
                className="absolute top-1/2 left-[15px] z-1 -translate-y-1/2 mobile:left-2 short:left-[11px]"
              >
                <Icon name="chev-l" />
              </Button>
              <Button
                variant="icon"
                aria-label="Próxima foto"
                disabled={!next}
                onClick={() => next && onGo?.(next)}
                className="absolute top-1/2 right-[15px] z-1 -translate-y-1/2 mobile:right-2 short:right-[11px]"
              >
                <Icon name="chev-r" />
              </Button>
            </>
          )}
        </div>
        <div className="flex items-center gap-3 border-linha border-t bg-parede px-gutter pt-[.9rem] pb-[calc(.9rem+env(safe-area-inset-bottom))] mobile:flex-wrap short:flex-nowrap short:py-2">
          <div className="mr-auto flex min-w-0 items-baseline gap-[.8rem] mobile:flex-[1_1_100%] mobile:flex-col mobile:items-start mobile:gap-[.2rem] short:flex-[1_1_auto] short:flex-row short:items-baseline">
            <strong className="display whitespace-nowrap text-t-lg leading-none">
              {pct(score)} de semelhança
            </strong>
            <span
              title={`${filename} (score ${score.toFixed(3)})`}
              className="overflow-hidden text-ellipsis whitespace-nowrap text-chumbo text-t-sm"
            >
              {filename}
            </span>
          </div>
          <Button
            aria-pressed={where}
            onClick={toggleWhere}
            className="aria-pressed:border-viridian aria-pressed:text-viridian aria-pressed:not-disabled:hover:border-viridian mobile:h-[46px] mobile:flex-1 short:h-[38px] short:flex-none"
          >
            <Icon name="mark" />
            <span>{where && zoomed ? "Ver foto inteira" : "Onde estou?"}</span>
          </Button>
          <Button
            asChild
            variant="primary"
            className="mobile:h-[46px] mobile:flex-1 short:h-[38px] short:flex-none"
          >
            <a href={downloadUrl(photo_id)}>
              <Icon name="download" />
              Baixar foto
            </a>
          </Button>
          <Button onClick={onClose} className="mobile:hidden short:h-[38px] short:flex-none">
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A foto e a marcação do rosto. Remontado a cada foto: sem zoom herdado, e o rosto
 *  pisca de novo por ~2 s ao aparecer. */
function Frame({
  match,
  where,
  zoomed,
  ref,
}: {
  match: FaceHit;
  where: boolean;
  zoomed: boolean;
  ref: Ref<HTMLDivElement>;
}) {
  const { photo_id, bbox, filename } = match;
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = bbox;
  const w = match.width ?? undefined;
  const h = match.height ?? undefined;
  const src = useProgressiveSrc(photo_id, "medium"); // exibe 1600px; "Baixar foto" entrega o original
  const [flash, setFlash] = useState(true);
  if (where && flash) setFlash(false); // marcação fixa ligada: o piscar de abertura acabou

  useEffect(() => {
    const t = setTimeout(() => setFlash(false), FLASH_MS);
    return () => clearTimeout(t);
  }, []);

  return (
    <div
      ref={ref}
      data-zoomed={zoomed}
      className="lb-frame relative mx-auto block w-fit origin-center leading-[0] transition-transform duration-[550ms] ease-[cubic-bezier(.2,.7,.2,1)]"
    >
      <img
        src={src}
        alt={filename}
        width={w}
        height={h}
        className="block h-auto w-auto max-h-[calc(100dvh-120px)] max-w-[min(100%,calc(100vw-144px))] mobile:max-h-[calc(100dvh-210px-env(safe-area-inset-bottom)-env(safe-area-inset-top))] mobile:max-w-[100vw] short:max-h-[calc(100dvh-70px)]"
      />
      <div className="lb-boxes" data-show={where || flash}>
        {w && h && (
          <div
            className="af-box"
            style={{
              left: `${(x1 / w) * 100}%`,
              top: `${(y1 / h) * 100}%`,
              width: `${((x2 - x1) / w) * 100}%`,
              height: `${((y2 - y1) / h) * 100}%`,
            }}
          />
        )}
      </div>
    </div>
  );
}
