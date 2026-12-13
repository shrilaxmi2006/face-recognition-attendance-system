import os
import io
import base64
import urllib.request
import numpy as np
import cv2
from typing import Tuple, List, Dict, Optional
from backend.config import Config

class FaceService:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(FaceService, cls).__new__(cls)
            cls._instance._initialize_models()
        return cls._instance

    def _initialize_models(self):
        """Initializes face detection and embedding models with offline fallbacks."""
        self.yunet_detector = None
        self.sface_recognizer = None
        self.haar_cascade_default = None
        self.haar_cascade_alt2 = None
        self.similarity_threshold = Config.FACE_SIMILARITY_THRESHOLD

        # Model download URLs for OpenCV official YuNet and SFace models (direct raw binaries)
        YUNET_URL = "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx"
        SFACE_URL = "https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx"

        yunet_path = Config.YUNET_MODEL_PATH
        sface_path = Config.SFACE_MODEL_PATH

        # Verify or download YuNet ONNX
        try:
            if not os.path.exists(yunet_path) or os.path.getsize(yunet_path) < 10000:
                print(f"[FaceService] Downloading YuNet face detection model to {yunet_path}...")
                req = urllib.request.Request(YUNET_URL, headers={'User-Agent': 'Mozilla/5.0'})
                with urllib.request.urlopen(req) as resp, open(yunet_path, 'wb') as f:
                    f.write(resp.read())

            if os.path.exists(yunet_path) and os.path.getsize(yunet_path) > 10000:
                self.yunet_detector = cv2.FaceDetectorYN.create(
                    model=yunet_path,
                    config="",
                    input_size=(320, 320),
                    score_threshold=0.5,
                    nms_threshold=0.3,
                    top_k=5000
                )
                print("[FaceService] YuNet face detector initialized successfully.")
        except Exception as e:
            print(f"[FaceService] Warning: Could not initialize YuNet ({e}). Fallback detector will be used.")
            self.yunet_detector = None

        # Verify or download SFace ONNX
        try:
            if not os.path.exists(sface_path) or os.path.getsize(sface_path) < 10000:
                print(f"[FaceService] Downloading SFace recognition model to {sface_path}...")
                req = urllib.request.Request(SFACE_URL, headers={'User-Agent': 'Mozilla/5.0'})
                with urllib.request.urlopen(req) as resp, open(sface_path, 'wb') as f:
                    f.write(resp.read())

            if os.path.exists(sface_path) and os.path.getsize(sface_path) > 10000:
                self.sface_recognizer = cv2.FaceRecognizerSF.create(
                    model=sface_path,
                    config=""
                )
                print("[FaceService] SFace deep feature recognizer initialized successfully.")
        except Exception as e:
            print(f"[FaceService] Warning: Could not initialize SFace ({e}). Feature pooler will be used.")
            self.sface_recognizer = None

        # Load Haar Cascades as guaranteed offline fallbacks
        try:
            haar_default = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
            haar_alt2 = cv2.data.haarcascades + "haarcascade_frontalface_alt2.xml"
            if os.path.exists(haar_alt2):
                self.haar_cascade_alt2 = cv2.CascadeClassifier(haar_alt2)
            if os.path.exists(haar_default):
                self.haar_cascade_default = cv2.CascadeClassifier(haar_default)
        except Exception as e:
            print(f"[FaceService] Warning loading Haar cascades: {e}")

    @staticmethod
    def decode_image(image_input) -> np.ndarray:
        """
        Decodes an image from base64 string, bytes, or returns as-is if already a numpy array.
        Correctly handles data URI headers and base64 whitespace.
        """
        if isinstance(image_input, np.ndarray):
            return image_input

        if isinstance(image_input, str):
            clean_str = image_input.strip()
            if "base64," in clean_str:
                clean_str = clean_str.split("base64,")[1]
            image_bytes = base64.b64decode(clean_str)
            np_arr = np.frombuffer(image_bytes, np.uint8)
            img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            if img is None:
                raise ValueError("Failed to decode base64 image data into valid pixels.")
            return img

        if isinstance(image_input, (bytes, bytearray)):
            np_arr = np.frombuffer(image_input, np.uint8)
            img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            if img is None:
                raise ValueError("Failed to decode raw bytes into valid pixels.")
            return img

        raise ValueError("Unsupported image input type.")

    def detect_faces(self, image: np.ndarray) -> List[Dict]:
        """
        Detects faces in the image using YuNet with Haar cascade fallbacks.
        Returns a list of dicts: [{'box': [x, y, w, h], 'confidence': float, 'raw_face': object}]
        """
        h, w = image.shape[:2]
        faces = []

        # 1. Primary Neural Detector: YuNet
        if self.yunet_detector is not None:
            try:
                self.yunet_detector.setInputSize((w, h))
                _, detections = self.yunet_detector.detect(image)
                if detections is not None:
                    for det in detections:
                        conf = float(det[14])
                        if conf >= 0.45:
                            # Clamp bounding box to image bounds
                            bx = max(0, int(det[0]))
                            by = max(0, int(det[1]))
                            bw = min(w - bx, int(det[2]))
                            bh = min(h - by, int(det[3]))
                            if bw > 20 and bh > 20:
                                faces.append({
                                    "box": [bx, by, bw, bh],
                                    "confidence": conf,
                                    "raw_face": det
                                })
                    if len(faces) > 0:
                        return faces
            except Exception as e:
                print(f"[FaceService] YuNet inference error: {e}")

        # 2. Secondary Cascade Detector: Alt2 Frontal Face
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        detector_to_use = self.haar_cascade_alt2 or self.haar_cascade_default

        if detector_to_use is not None:
            # Try plain grayscale first
            detected = detector_to_use.detectMultiScale(
                gray,
                scaleFactor=1.1,
                minNeighbors=4,
                minSize=(45, 45)
            )

            # If 0 detections, try with histogram equalization
            if len(detected) == 0:
                eq_gray = cv2.equalizeHist(gray)
                detected = detector_to_use.detectMultiScale(
                    eq_gray,
                    scaleFactor=1.1,
                    minNeighbors=3,
                    minSize=(40, 40)
                )

            for (x, y, bw, bh) in detected:
                faces.append({
                    "box": [int(x), int(y), int(bw), int(bh)],
                    "confidence": 0.92,
                    "raw_face": None
                })

        return faces

    def generate_embedding(self, image: np.ndarray, face_info: Dict) -> np.ndarray:
        """
        Extracts a normalized 128-dimensional embedding for a detected face.
        """
        # If SFace is available and face was detected with landmarks
        if self.sface_recognizer is not None and face_info.get("raw_face") is not None:
            try:
                aligned_face = self.sface_recognizer.alignCrop(image, face_info["raw_face"])
                feature = self.sface_recognizer.feature(aligned_face)
                norm = np.linalg.norm(feature)
                if norm > 1e-6:
                    feature = feature / norm
                return feature.flatten()
            except Exception as e:
                print(f"[FaceService] SFace alignment/feature error: {e}. Falling back to spatial pooler.")

        # Robust normalized spatial-gradient pooled descriptor (128 dims)
        box = face_info["box"]
        x, y, w, h = box
        img_h, img_w = image.shape[:2]
        x1, y1 = max(0, x), max(0, y)
        x2, y2 = min(img_w, x + w), min(img_h, y + h)
        cropped = image[y1:y2, x1:x2]

        if cropped.size == 0:
            return np.zeros(128, dtype=np.float32)

        resized = cv2.resize(cropped, (112, 112))
        gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
        gray = cv2.equalizeHist(gray)

        # 8x8 block spatial mean & std pooling -> 128 dimensions (64 means + 64 stds)
        blocks = []
        for i in range(8):
            for j in range(8):
                cell = gray[i*14:(i+1)*14, j*14:(j+1)*14]
                blocks.append(float(np.mean(cell)))
                blocks.append(float(np.std(cell)))

        feature = np.array(blocks, dtype=np.float32)
        norm = np.linalg.norm(feature)
        if norm > 1e-6:
            feature = feature / norm
        return feature

    def process_registration_frames(self, frames: List[str]) -> Tuple[bool, Optional[np.ndarray], str]:
        """
        Validates multiple frames captured during student registration.
        If some frames are valid and others are ambiguous, uses the valid frames.
        """
        if not frames or len(frames) == 0:
            return False, None, "No frames received for registration."

        valid_embeddings = []
        multiple_faces_detected = 0
        no_face_detected = 0

        for idx, frame_b64 in enumerate(frames):
            try:
                img = self.decode_image(frame_b64)
            except Exception as e:
                print(f"[FaceService] Frame {idx+1} decoding failed: {e}")
                continue

            faces = self.detect_faces(img)
            face_count = len(faces)
            print(f"[FaceService] Registration frame {idx+1}/{len(frames)}: {img.shape[1]}x{img.shape[0]} - detected {face_count} face(s)")

            if face_count == 1:
                emb = self.generate_embedding(img, faces[0])
                valid_embeddings.append(emb)
            elif face_count > 1:
                multiple_faces_detected += 1
            else:
                no_face_detected += 1

        # Check if we have at least 1 valid sample (ideally >= 2)
        if len(valid_embeddings) >= 1:
            avg_embedding = np.mean(valid_embeddings, axis=0)
            norm = np.linalg.norm(avg_embedding)
            if norm > 1e-6:
                avg_embedding = avg_embedding / norm

            msg = f"Successfully captured and verified {len(valid_embeddings)} of {len(frames)} face samples."
            return True, avg_embedding, msg

        # If 0 valid samples:
        if multiple_faces_detected > 0:
            return False, None, "Multiple faces detected. Please ensure only one person is in front of the camera."
        
        return False, None, "No face detected. Please face the camera directly with adequate lighting."

    def compare_embedding(self, query_emb: np.ndarray, target_emb: np.ndarray) -> float:
        """
        Computes cosine similarity between two normalized embeddings [-1, 1].
        """
        q_norm = np.linalg.norm(query_emb)
        t_norm = np.linalg.norm(target_emb)
        if q_norm < 1e-6 or t_norm < 1e-6:
            return 0.0
        return float(np.dot(query_emb, target_emb) / (q_norm * t_norm))

    def recognize_face(self, image_data: str, known_students: List[Dict]) -> Dict:
        """
        Takes an image, detects faces, compares against known student embeddings.
        Returns detection result with matching student, confidence, bounding boxes, and status.
        """
        try:
            image = self.decode_image(image_data)
        except Exception as e:
            return {
                "success": False,
                "status": "error",
                "message": f"Invalid image data: {str(e)}",
                "face_count": 0,
                "faces": []
            }

        faces = self.detect_faces(image)
        face_count = len(faces)
        print(f"[FaceService] Live Recognition frame: {image.shape[1]}x{image.shape[0]} - detected {face_count} face(s)")

        if face_count == 0:
            return {
                "success": True,
                "status": "no_face",
                "message": "No face detected in camera feed.",
                "face_count": 0,
                "faces": []
            }

        if face_count > 1:
            boxes = [f["box"] for f in faces]
            return {
                "success": True,
                "status": "multiple_faces",
                "message": f"Multiple faces ({face_count}) detected. Ensure only one person is in front of the camera.",
                "face_count": face_count,
                "boxes": boxes,
                "faces": []
            }

        # Exactly 1 face detected
        target_face = faces[0]
        box = target_face["box"]
        query_emb = self.generate_embedding(image, target_face)

        best_student = None
        best_similarity = -1.0

        for student in known_students:
            student_emb = student.get("embedding")
            if student_emb is None:
                continue
            
            if isinstance(student_emb, (bytes, bytearray)):
                student_emb = np.frombuffer(student_emb, dtype=np.float32)

            similarity = self.compare_embedding(query_emb, student_emb)
            if similarity > best_similarity:
                best_similarity = similarity
                best_student = student

        # Map cosine similarity to confidence percentage
        confidence_pct = max(0.0, min(100.0, round(float((best_similarity + 1.0) / 2.0 * 100), 1)))

        if best_student and best_similarity >= self.similarity_threshold:
            return {
                "success": True,
                "status": "recognized",
                "message": "Student recognized successfully",
                "student": {
                    "student_id": best_student["student_id"],
                    "name": best_student["name"],
                    "department": best_student.get("department", ""),
                    "course": best_student.get("course", "")
                },
                "confidence": confidence_pct,
                "similarity_score": round(best_similarity, 4),
                "box": box,
                "face_count": 1
            }
        else:
            return {
                "success": True,
                "status": "unknown_face",
                "message": "Unknown face. No registered student matches this face. Please contact admin.",
                "confidence": confidence_pct if best_similarity > 0 else 0.0,
                "similarity_score": round(max(0.0, best_similarity), 4),
                "box": box,
                "face_count": 1
            }
