"""Contrôles de sécurité partagés."""
from PIL import Image

MAX_IMAGE_BYTES = 8 * 1024 * 1024
ALLOWED_FORMATS = {'JPEG', 'PNG', 'WEBP', 'GIF'}


def valid_image(f):
    """Vrai si le fichier est une vraie image autorisée et de taille raisonnable."""
    if f.size > MAX_IMAGE_BYTES:
        return False
    try:
        img = Image.open(f)
        ok = img.format in ALLOWED_FORMATS
        img.verify()
    except Exception:
        return False
    finally:
        try:
            f.seek(0)
        except Exception:
            pass
    return ok
