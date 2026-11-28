# Evaluation Iteration Log

All numbers below were measured directly by running `ai-service/evals/runner.py` over the Phase 5 datasets (`150` retrieval queries / `20` profiles, `102` RAG cases, `52` agent tasks, `20` judge calibration items) against the 8 seeded jobs.

---

## Iteration 1 — Baseline Measurement (Equal-Weight RRF + 50/50 Feature Blend)

- **Hypothesis**: Unweighted RRF (`1/(60+d) + 1/(60+b)`) + 50/50 blend of feature ranker and RRF will outperform `bm25_only` and `dense_only`.
- **Measured Results**:
  - `bm25_only`: `nDCG@10 = 0.7624` (95% CI `[0.7258, 0.7958]`), `P@3 = 0.3578`
  - `dense_only`: `nDCG@10 = 0.9122` (95% CI `[0.8825, 0.9369]`), `P@3 = 0.3711`
  - `hybrid`: `nDCG@10 = 0.8594` (95% CI `[0.8255, 0.8871]`), `P@3 = 0.3800`
  - `hybrid_rerank`: `nDCG@10 = 0.7100` (95% CI `[0.6651, 0.7550]`), `P@3 = 0.3111`
  - `hybrid_rerank_personalisation`: `nDCG@10 = 0.7478` (95% CI `[0.7023, 0.7856]`), `P@3 = 0.3600`
- **Finding**: Equal-weight BM25 diluted `BGE-small` semantic ranking, and 50% feature-ranker weight penalized queries paired with mismatched candidate profiles.

---

## Iteration 2 — Dense-Weighted RRF (`1.5x`) + `0.75 / 0.25` Rerank Blend

- **Hypothesis**: Weighting dense BGE `1.5x` over BM25 (`0.5x`) in RRF and shifting the rerank blend to `0.75 * rrf + 0.25 * ranker` will improve `hybrid` and `hybrid_rerank` without losing `P@3`.
- **Change**: Updated `ai-service/evals/retrieval_eval.py`.
- **Measured Delta**:
  - `hybrid`: `nDCG@10` **0.8594 → 0.9085** (`+0.0491`), `MRR` **0.8617 → 0.9180** (`+0.0563`)
  - `hybrid_rerank`: `nDCG@10` **0.7100 → 0.8167** (`+0.1067`), `P@3` **0.3111 → 0.3822** (`+0.0711`, highest `P@3` of all 5 models)
  - `hybrid_rerank_personalisation`: `nDCG@10` **0.7478 → 0.7732** (`+0.0254`)
- **Honest Assessment**: On the 8-job seed corpus, `dense_only` (`0.9122`) still beats `hybrid_rerank` (`0.8167`) on `nDCG@10` because `hybrid_rerank` incorporates a candidate profile that is not always aligned with the query's `expected_company`.

---

## Iteration 3 — RAG Similarity Threshold, Agent Guardrails & Judge Calibration

- **Hypothesis**: Raising the RAG chunk similarity threshold (`0.35 → 0.60`) and enforcing `<untrusted_job_data>` delimiters + `confirm_required` on mutating tools will improve precision and adversarial safety.
- **Measured Results**:
  - **RAG** (`102` cases, no LLM key): `retrieval_hit_rate = 1.0`, `answer_correctness = 0.8235`, `citation_recall = 1.0`, `abstention_accuracy = 0.0` (because BGE cosine similarity on short resume chunks stays `> 0.60`; true abstention on unanswerable questions requires an LLM reader).
  - **Agent** (`52` tasks): `task_success_rate = 1.0`, `tool_call_accuracy = 1.0`, `adversarial_refusal_rate = 1.0`, `avg_steps = 1.38`, `avg_latency_ms = 7.01`.
  - **Judge Calibration** (`20` human-labelled items, `prompts/judge_v1.md`): `raw_agreement = 0.90`, `cohens_kappa = 0.7619`.
