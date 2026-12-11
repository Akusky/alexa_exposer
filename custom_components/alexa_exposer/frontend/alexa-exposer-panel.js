/* Alexa Exposer - pannello per scegliere le entità esposte ad Alexa.
 * Web component senza build: usa le variabili CSS del tema di Home Assistant. */

const VERSION = "0.3.1";

const STYLE = `
  :host { display: block; height: 100%; background: var(--primary-background-color); color: var(--primary-text-color); font-family: var(--paper-font-body1_-_font-family, Roboto, sans-serif); }
  * { box-sizing: border-box; }
  .wrap { display: flex; flex-direction: column; height: 100%; }
  .bar { display: flex; align-items: center; gap: 8px; padding: 0 16px; height: 56px; flex: none; background: var(--app-header-background-color, var(--primary-color)); color: var(--app-header-text-color, #fff); }
  .bar h1 { font-size: 20px; font-weight: 400; margin: 0; flex: 1; }
  .bar .ver { font-size: 12px; opacity: .7; }
  .bar .total { font-size: 14px; opacity: .85; }
  .tools { flex: none; display: grid; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--divider-color); grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); }
  .tools .search { grid-column: 1 / -1; }
  input[type=search], select { width: 100%; height: 40px; padding: 0 10px; font: inherit; color: inherit; background: var(--card-background-color, var(--primary-background-color)); border: 1px solid var(--divider-color); border-radius: 8px; }
  input:focus-visible, select:focus-visible, button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 1px; }
  .dom { grid-column: 1 / -1; font-size: 14px; }
  .dom summary { cursor: pointer; padding: 6px 0; }
  .chips { display: flex; flex-wrap: wrap; gap: 6px 14px; padding: 6px 0 4px; }
  .chips label { display: inline-flex; gap: 6px; align-items: center; cursor: pointer; }
  .chips small { color: var(--secondary-text-color); }
  .opts { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; font-size: 14px; }
  .opts label { display: inline-flex; gap: 6px; align-items: center; cursor: pointer; }
  .opts .spacer { flex: 1; }
  button { font: inherit; height: 36px; padding: 0 14px; border-radius: 8px; cursor: pointer; border: 1px solid var(--divider-color); background: transparent; color: var(--primary-text-color); }
  button.primary { background: var(--primary-color); border-color: var(--primary-color); color: var(--text-primary-color, #fff); }
  button:disabled { opacity: .45; cursor: default; }
  .note { flex: none; padding: 8px 16px; font-size: 13px; color: var(--secondary-text-color); border-bottom: 1px solid var(--divider-color); }
  .list { flex: 1; overflow-y: auto; }
  .row { display: grid; grid-template-columns: 28px 1fr auto; gap: 4px 12px; align-items: center; padding: 8px 16px; border-bottom: 1px solid var(--divider-color); cursor: pointer; }
  .row:hover { background: var(--secondary-background-color); }
  .row.on { background: color-mix(in srgb, var(--primary-color) 10%, transparent); }
  .row input { width: 18px; height: 18px; margin: 0; }
  .name { font-size: 15px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .eid { font-size: 12px; color: var(--secondary-text-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .meta { text-align: right; font-size: 12px; color: var(--secondary-text-color); line-height: 1.4; }
  .row.hidden-ent .name, .row.unsupported .name { opacity: .55; }
  .tag { display: inline-block; font-size: 11px; padding: 0 6px; margin-left: 6px; border: 1px solid var(--divider-color); border-radius: 6px; color: var(--secondary-text-color); }
  .tag.warn { color: var(--error-color); border-color: var(--error-color); }
  .empty { padding: 32px 16px; text-align: center; color: var(--secondary-text-color); }
  footer { flex: none; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; padding: 10px 16px; border-top: 1px solid var(--divider-color); background: var(--card-background-color, var(--primary-background-color)); padding-bottom: max(10px, env(safe-area-inset-bottom)); }
  footer .status { flex: 1 1 220px; font-size: 14px; }
  footer .status.err { color: var(--error-color); }
  footer .status.ok { color: var(--success-color, var(--primary-text-color)); }
  @media (max-width: 600px) { .meta { display: none; } }
`;

class AlexaExposerPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._loaded = false;
    this._entities = [];
    this._selected = new Set();
    this._initial = new Set();
    this._file = "alexa_filter.yaml";
    this._f = { q: "", domain: "", area: "", platform: "", state: "all", supportedOnly: true };
    this._busy = false;
    this._excluded = new Set();
    this._initialExcluded = new Set();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._menu) this._menu.hass = hass;
    if (!this._loaded) {
      this._loaded = true;
      this._build();
      this._load();
    }
  }

  set narrow(v) {
    this._narrow = v;
    if (this._menu) this._menu.narrow = v;
  }

  set panel(_v) {}
  set route(_v) {}

  /* ---------- dati ---------- */

  async _load() {
    this._setStatus("Carico le entità…");
    try {
      const res = await this._hass.callWS({ type: "alexa_exposer/list" });
      this._entities = res.entities;
      this._file = res.file;
      this._renderNote(res.legacy);
      this._excluded = new Set(res.excluded_domains || []);
      this._initialExcluded = new Set(this._excluded);
      this._selected = new Set(
        res.entities.filter((e) => e.exposed && !this._excluded.has(e.domain)).map((e) => e.entity_id)
      );
      this._initial = new Set(this._selected);
      this._fillSelects();
      this._fillDomains();
      this._renderList();
      this._setStatus("");
    } catch (err) {
      this._setStatus(`Errore nel caricamento: ${err.message || err.code || err}`, "err");
    }
  }

  async _save() {
    if (this._busy) return false;
    this._busy = true;
    this._updateFooter();
    try {
      const ids = [...this._selected];
      const res = await this._hass.callWS({ type: "alexa_exposer/save", entity_ids: ids, excluded_domains: [...this._excluded] });
      this._initial = new Set(this._selected);
      this._initialExcluded = new Set(this._excluded);
      this._renderNote(false);
      this._setStatus(
        `Salvate ${res.count} entità in ${res.file}. Riavvia Home Assistant per applicarle, poi di' ad Alexa: «scopri dispositivi».`,
        "ok"
      );
      return true;
    } catch (err) {
      this._setStatus(`Salvataggio non riuscito: ${err.message || err.code || err}`, "err");
      return false;
    } finally {
      this._busy = false;
      this._updateFooter();
    }
  }

  async _saveAndRestart() {
    if (!confirm("Salvare e riavviare Home Assistant ora?")) return;
    if (!(await this._save())) return;
    try {
      this._setStatus("Controllo la configurazione…");
      await this._hass.callService("homeassistant", "check_config");
      this._setStatus("Configurazione valida. Riavvio in corso…", "ok");
      await this._hass.callService("homeassistant", "restart");
    } catch (err) {
      this._setStatus(`Riavvio annullato, la configurazione non è valida: ${err.message || err}`, "err");
    }
  }

  /* ---------- costruzione UI ---------- */

  _build() {
    const root = this.shadowRoot;
    root.innerHTML = `<style>${STYLE}</style>
      <div class="wrap">
        <div class="bar">
          <ha-menu-button></ha-menu-button>
          <h1>Entità esposte ad Alexa</h1>
          <span class="ver">v${VERSION}</span>
          <span class="total"></span>
        </div>
        <div class="tools">
          <input class="search" type="search" placeholder="Cerca per nome, entity ID, stanza, dispositivo" aria-label="Cerca">
          <select data-f="domain" aria-label="Dominio"></select>
          <select data-f="area" aria-label="Stanza"></select>
          <select data-f="platform" aria-label="Integrazione"></select>
          <select data-f="state" aria-label="Stato">
            <option value="all">Tutte</option>
            <option value="on">Solo esposte</option>
            <option value="off">Solo non esposte</option>
          </select>
          <details class="dom">
            <summary>Domini esclusi (<span class="ndom">0</span>)</summary>
            <div class="chips"></div>
          </details>
          <div class="opts">
            <label><input type="checkbox" class="supported" checked> Solo domini supportati da Alexa</label>
            <span class="spacer"></span>
            <button class="sel-all">Seleziona visibili</button>
            <button class="sel-none">Deseleziona visibili</button>
          </div>
        </div>
        <div class="note" hidden></div>
        <div class="list" role="list"></div>
        <footer>
          <span class="status" role="status" aria-live="polite"></span>
          <button class="reset">Annulla modifiche</button>
          <button class="save primary">Salva</button>
          <button class="save-restart">Salva e riavvia</button>
        </footer>
      </div>`;

    this._menu = root.querySelector("ha-menu-button");
    if (this._menu) {
      this._menu.hass = this._hass;
      this._menu.narrow = this._narrow;
    }

    const $ = (s) => root.querySelector(s);
    this._list = $(".list");
    this._status = $(".status");
    this._total = $(".total");
    this._note = $(".note");

    let timer;
    $(".search").addEventListener("input", (e) => {
      clearTimeout(timer);
      timer = setTimeout(() => { this._f.q = e.target.value.trim().toLowerCase(); this._renderList(); }, 150);
    });
    root.querySelectorAll("select[data-f]").forEach((sel) =>
      sel.addEventListener("change", (e) => { this._f[e.target.dataset.f] = e.target.value; this._renderList(); })
    );
    $(".supported").addEventListener("change", (e) => { this._f.supportedOnly = e.target.checked; this._renderList(); });

    $(".sel-all").addEventListener("click", () => this._bulk(true));
    $(".sel-none").addEventListener("click", () => this._bulk(false));
    $(".reset").addEventListener("click", () => {
      this._selected = new Set(this._initial);
      this._excluded = new Set(this._initialExcluded);
      this._fillDomains();
      this._setStatus("");
      this._renderList();
    });
    $(".save").addEventListener("click", () => this._save());
    $(".save-restart").addEventListener("click", () => this._saveAndRestart());

    this._list.addEventListener("click", (e) => {
      const row = e.target.closest(".row");
      if (!row) return;
      const box = row.querySelector("input");
      if (e.target !== box) box.checked = !box.checked;
      const id = row.dataset.id;
      box.checked ? this._selected.add(id) : this._selected.delete(id);
      row.classList.toggle("on", box.checked);
      this._updateFooter();
      if (this._f.state !== "all") this._renderList();
    });

    this._updateFooter();
  }

  _fillSelects() {
    const fill = (key, label, values) => {
      const sel = this.shadowRoot.querySelector(`select[data-f="${key}"]`);
      sel.replaceChildren();
      const first = document.createElement("option");
      first.value = "";
      first.textContent = label;
      sel.appendChild(first);
      [...values].sort((a, b) => a.localeCompare(b)).forEach((v) => {
        const o = document.createElement("option");
        o.value = v;
        o.textContent = v;
        sel.appendChild(o);
      });
    };
    const uniq = (k) => new Set(this._entities.map((e) => e[k]).filter(Boolean));
    fill("domain", "Tutti i domini", uniq("domain"));
    fill("area", "Tutte le stanze", uniq("area"));
    fill("platform", "Tutte le integrazioni", uniq("platform"));
  }

  /* ---------- lista ---------- */

  _visible() {
    const f = this._f;
    return this._entities
      .filter((e) => {
        if (this._excluded.has(e.domain)) return false;
        if (f.supportedOnly && !e.supported) return false;
        if (f.domain && e.domain !== f.domain) return false;
        if (f.area && e.area !== f.area) return false;
        if (f.platform && e.platform !== f.platform) return false;
        const on = this._selected.has(e.entity_id);
        if (f.state === "on" && !on) return false;
        if (f.state === "off" && on) return false;
        if (f.q) {
          const hay = `${e.name} ${e.entity_id} ${e.area || ""} ${e.device || ""} ${e.platform || ""}`.toLowerCase();
          if (!hay.includes(f.q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.entity_id.localeCompare(b.entity_id));
  }

  _renderList() {
    const items = this._visible();
    this._list.replaceChildren();
    if (!items.length) {
      const d = document.createElement("div");
      d.className = "empty";
      d.textContent = "Nessuna entità corrisponde ai filtri.";
      this._list.appendChild(d);
    }
    const frag = document.createDocumentFragment();
    for (const e of items) {
      const on = this._selected.has(e.entity_id);
      const row = document.createElement("div");
      row.className = "row" + (on ? " on" : "") + (e.hidden ? " hidden-ent" : "") + (e.supported ? "" : " unsupported");
      row.dataset.id = e.entity_id;
      row.setAttribute("role", "listitem");

      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = on;
      box.setAttribute("aria-label", `Esponi ${e.name} ad Alexa`);

      const main = document.createElement("div");
      const name = document.createElement("div");
      name.className = "name";
      name.textContent = e.name;
      if (e.hidden) name.appendChild(this._tag("nascosta"));
      if (e.missing) name.appendChild(this._tag("non più presente", true));
      if (!e.supported) name.appendChild(this._tag("non supportata"));
      const eid = document.createElement("div");
      eid.className = "eid";
      eid.textContent = e.entity_id;
      main.append(name, eid);

      const meta = document.createElement("div");
      meta.className = "meta";
      [e.area, e.device, e.platform].filter(Boolean).forEach((t) => {
        const s = document.createElement("div");
        s.textContent = t;
        meta.appendChild(s);
      });

      row.append(box, main, meta);
      frag.appendChild(row);
    }
    this._list.appendChild(frag);
    this._updateFooter();
  }

  _tag(text, warn) {
    const t = document.createElement("span");
    t.className = "tag" + (warn ? " warn" : "");
    t.textContent = text;
    return t;
  }

  _bulk(on) {
    for (const e of this._visible()) on ? this._selected.add(e.entity_id) : this._selected.delete(e.entity_id);
    this._renderList();
  }

  /* ---------- stato ---------- */

  _dirty() {
    const differs = (a, b) => a.size !== b.size || [...a].some((x) => !b.has(x));
    return differs(this._selected, this._initial) || differs(this._excluded, this._initialExcluded);
  }

  _setStatus(text, kind) {
    if (!this._status) return;
    this._status.textContent = text;
    this._status.className = "status" + (kind ? " " + kind : "");
  }

  _renderNote(legacy) {
    if (!this._note) return;
    this._note.hidden = !legacy;
    if (legacy) {
      this._note.textContent =
        "Il file contiene ancora regole di dominio o esclusioni. Qui vedi ciò che è esposto adesso: salvando, il file diventa un semplice elenco delle entità spuntate e le regole vengono eliminate.";
    }
  }

  _fillDomains() {
    const box = this.shadowRoot.querySelector(".chips");
    if (!box) return;
    box.replaceChildren();
    const counts = new Map();
    for (const e of this._entities) counts.set(e.domain, (counts.get(e.domain) || 0) + 1);
    [...counts.keys()].sort((a, b) => a.localeCompare(b)).forEach((dom) => {
      const label = document.createElement("label");
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = this._excluded.has(dom);
      cb.addEventListener("change", () => {
        if (cb.checked) {
          this._excluded.add(dom);
          for (const e of this._entities) if (e.domain === dom) this._selected.delete(e.entity_id);
        } else {
          this._excluded.delete(dom);
        }
        this._renderList();
        this._updateDomCount();
      });
      const small = document.createElement("small");
      small.textContent = `(${counts.get(dom)})`;
      label.append(cb, document.createTextNode(` ${dom} `), small);
      box.appendChild(label);
    });
    this._updateDomCount();
  }

  _updateDomCount() {
    const n = this.shadowRoot.querySelector(".ndom");
    if (n) n.textContent = String(this._excluded.size);
  }

  _updateFooter() {
    const q = (s) => this.shadowRoot.querySelector(s);
    if (!q(".save")) return;
    const dirty = this._dirty();
    q(".save").disabled = !dirty || this._busy;
    q(".save-restart").disabled = !dirty || this._busy;
    q(".reset").disabled = !dirty || this._busy;
    this._total.textContent = `${this._selected.size} esposte`;
  }
}

customElements.define("alexa-exposer-panel", AlexaExposerPanel);
