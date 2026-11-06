from collections.abc import AsyncIterator, Callable, Sequence
from datetime import datetime
from functools import lru_cache
from uuid import UUID, uuid4

from sqlalchemy import DateTime, Select, and_, func, or_
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from shared.pagination import Cursor, Page, PageRequest

from .config import get_settings


class Base(DeclarativeBase):
    pass


class TimestampedModel(Base):
    __abstract__ = True

    id: Mapped[UUID] = mapped_column(primary_key=True, default=uuid4)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


@lru_cache
def get_engine() -> AsyncEngine:
    return create_async_engine(get_settings().database_url, pool_pre_ping=True)


@lru_cache
def get_session_factory() -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(get_engine(), expire_on_commit=False)


async def get_session() -> AsyncIterator[AsyncSession]:
    async with get_session_factory()() as session:
        yield session


class SqlAlchemyUnitOfWork:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def commit(self) -> None:
        await self._session.commit()


def keyset_page[M: TimestampedModel](
    statement: Select[tuple[M]], model: type[M], page: PageRequest
) -> Select[tuple[M]]:
    ordered = statement.order_by(model.created_at.desc(), model.id.desc()).limit(page.limit + 1)
    if page.after is None:
        return ordered
    after = page.after
    return ordered.where(
        or_(
            model.created_at < after.created_at,
            and_(model.created_at == after.created_at, model.id < after.id),
        )
    )


def split_page[T](rows: Sequence[T], limit: int, cursor_of: Callable[[T], Cursor]) -> Page[T]:
    items = list(rows[:limit])
    next_cursor = cursor_of(items[-1]) if len(rows) > limit and items else None
    return Page(items=items, next_cursor=next_cursor)
