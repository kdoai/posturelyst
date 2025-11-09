"""
TTS Preset phrases for fast audio delivery (<400ms)
20 most common phrases pre-generated and cached in GCS
"""
from typing import Dict, Optional
from pydantic import BaseModel


class TTSPreset(BaseModel):
    """Pre-generated TTS phrase"""
    id: str
    text_ja: str
    text_en: str
    ssml_ja: str
    duration_seconds: float
    use_cases: list[str]
    gcs_filename: str  # Cached in GCS


# Top 20 preset phrases for instant delivery
TTS_PRESETS: Dict[str, TTSPreset] = {
    "chin_tuck_simple": TTSPreset(
        id="chin_tuck_simple",
        text_ja="Try pulling your chin back",
        text_en="Try pulling your chin back",
        ssml_ja='<speak><prosody rate="medium">Try pulling your chin back.</prosody></speak>',
        duration_seconds=2.0,
        use_cases=["forward_head"],
        gcs_filename="preset_chin_tuck_simple_ja.mp3"
    ),
    "shoulder_roll_simple": TTSPreset(
        id="shoulder_roll_simple",
        text_ja="Roll your shoulders three times",
        text_en="Roll your shoulders 3 times",
        ssml_ja='<speak><prosody rate="medium">Roll your shoulders three times.</prosody></speak>',
        duration_seconds=2.5,
        use_cases=["slouch", "asymmetry"],
        gcs_filename="preset_shoulder_roll_simple_ja.mp3"
    ),
    "chest_open_simple": TTSPreset(
        id="chest_open_simple",
        text_ja="Open your chest and breathe deeply",
        text_en="Open your chest and breathe deeply",
        ssml_ja='<speak><prosody rate="medium">Open your chest and take a deep breath.</prosody></speak>',
        duration_seconds=2.2,
        use_cases=["slouch"],
        gcs_filename="preset_chest_open_simple_ja.mp3"
    ),
    "standup_reminder": TTSPreset(
        id="standup_reminder",
        text_ja="Stand up and move a little",
        text_en="Stand up and move a little",
        ssml_ja='<speak><prosody rate="medium">Stand up and move a little.</prosody></speak>',
        duration_seconds=3.0,
        use_cases=["prolonged_sitting"],
        gcs_filename="preset_standup_reminder_ja.mp3"
    ),
    "posture_check_gentle": TTSPreset(
        id="posture_check_gentle",
        text_ja="Please check your posture",
        text_en="Please check your posture",
        ssml_ja='<speak><prosody rate="medium">Please check your posture.</prosody></speak>',
        duration_seconds=2.5,
        use_cases=["general"],
        gcs_filename="preset_posture_check_gentle_ja.mp3"
    ),
    "neck_stretch_reminder": TTSPreset(
        id="neck_stretch_reminder",
        text_ja="Slowly stretch your neck left and right",
        text_en="Slowly stretch your neck left and right",
        ssml_ja='<speak><prosody rate="medium">Slowly stretch your neck left and right.</prosody></speak>',
        duration_seconds=3.2,
        use_cases=["asymmetry", "prolonged_sitting"],
        gcs_filename="preset_neck_stretch_reminder_ja.mp3"
    ),
    "monitor_height_check": TTSPreset(
        id="monitor_height_check",
        text_ja="Check your monitor height",
        text_en="Check your monitor height",
        ssml_ja='<speak><prosody rate="medium">Check your monitor height.</prosody></speak>',
        duration_seconds=2.8,
        use_cases=["looking_down"],
        gcs_filename="preset_monitor_height_check_ja.mp3"
    ),
    "deep_breath_3times": TTSPreset(
        id="deep_breath_3times",
        text_ja="Take three deep breaths",
        text_en="Take 3 deep breaths",
        ssml_ja='<speak><prosody rate="medium">Take three deep breaths.</prosody></speak>',
        duration_seconds=3.0,
        use_cases=["general", "prolonged_sitting"],
        gcs_filename="preset_deep_breath_3times_ja.mp3"
    ),
    "shoulders_down_relax": TTSPreset(
        id="shoulders_down_relax",
        text_ja="Relax your shoulders",
        text_en="Relax your shoulders",
        ssml_ja='<speak><prosody rate="medium">Relax your shoulders.</prosody></speak>',
        duration_seconds=2.5,
        use_cases=["asymmetry", "slouch"],
        gcs_filename="preset_shoulders_down_relax_ja.mp3"
    ),
    "sitting_too_long": TTSPreset(
        id="sitting_too_long",
        text_ja="How about a short break?",
        text_en="How about a short break?",
        ssml_ja='<speak><prosody rate="medium">How about a short break?</prosody></speak>',
        duration_seconds=2.2,
        use_cases=["prolonged_sitting"],
        gcs_filename="preset_sitting_too_long_ja.mp3"
    ),
    "good_posture_praise": TTSPreset(
        id="good_posture_praise",
        text_ja="Great posture! Keep it up",
        text_en="Great posture! Keep it up",
        ssml_ja='<speak><prosody rate="medium">Great posture! Keep it up.</prosody></speak>',
        duration_seconds=2.5,
        use_cases=["positive_feedback"],
        gcs_filename="preset_good_posture_praise_ja.mp3"
    ),
    "chin_tuck_detailed": TTSPreset(
        id="chin_tuck_detailed",
        text_ja="Pull your chin back and keep your neck tall",
        text_en="Pull chin back and straighten neck",
        ssml_ja='<speak><prosody rate="medium">Pull your chin back and keep your neck tall.</prosody></speak>',
        duration_seconds=2.8,
        use_cases=["forward_head"],
        gcs_filename="preset_chin_tuck_detailed_ja.mp3"
    ),
    "scapular_squeeze": TTSPreset(
        id="scapular_squeeze",
        text_ja="Squeeze your shoulder blades together",
        text_en="Squeeze your shoulder blades together",
        ssml_ja='<speak><prosody rate="medium">Squeeze your shoulder blades together.</prosody></speak>',
        duration_seconds=2.7,
        use_cases=["slouch"],
        gcs_filename="preset_scapular_squeeze_ja.mp3"
    ),
    "20_20_20_rule": TTSPreset(
        id="20_20_20_rule",
        text_ja="Look far away for twenty seconds",
        text_en="Look far away for 20 seconds",
        ssml_ja='<speak><prosody rate="medium">Look far away for twenty seconds.</prosody></speak>',
        duration_seconds=3.0,
        use_cases=["looking_down", "prolonged_sitting"],
        gcs_filename="preset_20_20_20_rule_ja.mp3"
    ),
    "upper_back_stretch": TTSPreset(
        id="upper_back_stretch",
        text_ja="Try stretching your upper back",
        text_en="Try stretching your upper back",
        ssml_ja='<speak><prosody rate="medium">Try stretching your upper back.</prosody></speak>',
        duration_seconds=2.6,
        use_cases=["slouch"],
        gcs_filename="preset_upper_back_stretch_ja.mp3"
    ),
    "posture_reset_breath": TTSPreset(
        id="posture_reset_breath",
        text_ja="Take a deep breath and reset your posture",
        text_en="Deep breath and reset posture",
        ssml_ja='<speak><prosody rate="medium">Take a deep breath and reset your posture.</prosody></speak>',
        duration_seconds=2.5,
        use_cases=["general"],
        gcs_filename="preset_posture_reset_breath_ja.mp3"
    ),
    "wall_angels_suggestion": TTSPreset(
        id="wall_angels_suggestion",
        text_ja="Try some wall angel arm movements",
        text_en="Try wall angels exercise",
        ssml_ja='<speak><prosody rate="medium">Try some wall angel arm movements.</prosody></speak>',
        duration_seconds=3.0,
        use_cases=["forward_head", "slouch"],
        gcs_filename="preset_wall_angels_suggestion_ja.mp3"
    ),
    "lumbar_support_check": TTSPreset(
        id="lumbar_support_check",
        text_ja="Check your lumbar support",
        text_en="Check your lumbar support",
        ssml_ja='<speak><prosody rate="medium">Check your lumbar support.</prosody></speak>',
        duration_seconds=2.8,
        use_cases=["slouch", "prolonged_sitting"],
        gcs_filename="preset_lumbar_support_check_ja.mp3"
    ),
    "micro_break_reminder": TTSPreset(
        id="micro_break_reminder",
        text_ja="Move your body for just thirty seconds",
        text_en="Move your body for just 30 seconds",
        ssml_ja='<speak><prosody rate="medium">Move your body for just thirty seconds.</prosody></speak>',
        duration_seconds=3.2,
        use_cases=["prolonged_sitting"],
        gcs_filename="preset_micro_break_reminder_ja.mp3"
    ),
    "gentle_reminder": TTSPreset(
        id="gentle_reminder",
        text_ja="Please be mindful of your posture",
        text_en="Please be mindful of your posture",
        ssml_ja='<speak><prosody rate="medium">Please be mindful of your posture.</prosody></speak>',
        duration_seconds=2.8,
        use_cases=["general"],
        gcs_filename="preset_gentle_reminder_ja.mp3"
    ),
}


def get_preset(preset_id: str) -> Optional[TTSPreset]:
    """Get preset by ID"""
    return TTS_PRESETS.get(preset_id)


def get_preset_for_cause(cause: str) -> Optional[TTSPreset]:
    """Get most appropriate preset for a cause"""
    matching_presets = [
        preset for preset in TTS_PRESETS.values()
        if cause in preset.use_cases
    ]
    return matching_presets[0] if matching_presets else None
