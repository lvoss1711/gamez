// Service Worker nur auf Live-Domain (GitHub Pages) aktivieren, lokal deaktivieren
const isLocalhost = ['localhost', '127.0.0.1'].includes(location.hostname);

if ('serviceWorker' in navigator) {
  if (isLocalhost) {
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      registrations.forEach((reg) => reg.unregister());
    });
  } else {
    navigator.serviceWorker.register('./sw.js').catch(console.error);
  }
}

const STORAGE_KEY = 'spieleblock_state_v1';

// Zentraler App-Zustand (ohne voreingestellte Spieler)
let state = loadState() || {
  players: [],
  activeGame: null,
  scores: {}
};

// Falls alter Speicherstand noch Standard-Spieler hat, sauber abfangen
if (!Array.isArray(state.players)) {
  state.players = [];
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

// Spiel-Definitionen (hier werden Kniffel, Qwixx und frackle erweitert)
const GAMES = {
  kniffel: {
    title: 'Kniffel',
    fields: [
      { id: 'ones', label: '1er' },
      { id: 'twos', label: '2er' },
      { id: 'threes', label: '3er' },
      { id: 'fours', label: '4er' },
      { id: 'fives', label: '5er' },
      { id: 'sixes', label: '6er' },
      { id: 'threeKind', label: 'Dreierpasch' },
      { id: 'fourKind', label: 'Viererpasch' },
      { id: 'fullHouse', label: 'Full House' },
      { id: 'smallStraight', label: 'Kleine Straße' },
      { id: 'largeStraight', label: 'Große Straße' },
      { id: 'kniffel', label: 'Kniffel' },
      { id: 'chance', label: 'Chance' }
    ],
    render(container) {
      if (state.players.length === 0) {
        container.innerHTML = `<div class="card"><p>Noch keine Spieler angelegt. Gehe zurück und füge mindestens einen Spieler hinzu.</p></div>`;
        return;
      }

      const upperIds = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'];
      const lowerIds = ['threeKind', 'fourKind', 'fullHouse', 'smallStraight', 'largeStraight', 'kniffel', 'chance'];
      const table = document.createElement('table');
      table.className = 'score-table';

      // Kopfzeile
      let html = `<thead><tr><th>Kategorie</th>${state.players.map(p => `<th>${escapeHtml(p)}</th>`).join('')}</tr></thead><tbody>`;

      // Oberer Block (1er bis 6er)
      upperIds.forEach(id => {
        const field = this.fields.find(f => f.id === id);
        html += `<tr><td>${field.label}</td>`;
        state.players.forEach((_, pIdx) => {
          const val = state.scores.kniffel?.[pIdx]?.[field.id] ?? '';
          html += `<td><input class="score-input" type="number" min="0" data-player="${pIdx}" data-field="${field.id}" value="${val}" /></td>`;
        });
        html += `</tr>`;
      });

      // Zwischensumme oberer Teil + 35-Punkte-Bonus (ab 63 Punkten)
      html += `<tr style="background: rgba(56, 189, 248, 0.08);"><td><strong>Oberer Teil (ab 63)</strong></td>`;
      state.players.forEach((_, pIdx) => {
        html += `<td id="upper-sum-${pIdx}">0 / 63</td>`;
      });
      html += `</tr>`;

      html += `<tr style="background: rgba(56, 189, 248, 0.08);"><td><strong>Bonus (+35)</strong></td>`;
      state.players.forEach((_, pIdx) => {
        html += `<td id="bonus-${pIdx}">0</td>`;
      });
      html += `</tr>`;

      // Unterer Block
      lowerIds.forEach(id => {
        const field = this.fields.find(f => f.id === id);
        html += `<tr><td>${field.label}</td>`;
        state.players.forEach((_, pIdx) => {
          const val = state.scores.kniffel?.[pIdx]?.[field.id] ?? '';
          html += `<td><input class="score-input" type="number" min="0" data-player="${pIdx}" data-field="${field.id}" value="${val}" /></td>`;
        });
        html += `</tr>`;
      });

      // Zwischensumme unterer Teil
      html += `<tr style="background: rgba(56, 189, 248, 0.08);"><td><strong>Unterer Teil</strong></td>`;
      state.players.forEach((_, pIdx) => {
        html += `<td id="lower-sum-${pIdx}">0</td>`;
      });
      html += `</tr>`;

      // Gesamtzeile
      html += `<tr style="font-weight:bold; background:var(--surface-light)"><td>Gesamt</td>`;
      state.players.forEach((_, pIdx) => {
        html += `<td id="total-${pIdx}">0</td>`;
      });
      html += `</tr></tbody>`;

      table.innerHTML = html;
      container.innerHTML = '';
      container.appendChild(table);

      const updateTotals = () => {
        state.players.forEach((_, pIdx) => {
          const pScores = state.scores.kniffel?.[pIdx] || {};
          const upperSum = upperIds.reduce((sum, id) => sum + (Number(pScores[id]) || 0), 0);
          const lowerSum = lowerIds.reduce((sum, id) => sum + (Number(pScores[id]) || 0), 0);
          const bonus = upperSum >= 63 ? 35 : 0;
          const total = upperSum + bonus + lowerSum;

          document.getElementById(`upper-sum-${pIdx}`).textContent = `${upperSum} / 63`;
          document.getElementById(`bonus-${pIdx}`).textContent = bonus === 35 ? '+35 ✓' : '0';
          document.getElementById(`lower-sum-${pIdx}`).textContent = lowerSum;
          document.getElementById(`total-${pIdx}`).textContent = total;
        });
      };

      table.addEventListener('input', (e) => {
        if (!e.target.matches('.score-input')) return;
        const pIdx = e.target.dataset.player;
        const field = e.target.dataset.field;
        state.scores.kniffel = state.scores.kniffel || {};
        state.scores.kniffel[pIdx] = state.scores.kniffel[pIdx] || {};
        state.scores.kniffel[pIdx][field] = e.target.value === '' ? '' : Number(e.target.value);
        saveState();
        updateTotals();
      });

      updateTotals();
    }
  },

 qwixx: {
    title: 'Qwixx',
    colorOptions: [
      { id: 'red', label: 'Rot', hex: '#EF4444', tint: 'rgba(239, 68, 68, 0.18)' },
      { id: 'pink', label: 'Pink', hex: '#EC4899', tint: 'rgba(236, 72, 153, 0.18)' },
      { id: 'orange', label: 'Orange', hex: '#F97316', tint: 'rgba(249, 115, 22, 0.18)' },
      { id: 'light-pink', label: 'Helles Rosa', hex: '#FBCFE8', tint: 'rgba(251, 207, 232, 0.55)' },
      { id: 'lime', label: 'Hellgrün', hex: '#A3E635', tint: 'rgba(163, 230, 53, 0.24)' },
      { id: 'green', label: 'Grün', hex: '#16A34A', tint: 'rgba(22, 163, 74, 0.18)' },
      { id: 'cyan', label: 'Hellblau', hex: '#0AB5FF', tint: 'rgba(10, 181, 255, 0.2)' },
      { id: 'yellow', label: 'Gelb', hex: '#FACC15', tint: 'rgba(250, 204, 21, 0.28)' },
      { id: 'purple', label: 'Lila', hex: '#9333EA', tint: 'rgba(147, 51, 234, 0.18)' },
      { id: 'royal-blue', label: 'Dunkelblau', hex: '#2563EB', tint: 'rgba(37, 99, 235, 0.18)' }
    ],
    rowDefs: [
      { key: 'row1', defaultColor: 'red', directionLabel: '↑ 2–12', numbers: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
      { key: 'row2', defaultColor: 'yellow', directionLabel: '↑ 2–12', numbers: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
      { key: 'row3', defaultColor: 'green', directionLabel: '↓ 12–2', numbers: [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2] },
      { key: 'row4', defaultColor: 'royal-blue', directionLabel: '↓ 12–2', numbers: [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2] }
    ],
    ensureGameData() {
      state.scores.qwixx = state.scores.qwixx || {};
      if (!state.scores.qwixx.rowColors) {
        state.scores.qwixx.rowColors = {};
        this.rowDefs.forEach(r => {
          state.scores.qwixx.rowColors[r.key] = r.defaultColor;
        });
      }
      return state.scores.qwixx;
    },
    getColorObj(colorId) {
      return this.colorOptions.find(c => c.id === colorId) || this.colorOptions[0];
    },
    trianglePoints(count) {
      return (count * (count + 1)) / 2;
    },
    getPlayerData(pIdx) {
      const gameData = this.ensureGameData();
      gameData.players = gameData.players || {};
      if (!gameData.players[pIdx]) {
        gameData.players[pIdx] = {
          rows: { row1: [], row2: [], row3: [], row4: [] },
          locks: { row1: false, row2: false, row3: false, row4: false },
          penalties: 0
        };
      }
      return gameData.players[pIdx];
    },
    calcPlayerTotal(data) {
      let rowPoints = 0;
      this.rowDefs.forEach(r => {
        const checked = data.rows[r.key] || [];
        const lockCount = data.locks[r.key] ? 1 : 0;
        rowPoints += this.trianglePoints(checked.length + lockCount);
      });
      const penaltyPoints = (data.penalties || 0) * 5;
      return { total: rowPoints - penaltyPoints, rowPoints, penaltyPoints };
    },
    render(container) {
      if (state.players.length === 0) {
        container.innerHTML = `<div class="card"><p>Noch keine Spieler angelegt. Gehe zurück und füge mindestens einen Spieler hinzu.</p></div>`;
        return;
      }

      const gameData = this.ensureGameData();
      container.innerHTML = '';

      // Farbwähler-Karte oben
      const paletteCard = document.createElement('div');
      paletteCard.className = 'qwixx-palette-bar';

      const selectorsHtml = this.rowDefs.map((r, i) => {
        const selectedColorId = gameData.rowColors[r.key] || r.defaultColor;
        const swatchesHtml = this.colorOptions.map(c => {
          const isSelected = c.id === selectedColorId;
          return `<button type="button"
            class="qwixx-swatch ${isSelected ? 'selected' : ''}"
            style="background: ${c.hex};"
            data-row-key="${r.key}"
            data-color-id="${c.id}"
            title="${c.label}"
            aria-label="Reihe ${i + 1} Farbe ${c.label}"></button>`;
        }).join('');

        return `
          <div class="qwixx-row-selector">
            <span class="qwixx-row-label">Reihe ${i + 1} (${r.directionLabel})</span>
            <div class="qwixx-swatches">${swatchesHtml}</div>
          </div>
        `;
      }).join('');

      paletteCard.innerHTML = `
        <p class="qwixx-palette-title">Würfelfarben für die 4 Reihen wählen</p>
        <div class="qwixx-row-selectors">${selectorsHtml}</div>
      `;
      container.appendChild(paletteCard);

      // Spielerblöcke
      state.players.forEach((playerName, pIdx) => {
        const pData = this.getPlayerData(pIdx);
        const summary = this.calcPlayerTotal(pData);

        const card = document.createElement('div');
        card.className = 'qwixx-player-card';

        let rowsHtml = '';
        this.rowDefs.forEach(r => {
          const colorId = gameData.rowColors[r.key] || r.defaultColor;
          const colorObj = this.getColorObj(colorId);
          const checkedNums = pData.rows[r.key] || [];
          const lastCheckedIdx = checkedNums.length
            ? Math.max(...checkedNums.map(n => r.numbers.indexOf(n)))
            : -1;
          const isLocked = Boolean(pData.locks[r.key]);

          const cellsHtml = r.numbers.map((num, idx) => {
            const isChecked = checkedNums.includes(num);
            const isDisabled = !isChecked && idx < lastCheckedIdx;
            return `<button type="button"
              class="qwixx-cell ${isChecked ? 'checked' : ''} ${isDisabled ? 'disabled' : ''}"
              data-player="${pIdx}"
              data-row="${r.key}"
              data-num="${num}"
              ${isDisabled ? 'disabled' : ''}
              aria-label="${colorObj.label} ${num}">${num}</button>`;
          }).join('');

          rowsHtml += `
            <div class="qwixx-row-wrap">
              <div class="qwixx-row" style="background: ${colorObj.tint}; border: 1.5px solid ${colorObj.hex};">
                ${cellsHtml}
                <button type="button"
                  class="qwixx-lock ${isLocked ? 'checked' : ''}"
                  data-player="${pIdx}"
                  data-lock="${r.key}"
                  aria-label="${colorObj.label} Schloss">🔒</button>
              </div>
            </div>
          `;
        });

        const penaltiesHtml = [0, 1, 2, 3].map(i => {
          const active = i < (pData.penalties || 0);
          return `<button type="button"
            class="qwixx-penalty-btn ${active ? 'active' : ''}"
            data-player="${pIdx}"
            data-penalty-index="${i}"
            aria-label="Fehlwurf ${i + 1}">${active ? '✕' : ''}</button>`;
        }).join('');

        card.innerHTML = `
          <div class="qwixx-header">
            <h3>${escapeHtml(playerName)}</h3>
            <span class="qwixx-total-badge">${summary.total} Pkt.</span>
          </div>
          ${rowsHtml}
          <div class="qwixx-footer">
            <div class="qwixx-penalties">
              <span>Fehlwürfe (−5):</span>
              ${penaltiesHtml}
            </div>
            <div class="qwixx-breakdown">
              <span>Reihen: ${summary.rowPoints}</span>
              <span>Strafe: −${summary.penaltyPoints}</span>
            </div>
          </div>
        `;

        container.appendChild(card);
      });

      container.onclick = (e) => {
        const swatch = e.target.closest('.qwixx-swatch');
        if (swatch) {
          const rowKey = swatch.dataset.rowKey;
          const colorId = swatch.dataset.colorId;
          const gData = this.ensureGameData();
          gData.rowColors[rowKey] = colorId;
          saveState();
          this.render(container);
          return;
        }

        const cell = e.target.closest('.qwixx-cell');
        if (cell) {
          const pIdx = Number(cell.dataset.player);
          const rowKey = cell.dataset.row;
          const num = Number(cell.dataset.num);
          const pData = this.getPlayerData(pIdx);
          const rowDef = this.rowDefs.find(r => r.key === rowKey);
          const list = pData.rows[rowKey] || [];

          if (list.includes(num)) {
            const highestIdx = Math.max(...list.map(n => rowDef.numbers.indexOf(n)));
            if (rowDef.numbers.indexOf(num) === highestIdx) {
              pData.rows[rowKey] = list.filter(n => n !== num);
            }
          } else {
            pData.rows[rowKey] = [...list, num];
          }

          saveState();
          this.render(container);
          return;
        }

        const lockBtn = e.target.closest('.qwixx-lock');
        if (lockBtn) {
          const pIdx = Number(lockBtn.dataset.player);
          const rowKey = lockBtn.dataset.lock;
          const pData = this.getPlayerData(pIdx);
          pData.locks[rowKey] = !pData.locks[rowKey];
          saveState();
          this.render(container);
          return;
        }

        const penBtn = e.target.closest('.qwixx-penalty-btn');
        if (penBtn) {
          const pIdx = Number(penBtn.dataset.player);
          const idx = Number(penBtn.dataset.penaltyIndex);
          const pData = this.getPlayerData(pIdx);
          const clickedCount = idx + 1;
          pData.penalties = pData.penalties === clickedCount ? idx : clickedCount;
          saveState();
          this.render(container);
        }
      };
    }
  },

  frackle: {
    title: 'Frackle',
    entryThreshold: 500,
    ensureGameData() {
      state.scores.frackle = state.scores.frackle || {};
      if (typeof state.scores.frackle.goal !== 'number') {
        state.scores.frackle.goal = 10000;
      }
      state.scores.frackle.players = state.scores.frackle.players || {};
      return state.scores.frackle;
    },
    getPlayerData(pIdx) {
      const gameData = this.ensureGameData();
      if (!gameData.players[pIdx]) {
        gameData.players[pIdx] = {
          total: 0,
          turnPoints: 0,
          history: [],
          editingIndex: null
        };
      }
      if (!Array.isArray(gameData.players[pIdx].history)) {
        gameData.players[pIdx].history = [];
      }
      return gameData.players[pIdx];
    },
    recalcTotal(pData) {
      pData.total = (pData.history || []).reduce((sum, entry) => {
        return entry.type === 'bank' ? sum + (Number(entry.points) || 0) : sum;
      }, 0);
    },
    canBankPoints(pData) {
      if (pData.turnPoints <= 0) return false;
      if (pData.total === 0) {
        return pData.turnPoints >= this.entryThreshold;
      }
      return true;
    },
    render(container) {
      if (state.players.length === 0) {
        container.innerHTML = `<div class="card"><p>Noch keine Spieler angelegt. Gehe zurück und füge mindestens einen Spieler hinzu.</p></div>`;
        return;
      }

      const gameData = this.ensureGameData();
      container.innerHTML = '';

      // Zielpunktzahl-Leiste + Hinweis auf Einstiegspunktzahl
      const settingsBar = document.createElement('div');
      settingsBar.className = 'frackle-settings-bar';
      settingsBar.innerHTML = `
        <div>
          <label for="frackle-goal-input"><strong>Zielpunkte:</strong></label>
          
        </div>
        <input id="frackle-goal-input" class="frackle-goal-input" type="number" min="500" step="500" value="${gameData.goal}" />
      `;
      container.appendChild(settingsBar);

      settingsBar.querySelector('#frackle-goal-input').addEventListener('change', (e) => {
        const parsed = Number(e.target.value);
        gameData.goal = parsed > 0 ? parsed : 10000;
        e.target.value = gameData.goal;
        saveState();
        this.render(container);
      });

      // Spieler-Karten
      state.players.forEach((playerName, pIdx) => {
        const pData = this.getPlayerData(pIdx);
        this.recalcTotal(pData);

        const reachedGoal = pData.total >= gameData.goal;
        const needsEntry = pData.total === 0;
        const canBank = this.canBankPoints(pData);
        const missingEntry = Math.max(0, this.entryThreshold - pData.turnPoints);

        const historyItems = (pData.history || []).map((entry, idx) => ({ entry, idx }));
        const visibleHistory = historyItems.slice(-8).reverse();

        const historyHtml = visibleHistory.map(({ entry, idx }) => {
          const isEditing = pData.editingIndex === idx;
          if (entry.type === 'frackle') {
            return `<button type="button"
              class="frackle-pill frackle-pill-btn bust ${isEditing ? 'editing' : ''}"
              data-player="${pIdx}"
              data-edit-index="${idx}"
              title="Eintrag bearbeiten">Frackle</button>`;
          }
          return `<button type="button"
            class="frackle-pill frackle-pill-btn ${isEditing ? 'editing' : ''}"
            data-player="${pIdx}"
            data-edit-index="${idx}"
            title="Eintrag bearbeiten">+${entry.points}</button>`;
        }).join('');

        let editBoxHtml = '';
        if (
          typeof pData.editingIndex === 'number' &&
          pData.history[pData.editingIndex]
        ) {
          const editEntry = pData.history[pData.editingIndex];
          const currentVal = editEntry.type === 'bank' ? editEntry.points : '';
          editBoxHtml = `
            <div class="frackle-edit-box">
              <div class="frackle-edit-header">
                <span>Zug #${pData.editingIndex + 1} korrigieren</span>
                <button type="button" class="btn ghost-sm" data-player="${pIdx}" data-action="close-edit">Schließen</button>
              </div>
              <div class="frackle-edit-controls">
                <input type="number"
                  min="0"
                  step="50"
                  class="frackle-edit-input"
                  id="frackle-edit-val-${pIdx}"
                  placeholder="Punkte..."
                  value="${currentVal}" />
                <button type="button" class="btn bank" data-player="${pIdx}" data-action="save-edit">Speichern</button>
                <button type="button" class="btn frackle-bust" data-player="${pIdx}" data-action="set-edit-frackle">Auf Frackle</button>
                <button type="button" class="btn ghost-sm" data-player="${pIdx}" data-action="delete-edit">Löschen</button>
              </div>
            </div>
          `;
        }

        const card = document.createElement('div');
        card.className = 'frackle-player-card';
        card.innerHTML = `
          <div class="frackle-player-top">
            <h3>${escapeHtml(playerName)}</h3>
            <div class="frackle-score-box">
              <span class="frackle-total-badge ${reachedGoal ? 'winner' : ''}">
                ${pData.total} / ${gameData.goal} Pkt.
              </span>
            </div>
          </div>

          <div class="frackle-turn-banner">
            <span>
              Aktuelle Runde
              ${needsEntry
                ? `<small style="display:block; color:var(--text-muted);">mindestens ${this.entryThreshold} Pkt. zum Einstieg</small>`
                : ''}
            </span>
            <div class="frackle-turn-right">
              <span class="frackle-turn-points">${pData.turnPoints} Pkt.</span>
              <button type="button"
                class="frackle-turn-reset-btn"
                data-player="${pIdx}"
                data-action="clear-turn"
                title="Runde zurücksetzen"
                aria-label="Aktuelle Runde zurücksetzen">↺</button>
            </div>
          </div>

          <div class="frackle-custom-row">
            <input type="number" min="0" step="50" placeholder="Punkte..." id="frackle-custom-${pIdx}" />
            <button type="button"
              class="frackle-add-btn"
              data-player="${pIdx}"
              data-action="add-custom"
              title="Punkte übernehmen"
              aria-label="Punkte übernehmen">+</button>
          </div>

          <div class="frackle-actions-row">
            <button type="button"
              class="btn bank"
              data-player="${pIdx}"
              data-action="bank"
              ${canBank ? '' : 'disabled style="opacity:0.45; cursor:not-allowed;"'}>Punkte sichern</button>
            <button type="button" class="btn frackle-bust" data-player="${pIdx}" data-action="frackle">Frackle!</button>
          </div>

          ${historyHtml ? `<div class="frackle-history">${historyHtml}</div>` : ''}
          ${editBoxHtml}
        `;

        container.appendChild(card);
      });

      container.onclick = (e) => {
        const editPill = e.target.closest('.frackle-pill-btn');
        if (editPill) {
          const pIdx = Number(editPill.dataset.player);
          const editIdx = Number(editPill.dataset.editIndex);
          const pData = this.getPlayerData(pIdx);
          pData.editingIndex = pData.editingIndex === editIdx ? null : editIdx;
          saveState();
          this.render(container);
          return;
        }

        const actionBtn = e.target.closest('[data-action]');
        if (!actionBtn || actionBtn.disabled) return;

        const pIdx = Number(actionBtn.dataset.player);
        const action = actionBtn.dataset.action;
        const pData = this.getPlayerData(pIdx);

        if (action === 'add-custom') {
          const input = container.querySelector(`#frackle-custom-${pIdx}`);
          const val = Number(input?.value);
          if (val > 0) {
            pData.turnPoints += val;
            saveState();
            this.render(container);
          }
          return;
        }

        if (action === 'bank') {
          if (this.canBankPoints(pData)) {
            pData.history.push({ type: 'bank', points: pData.turnPoints });
            pData.turnPoints = 0;
            this.recalcTotal(pData);
            saveState();
            this.render(container);
          }
          return;
        }

        if (action === 'frackle') {
          pData.turnPoints = 0;
          pData.history.push({ type: 'frackle', points: 0 });
          saveState();
          this.render(container);
          return;
        }

        if (action === 'clear-turn') {
          pData.turnPoints = 0;
          saveState();
          this.render(container);
          return;
        }

        if (action === 'close-edit') {
          pData.editingIndex = null;
          saveState();
          this.render(container);
          return;
        }

        if (action === 'save-edit') {
          const idx = pData.editingIndex;
          const input = container.querySelector(`#frackle-edit-val-${pIdx}`);
          const newPts = Number(input?.value);
          if (typeof idx === 'number' && pData.history[idx] && newPts > 0) {
            pData.history[idx] = { type: 'bank', points: newPts };
            pData.editingIndex = null;
            this.recalcTotal(pData);
            saveState();
            this.render(container);
          }
          return;
        }

        if (action === 'set-edit-frackle') {
          const idx = pData.editingIndex;
          if (typeof idx === 'number' && pData.history[idx]) {
            pData.history[idx] = { type: 'frackle', points: 0 };
            pData.editingIndex = null;
            this.recalcTotal(pData);
            saveState();
            this.render(container);
          }
          return;
        }

        if (action === 'delete-edit') {
          const idx = pData.editingIndex;
          if (typeof idx === 'number' && pData.history[idx]) {
            pData.history.splice(idx, 1);
            pData.editingIndex = null;
            this.recalcTotal(pData);
            saveState();
            this.render(container);
          }
        }
      };
    }
  },
};

// DOM-Referenzen & Navigation
const viewHome = document.getElementById('view-home');
const viewGame = document.getElementById('view-game');
const headerTitle = document.getElementById('header-title');
const btnBack = document.getElementById('btn-back');
const btnReset = document.getElementById('btn-reset');
const playerForm = document.getElementById('player-form');
const playerInput = document.getElementById('player-input');
const playerList = document.getElementById('player-list');

function renderPlayers() {
  if (state.players.length === 0) {
    playerList.innerHTML = `<li style="color: var(--text-muted); font-size: 0.9rem;">Noch keine Spieler eingetragen.</li>`;
    return;
  }

  playerList.innerHTML = state.players
    .map((name, idx) => `
      <li class="chip">
        ${escapeHtml(name)}
        <button data-remove="${idx}" aria-label="Entfernen">×</button>
      </li>
    `).join('');
}

playerForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = playerInput.value.trim();
  if (!name) return;
  state.players.push(name);
  playerInput.value = '';
  saveState();
  renderPlayers();
});

playerList.addEventListener('click', (e) => {
  if (!e.target.dataset.remove) return;
  state.players.splice(Number(e.target.dataset.remove), 1);
  saveState();
  renderPlayers();
});

document.querySelectorAll('.game-card').forEach(btn => {
  btn.addEventListener('click', () => openGame(btn.dataset.game));
});

btnBack.addEventListener('click', () => {
  state.activeGame = null;
  saveState();
  renderScreen();
});

btnReset.addEventListener('click', () => {
  if (!state.activeGame) return;
  if (confirm('Aktuellen Spielstand wirklich zurücksetzen?')) {
    delete state.scores[state.activeGame];
    saveState();
    renderScreen();
  }
});

function openGame(gameKey) {
  state.activeGame = gameKey;
  saveState();
  renderScreen();
}

function renderScreen() {
  if (state.activeGame && GAMES[state.activeGame]) {
    const game = GAMES[state.activeGame];
    headerTitle.textContent = game.title;
    viewHome.classList.add('hidden');
    viewGame.classList.remove('hidden');
    btnBack.classList.remove('hidden');
    btnReset.classList.remove('hidden');
    game.render(viewGame);
  } else {
    headerTitle.textContent = 'Spieleblock';
    viewGame.classList.add('hidden');
    viewHome.classList.remove('hidden');
    btnBack.classList.add('hidden');
    btnReset.classList.add('hidden');
    renderPlayers();
  }
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

renderScreen();