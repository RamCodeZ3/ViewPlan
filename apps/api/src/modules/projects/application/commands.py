from dataclasses import dataclass

from shared.pagination import PageRequest


@dataclass(frozen=True, slots=True)
class CreateProjectCommand:
    name: str
    owner_id: str


@dataclass(frozen=True, slots=True)
class ListProjectsQuery:
    owner_id: str
    page: PageRequest
