"""
tasks.py — tarefas do worker. Só casca: montam Session/Storage/Detector e
chamam indexing.py, onde está a lógica (e os testes).
"""

from procrastinate import JobContext, RetryStrategy
from procrastinate.exceptions import AlreadyEnqueued

from foco.core.config import get_settings
from foco.core.db import get_sessionmaker
from foco.core.storage import LocalStorage
from foco.modules.photos import indexing
from foco.vision.detector import get_detector
from foco.worker import app

# 3 retries = até 4 execuções (attempts 0..3); a última tem attempts == MAX_RETRIES.
MAX_RETRIES = 3


def _storage() -> LocalStorage:
    return LocalStorage(get_settings().data_dir)


@app.task(
    name="index_photo",
    pass_context=True,
    retry=RetryStrategy(max_attempts=MAX_RETRIES, exponential_wait=5),
)
def index_photo(context: JobContext, photo_id: int) -> None:
    with get_sessionmaker()() as session:
        indexing.index_photo(
            session, _storage(), get_detector(), photo_id, final_attempt=context.job.attempts >= MAX_RETRIES
        )


def defer_index(photo_id: int) -> None:
    """Enfileira a indexação. Se a foto já está esperando na fila, fica como está."""
    try:
        index_photo.configure(queueing_lock=f"photo:{photo_id}").defer(photo_id=photo_id)
    except AlreadyEnqueued:
        pass


@app.task(name="delete_event_files")
def delete_event_files(event_id: int, keys: list[str], shas: list[str]) -> None:
    with get_sessionmaker()() as session:
        indexing.delete_event_files(session, _storage(), event_id, keys, shas)


@app.task(name="delete_photo_files")
def delete_photo_files(key: str, sha: str) -> None:
    with get_sessionmaker()() as session:
        indexing.delete_photo_files(session, _storage(), key, sha)


@app.periodic(cron="*/5 * * * *")
@app.task(name="requeue_stuck", queueing_lock="requeue_stuck")
def requeue_stuck(timestamp: int) -> None:
    """Rede de segurança: foto pendente há mais de 10 min volta para a fila."""
    with get_sessionmaker()() as session:
        ids = indexing.stuck_photo_ids(session)
    for photo_id in ids:
        defer_index(photo_id)
