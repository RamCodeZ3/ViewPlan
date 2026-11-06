from shared.dependencies import SessionDep

from ..application.use_cases import ListCatalog
from ..infrastructure.repository import SqlAlchemyCatalogRepository


def get_list_catalog(session: SessionDep) -> ListCatalog:
    return ListCatalog(items=SqlAlchemyCatalogRepository(session))
