from typing import Annotated

from fastapi import APIRouter, Depends, Query

from core.config import get_settings
from infrastructure.dependencies import ObjectStorageDep
from shared.dependencies import PageRequestDep
from shared.pagination import PageResponse

from ..application.commands import ListCatalogQuery
from ..application.use_cases import ListCatalog
from ..domain.entities import CatalogItemType
from .dependencies import get_list_catalog
from .schemas import CatalogItemResponse

router = APIRouter(prefix="/catalog", tags=["catalog"])


@router.get("")
async def list_catalog(
    page: PageRequestDep,
    storage: ObjectStorageDep,
    use_case: Annotated[ListCatalog, Depends(get_list_catalog)],
    item_type: Annotated[CatalogItemType | None, Query(alias="type")] = None,
    include_retired: Annotated[bool, Query(alias="includeRetired")] = False,
) -> PageResponse[CatalogItemResponse]:
    result = await use_case.execute(
        ListCatalogQuery(item_type=item_type, page=page, include_retired=include_retired)
    )
    ttl = get_settings().presigned_url_ttl_seconds
    items = [
        CatalogItemResponse.from_entity(
            item, await storage.presigned_url(item.model_key, ttl) if item.model_key else None
        )
        for item in result.items
    ]
    return PageResponse(
        items=items, next_cursor=result.next_cursor.encode() if result.next_cursor else None
    )
