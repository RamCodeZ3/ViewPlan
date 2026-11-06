from uuid import UUID

from fastapi import APIRouter, HTTPException, status

router = APIRouter(prefix="/rooms/{room_id}/analysis", tags=["analysis"])


@router.post("", status_code=status.HTTP_501_NOT_IMPLEMENTED)
async def request_analysis(room_id: UUID) -> None:
    raise HTTPException(
        status_code=status.HTTP_501_NOT_IMPLEMENTED,
        detail="Server-side analysis is planned for phase 2. Coverage runs in the client.",
    )
