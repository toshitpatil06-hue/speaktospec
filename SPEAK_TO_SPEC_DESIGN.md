# SPEAK-TO-SPEC - Engineering Plan & Design

## Understanding Summary
- **What is being built**: A web app called "SPEAK-TO-SPEC" that converts messy input (audio, files, text) into structured engineering plans (tech stack, flowcharts, and a ready-to-use AI agent prompt).
- **Why it exists**: To help users clarify raw ideas into actionable, foolproof development specifications.
- **Who it is for**: Founders, developers, or product managers with early-stage ideas.
- **Key constraints**: The existing React/Vite frontend must be connected to the new backend.
- **Explicit non-goals**: We are not executing the generated code; we are only producing the specification/prompt.

## Assumptions
- **Scale/Traffic**: MVP scale. Single-user workloads initially.
- **Security**: Audio/text inputs are temporarily stored for processing and discarded; only the final generated plan is saved.
- **Tech Stack**: Python (FastAPI) for backend, OpenAI API for AI (Whisper/GPT-4o), and Supabase (PostgreSQL + Auth) for data and user management.

## Decision Log
1. **AI Service Provider**: Selected **OpenAI API** (Whisper for audio, GPT-4o for generation) because of its reliability, speed, and high quality.
2. **Backend Architecture**: Selected **Python (FastAPI)** due to its excellent ecosystem for AI handling, high performance, and Pydantic validation.
3. **Data Persistence & Auth**: Selected **Supabase (Auth + PostgreSQL)** to minimize boilerplate on the backend, allowing FastAPI to act primarily as an AI processing and storage orchestration layer while providing secure, scalable saved plans.

## Final Design

### Architecture & Data Flow
1. **Authentication**: Users log into the React/Vite frontend using Supabase Auth, receiving a JWT session token.
2. **Input Capture**: User inputs (audio, file, or text) are sent as `multipart/form-data` to the FastAPI backend with the Supabase JWT.
3. **Backend Processing (FastAPI)**:
   - Validates the Supabase JWT.
   - For audio/files, temporarily saves and sends to OpenAI Whisper for transcription.
   - Sends the transcript/text to OpenAI GPT-4o with structured output rules.
4. **Persistence & Response**: FastAPI saves the generated plan to the `spec_plans` table in Supabase via the Python Client, linked to the `user_id`. The plan is returned to the frontend.

### Database Schema (Supabase)
Table: `spec_plans`
- `id` (UUID, PK)
- `user_id` (UUID, FK to `auth.users`)
- `input_type` (Enum: AUDIO, FILE, TEXT)
- `raw_transcript` (Text)
- `project_name` (Text)
- `overview` (Text)
- `tech_stack` (JSONB)
- `flowchart_mermaid` (Text)
- `agent_prompt` (Text)
- `created_at` (Timestamp)

### API Endpoints
- `POST /api/v1/plans/generate`: Validates JWT, calls OpenAI (Whisper + GPT-4o), saves to DB, returns new plan data.
- `GET /api/v1/plans`: Fetches all plans for the authenticated user.
- `GET /api/v1/plans/{plan_id}`: Fetches specific plan details.
- `DELETE /api/v1/plans/{plan_id}`: Deletes a specific plan.

### AI Pipeline & Error Handling
- **File Limits**: Checks for files >25MB and returns `413 Payload Too Large`.
- **OpenAI Fallbacks**: Wraps API calls with try/except blocks returning `502 Bad Gateway` on timeouts.
- **Validation**: Uses Pydantic for GPT-4o JSON validation; if it fails, retries once before erroring.
