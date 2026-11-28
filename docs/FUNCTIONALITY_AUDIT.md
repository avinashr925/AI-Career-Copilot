# End-to-End Functionality & API Integration Audit

**Auditor:** Senior Full-Stack & Systems QA Engineer  
**Project:** AI Career Copilot  
**Date:** November 2026  
**Scope:** Frontend-to-Backend wiring, API error handling, real data persistence, state synchronization, and workflow verification.

---

## 1. Executive Summary

A functional inspection of all API endpoints and frontend handlers revealed several disconnected links, hardcoded endpoints, and state synchronization gaps. While core algorithms (vector search, ranking, and agent loops) function on the backend, frontend components frequently bypassed standard API wrappers or failed to refresh dependent queries on state changes.

---

## 2. Component-by-Component Interaction Inventory

| Feature / UI Workflow | Frontend Handler | Target API Endpoint | Backend Module | Current Functional Status | Issue & Remediation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Landing Navigation** | `AuthGuard.tsx` | Route matching | Client-side routing | **BROKEN** | Root route `"/"` was omitted from public routes, forcing login redirection. Fix: add `"/"` to public routes. |
| **Resume Upload** | `resumes/page.tsx` | `POST /resumes/upload` | `resume.controller.ts` | **PARTIAL** | Hardcoded `http://localhost:4000` rather than `BASE_URL`; lack of upload progress indicator. |
| **Resume Extraction Review** | `resumes/page.tsx` | `GET /resumes` | `resume.controller.ts` | **PARTIAL** | Uploaded resumes did not display structured extracted attributes (skills, education, experience) directly. |
| **Job Search & Filter** | `jobs/page.tsx` | `POST /jobs/discovery/search` | `jobsDiscovery.controller.ts`| **COMPLETE** | Functional; needs split-pane selection binding so clicking a card displays details without opening modals. |
| **Job Application Save** | `jobs/page.tsx` | `POST /jobs` | `jobTracker.controller.ts` | **COMPLETE** | Saves from discovery to Kanban board; query invalidation works. |
| **Kanban Status Update** | `jobs/page.tsx` | `PATCH /jobs/:id` | `jobTracker.controller.ts` | **COMPLETE** | Moves applications across columns and persists status in MongoDB. |
| **Copilot Multi-Tool Chat**| `copilot/page.tsx` | `POST /agent/chat` | `agent.controller.ts` | **COMPLETE** | Triggers 12-tool LLM loop and displays executed tools; needs conversation history drawer. |
| **Resume Grounded QA** | `copilot/page.tsx` | `POST /rag/query` | `rag.controller.ts` | **COMPLETE** | Retrieves chunks and calculates groundedness percentage accurately. |
| **Mock Interview Rubric**| `interview/page.tsx`| `POST /interview/:id/answer`| `interview.controller.ts` | **COMPLETE** | Submits technical answers to rubric evaluation engine and updates score cards. |
| **Skill Gap Matrix** | `career/page.tsx` | `GET /career/skill-gap` | `career.controller.ts` | **PARTIAL** | Displayed mock company cards when API response was loading. Must show real candidate skill gaps. |
| **Dashboard Telemetry** | `dashboard/page.tsx`| `GET /analytics/overview` | `analytics.controller.ts` | **PARTIAL** | Relied on a fallback object with synthetic 4-week timeline. Must derive data from live user state. |
| **Profile Update** | `profile/page.tsx` | `PATCH /profile/basic` | `profile.controller.ts` | **COMPLETE** | Updates candidate academics, target roles, and skill lists in MongoDB. |
| **Session Revocation** | `settings/page.tsx` | `DELETE /settings/sessions/:id`| `settings.controller.ts` | **COMPLETE** | Revokes active JWT refresh session immediately. |

---

## 3. Critical Remediation Priorities

1. **Fix `AuthGuard.tsx`**: Add `"/"` to `PUBLIC_ROUTES` and remove hardcoded `bg-[#0b0f19]`. Allow public access to the landing page and seamless redirection for authenticated users.
2. **Transform Job Discovery (`/jobs`)**: Replace modal-only inspection with a high-productivity split-pane layout:
   - Left column (45% width): Search input, quick filter chips, and scrollable ranked job cards.
   - Right column (55% width): Sticky inspection panel with immediate match breakdown, required/preferred skill comparison, experience gap analysis, full job description, and direct "Apply" / "Save to Kanban" actions.
3. **Upgrade Dashboard (`/dashboard`)**: Hook directly into live data:
   - Greet user by first name.
   - Real profile completion badge.
   - Real resume processing indicator.
   - Top 3 personalized job matches with match percentages.
   - Active application pipeline counts (`applied`, `interview`, `offer`).
   - Real candidate skill gap preview.
   - Quick action shortcuts (`[Upload Resume]`, `[Discover Jobs]`, `[Ask Copilot]`, `[Mock Interview]`).
4. **Upgrade Resume Management (`/resumes`)**:
   - Modern drag-and-drop file upload zone supporting PDF, DOCX, and TXT.
   - Upload & extraction progress stepper: `[Uploaded]` $\to$ `[Extracting Skills]` $\to$ `[Review Profile]` $\to$ `[Indexed]`.
   - Card-based extracted data preview (Education, Experience, Technical Skills, Projects).
   - Version history list with view and delete actions.
5. **Modernize AI Career Copilot (`/copilot`)**:
   - Perplexity-style layout with conversation history sidebar, new chat button, markdown-styled responses, grounded citation chips, and live tool badges.
6. **Refactor Application Shell (`Sidebar.tsx`, `Header.tsx`)**:
   - Categorize sidebar into: **Overview**, **Career**, **AI Tools**, **Account**.
   - Collapsible sidebar toggle with smooth animation.
   - Breadcrumb navigation in the top bar.
   - Consistent theme tokens across Light, Dark, and System modes.
