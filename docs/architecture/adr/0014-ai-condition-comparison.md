# ADR-0014: AI condition comparison (before vs after)

- **Status:** Proposed. Model/provider OPEN (decision #12); needs spike `spikes/ai-condition-compare/`.
- **Founder note (2026-12-18):** Founder approved all specs on 2026-12-18; this ADR still needs its spike before acceptance.
- **Date:** 2026-10-27
- **PRD drivers:** AI-09 (pulled forward and extended to video), HND-02, HND-04, HND-05, VND-05, §6.3 safety matrix, §6.4 evaluation + cost
- **Spec:** [Evidence, video upload & AI condition comparison](../../specs/evidence-video-ai/spec.md)

## Context

Operators want help answering four questions:
1. Was the required evidence actually uploaded?
2. Is it the right device?
3. Is the evidence usable?
4. Did anything change between **before** (dispatch, or vendor pickup) and **after** (return, or vendor completion)?

Getting this wrong has two costs. A missed issue loses money. A false damage claim loses customer trust.

## Options considered

### Option A: free-form "compare these two videos" with a vision model

- **Pros:** quick to prototype.
- **Cons:** unstructured, hard to evaluate, expensive (full video), and prone to hallucinated damage.

### Option B: guided capture + staged pipeline + structured findings

- **How:** fixed capture angles make before and after comparable. A staged pipeline runs cheap deterministic checks first, and a vision model compares only matched keyframe pairs, returning structured findings.
- **Pros:** evaluable, cheaper, explainable (each finding points to a before/after frame pair).
- **Cons:** needs a capture checklist UI and frame matching.

## Decision (proposed)

**Option B.**

1. **Guided capture protocol**, per category, configurable later (CFG-02). For a laptop: lid, screen powered on, keyboard and trackpad, each side's ports, bottom panel, **serial label**, charger and accessories.
2. **Pipeline** (worker, after `completeUpload`):

   | Stage | Check | Type |
   |---|---|---|
   | Completeness | Required angles/items present; duration within limits | Deterministic + AI angle classification |
   | Identity | Serial label OCR matches the asset's serial | AI extraction + exact match |
   | Quality | Blur, darkness, too-short clips | Deterministic image metrics |
   | Comparison | Matched before/after keyframe pairs → differences | Vision model, structured output |

3. **Output:** `ai.condition_finding` rows, each a **proposal**:
   - `stage`, `type` (new_damage, missing_item, wrong_device, poor_quality, missing_angle), `region`
   - `confidence`, `before_ref` / `after_ref` (frame pointers)
   - `model` + `version`, `cost`
4. **Human gate:** findings appear in the inspection or vendor-verification screen. A human confirms or dismisses each one. Confirmed findings may lead to a *proposed* charge, which then follows normal approval (ACT-04, FIN-03). **AI never sets liability, charges or deposit adjustments.**
5. **Cost controls:**
   - keyframes only, never full video
   - a per-org monthly AI quota
   - skip comparison when an earlier stage fails
   - log tokens and cost per finding
6. **Privacy:**
   - capture guidance avoids people and faces
   - personal data is redacted before provider calls
   - retention follows the evidence retention policy (DPDP)
7. **Evaluation:**
   - a labeled set of before/after pairs, including no-change pairs
   - track precision and recall per finding type
   - **the false-positive rate on no-change pairs is the gating metric** for release

## Consequences

- **Easier:** explainable findings, a measurable quality bar, predictable cost.
- **Harder:** capture-checklist UX, frame matching, maintaining the eval set.
- **Must test:**
  - AI unavailable → manual inspection works (AI-04)
  - a wrong device detected
  - a no-change pair produces no damage finding
  - findings never change financial state on their own
  - cross-tenant evidence is never sent in one request
- **Open:** model/provider choice, target metric thresholds, finding retention period.
