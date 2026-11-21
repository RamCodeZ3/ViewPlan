from infrastructure.ai.factory import build_gemini_client
from infrastructure.labeling.gemini_labeler import GeminiLabeler
from infrastructure.labeling.ollama_qwen import OllamaQwenLabeler
from infrastructure.labeling.sam3_cuda import Sam3CudaLabeler
from infrastructure.labeling.sam3_openvino import Sam3OpenVinoLabeler

from config import WorkerSettings
from labeling import Labelers


def build_labelers(settings: WorkerSettings, profile: str) -> Labelers:
    return Labelers(
        qwen=OllamaQwenLabeler(
            settings.ollama_url, settings.ollama_model, settings.labeler_timeout_seconds
        )
        if profile != "none"
        else None,
        sam_cuda=Sam3CudaLabeler(settings.labeler_timeout_seconds) if profile == "cuda" else None,
        sam_openvino=Sam3OpenVinoLabeler(
            settings.sam3_openvino_model_dir, settings.labeler_timeout_seconds
        )
        if profile == "cpu" and settings.sam3_openvino_model_dir
        else None,
        gemini=GeminiLabeler(build_gemini_client(settings), settings.gemini_models)
        if settings.gemini_api_key
        else None,
    )
