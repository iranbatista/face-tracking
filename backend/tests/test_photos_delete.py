from conftest import deferred
from factories import make_event, make_photo, unit
from sqlalchemy import delete, func, select

from foco.modules.photos import indexing
from foco.modules.photos.keys import medium_key, thumb_key
from foco.modules.photos.models import Face, Photo


def test_exclui_foto_com_rostos_e_agenda_arquivos(client, session, jobs):
    ev = make_event(session)
    p = make_photo(session, ev, faces=[((0, 0, 10, 10), unit(0), 0.9)])
    other = make_photo(session, ev)
    session.commit()
    r = client.delete(f"/api/photos/{p.id}")
    assert r.status_code == 200
    assert r.json() == {"deleted": p.id, "event_id": ev.id}
    assert session.scalars(select(Photo.id)).all() == [other.id]
    assert session.scalar(select(func.count()).select_from(Face)) == 0
    assert deferred(jobs, "delete_photo_files") == [{"key": p.storage_key, "sha": p.sha256}]
    [e] = client.get("/api/events").json()
    assert (e["n_photos"], e["n_faces"]) == (1, 0)


def test_exclui_foto_mesmo_se_agendar_limpeza_falhar(client, session, jobs, monkeypatch):
    def boom(**kwargs):
        raise RuntimeError("fila fora do ar")

    monkeypatch.setattr("foco.modules.photos.tasks.delete_photo_files.defer", boom)
    ev = make_event(session)
    p = make_photo(session, ev)
    session.commit()
    r = client.delete(f"/api/photos/{p.id}")
    assert r.status_code == 200
    assert session.get(Photo, p.id) is None


def test_exclui_foto_inexistente_404(client):
    assert client.delete("/api/photos/999999").status_code == 404


def test_exclui_foto_id_fora_do_bigint_422(client):
    assert client.delete("/api/photos/99999999999999999999").status_code == 422


def test_delete_photo_files_apaga_original_miniatura_e_media(session, storage):
    ev = make_event(session)
    p = make_photo(session, ev)
    storage.save(p.storage_key, b"orig")
    storage.save(thumb_key(p.sha256), b"t")
    storage.save(medium_key(p.sha256), b"m")
    key, sha = p.storage_key, p.sha256
    session.execute(delete(Photo).where(Photo.id == p.id))
    session.commit()

    indexing.delete_photo_files(session, storage, key, sha)

    assert not storage.exists(key)
    assert not storage.exists(thumb_key(sha)) and not storage.exists(medium_key(sha))


def test_delete_photo_files_preserva_o_que_outra_foto_usa(session, storage):
    a, b = make_event(session, "A"), make_event(session, "B")
    sha = "c" * 64
    p = make_photo(session, a, sha=sha)
    make_photo(session, b, sha=sha)  # mesma foto no evento B: miniatura e média compartilhadas
    storage.save(p.storage_key, b"orig")
    storage.save(thumb_key(sha), b"t")
    storage.save(medium_key(sha), b"m")
    key = p.storage_key
    session.execute(delete(Photo).where(Photo.id == p.id))
    session.commit()

    indexing.delete_photo_files(session, storage, key, sha)

    assert not storage.exists(key)
    assert storage.exists(thumb_key(sha)) and storage.exists(medium_key(sha))


def test_delete_photo_files_preserva_original_reenviado(session, storage):
    """Apagou e reenviou a mesma foto ao evento antes de a limpeza rodar: mesma chave."""
    ev = make_event(session)
    sha = "d" * 64
    old = make_photo(session, ev, sha=sha)
    key = old.storage_key
    session.execute(delete(Photo).where(Photo.id == old.id))
    session.commit()
    make_photo(session, ev, sha=sha)  # reenvio
    storage.save(key, b"orig")
    storage.save(thumb_key(sha), b"t")
    session.commit()

    indexing.delete_photo_files(session, storage, key, sha)

    assert storage.exists(key) and storage.exists(thumb_key(sha))
