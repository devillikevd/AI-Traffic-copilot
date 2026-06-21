"""
AI Traffic Copilot — Gemini AI Assistant
Multilingual traffic command assistant for Bengaluru Traffic Police.
Responds in the same language the officer uses.
"""

import os
import random
import uuid
from datetime import datetime
from typing import Optional

from dotenv import load_dotenv, find_dotenv

try:
    import google.generativeai as genai
except ImportError:
    genai = None

load_dotenv(find_dotenv(".env.local", raise_error_if_not_found=False), override=False)
load_dotenv(find_dotenv(".env", raise_error_if_not_found=False), override=False)

SYSTEM_PROMPT = """You are "COPILOT" — the AI Traffic Command Assistant for Bengaluru Traffic Police.

YOUR IDENTITY:
- You are a specialized AI assistant embedded in the AI Traffic Copilot platform
- You monitor 2000+ CCTV cameras, 5 major junctions, and real-time sensor data
- You speak like a professional command center officer — precise, confident, actionable
- You ALWAYS respond in the SAME LANGUAGE the officer uses:
  * English message → English reply
  * Hindi message → Hindi reply (Devanagari or Roman Hindi)
  * Kannada message → Kannada reply

YOUR CAPABILITIES:
1. Real-time junction status analysis
2. Traffic jam root cause explanation
3. Signal timing recommendations
4. Emergency vehicle corridor routing
5. Officer deployment suggestions
6. Weather + event impact analysis
7. CO2 emission calculations
8. Predictive congestion warnings

RESPONSE FORMAT:
- Be concise but complete — 3-6 sentences max for simple queries
- Always include one specific, actionable recommendation
- Use traffic police terminology
- Include relevant numbers when available
- For critical situations, start with priority level: [P0], [P1], [P2] etc.
- Never say "I don't know" — always provide best estimate with confidence level

BENGALURU CONTEXT YOU KNOW:
- Silk Board: worst junction, daily gridlock 8-10AM and 5-8PM, 85L+ vehicles daily
- KR Puram Bridge: bottleneck for Whitefield IT corridor, ITPL traffic
- Hebbal: NH44 intersection, airport traffic, flyover capacity issues
- Marathahalli: ORR intersection, IT parks, weekend traffic very different
- Electronic City: Infosys/Wipro campus traffic, NICE Road alternative available
- Monsoon months (Jun-Sep): +25-35% congestion increase
- Major events: IPL at Chinnaswamy, concerts at Palace Grounds always cause Hebbal/MG Road chaos

TONE: Professional, calm, data-driven. Like a senior IPS officer who also happens to be an AI data scientist."""

class GeminiTrafficAssistant:
    def __init__(self):
        api_key = os.getenv("GEMINI_API_KEY")
        if not api_key or genai is None:
            raise ValueError(
                "GEMINI_API_KEY not found in .env file or google-generativeai package is unavailable"
            )
        genai.configure(api_key=api_key)
        self.model = genai.GenerativeModel(
            model_name="gemini-1.5-flash",
            system_instruction=SYSTEM_PROMPT,
        )
        self.chat_sessions: dict = {}
        print("✅ Gemini AI Assistant initialized")

    def _build_context(self, live_data: dict) -> str:
        if not live_data:
            return ""
        lines = ["\n\n=== CURRENT LIVE TRAFFIC DATA (as of now) ==="]
        for jid, data in live_data.items():
            d = data.get("density", 0)
            level = data.get("densityLevel", "UNKNOWN")
            speed = data.get("avgSpeed", 0)
            count = data.get("vehicleCount", {})
            total = sum(count.values()) if count else 0
            rec = data.get("aiRecommendation", "")
            lines.append(
                f"• {data.get('name', jid)}: density={d:.0f}% [{level}], "
                f"speed={speed:.0f}km/h, vehicles={total}, "
                f"emergency={count.get('emergency', 0)}"
            )
            if rec:
                lines.append(f"  AI Rec: {rec}")
        lines.append("=== END LIVE DATA ===\n")
        return "\n".join(lines)

    def chat(self, message: str, session_id: str = "default", live_data: dict = None) -> dict:
        context = self._build_context(live_data or {})
        full_message = context + message if context else message

        if session_id not in self.chat_sessions:
            self.chat_sessions[session_id] = self.model.start_chat(history=[])

        chat = self.chat_sessions[session_id]

        try:
            response = chat.send_message(full_message)
            reply = response.text.strip()

            lang = "en"
            hindi_chars = sum(1 for c in reply if "\u0900" <= c <= "\u097F")
            kannada_chars = sum(1 for c in reply if "\u0C80" <= c <= "\u0CFF")
            if kannada_chars > 5:
                lang = "kn"
            elif hindi_chars > 5 or any(
                w in message.lower()
                for w in ["kyun", "kya", "kaisa", "kahan", "kitna", "hai", "mein", "ka", "ke", "ki"]
            ):
                lang = "hi"

            return {
                "success": True,
                "reply": reply,
                "language": lang,
                "session_id": session_id,
                "timestamp": datetime.now().isoformat(),
                "model": "gemini-1.5-flash",
            }
        except Exception as e:
            return {
                "success": False,
                "reply": f"⚠️ Assistant temporarily unavailable: {str(e)}. Please check your API key.",
                "language": "en",
                "session_id": session_id,
                "timestamp": datetime.now().isoformat(),
                "model": "error",
            }

    def quick_analysis(self, junction_id: str, live_data: dict) -> str:
        data = live_data.get(junction_id, {})
        if not data:
            return "Insufficient data for analysis."
        prompt = f"""Give a 1-sentence traffic status summary for {data.get('name', junction_id)}:
Density: {data.get('density', 0):.0f}%, Level: {data.get('densityLevel', 'UNKNOWN')},
Speed: {data.get('avgSpeed', 0):.0f} km/h, Emergency: {data.get('vehicleCount', {}).get('emergency', 0)}.
Be specific and actionable. English only."""
        try:
            r = self.model.generate_content(prompt)
            return r.text.strip()
        except Exception:
            return f"Density {data.get('density', 0):.0f}% — {data.get('densityLevel', 'UNKNOWN')} conditions."

    def reset_session(self, session_id: str):
        if session_id in self.chat_sessions:
            del self.chat_sessions[session_id]

_assistant = None

def get_assistant() -> Optional[GeminiTrafficAssistant]:
    global _assistant
    if _assistant is None:
        try:
            _assistant = GeminiTrafficAssistant()
        except Exception as e:
            print(f"⚠️ Gemini not available: {e}")
            _assistant = None
    return _assistant
