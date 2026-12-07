import { memo, useRef, useState } from "react";
import { thumbUrl } from "@/api/client";
import { useDeletePhoto, usePhotos } from "@/api/queries";
import type { SheetPhoto } from "@/api/types";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { notify } from "@/components/ui/sonner";
import { plural } from "@/lib/format";
import { focusPos } from "@/lib/geometry";

/** Folha de contato: miniaturas do evento com a contagem de rostos, e a lixeira de cada uma.
 *  static/index.html:268-273; static/app.js:372-387; static/style.css:378-393 */
export const ContactSheet = memo(function ContactSheet({ eventId }: { eventId: number }) {
  const { data: photos } = usePhotos(eventId);
  const [deleting, setDeleting] = useState<SheetPhoto | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  return (
    <section className="mt-12" aria-labelledby="sheet-title">
      <h2
        ref={title}
        id="sheet-title"
        tabIndex={-1}
        className="mb-4 font-medium text-t-base leading-[1.3] outline-none"
      >
        Fotos do evento
      </h2>
      {photos && photos.length === 0 && (
        <p className="max-w-[62ch] text-chumbo text-t-sm">
          As fotos enviadas aparecem aqui, com o número de rostos encontrados em cada uma.
        </p>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-1 mobile:grid-cols-3 mobile:gap-[3px]">
        {photos?.map((p) => (
          <div
            key={p.id}
            title={p.filename}
            className="group relative aspect-square overflow-hidden bg-passe"
          >
            {p.status === "done" ? (
              <>
                <img
                  src={thumbUrl(p.id)}
                  alt={p.filename}
                  loading="lazy"
                  className="block size-full object-cover"
                  style={{ objectPosition: focusPos(p) }}
                />
                <span
                  title={plural(p.n_faces, "rosto", "rostos")}
                  className="absolute bottom-[6px] left-[6px] flex items-center gap-1 rounded-[3px] bg-white/[.92] px-[.4rem] py-[.22rem] text-t-xs leading-none tabular-nums"
                >
                  <Icon name="face" className="ico size-[13px]" />
                  {p.n_faces}
                </span>
              </>
            ) : (
              <div className="grid size-full place-items-center text-chumbo text-t-xs">
                {p.status === "error" ? "Erro" : p.status === "processing" ? "Detectando" : "Na fila"}
              </div>
            )}
            <Button
              variant="icon"
              size="small"
              aria-label={`Apagar ${p.filename}`}
              onClick={(e) => {
                opener.current = e.currentTarget;
                setDeleting(p);
              }}
              // aparece ao passar o mouse ou focar; no toque (sem hover) fica sempre visível
              className="absolute top-[6px] right-[6px] opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus-visible:opacity-100 not-disabled:hover:border-erro hover:text-erro [@media(hover:none)]:opacity-100"
            >
              <Icon name="trash" />
            </Button>
          </div>
        ))}
      </div>
      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        {deleting && (
          <DeletePhotoBody
            key={deleting.id}
            eventId={eventId}
            photo={deleting}
            onDone={() => setDeleting(null)}
            // apagou: a lixeira sumiu junto com a miniatura, o foco vai para o título da folha
            restoreFocus={(deleted) => (deleted ? title : opener).current?.focus()}
          />
        )}
      </Dialog>
    </section>
  );
});

function DeletePhotoBody({
  eventId,
  photo,
  onDone,
  restoreFocus,
}: {
  eventId: number;
  photo: SheetPhoto;
  onDone: () => void;
  restoreFocus: (deleted: boolean) => void;
}) {
  const del = useDeletePhoto(eventId);
  const [error, setError] = useState("");
  const deleted = useRef(false);

  async function confirm() {
    setError("");
    try {
      await del.mutateAsync(photo.id);
      deleted.current = true;
      onDone();
      notify("Foto apagada");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro");
    }
  }

  return (
    <DialogContent
      // sem DialogTrigger, o Radix não sabe para onde devolver o foco
      onCloseAutoFocus={(e) => {
        e.preventDefault();
        restoreFocus(deleted.current);
      }}
    >
      <DialogBody>
        <DialogTitle>Apagar foto?</DialogTitle>
        <div className="flex items-center gap-4">
          {photo.status === "done" && (
            <img
              src={thumbUrl(photo.id)}
              alt=""
              className="size-16 shrink-0 object-cover"
              style={{ objectPosition: focusPos(photo) }}
            />
          )}
          <DialogDescription className="min-w-0 text-chumbo">
            <span className="block overflow-hidden text-ellipsis whitespace-nowrap font-medium text-grafite">
              {photo.filename}
            </span>
            {photo.n_faces === 1 && "O rosto encontrado nela sai da busca. "}
            {photo.n_faces > 1 && `Os ${photo.n_faces} rostos encontrados nela saem da busca. `}
            Isso não pode ser desfeito.
          </DialogDescription>
        </div>
        <p role="alert" className="empty:hidden text-erro text-t-sm">
          {error}
        </p>
      </DialogBody>
      <DialogFooter>
        <span className="flex-1" />
        <Button onClick={onDone}>Cancelar</Button>
        <Button variant="danger" disabled={del.isPending} onClick={confirm}>
          Apagar foto
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
