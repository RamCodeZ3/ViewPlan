import pytest

from infrastructure.ai.intent import KeywordIntentClassifier
from modules.generation.domain.entities import RoomIntent


@pytest.mark.parametrize(
    ("message", "intent"),
    [
        ("Agregar otra sala", "extend"),
        ("Añadir una habitación", "extend"),
        ("ampliar la cocina", "extend"),
        ("Extender el pasillo", "extend"),
        ("anexar un garaje", "extend"),
        ("conectar otro dormitorio", "extend"),
        ("sumar un área", "extend"),
        ("ADD another ROOM", "extend"),
        ("extend the hallway", "extend"),
        ("expand the office", "extend"),
        ("attach a kitchen", "extend"),
        ("new room next to this one", "extend"),
        ("Corregir la altura", "update"),
        ("mover la puerta", "update"),
        ("quitar una pared", "update"),
        ("ajustar el ancho", "update"),
        ("poner una ventana", "update"),
        ("eliminar la mesa", "update"),
        ("mejorar la habitación", "update"),
        ("fix the wall", "update"),
        ("move the door", "update"),
        ("remove the table", "update"),
        ("update the ceiling height", "update"),
        ("change the window", "update"),
        ("la pared mide 250 cm", "update"),
        ("ceiling height 2.8m", "update"),
        ("el techo tiene 3 metros", "update"),
        ("  AÑADIR   una HABITACIÓN  ", "extend"),
        ("cuéntame un chiste", "other"),
        ("what is the weather", "other"),
        ("hola", "other"),
        ("qué tal", "other"),
        ("escribe código python", "other"),
        ("", "other"),
        (" ... ", "other"),
        ("change", "other"),
        ("room", "other"),
        ("add two numbers in python", "other"),
        ("the door is blue", "other"),
        ("2 meters", "other"),
        ("wallpaper code", "other"),
        ("add a table to the room", "update"),
        ("add another room with a door", "extend"),
        ("add a window", "update"),
        ("cambia las paredes", "update"),
        ("new roommate", "other"),
    ],
)
def test_local_intent(message: str, intent: str) -> None:
    assert KeywordIntentClassifier().classify(message) is RoomIntent(intent)
