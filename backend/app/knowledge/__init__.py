"""Knowledge base for posture analysis and improvement"""
from .recipes import RECIPE_KB, get_recipe
from .presets import TTS_PRESETS, get_preset

__all__ = ["RECIPE_KB", "get_recipe", "TTS_PRESETS", "get_preset"]
