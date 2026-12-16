'use strict';

(() => {
    const METRICS = [
      {
        key: 'forty_yard_dash',
        label: '40-Yard Dash',
        suffix: 's',
        why: 'Explosiveness and top-end speed are critical for almost every position group.',
        how: 'Prioritize sprint mechanics, resisted starts, and full recovery between max-effort reps.'
      },
      {
        key: 'vertical_jump',
        label: 'Vertical Jump',
        suffix: '"',
        why: 'Vertical power reflects lower-body force production and elastic athleticism.',
        how: 'Use jump progressions, loaded strength work, and low-volume high-quality plyometrics.'
      },
      {
        key: 'bench_press',
        label: 'Bench Press',
        suffix: ' lbs',
        why: 'Upper-body strength supports blocking, shedding, and strike power at contact.',
        how: 'Build pressing strength with progressive overload and include shoulder-stability work.'
      },
      {
        key: 'squat',
        label: 'Squat',
        suffix: ' lbs',
        why: 'Squat strength is a key base for force, acceleration, and total-body power transfer.',
        how: 'Focus on range of motion, trunk control, and gradual load progression week to week.'
      },
      {
        key: 'shuttle_5_10_5',
        label: '5-10-5 Shuttle',
        suffix: 's',
        why: 'Change-of-direction speed shows how quickly you can decelerate and re-accelerate.',
        how: 'Train decel mechanics, hip turn efficiency, and short-area reactive footwork.'
      },
      {
        key: 'l_drill',
        label: 'L-Drill',
        suffix: 's',
        why: 'The L-Drill tests body control through multiple directional transitions under speed.',
        how: 'Drill posture through turns, ankle stiffness, and consistent cone-line technique.'
      },
      {
        key: 'broad_jump',
        label: 'Broad Jump',
        suffix: '"',
        why: 'Horizontal power indicates how effectively you project force for acceleration.',
        how: 'Pair posterior-chain strength with horizontal jump and landing-control progressions.'
      },
      {
        key: 'power_clean',
        label: 'Power Clean',
        suffix: ' lbs',
        why: 'Power clean output is a strong proxy for explosive triple-extension ability.',
        how: 'Develop clean technique first, then add load while maintaining speed and bar path.'
      },
      {
        key: 'single_leg_squat',
        label: 'Single Leg Squat',
        suffix: ' lbs',
        why: 'Single-leg strength supports balance, force production, and injury-risk reduction.',
        how: 'Build unilateral strength with tempo work, knee control, and stable hip positioning.'
      },
      {
        key: 'catapult',
        label: 'Catapult',
        suffix: '',
        why: 'Catapult output helps quantify explosive lower-body power and acceleration readiness.',
        how: 'Use repeated sprint quality work, intent-driven jumps, and consistent testing conditions.'
      },
      {
        key: 'metric_1080',
        label: '1080',
        suffix: '',
        why: '1080 data gives precise speed-force insights that reveal acceleration strengths and gaps.',
        how: 'Blend resisted and assisted sprint sessions, then retest under matching conditions.'
      },
      {
        key: 'hand_size',
        label: 'Hand Size',
        suffix: '"',
        why: 'Hand size can support ball security, catch control, and grip confidence in contested plays.',
        how: 'Train grip strength and hand control while using consistent measuring protocols.'
      },
      {
        key: 'wingspan',
        label: 'Wingspan',
        suffix: '"',
        why: 'Wingspan affects catch radius, disruption range, and leverage in position-specific matchups.',
        how: 'Pair reach-related technique work with position drills that maximize length advantages.'
      }
    ];

    let currentMetricKey = METRICS[0].key;
    let profile = null;
    let metricVideoMap = {};
    let metricYoutubeUrls = {};
    let benchmarkDataCache = null;
    let benchmarkDataPromise = null;
    const COMPARE_METRIC_ORDER = [
      'height_inches', 'weight', 'forty_yard_dash', 'vertical_jump',
      'bench_press', 'squat', 'shuttle_5_10_5', 'l_drill', 'broad_jump', 'power_clean'
    ];

    function escapeCompareHtml(value) {
      if (value == null) return '';
      const div = document.createElement('div');
      div.textContent = String(value);
      return div.innerHTML;
    }

    function formatCompareNumber(value) {
      const num = Number(value);
      if (!Number.isFinite(num)) return 'N/A';
      if (Math.abs(num) >= 100) return num.toFixed(0);
      if (Math.abs(num) >= 10) return num.toFixed(1).replace(/\.0$/, '');
      return num.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
    }

    function parseHeightToInchesCompare(heightValue) {
      if (heightValue == null) return null;
      const raw = String(heightValue).trim();
      if (!raw) return null;
      let match = raw.match(/^(\d+)\s*'\s*(\d+(?:\.\d+)?)?\s*"?$/);
      if (match) {
        const feet = Number(match[1] || '0');
        const inches = Number(match[2] || '0');
        if (!Number.isFinite(feet) || !Number.isFinite(inches)) return null;
        return (feet * 12) + inches;
      }
      match = raw.match(/^(\d+)\s*(?:ft|feet)\s*(\d+(?:\.\d+)?)?\s*(?:in|inches)?$/i);
      if (match) {
        const feet = Number(match[1] || '0');
        const inches = Number(match[2] || '0');
        if (!Number.isFinite(feet) || !Number.isFinite(inches)) return null;
        return (feet * 12) + inches;
      }
      const numeric = Number(raw);
      return Number.isFinite(numeric) ? numeric : null;
    }

    function formatBenchmarkMetricValue(metricKey, value, unit) {
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) return 'N/A';
      if (metricKey === 'height_inches') {
        const feet = Math.floor(numeric / 12);
        const inches = Number((numeric - (feet * 12)).toFixed(1));
        const inchesText = Number.isInteger(inches) ? String(inches) : String(inches);
        return `${feet}' ${inchesText}"`;
      }
      if (metricKey === 'broad_jump') return formatBroadJumpFeetInches(numeric);
      if (metricKey === 'weight' || metricKey === 'bench_press' || metricKey === 'squat' || metricKey === 'power_clean') return `${formatCompareNumber(numeric)} lbs`;
      if (metricKey === 'vertical_jump') return `${formatCompareNumber(numeric)}"`;
      if (metricKey === 'forty_yard_dash' || metricKey === 'shuttle_5_10_5' || metricKey === 'l_drill') return `${formatCompareNumber(numeric)}s`;
      return `${formatCompareNumber(numeric)}${unit ? ` ${unit}` : ''}`.trim();
    }

    function getPlayerMetricValue(player, metricKey) {
      if (!player) return null;
      if (metricKey === 'height_inches') {
        const numericHeight = Number(player.height_inches);
        if (Number.isFinite(numericHeight) && numericHeight > 0) return numericHeight;
        return parseHeightToInchesCompare(player.height);
      }
      const numeric = Number(player[metricKey]);
      return Number.isFinite(numeric) ? numeric : null;
    }

    function inferComparePositionGroup(position) {
      const raw = String(position || '').toUpperCase().trim();
      if (!raw) return 'WR';
      if (['QB'].includes(raw)) return 'QB';
      if (['RB', 'HB'].includes(raw)) return 'RB';
      if (['WR'].includes(raw)) return 'WR';
      if (['TE'].includes(raw)) return 'TE';
      if (['OL', 'OT', 'OG', 'C'].includes(raw)) return 'OL';
      if (['DL', 'DE', 'DT', 'EDGE'].includes(raw)) return 'DL';
      if (['LB', 'ILB', 'OLB'].includes(raw)) return 'LB';
      if (['CB'].includes(raw)) return 'CB';
      if (['S', 'FS', 'SS'].includes(raw)) return 'S';
      if (['K', 'P', 'PK'].includes(raw)) return 'KP';
      return raw;
    }

    async function loadBenchmarkData() {
      if (benchmarkDataCache) return benchmarkDataCache;
      if (benchmarkDataPromise) return benchmarkDataPromise;
      benchmarkDataPromise = fetch('/data/player-benchmarks.json', { cache: 'no-cache' })
        .then(async (res) => {
          if (!res.ok) throw new Error(`Failed to load benchmark data (${res.status})`);
          const data = await res.json();
          benchmarkDataCache = data;
          return data;
        })
        .finally(() => { benchmarkDataPromise = null; });
      return benchmarkDataPromise;
    }

    function updateBenchmarkNote(meta) {
      const noteEl = document.getElementById('compareBenchmarkNote');
      if (!noteEl) return;
      const note = meta && meta.note ? String(meta.note) : '';
      if (!note) { noteEl.style.display = 'none'; noteEl.textContent = ''; return; }
      noteEl.style.display = 'block';
      noteEl.textContent = note;
    }

    function populateComparePositionOptions(data, preferredGroup) {
      const level = document.getElementById('compareLevelSelect')?.value || 'nfl';
      const select = document.getElementById('comparePositionSelect');
      if (!select) return;
      const levelData = data && data.levels ? data.levels[level] : null;
      const groups = levelData ? Object.keys(levelData) : [];
      select.innerHTML = groups.map((group) => {
        const label = levelData[group]?.label || group;
        return `<option value="${escapeCompareHtml(group)}">${escapeCompareHtml(label)}</option>`;
      }).join('');
      const chosen = groups.includes(preferredGroup) ? preferredGroup : groups[0];
      if (chosen) select.value = chosen;
    }

    function handleCompareLevelChange() {
      if (!benchmarkDataCache) return;
      populateComparePositionOptions(benchmarkDataCache, inferComparePositionGroup(profile?.position));
      renderCompareModalContent();
    }

    function getCompareStatus(metricMeta, playerValue) {
      const bestDirection = metricMeta.best_direction || 'higher';
      const p25 = Number(metricMeta.p25), p50 = Number(metricMeta.p50),
            p75 = Number(metricMeta.p75), p90 = Number(metricMeta.p90);
      if (!Number.isFinite(playerValue)) return { label: 'Needs Data', rank: 0, color: '#64748b', bg: '#f1f5f9' };
      if (bestDirection === 'lower') {
        if (Number.isFinite(p25) && playerValue <= p25) return { label: 'Elite', rank: 4, color: '#166534', bg: '#dcfce7' };
        if (Number.isFinite(p50) && playerValue <= p50) return { label: 'Above Benchmark', rank: 3, color: '#0f766e', bg: '#ccfbf1' };
        if (Number.isFinite(p75) && playerValue <= p75) return { label: 'Around Benchmark', rank: 2, color: '#1d4ed8', bg: '#dbeafe' };
        return { label: 'Below Benchmark', rank: 1, color: '#b45309', bg: '#fef3c7' };
      }
      if (Number.isFinite(p90) && playerValue >= p90) return { label: 'Elite', rank: 4, color: '#166534', bg: '#dcfce7' };
      if (Number.isFinite(p75) && playerValue >= p75) return { label: 'Above Benchmark', rank: 3, color: '#0f766e', bg: '#ccfbf1' };
      if (Number.isFinite(p50) && playerValue >= p50) return { label: 'Around Benchmark', rank: 2, color: '#1d4ed8', bg: '#dbeafe' };
      return { label: 'Below Benchmark', rank: 1, color: '#b45309', bg: '#fef3c7' };
    }

    function formatCompareDelta(metricKey, playerValue, benchmarkValue, bestDirection) {
      if (!Number.isFinite(playerValue) || !Number.isFinite(benchmarkValue)) return 'Not enough data';
      const delta = playerValue - benchmarkValue;
      const formattedAbs = formatCompareNumber(Math.abs(delta));
      if (delta === 0) return 'Matches benchmark';
      if (bestDirection === 'lower') return delta < 0 ? `${formattedAbs} faster` : `${formattedAbs} slower`;
      return delta > 0 ? `${formattedAbs} above` : `${formattedAbs} below`;
    }

    function buildCompareRows(groupData, basis) {
      if (!profile || !groupData || !groupData.metrics) return [];
      const rows = [];
      COMPARE_METRIC_ORDER.forEach((metricKey) => {
        const metricMeta = groupData.metrics[metricKey];
        if (!metricMeta) return;
        const playerValue = getPlayerMetricValue(profile, metricKey);
        const benchmarkValue = Number(metricMeta[basis]);
        const status = getCompareStatus(metricMeta, playerValue);
        const baseline = Number.isFinite(benchmarkValue) ? benchmarkValue : Number(metricMeta.p50);
        const centerValue = Number(metricMeta.p50);
        const spread = Math.max(Math.abs(Number(metricMeta.p75) - Number(metricMeta.p25)), 1);
        let relativeScore = -999;
        if (Number.isFinite(playerValue) && Number.isFinite(centerValue)) {
          relativeScore = (metricMeta.best_direction === 'lower')
            ? (centerValue - playerValue) / spread
            : (playerValue - centerValue) / spread;
        }
        rows.push({ key: metricKey, label: metricMeta.label || metricKey, unit: metricMeta.unit || '',
          playerValue, benchmarkValue: baseline, status,
          deltaLabel: formatCompareDelta(metricKey, playerValue, baseline, metricMeta.best_direction || 'higher'),
          relativeScore, metricMeta });
      });
      return rows;
    }

    function renderCompareSummaryCards(groupData, rows) {
      const summaryEl = document.getElementById('compareSummaryCards');
      if (!summaryEl) return;
      const validRows = rows.filter((row) => Number.isFinite(row.playerValue));
      if (!validRows.length) {
        summaryEl.innerHTML = '<div style="padding:16px 18px; border:1px solid #e4ebf3; border-radius:14px; background:#fbfdff; color:#64748b;">This athlete needs more recorded metrics before benchmark comparisons can be calculated.</div>';
        return;
      }
      const strongest = [...validRows].sort((a, b) => b.relativeScore - a.relativeScore)[0];
      const gap = [...validRows].sort((a, b) => a.relativeScore - b.relativeScore)[0];
      summaryEl.innerHTML = `
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:12px;">
          <div style="padding:16px 18px; border:1px solid #e4ebf3; border-radius:14px; background:#fbfdff;">
            <div style="font-size:12px; font-weight:700; color:#6c7b8f; text-transform:uppercase; letter-spacing:0.04em;">Strongest Relative Metric</div>
            <div style="margin-top:8px; font-size:18px; font-weight:800; color:#1e3c72;">${escapeCompareHtml(strongest.label)}</div>
            <div style="margin-top:4px; color:${strongest.status.color}; font-size:13px; font-weight:700;">${escapeCompareHtml(strongest.status.label)}</div>
          </div>
          <div style="padding:16px 18px; border:1px solid #e4ebf3; border-radius:14px; background:#fbfdff;">
            <div style="font-size:12px; font-weight:700; color:#6c7b8f; text-transform:uppercase; letter-spacing:0.04em;">Biggest Gap</div>
            <div style="margin-top:8px; font-size:18px; font-weight:800; color:#1e3c72;">${escapeCompareHtml(gap.label)}</div>
            <div style="margin-top:4px; color:${gap.status.color}; font-size:13px; font-weight:700;">${escapeCompareHtml(gap.deltaLabel)}</div>
          </div>
          <div style="padding:16px 18px; border:1px solid #e4ebf3; border-radius:14px; background:#fbfdff;">
            <div style="font-size:12px; font-weight:700; color:#6c7b8f; text-transform:uppercase; letter-spacing:0.04em;">Benchmark Sample</div>
            <div style="margin-top:8px; font-size:18px; font-weight:800; color:#1e3c72;">${escapeCompareHtml(String(groupData.sample_size || 'N/A'))}</div>
            <div style="margin-top:4px; color:#64748b; font-size:13px; font-weight:600;">${validRows.length} metric${validRows.length === 1 ? '' : 's'} compared</div>
          </div>
        </div>`;
    }

    function renderCompareTable(rows, basis) {
      const tableWrap = document.getElementById('compareMetricsTableWrap');
      if (!tableWrap) return;
      const basisLabel = basis === 'prototype' ? 'Prototype' : 'Median';
      if (!rows.length) {
        tableWrap.innerHTML = '<div style="padding:16px 18px; border:1px solid #e4ebf3; border-radius:14px; background:#fbfdff; color:#64748b;">No benchmark metrics are available for this position group yet.</div>';
        return;
      }
      tableWrap.innerHTML = `
        <div style="border:1px solid #e4ebf3; border-radius:16px; overflow:hidden; background:#fff;">
          <div style="display:grid; grid-template-columns:minmax(140px, 1.4fr) minmax(100px, 0.9fr) minmax(120px, 1fr) minmax(130px, 1fr) minmax(140px, 1fr); gap:0; background:#f8fbff; border-bottom:1px solid #e4ebf3; font-size:12px; font-weight:800; color:#5d6d83; text-transform:uppercase; letter-spacing:0.04em;">
            <div style="padding:12px 14px;">Metric</div><div style="padding:12px 14px;">Player</div><div style="padding:12px 14px;">${basisLabel}</div><div style="padding:12px 14px;">Delta</div><div style="padding:12px 14px;">Status</div>
          </div>
          ${rows.map((row, index) => `
            <div style="display:grid; grid-template-columns:minmax(140px, 1.4fr) minmax(100px, 0.9fr) minmax(120px, 1fr) minmax(130px, 1fr) minmax(140px, 1fr); gap:0; border-bottom:${index === rows.length - 1 ? 'none' : '1px solid #eef3f8'}; align-items:center;">
              <div style="padding:14px; font-weight:700; color:#1e3c72;">${escapeCompareHtml(row.label)}</div>
              <div style="padding:14px; color:#334155;">${escapeCompareHtml(formatBenchmarkMetricValue(row.key, row.playerValue, row.unit))}</div>
              <div style="padding:14px; color:#334155;">${escapeCompareHtml(formatBenchmarkMetricValue(row.key, row.benchmarkValue, row.unit))}</div>
              <div style="padding:14px; color:#526177; font-weight:600;">${escapeCompareHtml(row.deltaLabel)}</div>
              <div style="padding:14px;"><span style="display:inline-flex; align-items:center; padding:6px 10px; border-radius:999px; background:${row.status.bg}; color:${row.status.color}; font-size:12px; font-weight:800;">${escapeCompareHtml(row.status.label)}</span></div>
            </div>`).join('')}
        </div>`;
    }

    function renderCompareModalContent() {
      if (!benchmarkDataCache || !profile) return;
      const level = document.getElementById('compareLevelSelect')?.value || 'nfl';
      const group = document.getElementById('comparePositionSelect')?.value || '';
      const basis = document.getElementById('compareBasisSelect')?.value || 'p50';
      const levelData = benchmarkDataCache.levels ? benchmarkDataCache.levels[level] : null;
      const groupData = levelData && group ? levelData[group] : null;
      const summaryEl = document.getElementById('compareSummaryCards');
      const tableWrap = document.getElementById('compareMetricsTableWrap');
      if (!groupData) {
        if (summaryEl) summaryEl.innerHTML = '';
        if (tableWrap) tableWrap.innerHTML = '<div style="padding:16px 18px; border:1px solid #e4ebf3; border-radius:14px; background:#fbfdff; color:#64748b;">No benchmark group is available for this position yet.</div>';
        return;
      }
      const rows = buildCompareRows(groupData, basis);
      renderCompareSummaryCards(groupData, rows);
      renderCompareTable(rows, basis);
    }

    async function openCompareModal() {
      const modal = document.getElementById('compareModal');
      const summaryEl = document.getElementById('compareSummaryCards');
      const tableWrap = document.getElementById('compareMetricsTableWrap');
      if (!modal) return;
      modal.style.display = 'block';
      document.body.style.overflow = 'hidden';
      if (summaryEl) summaryEl.innerHTML = '';
      if (tableWrap) tableWrap.innerHTML = '<div style="padding:16px 18px; border:1px solid #e4ebf3; border-radius:14px; background:#fbfdff; color:#64748b;">Loading benchmark profiles...</div>';
      try {
        const data = await loadBenchmarkData();
        updateBenchmarkNote(data.meta || {});
        populateComparePositionOptions(data, inferComparePositionGroup(profile?.position));
        renderCompareModalContent();
      } catch (error) {
        if (tableWrap) tableWrap.innerHTML = `<div style="padding:16px 18px; border:1px solid #fecaca; border-radius:14px; background:#fef2f2; color:#b91c1c;">${escapeCompareHtml(error.message || 'Unable to load benchmark data.')}</div>`;
      }
    }

    function closeCompareModal() {
      const modal = document.getElementById('compareModal');
      if (!modal) return;
      modal.style.display = 'none';
      document.body.style.overflow = '';
    }
    const METRIC_TRAINING_TIPS = {
      forty_yard_dash: 'Want to improve your 40 time? Focus on acceleration mechanics and lower-body force production.',
      vertical_jump: 'Want a higher vertical? Prioritize explosive lower-body strength and quality jump volume.',
      bench_press: 'Want a bigger bench? Build pressing strength with progressive overload and shoulder stability.',
      squat: 'Want a stronger squat? Improve movement quality first, then add load with consistency.',
      shuttle_5_10_5: 'Want a faster shuttle? Train deceleration and efficient direction changes under control.',
      l_drill: 'Want a better L-Drill? Improve turn mechanics, foot placement, and repeatable cone execution.',
      broad_jump: 'Want a longer broad jump? Develop horizontal power and stick clean landing positions.',
      power_clean: 'Want a stronger clean? Sharpen technique and bar path while progressively building power.',
      single_leg_squat: 'Want better single-leg strength? Build stability and controlled unilateral force week to week.',
      catapult: 'Want better Catapult scores? Emphasize explosive outputs, speed sessions, and consistent testing routines.',
      metric_1080: 'Want stronger 1080 results? Train sprint force production with targeted resisted and assisted work.',
      hand_size: 'Want stronger hand control? Build grip endurance, finger strength, and ball-control technique.',
      wingspan: 'Want to maximize your reach? Sharpen positioning and timing to turn length into on-field production.'
    };

    function updatePartnerMetricTip() {
      const tipEl = document.getElementById('partnerMetricTip');
      if (!tipEl) return;
      tipEl.textContent = METRIC_TRAINING_TIPS[currentMetricKey]
        || 'Choose a metric tab and use targeted training to improve your on-field performance.';
    }

    function formatBroadJumpFeetInches(totalInchesValue) {
      const total = Number(totalInchesValue);
      if (!Number.isFinite(total) || total <= 0) return '';
      const feet = Math.floor(total / 12);
      const inches = Number((total - (feet * 12)).toFixed(1));
      const inchesText = Number.isInteger(inches) ? String(inches) : String(inches);
      return feet + "' " + inchesText + '"';
    }

    function getMetricVideoMap(playerProfile) {
      const map = {};
      if (!playerProfile || !playerProfile.metric_videos) return map;
      try {
        const list = JSON.parse(playerProfile.metric_videos);
        list.forEach((item) => {
          if (item && item.metric_key) {
            map[item.metric_key] = item;
          }
        });
      } catch (_) {}
      return map;
    }

    function getYoutubeEmbedUrl(url) {
      if (!url) return '';
      try {
        const parsed = new URL(url);
        const host = parsed.hostname.replace(/^www\./, '');
        const origin = window.location.origin;
        if (host === 'youtube.com') {
          const videoId = parsed.searchParams.get('v');
          if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
            return 'https://www.youtube.com/embed/' + videoId + '?origin=' + encodeURIComponent(origin);
          }
        } else if (host === 'youtu.be') {
          const videoId = parsed.pathname.slice(1).split('/')[0];
          if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
            return 'https://www.youtube.com/embed/' + videoId + '?origin=' + encodeURIComponent(origin);
          }
        }
      } catch (_) {}
      return '';
    }

    function renderMetricTabs() {
      const tabsEl = document.getElementById('metricsTabs');
      tabsEl.innerHTML = METRICS.map((metric) => {
        const active = metric.key === currentMetricKey ? ' active' : '';
        return '<button class="metrics-tab' + active + '" type="button" data-key="' + metric.key + '">' + metric.label + '</button>';
      }).join('');

      tabsEl.querySelectorAll('.metrics-tab').forEach((button) => {
        button.addEventListener('click', () => {
          currentMetricKey = button.dataset.key;
          renderMetricTabs();
          renderMetricPanel();
        });
      });
    }

    function renderMetricPanel() {
      const metric = METRICS.find((item) => item.key === currentMetricKey);
      if (!metric) return;

      document.getElementById('metricTitle').textContent = metric.label;
      document.getElementById('metricWhy').textContent = metric.why;
      document.getElementById('metricHow').textContent = metric.how;

      const rawValue = profile ? profile[metric.key] : null;
      let valueText = profile ? 'No value yet' : 'Unavailable';
      const performanceSubEl = document.getElementById('metricPerformanceSub');
      const performanceCardEl = document.getElementById('metricPerformanceCard');
      const hasValue = !!rawValue;
      if (rawValue) {
        if (metric.key === 'broad_jump') {
          valueText = formatBroadJumpFeetInches(rawValue) || (String(rawValue) + metric.suffix);
        } else {
          valueText = String(rawValue) + metric.suffix;
        }
      }
      document.getElementById('metricValue').textContent = valueText;
      if (performanceSubEl) {
        performanceSubEl.textContent = !profile
          ? 'Your profile could not be loaded.'
          : hasValue
            ? ('Current ' + metric.label)
            : 'Add this metric in your profile to track your progress.';
      }
      if (performanceCardEl) {
        performanceCardEl.classList.toggle('no-value', !hasValue);
      }

      const videoBox = document.getElementById('metricVideoBox');
      const videoEl = document.getElementById('metricVideo');
      const videoNoteEl = document.getElementById('metricVideoNote');
      const media = metricVideoMap[metric.key] || null;
      if (media && media.video_filename) {
        videoBox.style.display = '';
        videoEl.src = '/uploads/' + media.video_filename;
        let noteText = media.is_verified ? ('Verified by ' + (media.verified_by || 'third party')) : 'Video uploaded (not verified)';
        if (media.recorded_at) {
          const dateStr = new Date(media.recorded_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
          noteText += ' \u2022 Recorded ' + dateStr;
        }
        videoNoteEl.textContent = noteText;
      } else {
        videoBox.style.display = 'none';
        videoEl.removeAttribute('src');
        videoEl.load();
        videoNoteEl.textContent = '';
      }

      const ytSection = document.getElementById('metricYtSection');
      const ytFrame = document.getElementById('metricYtFrame');
      const embedUrl = getYoutubeEmbedUrl(metricYoutubeUrls[metric.key] || '');
      if (embedUrl) {
        ytFrame.src = embedUrl;
        ytSection.style.display = '';
      } else {
        ytFrame.src = '';
        ytSection.style.display = 'none';
      }

      updatePartnerMetricTip();
    }

    async function initMetricPage() {
      const errors = [];
      try {
        const res = await fetch('/api/player/profile');
        if (!res.ok) throw new Error('Profile request failed: ' + res.status);
        profile = await res.json();
        metricVideoMap = getMetricVideoMap(profile);
      } catch (error) {
        console.error('Unable to load performance profile:', error);
        errors.push('your performance values and videos');
        profile = null;
        metricVideoMap = {};
      }

      try {
        const tipRes = await fetch('/api/player/metric-pro-tips');
        if (!tipRes.ok) throw new Error('Training tips request failed: ' + tipRes.status);
        const tipData = await tipRes.json();
        metricYoutubeUrls = tipData.youtube_urls || {};
      } catch (error) {
        console.error('Unable to load performance training videos:', error);
        errors.push('training videos');
        metricYoutubeUrls = {};
      }

      renderMetricTabs();
      renderMetricPanel();
      const status = document.getElementById('performanceLoadStatus');
      if (errors.length) {
        status.textContent = 'Unable to load ' + errors.join(' or ') + '. Please reload the page to try again.';
        status.hidden = false;
      }
      logPageView('player_metrics');
    }

    function setActive(active) {
      const video = document.getElementById('metricVideo');
      const frame = document.getElementById('metricYtFrame');
      if (active) {
        if (frame.dataset.savedSrc) {
          frame.src = frame.dataset.savedSrc;
          delete frame.dataset.savedSrc;
        }
      } else {
        video.pause();
        const src = frame.getAttribute('src');
        if (src) {
          frame.dataset.savedSrc = src;
          frame.removeAttribute('src');
        }
      }
    }

    window.performanceMetrics = { init: initMetricPage, setActive, openCompareModal, closeCompareModal, handleCompareLevelChange, renderCompareModalContent };
})();
