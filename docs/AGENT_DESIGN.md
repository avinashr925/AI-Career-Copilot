# Agent Architecture & Tool Registry

## 1. Current State (Phase 0)

`AgentToolRegistry` (`ai-service/app/services/agent.py`) implements 12 domain tools:
- `search_jobs`
- `get_job_details`
- `search_candidate_profile`
- `retrieve_relevant_jobs`
- `rank_jobs_for_candidate`
- `compare_jobs`
- `identify_skill_gaps`
- `analyze_resume`
- `generate_resume_improvements`
- `save_job`
- `update_application_status`
- `get_candidate_preferences`

> **Phase 0 Honesty Fix:** The legacy keyword `if/else` router and fabricated `tokens_used` formula were removed. `LLMAgentOrchestrator.run_agent_turn()` now honestly reports that LLM orchestration is pending Phase 3 (`LLMClient` with native tool calling, bounded iteration loop, cycle detection, and SSE streaming).
