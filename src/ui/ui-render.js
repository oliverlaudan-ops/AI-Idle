// UI Rendering Functions - Main Index File
// This file imports all rendering functions from modular sub-files
// and re-exports them for backwards compatibility

import { renderStatsBar } from './ui-render-stats.js';
import { renderBuildings } from './ui-render-buildings.js';
import { renderModels } from './ui-render-models.js';
import { renderTrainingStatus, stopTrainingAnimations } from './ui-render-training.js';
import { renderResearch } from './ui-render-research.js';
import { renderAchievements } from './ui-render-achievements.js';
import { renderStatistics } from './ui-render-statistics.js';
import { showToast, showTrainingCompleteAnimation } from './ui-render-notifications.js';
import { formatNumber, formatTime } from '../utils/format.js';
import { safeExecute } from '../utils/error-boundary.js';

// Re-export all functions for backwards compatibility
export {
    renderStatsBar,
    renderBuildings,
    renderModels,
    renderTrainingStatus,
    renderResearch,
    renderAchievements,
    renderStatistics,
    showToast,
    showTrainingCompleteAnimation,
    formatNumber,
    formatTime
};

const panelRenderers = {
    'tab-infrastructure': [['renderBuildings', renderBuildings]],
    'tab-training': [['renderModels', renderModels], ['renderTrainingStatus', renderTrainingStatus]],
    'tab-research': [['renderResearch', renderResearch]],
    'tab-achievements': [['renderAchievements', renderAchievements]],
    'tab-statistics': [['renderStatistics', renderStatistics]]
};

// Without a tab, populate every panel (e.g. at startup).
export function renderAll(gameState, activeTab) {
    if (activeTab && activeTab !== 'tab-training') stopTrainingAnimations();
    const renderers = activeTab ? panelRenderers[activeTab] ?? [] : Object.values(panelRenderers).flat();
    safeExecute(() => renderStatsBar(gameState), 'renderStatsBar', { log: true, notify: false });
    for (const [name, render] of renderers) {
        safeExecute(() => render(gameState), name, { log: true, notify: false });
    }
}
