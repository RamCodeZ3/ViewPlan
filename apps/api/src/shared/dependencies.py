from typing import Annotated

from fastapi import Depends, Header, Query
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import SqlAlchemyUnitOfWork, get_session
from shared.pagination import DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, PageRequest, page_request

SessionDep = Annotated[AsyncSession, Depends(get_session)]


def get_unit_of_work(session: SessionDep) -> SqlAlchemyUnitOfWork:
    return SqlAlchemyUnitOfWork(session)


UnitOfWorkDep = Annotated[SqlAlchemyUnitOfWork, Depends(get_unit_of_work)]


def get_owner_id(
    owner_id: Annotated[str, Header(alias="X-Owner-Id", min_length=1, max_length=128)],
) -> str:
    return owner_id


OwnerIdDep = Annotated[str, Depends(get_owner_id)]


def get_page_request(
    cursor: Annotated[str | None, Query()] = None,
    limit: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = DEFAULT_PAGE_SIZE,
) -> PageRequest:
    return page_request(cursor, limit)


PageRequestDep = Annotated[PageRequest, Depends(get_page_request)]
