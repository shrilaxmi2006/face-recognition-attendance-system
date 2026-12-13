import os
from pathlib import Path

# Base directories
BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
DATA_DIR = PROJECT_ROOT / "data"
FACES_DIR = DATA_DIR / "faces"
EXPORTS_DIR = DATA_DIR / "exports"
MODELS_DIR = BASE_DIR / "models" / "weights"

# Ensure runtime directories exist
DATA_DIR.mkdir(parents=True, exist_ok=True)
FACES_DIR.mkdir(parents=True, exist_ok=True)
EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
MODELS_DIR.mkdir(parents=True, exist_ok=True)

class Config:
    # Security
    SECRET_KEY = os.getenv("SECRET_KEY")
    if not SECRET_KEY:
        raise RuntimeError("SECRET_KEY environment variable is required")
    JWT_EXPIRATION_HOURS = int(os.getenv("JWT_EXPIRATION_HOURS", "24"))

    # Database
    DATABASE_PATH = os.getenv("DATABASE_PATH", str(DATA_DIR / "attendance.db"))
    DATA_DIR = DATA_DIR
    FACES_DIR = FACES_DIR
    EXPORTS_DIR = EXPORTS_DIR
    MODELS_DIR = MODELS_DIR

    # Computer Vision & Face Recognition
    # Distance / Similarity threshold for match
    # Cosine similarity >= 0.65 or L2 norm distance <= 0.45 depending on backbone
    FACE_SIMILARITY_THRESHOLD = float(os.getenv("FACE_SIMILARITY_THRESHOLD", "0.68"))
    
    # Model Weights Paths (for OpenCV YuNet & SFace)
    YUNET_MODEL_PATH = os.getenv(
        "YUNET_MODEL_PATH",
        str(MODELS_DIR / "face_detection_yunet_2023mar.onnx")
    )
    SFACE_MODEL_PATH = os.getenv(
        "SFACE_MODEL_PATH",
        str(MODELS_DIR / "face_recognition_sface_2021dec.onnx")
    )

    # Attendance defaults
    DEFAULT_LATE_THRESHOLD_MINUTES = int(os.getenv("DEFAULT_LATE_THRESHOLD_MINUTES", "15"))

    # File uploads
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16 MB max
