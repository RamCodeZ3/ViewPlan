from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends

from ..application.commands import SaveInstallationCommand
from ..application.use_cases import GetInstallation, SaveInstallation
from .dependencies import get_get_installation, get_save_installation
from .schemas import InstallationResponse, SaveInstallationRequest

router = APIRouter(prefix="/rooms/{room_id}/installation", tags=["installations"])


@router.get("")
async def get_installation(
    room_id: UUID,
    use_case: Annotated[GetInstallation, Depends(get_get_installation)],
) -> InstallationResponse:
    return InstallationResponse.from_entity(await use_case.execute(room_id))


@router.put("")
async def save_installation(
    room_id: UUID,
    body: SaveInstallationRequest,
    use_case: Annotated[SaveInstallation, Depends(get_save_installation)],
) -> InstallationResponse:
    installation = await use_case.execute(
        SaveInstallationCommand(room_id=room_id, scene=body.scene, expected_version=body.version)
    )
    return InstallationResponse.from_entity(installation)
