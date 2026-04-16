import os
from fastapi import FastAPI, UploadFile, File, Form, Depends, HTTPException, Header, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from groq import Groq
import requests
import json
import tempfile
from typing import Optional

# Setup environment parsing or just direct assignment from dot env if preferred.
from dotenv import load_dotenv
load_dotenv()

app = FastAPI(title="SPEAK-TO-SPEC Backend")

FRONTEND_URL = os.getenv("FRONTEND_URL", "*")
allow_origins = ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

class PlanResponse(BaseModel):
    project_name: str
    overview: str
    tech_stack: list[dict]
    flowchart_mermaid: str
    agent_prompt: str

class UserInfo:
    def __init__(self, id: str):
        self.id = id

def get_user_from_token(authorization: str = Header(...)):
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise HTTPException(status_code=500, detail="Supabase not configured on backend.")
    
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Invalid token format")
    
    # Verify the JWT using Supabase Auth API
    try:
        response = requests.get(
            f"{SUPABASE_URL}/auth/v1/user",
            headers={
                "Authorization": authorization,
                "apikey": SUPABASE_KEY
            }
        )
        if response.status_code != 200:
            raise HTTPException(status_code=401, detail="User not authenticated")
            
        user_data = response.json()
        return UserInfo(id=user_data.get("id"))
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Authentication failed: {str(e)}")

@app.post("/api/v1/plans/generate")
async def generate_plan(
    input_type: str = Form(...),
    text_input: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    authorization: str = Header(...),
    x_api_key: str = Header(...)
):
    user = get_user_from_token(authorization)
    
    if not x_api_key:
        raise HTTPException(status_code=400, detail="API key is required in headers (x-api-key)")
    
    client = Groq(api_key=x_api_key)
    
    raw_transcript = text_input

    try:
        if input_type in ["AUDIO", "FILE"] and file:
            # Temporary save for audio processing
            with tempfile.NamedTemporaryFile(delete=False, suffix=".m4a") as tmp:
                tmp.write(await file.read())
                tmp_path = tmp.name
            
            try:
                with open(tmp_path, "rb") as audio_file:
                    transcription = client.audio.transcriptions.create(
                        model="whisper-large-v3", 
                        file=("audio.m4a", audio_file)
                    )
                raw_transcript = transcription.text
            finally:
                os.unlink(tmp_path)
                
        elif input_type == "TEXT" and not text_input:
            raise HTTPException(status_code=400, detail="Text input required for TEXT type")
            
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Failed to process input/audio: {str(e)}")

    if not raw_transcript:
        raise HTTPException(status_code=400, detail="Could not extract text from input")

    # Call GPT-4o for structured output
    try:
        system_prompt = """
        You are an expert Principal Software Architect. Convert the following messy idea into a structured engineering plan.
        You MUST return valid JSON matching this structure:
        {
          "project_name": "A concise, catchy name",
          "overview": "A detailed 2-3 paragraph explanation of the product",
          "tech_stack": [
            {"name": "React", "type": "Frontend", "reasoning": "Standard, robust component framework"}
          ],
          "flowchart_mermaid": "graph TD\n  A[User] --> B[Frontend]\n  B --> C{Backend}\n  (valid mermaid syntax without markdown ticks)",
          "engineering_plan": [
            {"phase": "01", "title": "Setup & Scaffolding", "description": "Initialize repositories, configure databases, set up CI/CD.", "estimatedDays": 2},
            {"phase": "02", "title": "Core API", "description": "Implement authentication and core endpoints.", "estimatedDays": 3}
          ],
          "agent_prompt": "A rigorous, ready-to-use prompt that can be copy/pasted to an AI agent (like ChatGPT or Cursor) to start building."
        }
        """

        completion = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": raw_transcript}
            ]
        )
        
        content = completion.choices[0].message.content
        if not content:
            raise Exception("Empty response from AI")
        plan_data = json.loads(content)
        
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"AI generation failed: {str(e)}")

    # Save to Supabase via REST API
    try:
        insert_data = {
            "user_id": user.id,
            "input_type": input_type,
            "raw_transcript": raw_transcript,
            "project_name": plan_data.get("project_name", "Untitled Project"),
            "overview": plan_data.get("overview", ""),
            "tech_stack": plan_data.get("tech_stack", []),
            "flowchart_mermaid": plan_data.get("flowchart_mermaid", ""),
            "agent_prompt": plan_data.get("agent_prompt", "")
        }
        
        # Merge engineering_plan into the payload if we want to save it (if not in DB schema, we skip DB save but return it)
        
        response = requests.post(
            f"{SUPABASE_URL}/rest/v1/spec_plans",
            headers={
                "apikey": SUPABASE_KEY,
                "Authorization": authorization,
                "Content-Type": "application/json",
                "Prefer": "return=representation"
            },
            json=insert_data
        )
        
        if response.status_code >= 400:
            raise HTTPException(status_code=500, detail=f"DB Error: {response.text}")
            
        # Attach engineering plan to the response even if not in DB yet
        db_record = response.json()[0]
        db_record["engineering_plan"] = plan_data.get("engineering_plan", [])
        return db_record
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save plan: {str(e)}")


@app.get("/api/v1/plans")
async def get_plans(authorization: str = Header(...)):
    user = get_user_from_token(authorization)
    try:
        response = requests.get(
            f"{SUPABASE_URL}/rest/v1/spec_plans?select=id,project_name,created_at,input_type&user_id=eq.{user.id}&order=created_at.desc",
            headers={
                "apikey": SUPABASE_KEY,
                "Authorization": authorization
            }
        )
        if response.status_code >= 400:
            raise HTTPException(status_code=500, detail=response.text)
        return response.json()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/v1/plans/{plan_id}")
async def get_plan(plan_id: str, authorization: str = Header(...)):
    user = get_user_from_token(authorization)
    try:
        response = requests.get(
            f"{SUPABASE_URL}/rest/v1/spec_plans?select=*&id=eq.{plan_id}&user_id=eq.{user.id}",
            headers={
                "apikey": SUPABASE_KEY,
                "Authorization": authorization
            }
        )
        data = response.json()
        if not data or response.status_code >= 400:
            raise HTTPException(status_code=404, detail="Plan not found")
        return data[0]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/v1/plans/{plan_id}")
async def delete_plan(plan_id: str, authorization: str = Header(...)):
    user = get_user_from_token(authorization)
    try:
        response = requests.delete(
            f"{SUPABASE_URL}/rest/v1/spec_plans?id=eq.{plan_id}&user_id=eq.{user.id}",
            headers={
                "apikey": SUPABASE_KEY,
                "Authorization": authorization
            }
        )
        if response.status_code >= 400:
            raise HTTPException(status_code=500, detail=response.text)
        return {"status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
