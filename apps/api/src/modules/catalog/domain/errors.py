from shared.errors import InvalidInputError


class InvalidCatalogItem(InvalidInputError):
    code = "invalid_catalog_item"
