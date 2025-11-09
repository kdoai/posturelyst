"""
TTS Service using Gemini 2.5 Flash Preview with TTS
Implements preset caching and on-demand generation
"""
import asyncio
import base64
import hashlib
import struct
from typing import Optional, Tuple
from datetime import datetime, timedelta
from google import genai
from google.genai import types
from google.cloud import storage, texttospeech
from google.auth import compute_engine
from google.auth.transport import requests as auth_requests
from google.auth import iam
from google.auth.transport.requests import Request
import structlog

from app.config import settings
from app.knowledge.presets import get_preset, get_preset_for_cause

logger = structlog.get_logger()


class TTSService:
    """Text-to-Speech service with caching"""

    def __init__(self):
        self.client = genai.Client(api_key=settings.gemini_api_key)
        self.storage_client = storage.Client(project=settings.gcp_project_id)
        self.bucket = self.storage_client.bucket(settings.gcs_bucket_tts)
        self.cloud_tts_client = texttospeech.TextToSpeechClient()

        # Get service account email for signing URLs
        # On Cloud Run, use the default service account
        self.service_account_email = self._get_service_account_email()

    def _pcm_to_wav(self, pcm_data: bytes, sample_rate: int = 24000, channels: int = 1, sample_width: int = 2) -> bytes:
        """
        Convert raw PCM audio to WAV format by adding WAV header

        Args:
            pcm_data: Raw PCM audio data
            sample_rate: Sample rate in Hz (default 24000 for Gemini TTS)
            channels: Number of audio channels (default 1 for mono)
            sample_width: Bytes per sample (default 2 for 16-bit)

        Returns:
            WAV formatted audio data with header
        """
        # WAV file parameters
        byte_rate = sample_rate * channels * sample_width
        block_align = channels * sample_width
        data_size = len(pcm_data)
        file_size = data_size + 36  # 36 bytes for WAV header

        # Construct WAV header
        wav_header = struct.pack(
            '<4sI4s4sIHHIIHH4sI',
            b'RIFF',           # ChunkID
            file_size,         # ChunkSize
            b'WAVE',           # Format
            b'fmt ',           # Subchunk1ID
            16,                # Subchunk1Size (16 for PCM)
            1,                 # AudioFormat (1 for PCM)
            channels,          # NumChannels
            sample_rate,       # SampleRate
            byte_rate,         # ByteRate
            block_align,       # BlockAlign
            sample_width * 8,  # BitsPerSample
            b'data',           # Subchunk2ID
            data_size          # Subchunk2Size
        )

        return wav_header + pcm_data

    async def generate_audio(
        self,
        text: str,
        voice_name: str = None,
        use_preset: bool = True
    ) -> Tuple[Optional[str], Optional[float]]:
        """
        Generate audio from text
        Returns: (audio_url_or_data_uri, duration_seconds)

        For presets: returns public URL from GCS cache
        For on-demand: returns data URI with base64-encoded audio
        """
        # Use default voice from settings if not specified
        if voice_name is None:
            voice_name = settings.tts_voice

        # Try preset first (uses GCS cache)
        if use_preset:
            preset_result = await self._try_preset(text)
            if preset_result:
                return preset_result

        # Generate on-demand (returns data URI directly)
        try:
            result = await self._generate_on_demand(text, voice_name)
            if result[0]:
                return result
            logger.warning("Gemini TTS returned empty audio, falling back to Cloud TTS")
        except Exception as exc:
            logger.warning("Gemini TTS failed, falling back to Cloud TTS",
                           error=str(exc))

        return await self._generate_using_cloud_tts(text)

    async def _try_preset(self, text: str) -> Optional[Tuple[str, float]]:
        """Try to use cached preset"""
        # Find matching preset by text
        from app.knowledge.presets import TTS_PRESETS

        for preset in TTS_PRESETS.values():
            if preset.text_ja == text or preset.text_en == text:
                # Check if cached in GCS
                blob_name = preset.gcs_filename
                blob = self.bucket.blob(blob_name)

                if blob.exists():
                    # Get public URL (TTS files are not sensitive)
                    public_url = self._get_public_url(preset.gcs_filename)
                    logger.info("Preset cache hit", preset_id=preset.id, text=text)
                    return public_url, preset.duration_seconds

        logger.debug("Preset cache miss", text=text)
        return None

    async def _generate_on_demand(
        self,
        text: str,
        voice_name: str
    ) -> Tuple[Optional[str], Optional[float]]:
        """
        Generate TTS on-demand using Gemini TTS
        Returns: (base64_audio_data, duration_seconds)
        """
        try:
            logger.info("Generating TTS on-demand", text=text, voice=voice_name)

            # Call Gemini TTS API
            response = await self.client.aio.models.generate_content(
                model=settings.tts_model,
                contents=f"Say: {text}",
                config=types.GenerateContentConfig(
                    response_modalities=["AUDIO"],
                    speech_config=types.SpeechConfig(
                        voice_config=types.VoiceConfig(
                            prebuilt_voice_config=types.PrebuiltVoiceConfig(
                                voice_name=voice_name
                            )
                        )
                    )
                )
            )

            # Extract audio data (filter out function_call and thought_signature parts)
            audio_data = None
            mime_type_from_api = None

            logger.info(f"TTS Response parts count: {len(response.parts)}")

            for i, part in enumerate(response.parts):
                logger.info(f"TTS Part {i}", part_type=type(part).__name__)

                if hasattr(part, 'inline_data') and part.inline_data:
                    logger.info(f"TTS Part {i} has inline_data")

                    if hasattr(part.inline_data, 'mime_type'):
                        mime_type_from_api = part.inline_data.mime_type
                        logger.info(f"TTS Part {i} mime_type", mime_type=mime_type_from_api)

                    if hasattr(part.inline_data, 'data'):
                        audio_data = part.inline_data.data
                        logger.info(f"TTS Part {i} audio data found", size=len(audio_data))
                        break

            if not audio_data:
                logger.error("No audio data in response", parts=[type(part).__name__ for part in response.parts])
                return None, None

            # Check audio format by examining first few bytes
            audio_bytes = bytes(audio_data) if not isinstance(audio_data, bytes) else audio_data
            header = audio_bytes[:12] if len(audio_bytes) >= 12 else audio_bytes
            logger.info("Audio data header",
                       header_hex=' '.join(f'{b:02x}' for b in header),
                       size=len(audio_bytes))

            # Use MIME type from API if available, otherwise detect from header
            if mime_type_from_api:
                mime_type = mime_type_from_api
                logger.info("Using MIME type from API", mime_type=mime_type)

                # Convert PCM to WAV if needed (browsers can't play raw PCM)
                if "L16" in mime_type or "pcm" in mime_type.lower():
                    logger.info("Converting PCM to WAV format")
                    audio_bytes = self._pcm_to_wav(audio_bytes, sample_rate=24000, channels=1, sample_width=2)
                    mime_type = "audio/wav"
                    logger.info("Converted to WAV", new_size=len(audio_bytes))
            else:
                # Determine MIME type based on header
                mime_type = "audio/mpeg"  # Default
                if header[:4] == b'RIFF':
                    mime_type = "audio/wav"
                    logger.info("Detected WAV format from header")
                elif header[:4] == b'OggS':
                    mime_type = "audio/ogg"
                    logger.info("Detected OGG format from header")
                elif header[:3] == b'ID3' or (len(header) >= 2 and header[0] == 0xFF and (header[1] & 0xE0) == 0xE0):
                    mime_type = "audio/mpeg"
                    logger.info("Detected MP3 format from header")
                else:
                    logger.warning("Unknown audio format from header, using default MP3")

            # Return base64-encoded audio data directly (no storage needed)
            audio_base64 = base64.b64encode(audio_bytes).decode('utf-8')

            logger.info("TTS generated successfully", text=text, mime_type=mime_type, size=len(audio_bytes))

            # Estimate duration (rough estimate: ~150 chars/min = 2.5 chars/sec)
            duration_estimate = len(text) / 2.5

            # Return data URI for direct playback
            data_uri = f"data:{mime_type};base64,{audio_base64}"
            return data_uri, duration_estimate

        except Exception as e:
            logger.error("TTS generation failed", text=text, error=str(e))
            return None, None

    def _get_service_account_email(self) -> Optional[str]:
        """Get service account email from metadata server (Cloud Run)"""
        try:
            credentials = compute_engine.Credentials()
            request = auth_requests.Request()
            credentials.refresh(request)

            # Get service account email from credentials
            if hasattr(credentials, 'service_account_email'):
                email = credentials.service_account_email
                logger.info("Using service account for signed URLs", email=email)
                return email

            # Fallback: try to get from metadata server directly
            import requests
            metadata_url = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/email'
            headers = {'Metadata-Flavor': 'Google'}
            response = requests.get(metadata_url, headers=headers, timeout=5)

            if response.status_code == 200:
                email = response.text
                logger.info("Retrieved service account from metadata", email=email)
                return email

            logger.warning("Could not retrieve service account email")
        except Exception as exc:
            logger.error("Failed to get service account email", error=str(exc))
        return None

    async def _generate_using_cloud_tts(
        self,
        text: str
    ) -> Tuple[Optional[str], Optional[float]]:
        """
        Fallback using Google Cloud Text-to-Speech (synchronous API wrapped via asyncio).
        Returns base64 data URI to keep parity with Gemini on-demand output.
        """
        try:
            logger.info("Using Cloud TTS fallback", text=text)

            def _synthesize() -> texttospeech.SynthesizeSpeechResponse:
                input_text = texttospeech.SynthesisInput(text=text)
                voice = texttospeech.VoiceSelectionParams(
                    language_code="en-US",
                    name="en-US-News-K"
                )
                audio_config = texttospeech.AudioConfig(
                    audio_encoding=texttospeech.AudioEncoding.MP3
                )
                return self.cloud_tts_client.synthesize_speech(
                    input=input_text,
                    voice=voice,
                    audio_config=audio_config
                )

            response = await asyncio.to_thread(_synthesize)
            if not response.audio_content:
                logger.error("Cloud TTS returned empty audio")
                return None, None

            audio_b64 = base64.b64encode(response.audio_content).decode('utf-8')
            data_uri = f"data:audio/mpeg;base64,{audio_b64}"
            return data_uri, None
        except Exception as exc:
            logger.error("Cloud TTS fallback failed", error=str(exc))
            return None, None

    def _get_public_url(self, blob_name: str) -> str:
        """
        Get public URL for the blob
        Since TTS files are not sensitive, we use public URLs instead of signed URLs
        This avoids the need for private keys on Cloud Run
        """
        blob = self.bucket.blob(blob_name)

        # Make the blob publicly readable
        try:
            blob.make_public()
            logger.debug("Made blob public", blob_name=blob_name)
        except Exception as e:
            logger.warning("Could not make blob public", blob_name=blob_name, error=str(e))

        # Return the public URL
        return blob.public_url

    def _generate_blob_name(self, text: str) -> str:
        """Generate unique blob name for audio file"""
        text_hash = hashlib.md5(text.encode()).hexdigest()
        return f"on-demand/{text_hash}.mp3"

    async def get_audio_for_cause(
        self,
        cause: str,
        custom_text: Optional[str] = None
    ) -> Tuple[Optional[str], Optional[float], Optional[str]]:
        """
        Get audio for a specific cause
        Returns: (audio_url_or_data_uri, duration_seconds, transcript)
        """
        if custom_text:
            audio_data, duration = await self.generate_audio(custom_text, use_preset=False)
            return audio_data, duration, custom_text

        # Try to find preset for cause
        preset = get_preset_for_cause(cause)
        if preset:
            audio_data, duration = await self.generate_audio(preset.text_ja, use_preset=True)
            return audio_data, duration, preset.text_ja

        # Fallback to generic message
        fallback_text = "Remember to maintain your posture."
        audio_data, duration = await self.generate_audio(fallback_text, use_preset=True)
        return audio_data, duration, fallback_text

    async def pregenerate_presets(self) -> int:
        """
        Pre-generate all preset phrases and cache in GCS
        Returns number of presets generated
        Should be run during deployment or as a cron job
        """
        from app.knowledge.presets import TTS_PRESETS

        generated_count = 0

        for preset in TTS_PRESETS.values():
            blob = self.bucket.blob(preset.gcs_filename)

            # Skip if already exists
            if blob.exists():
                logger.info("Preset already cached", preset_id=preset.id)
                continue

            try:
                # Generate using SSML
                logger.info("Pre-generating preset", preset_id=preset.id)

                response = await self.client.aio.models.generate_content(
                    model=settings.tts_model,
                    contents=f"Say: {preset.text_ja}",
                    config=types.GenerateContentConfig(
                        response_modalities=["AUDIO"],
                        speech_config=types.SpeechConfig(
                            voice_config=types.VoiceConfig(
                                prebuilt_voice_config=types.PrebuiltVoiceConfig(
                                    voice_name=settings.tts_voice
                                )
                            )
                        )
                    )
                )

                # Extract audio (filter out function_call and thought_signature parts)
                audio_data = None
                for part in response.parts:
                    # Only process inline_data parts (skip function_call, thought_signature, etc.)
                    if hasattr(part, 'inline_data') and part.inline_data and hasattr(part.inline_data, 'data'):
                        audio_data = part.inline_data.data
                        logger.debug("Found audio data in preset generation")
                        break

                if audio_data:
                    # Upload to GCS
                    blob.upload_from_string(audio_data, content_type='audio/mpeg')
                    generated_count += 1
                    logger.info("Preset pre-generated", preset_id=preset.id)
                else:
                    logger.error("No audio data", preset_id=preset.id)

            except Exception as e:
                logger.error("Failed to pre-generate preset", preset_id=preset.id, error=str(e))

        logger.info("Preset pre-generation complete", count=generated_count)
        return generated_count
