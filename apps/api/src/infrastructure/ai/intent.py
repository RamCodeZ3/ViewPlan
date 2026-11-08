import re
import unicodedata

from modules.generation.domain.entities import RoomIntent

EXTEND_ACTIONS = frozenset(
    [
        "agregar",
        "agrega",
        "anadir",
        "anade",
        "sumar",
        "suma",
        "ampliar",
        "amplia",
        "extender",
        "extiende",
        "anexar",
        "anexa",
        "expandir",
        "expande",
        "conectar",
        "conecta",
        "add",
        "extend",
        "expand",
        "attach",
        "connect",
    ]
)
AREAS = frozenset(
    [
        "sala",
        "habitacion",
        "cuarto",
        "bano",
        "cocina",
        "pasillo",
        "oficina",
        "garaje",
        "dormitorio",
        "area",
        "espacio",
        "ala",
        "room",
        "rooms",
        "habitaciones",
        "cuartos",
        "salas",
        "area",
        "space",
        "kitchen",
        "bathroom",
        "hallway",
        "office",
        "garage",
        "bedroom",
        "wing",
    ]
)
UPDATE_ACTIONS = frozenset(
    [
        "mejorar",
        "mejora",
        "corregir",
        "corrige",
        "arreglar",
        "arregla",
        "ajustar",
        "ajusta",
        "modificar",
        "modifica",
        "cambiar",
        "cambia",
        "actualizar",
        "actualiza",
        "mover",
        "mueve",
        "quitar",
        "quita",
        "eliminar",
        "elimina",
        "poner",
        "pon",
        "improve",
        "fix",
        "correct",
        "adjust",
        "change",
        "update",
        "move",
        "remove",
        "delete",
        "resize",
        "replace",
        "set",
        "add",
        "agregar",
        "agrega",
        "anadir",
        "anade",
    ]
)
ELEMENTS = frozenset(
    [
        "pared",
        "paredes",
        "muros",
        "puertas",
        "ventanas",
        "muebles",
        "muro",
        "puerta",
        "ventana",
        "techo",
        "altura",
        "ancho",
        "largo",
        "medida",
        "mueble",
        "mesa",
        "suelo",
        "piso",
        "wall",
        "door",
        "window",
        "ceiling",
        "height",
        "width",
        "length",
        "measurement",
        "furniture",
        "table",
        "floor",
        "sofa",
        "walls",
        "doors",
        "windows",
        "dimensiones",
        "dimensions",
    ]
)


class KeywordIntentClassifier:
    def classify(self, message: str) -> RoomIntent:
        normalized = unicodedata.normalize("NFD", message.lower())
        normalized = "".join(char for char in normalized if not unicodedata.combining(char))
        normalized = " ".join(re.findall(r"\w+(?:[.,]\d+)?", normalized))
        tokens = set(normalized.split())
        extend = 2 * bool(tokens & EXTEND_ACTIONS) + bool(tokens & AREAS)
        if any(
            f" {phrase} " in f" {normalized} "
            for phrase in ("new room", "another room", "otra sala", "nueva habitacion")
        ):
            extend += 2
        update = 2 * bool(tokens & UPDATE_ACTIONS) + bool(tokens & (ELEMENTS | AREAS))
        if tokens & EXTEND_ACTIONS and tokens & ELEMENTS:
            update = max(update, 3)
            if extend == update:
                extend -= 1
        if tokens & ELEMENTS and re.search(
            r"\b\d+(?:[.,]\d+)?\s*(?:m|cm|metros|meters)\b", normalized
        ):
            update = max(update, 3)
        if extend >= 3 and extend >= update:
            return RoomIntent.EXTEND
        if update >= 3:
            return RoomIntent.UPDATE
        return RoomIntent.OTHER
