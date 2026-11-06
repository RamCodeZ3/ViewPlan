from typing import Protocol


class UnitOfWork(Protocol):
    async def commit(self) -> None: ...


class CallerOwnedTransaction:
    """Used when a module is driven through its facade: the calling use case commits."""

    async def commit(self) -> None:
        return None
