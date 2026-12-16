const express = require('express');
const db = require('../database');
const { requireAuth } = require('../middleware/auth');
const { normalizeAudience, buildSourceHash, generateScoutingSummary } = require('../ai-provider');
const {
  isAiGenerationEnabled, parseAiPlayerId, isAiGenerationRateLimited,
  mapSummaryRow, logAiEvent, canAccessPlayerSummary,
  loadPlayerSummarySourceBundle, getCachedAiSummary, saveAiSummary
} = require('../utils/ai-helpers');

const router = express.Router();

// AI: Get cached player scouting summary
router.get('/ai/player/:playerUserId/summary', requireAuth, async (req, res) => {
  try {
    const playerUserId = parseAiPlayerId(req.params.playerUserId);
    if (!playerUserId) return res.status(400).json({ error: 'Invalid player user ID' });

    if (!(await canAccessPlayerSummary(req, playerUserId))) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const audience = normalizeAudience(req.query.audience);
    const sourceBundle = await loadPlayerSummarySourceBundle(playerUserId);
    if (!sourceBundle) return res.status(404).json({ error: 'Player not found' });

    const sourceHash = buildSourceHash(sourceBundle);
    const cached = await getCachedAiSummary(playerUserId, audience, sourceHash);
    if (!cached) {
      await logAiEvent({
        eventType: 'summary_cache_miss',
        actorUserId: req.session.userId,
        playerUserId,
        metadata: { audience, sourceHash }
      });
      return res.status(404).json({
        error: 'No cached summary for current profile data',
        canGenerate: isAiGenerationEnabled(),
        sourceHash
      });
    }

    await logAiEvent({
      eventType: 'summary_cache_hit',
      actorUserId: req.session.userId,
      playerUserId,
      summaryId: cached.id,
      metadata: { audience, sourceHash, promptVersion: cached.prompt_version, modelName: cached.model_name }
    });

    await logAiEvent({
      eventType: 'summary_viewed',
      actorUserId: req.session.userId,
      playerUserId,
      summaryId: cached.id,
      metadata: { audience }
    });

    res.json({ ...mapSummaryRow(cached), cached: true });
  } catch (error) {
    console.error('AI summary get error:', error);
    res.status(500).json({ error: 'Failed to fetch AI summary' });
  }
});

// AI: Generate or refresh player scouting summary
router.post('/ai/player/:playerUserId/summary/generate', requireAuth, async (req, res) => {
  try {
    if (!isAiGenerationEnabled()) {
      return res.status(503).json({ error: 'AI summary generation is disabled' });
    }

    const playerUserId = parseAiPlayerId(req.params.playerUserId);
    if (!playerUserId) return res.status(400).json({ error: 'Invalid player user ID' });

    if (!(await canAccessPlayerSummary(req, playerUserId))) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const audience = normalizeAudience(req.body?.audience);
    const forceRegenerate = !!req.body?.forceRegenerate;

    if (req.session.role !== 'admin' && await isAiGenerationRateLimited(req.session.userId, playerUserId)) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please try again shortly.' });
    }

    const sourceBundle = await loadPlayerSummarySourceBundle(playerUserId);
    if (!sourceBundle) return res.status(404).json({ error: 'Player not found' });
    const sourceHash = buildSourceHash(sourceBundle);

    const cached = await getCachedAiSummary(playerUserId, audience, sourceHash);
    if (cached && !forceRegenerate) {
      await logAiEvent({
        eventType: 'summary_cache_hit',
        actorUserId: req.session.userId,
        playerUserId,
        summaryId: cached.id,
        metadata: { audience, sourceHash, path: 'generate' }
      });
      return res.json({ ...mapSummaryRow(cached), cached: true });
    }

    const startMs = Date.now();
    const generated = await generateScoutingSummary({ player: sourceBundle, audience });
    const saved = await saveAiSummary({
      playerUserId,
      generatedForUserId: req.session.userId,
      audience,
      sourceHash,
      modelName: generated.modelName,
      summaryText: generated.summaryText,
      strengths: generated.strengths,
      improvementAreas: generated.improvementAreas,
      confidenceScore: generated.confidenceScore,
      safetyFlags: generated.safetyFlags
    });

    await logAiEvent({
      eventType: 'summary_generated',
      actorUserId: req.session.userId,
      playerUserId,
      summaryId: saved.id,
      metadata: {
        audience,
        sourceHash,
        modelName: generated.modelName,
        promptVersion: generated.promptVersion,
        latencyMs: Date.now() - startMs,
        forceRegenerate
      }
    });

    res.json({ ...mapSummaryRow(saved), cached: false });
  } catch (error) {
    console.error('AI summary generate error:', error);
    await logAiEvent({
      eventType: 'summary_generation_failed',
      actorUserId: req.session?.userId || null,
      playerUserId: parseAiPlayerId(req.params.playerUserId),
      metadata: { message: error.message || 'unknown-error' }
    });
    res.status(500).json({ error: 'Failed to generate AI summary' });
  }
});

// AI: Summary feedback
router.post('/ai/player/:playerUserId/summary/:summaryId/feedback', requireAuth, async (req, res) => {
  try {
    const playerUserId = parseAiPlayerId(req.params.playerUserId);
    const summaryId = parseInt(req.params.summaryId, 10);
    if (!playerUserId || !Number.isInteger(summaryId) || summaryId <= 0) {
      return res.status(400).json({ error: 'Invalid player or summary ID' });
    }

    if (!(await canAccessPlayerSummary(req, playerUserId))) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const rating = String(req.body?.rating || '').toLowerCase();
    const reason = String(req.body?.reason || '').trim().slice(0, 240);
    if (rating !== 'up' && rating !== 'down') {
      return res.status(400).json({ error: 'rating must be up or down' });
    }

    const summary = await db.prepare('SELECT id, player_user_id FROM ai_player_summaries WHERE id = ?').get(summaryId);
    if (!summary || summary.player_user_id !== playerUserId) {
      return res.status(404).json({ error: 'Summary not found' });
    }

    await logAiEvent({
      eventType: rating === 'up' ? 'summary_feedback_up' : 'summary_feedback_down',
      actorUserId: req.session.userId,
      playerUserId,
      summaryId,
      metadata: { reason }
    });

    res.json({ success: true });
  } catch (error) {
    console.error('AI summary feedback error:', error);
    res.status(500).json({ error: 'Failed to submit summary feedback' });
  }
});

router.get('/ai/player/:playerUserId/rating', requireAuth, (req, res) => {
  res.status(410).json({ error: 'AI player ratings are no longer available' });
});

router.post('/ai/player/:playerUserId/rating/generate', requireAuth, (req, res) => {
  res.status(410).json({ error: 'AI player ratings are no longer available' });
});

module.exports = router;
