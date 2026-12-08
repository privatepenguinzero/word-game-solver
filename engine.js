/* Word Game Solver engine — port of solve.py (Scrabble / NYT Crossplay). No AI, pure search. */
(function (g) {
  const A = 65;
  function mk(groups, extra) {
    const o = {};
    for (const [s, v] of groups) for (const c of s) o[c] = v;
    return Object.assign(o, extra || {});
  }
  const VALUES = {
    scrabble: mk([["AEILNORSTU", 1], ["DG", 2], ["BCMP", 3], ["FHVWY", 4], ["K", 5], ["JX", 8], ["QZ", 10]]),
    crossplay: mk([["AEINORST", 1], ["DLU", 2], ["CHMP", 3], ["BFGY", 4], ["W", 5], ["KV", 6], ["X", 8], ["JQZ", 10]]),
  };
  const BINGO = { scrabble: 50, crossplay: 40 };
  const RACK_SIZE = 7;
  const STANDARD_BONUS = [
    "T..d...T...d..T", ".D...t...t...D.", "..D...d.d...D..", "d..D...d...D..d",
    "....D.....D....", ".t...t...t...t.", "..d...d.d...d..", "T..d...D...d..T",
    "..d...d.d...d..", ".t...t...t...t.", "....D.....D....", "d..D...d...D..d",
    "..D...d.d...D..", ".D...t...t...D.", "T..d...T...d..T",
  ];

  // NYT Crossplay layout, read from real game screenshots (centre square has no bonus)
  const CROSSPLAY_BONUS = [
    "t..T...d...T..t", ".D....t.t....D.", "....d.....d....", "T..d...D...d..T",
    "..d..t...t..d..", "....t..d..t....", ".t...........t.", "d..D.d...d.D..d",
    ".t...........t.", "....t..d..t....", "..d..t...t..d..", "T..d...D...d..T",
    "....d.....d....", ".D....t.t....D.", "t..T...d...T..t",
  ];

  class Dict {
    constructor(list) {
      this.set = new Set();
      this.byLen = [];
      for (let w of list) {
        w = w.trim().toUpperCase();
        if (w.length < 2 || w.length > 15 || !/^[A-Z]+$/.test(w)) continue;
        this.set.add(w);
        (this.byLen[w.length] ||= []).push(w);
      }
      this.idx = [];
      for (let n = 2; n <= 15; n++) {
        const ws = this.byLen[n] || (this.byLen[n] = []);
        const counts = new Int32Array(n * 26);
        for (const w of ws) for (let i = 0; i < n; i++) counts[i * 26 + w.charCodeAt(i) - A]++;
        const arrs = [], fill = new Int32Array(n * 26);
        for (let k = 0; k < n * 26; k++) arrs.push(new Int32Array(counts[k]));
        ws.forEach((w, j) => { for (let i = 0; i < n; i++) { const k = i * 26 + w.charCodeAt(i) - A; arrs[k][fill[k]++] = j; } });
        this.idx[n] = arrs;
      }
      this.size = this.set.size;
    }
    has(w) { return this.set.has(w.toUpperCase()); }
    /* pattern: array of letters or null; returns array of word indices (or null = all) */
    matching(pattern) {
      const n = pattern.length, arrs = this.idx[n];
      const lists = [];
      pattern.forEach((c, i) => { if (c) lists.push(arrs[i * 26 + c.charCodeAt(0) - A]); });
      if (!lists.length) return null;
      lists.sort((a, b) => a.length - b.length);
      let out = lists[0];
      for (let k = 1; k < lists.length && out.length; k++) {
        const b = lists[k], r = [];
        let i = 0, j = 0;
        while (i < out.length && j < b.length) {
          if (out[i] === b[j]) { r.push(out[i]); i++; j++; } else if (out[i] < b[j]) i++; else j++;
        }
        out = r;
      }
      return out;
    }
  }

  const lm = b => (b === "d" ? 2 : b === "t" ? 3 : 1);
  const wm = b => (b === "D" ? 2 : b === "T" ? 3 : 1);

  /* board: array of 15 strings/arrays ('.' empty, A-Z tile, a-z blank tile); bonus same shape */
  function solve(board, bonus, rack, game, dict, top = 10) {
    const R = board.length, C = board[0].length;
    const values = VALUES[game], bingo = BINGO[game];
    rack = rack.toUpperCase().replace(/[^A-Z?]/g, "");
    const rc = new Int32Array(26);
    let blanks = 0;
    for (const ch of rack) ch === "?" ? blanks++ : rc[ch.charCodeAt(0) - A]++;
    const nRack = rack.length;
    const at = (r, c) => board[r][c];
    const occ = (r, c) => r >= 0 && r < R && c >= 0 && c < C && at(r, c) !== ".";
    let empty = true;
    for (let r = 0; r < R && empty; r++) for (let c = 0; c < C; c++) if (occ(r, c)) { empty = false; break; }
    const center = [R >> 1, C >> 1];
    const crossCache = new Map();
    const plays = [];
    const need = new Int32Array(26);

    function cross(r, c, horizontal, ch) {
      // perpendicular word through (r,c) if ch is placed there
      const key = (r * C + c) * 2 + (horizontal ? 1 : 0) + ":" + ch;
      if (crossCache.has(key)) return crossCache.get(key);
      const dr = horizontal ? 1 : 0, dc = horizontal ? 0 : 1;
      let before = "", after = "", sum = 0, rr = r - dr, cc = c - dc;
      while (occ(rr, cc)) { const x = at(rr, cc); before = x + before; sum += x === x.toLowerCase() ? 0 : values[x]; rr -= dr; cc -= dc; }
      rr = r + dr; cc = c + dc;
      while (occ(rr, cc)) { const x = at(rr, cc); after += x; sum += x === x.toLowerCase() ? 0 : values[x]; rr += dr; cc += dc; }
      let res;
      if (!before && !after) res = { none: true };
      else { const w = (before + ch + after).toUpperCase(); res = { word: w, ok: dict.set.has(w), base: sum }; }
      crossCache.set(key, res);
      return res;
    }

    function tryLine(cells, horizontal) {
      const L = cells.length;
      const letters = cells.map(([r, c]) => at(r, c));
      for (let s = 0; s < L; s++) {
        if (s > 0 && letters[s - 1] !== ".") continue;
        for (let e = s + 2; e <= L; e++) {
          if (e < L && letters[e] !== ".") continue;
          const open = [];
          for (let i = s; i < e; i++) if (letters[i] === ".") open.push(i);
          if (!open.length || open.length > nRack) continue;
          let touches = false;
          if (empty) {
            for (let i = s; i < e; i++) if (cells[i][0] === center[0] && cells[i][1] === center[1]) touches = true;
          } else {
            for (let i = s; i < e && !touches; i++) {
              if (letters[i] !== ".") { touches = true; break; }
              const [r, c] = cells[i];
              if (occ(r + 1, c) || occ(r - 1, c) || occ(r, c + 1) || occ(r, c - 1)) touches = true;
            }
          }
          if (!touches) continue;
          const pattern = [];
          for (let i = s; i < e; i++) pattern.push(letters[i] === "." ? null : letters[i].toUpperCase());
          const n = e - s, words = dict.byLen[n];
          const ids = dict.matching(pattern);
          const total = ids ? ids.length : words.length;
          for (let k = 0; k < total; k++) {
            const word = words[ids ? ids[k] : k];
            // rack feasibility
            need.fill(0);
            let missing = 0;
            const miss = [];
            for (const i of open) {
              const x = word.charCodeAt(i - s) - A;
              if (++need[x] > rc[x]) { missing++; miss.push(word[i - s]); if (missing > blanks) break; }
            }
            if (missing > blanks) continue;
            const res = score(cells, s, e, word, open, miss, horizontal);
            if (res) plays.push(res);
          }
        }
      }
    }

    function score(cells, s, e, word, open, blankLetters, horizontal) {
      // blanks go on the cheapest squares for their letter
      const blankPos = new Set();
      const byL = {};
      for (const b of blankLetters) byL[b] = (byL[b] || 0) + 1;
      for (const b in byL) {
        const cands = open.filter(i => word[i - s] === b).map(i => {
          const [r, c] = cells[i];
          return [values[b] * lm(bonus[r][c]), i];
        }).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
        cands.slice(0, byL[b]).forEach(([, i]) => blankPos.add(i));
      }
      let total = 0, mult = 1, crossTotal = 0;
      const crosses = [], placed = [];
      for (let i = s; i < e; i++) {
        const [r, c] = cells[i];
        const ch = word[i - s];
        const ex = at(r, c);
        if (ex !== ".") { total += ex === ex.toLowerCase() ? 0 : values[ex]; continue; }
        const isBlank = blankPos.has(i);
        const v = (isBlank ? 0 : values[ch]) * lm(bonus[r][c]);
        const w = wm(bonus[r][c]);
        total += v; mult *= w;
        const cw = cross(r, c, horizontal, ch);
        if (!cw.none) {
          if (!cw.ok) return null;
          const p = (cw.base + v) * w;
          crossTotal += p;
          crosses.push({ word: cw.word, points: p });
        }
        placed.push({ r, c, ch, blank: isBlank });
      }
      total *= mult;
      const isBingo = open.length === RACK_SIZE;
      if (isBingo) total += bingo;
      const [r0, c0] = cells[s];
      return {
        word, points: total + crossTotal, row: r0, col: c0,
        dir: horizontal ? "across" : "down", tilesUsed: open.length,
        bingo: isBingo, blanksAs: blankLetters, crosses, placed,
      };
    }

    for (let r = 0; r < R; r++) tryLine(Array.from({ length: C }, (_, c) => [r, c]), true);
    for (let c = 0; c < C; c++) tryLine(Array.from({ length: R }, (_, r) => [r, c]), false);

    plays.sort((a, b) => b.points - a.points || b.tilesUsed - a.tilesUsed || (a.word < b.word ? -1 : a.word > b.word ? 1 : 0));
    const seen = new Set(), out = [];
    for (const p of plays) {
      const k = p.word + "|" + p.points + "|" + p.dir;
      if (seen.has(k)) continue;
      seen.add(k);
      // leave = rack minus used tiles
      const left = rack.split("");
      for (const t of p.placed) {
        const j = left.indexOf(t.blank ? "?" : t.ch);
        if (j >= 0) left.splice(j, 1);
      }
      p.leave = left.join("");
      out.push(p);
      if (out.length >= top) break;
    }
    return { plays: out, considered: plays.length };
  }

  g.WGS = { VALUES, BINGO, STANDARD_BONUS, CROSSPLAY_BONUS, Dict, solve };
  if (typeof module !== "undefined") module.exports = g.WGS;
})(typeof window !== "undefined" ? window : globalThis);
