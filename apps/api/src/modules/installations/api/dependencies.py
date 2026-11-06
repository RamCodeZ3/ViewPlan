from shared.dependencies import SessionDep, UnitOfWorkDep

from ..application.use_cases import GetInstallation, SaveInstallation
from ..infrastructure.readers import FacadeCatalogReader, FacadeRoomReader
from ..infrastructure.repository import SqlAlchemyInstallationRepository


def get_get_installation(session: SessionDep) -> GetInstallation:
    return GetInstallation(
        installations=SqlAlchemyInstallationRepository(session), rooms=FacadeRoomReader(session)
    )


def get_save_installation(session: SessionDep, uow: UnitOfWorkDep) -> SaveInstallation:
    return SaveInstallation(
        installations=SqlAlchemyInstallationRepository(session),
        rooms=FacadeRoomReader(session),
        catalog=FacadeCatalogReader(session),
        uow=uow,
    )
