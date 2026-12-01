// Empresas: the list of verdicts, one ficha per company (from python -m equity lista) and the valuation assumptions.
const CO = D.companies || [];
const VERDICT_TONE = {comprar: 'good', mantener: 'warn', vender: 'bad'};
const LIGHT_LABEL = {good: 'sana', warn: 'vigilar', bad: 'en rojo'};
const money = v => v == null ? '—' : v.toLocaleString('es-MX', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const signed = v => v == null ? '—' : (v >= 0 ? '+' : '') + (v * 100).toFixed(1) + '%';
const verdictPill = v => `<span class="verdict ${VERDICT_TONE[v]}">${esc(v)}</span>`;
const lightDot = l => `<span class="light ${l}" title="Calidad contable: ${LIGHT_LABEL[l]}"></span>${LIGHT_LABEL[l]}`;

// Bear-to-bull bar with the base value (dot) and today's price (white line), on one scale per row.
function miniRange(c) {
  const s = c.scenarios, lo = Math.min(s.bajista ?? c.value, c.price) * 0.9, hi = Math.max(s.alcista ?? c.value, c.price) * 1.05;
  const at = v => ((v - lo) / (hi - lo) * 100).toFixed(1) + '%';
  return `<div class="range" title="Rango bajista a alcista (barra), valor base (punto) y precio (línea)">` +
    (s.bajista != null && s.alcista != null ? `<div class="bar" style="left:${at(s.bajista)};width:calc(${at(s.alcista)} - ${at(s.bajista)})"></div>` : '') +
    `<div class="mk now" style="left:${at(c.price)}"></div><div class="mk ens" style="left:${at(c.value)}"></div></div>`;
}

function list() {
  const head = viewHeader({question: '¿Qué comprar, mantener o vender?', sources: 'SEC EDGAR, Yahoo Finance, supuestos macro propios',
    answer: `${CO.filter(c => c.verdict === 'comprar').length} de ${CO.length} empresas con veredicto de compra; ordenadas por potencial.`});
  const cols = [
    {key: 'name', label: 'Empresa', render: c => `<a href="#empresas/ficha/${esc(c.ticker)}">${esc(c.ticker)}</a> <span class="muted hide-sm">${esc(c.name)}</span>`},
    {key: 'verdict', label: 'Veredicto', render: c => verdictPill(c.verdict)},
    {key: 'price', label: 'Precio', hideSm: true, render: c => money(c.price)},
    {key: 'value', label: 'Valor justo', render: c => money(c.value)},
    {key: 'range', label: 'Rango', hideSm: true, render: miniRange},
    {key: 'upside', label: 'Potencial', render: c => `<span class="${c.upside >= 0 ? 'up' : 'down'}">${signed(c.upside)}</span>`},
    {key: 'quality', label: 'Calidad', hideSm: true, render: c => lightDot(c.quality.light)},
  ];
  return head + denseTable({columns: cols, rows: CO, keyColumn: 'name',
    note: 'Valor justo: DCF base con los supuestos macro de hoy. Comprar exige un potencial mayor al margen de seguridad de cada empresa, que crece con su rango; con calidad contable en rojo no se recomienda comprar. Cifras en la moneda de cada empresa.'});
}

// One horizontal scale: DCF range and base, comparables, analysts' range (comparison only) and the price.
function football(c) {
  const rows = [['DCF bajista – alcista', c.scenarios.bajista, c.scenarios.alcista, c.value, 's1']];
  Object.entries(c.comparables).forEach(([k, v]) => rows.push([`Comparables ${k}`, null, null, v, 's3']));
  if (c.consensus && c.consensus.median) rows.push(['Analistas (12 meses)', c.consensus.low, c.consensus.high, c.consensus.median, 's5']);
  const vals = rows.flatMap(r => r.slice(1, 4)).concat(c.price).filter(v => v != null && isFinite(v) && v > 0);
  const lo = Math.min(...vals) * 0.85, hi = Math.max(...vals) * 1.08;
  const narrow = innerWidth < 600, W = narrow ? 360 : 640, L = narrow ? 122 : 150, R = 16;  // phones: a narrower canvas keeps labels legible
  const rowH = 34, top = 26, H = top + rows.length * rowH + 22;
  const X = v => L + (v - lo) / (hi - lo) * (W - L - R);
  let s = `<line x1="${X(c.price)}" y1="${top - 10}" x2="${X(c.price)}" y2="${H - 18}" stroke="${C.ink}" stroke-width="1.5" stroke-dasharray="3 3"/>` +
    `<text x="${X(c.price)}" y="${top - 14}" text-anchor="middle" fill="${C.ink}" font-size="11">precio ${money(c.price)}</text>`;
  rows.forEach(([label, a, b, mid, col], i) => {
    const y = top + i * rowH + rowH / 2;
    s += `<text x="0" y="${y + 4}" fill="${C.ink2}" font-size="12">${esc(label)}</text>`;
    if (a != null && b != null) s += `<rect class="ffbar" x="${X(a)}" y="${y - 5}" width="${Math.max(2, X(b) - X(a))}" height="10" rx="5" fill="${C[col]}" opacity=".45"><title>${money(a)} a ${money(b)}</title></rect>`;
    if (mid != null) s += `<circle cx="${X(mid)}" cy="${y}" r="6" fill="${C[col]}" stroke="${C.card}" stroke-width="2"><title>${esc(label)}: ${money(mid)}</title></circle>` +
      `<text x="${X(mid)}" y="${y - 10}" text-anchor="middle" fill="${C.ink2}" font-size="10.5">${money(mid)}</text>`;
  });
  return `<div class="card"><h3>Valor por acción según cada método</h3><p class="note">El consenso de analistas se muestra solo para comparar; no entra al modelo.</p>` +
    `<svg class="ff" viewBox="0 0 ${W} ${H}" role="img" aria-label="Valor por acción de ${esc(c.name)} por método contra el precio">${s}</svg></div>`;
}

const qualityCard = q => denseTable({columns: [{key: 'k', label: 'Señal'}, {key: 'v', label: 'Valor'}, {key: 'ok', label: 'Bien si', hideSm: true}],
  keyColumn: 'v', note: q.concerns.length ? 'A vigilar: ' + esc(q.concerns.join('; ')) + '.' : 'Ninguna señal fuera de rango.',
  rows: [{k: 'Piotroski F', v: `${q.piotroski} de ${q.piotroski_tests}`, ok: '6 o más'},
    {k: "Altman Z''", v: q.altman_z2 == null ? '—' : q.altman_z2.toFixed(2), ok: 'más de 2.6'},
    {k: 'Devengos / activos', v: q.accruals == null ? '—' : pct(q.accruals), ok: 'menos de 5%'},
    {k: 'Flujo libre / utilidad', v: q.cash_conversion == null ? '—' : pct(q.cash_conversion), ok: 'más de 60%'},
    {k: 'Deuda neta / EBITDA', v: q.net_debt_ebitda == null ? '—' : q.net_debt_ebitda.toFixed(1) + 'x', ok: 'menos de 3x'}]});

function ficha(c) {
  const head = viewHeader({question: `¿Comprar, mantener o vender ${c.name}?`, asOf: c.as_of,
    sources: (c.market === 'US' ? 'SEC EDGAR' : 'Yahoo Finance') + `, precios Yahoo Finance${c.ttm_end ? ', últimos doce meses al ' + c.ttm_end : ''}`,
    answer: `${c.verdict.toUpperCase()}: valor justo ${money(c.value)} contra precio ${money(c.price)} (${signed(c.upside)}).`});
  const tiles = kpiStrip([
    {label: 'Veredicto', value: c.verdict, sub: `comprar exige ${(c.margin_required * 100).toFixed(0)}% de potencial`, tone: VERDICT_TONE[c.verdict]},
    {label: 'Valor justo', value: money(c.value), sub: `rango ${money(c.scenarios.bajista)} a ${money(c.scenarios.alcista)} ${c.currency}`},
    {label: 'Potencial', value: signed(c.upside), sub: `precio ${money(c.price)} ${c.currency}`, tone: c.upside >= 0 ? 'good' : 'bad'},
    {label: 'Calidad contable', value: LIGHT_LABEL[c.quality.light], sub: `Piotroski ${c.quality.piotroski} de ${c.quality.piotroski_tests}`, tone: c.quality.light},
  ]);
  const inputs = denseTable({columns: [{key: 'k', label: 'Supuesto'}, {key: 'v', label: 'Valor'}], keyColumn: 'v', rows: [
    {k: 'Crecimiento de ingresos, años 1-5', v: pct(c.growth)}, {k: 'Crecimiento implícito en el precio', v: c.implied_growth == null ? '—' : pct(c.implied_growth)},
    {k: 'Margen operativo', v: pct(c.margin)}, {k: 'WACC', v: pct(c.wacc)}, {k: 'Crecimiento terminal', v: pct(c.terminal_growth)},
    {k: 'Beta', v: c.beta.toFixed(2)}, {k: 'Peso del valor terminal', v: (c.terminal_share * 100).toFixed(0) + '%'}],
    note: crossLink('de dónde salen el WACC y el crecimiento terminal', '#empresas/supuestos')});
  return head + tiles + (c.verdict_note ? flagList([c.verdict_note]) : '') +
    split(why('Tesis', c.thesis), football(c)) +
    split(why('Riesgos', c.risks), `<div class="grid2">${qualityCard(c.quality)}${inputs}</div>`);
}

const tickerFromHash = () => (location.hash.split('/')[2] || '').toUpperCase();
function pick(t) {
  const box = document.getElementById('fichas'); if (!box) return;
  const want = CO.some(c => c.ticker === t) ? t : CO[0].ticker;
  box.querySelectorAll('.ficha').forEach(el => { el.hidden = el.dataset.t !== want; });
  document.getElementById('fsel').value = want;
}
addEventListener('hashchange', () => setTimeout(() => pick(tickerFromHash()), 0));
document.addEventListener('change', ev => { if (ev.target.id === 'fsel') location.hash = '#empresas/ficha/' + ev.target.value; });

AREAS.push({id: 'empresas', name: 'Empresas', views: [
  ...(CO.length ? [
    {id: 'lista', name: 'Lista', render: list},
    {id: 'ficha', name: 'Ficha', render: () => {
      setTimeout(() => pick(tickerFromHash()), 0);
      return `<label class="fsel">Empresa <select id="fsel">${CO.map(c => `<option value="${esc(c.ticker)}">${esc(c.ticker)} · ${esc(c.name)}</option>`).join('')}</select></label>` +
        `<div id="fichas">${CO.map((c, i) => `<div class="ficha" data-t="${esc(c.ticker)}"${i ? ' hidden' : ''}>${ficha(c)}</div>`).join('')}</div>`;
    }},
  ] : []),
  {id: 'supuestos', name: 'Supuestos', render: () => viewHeader({question: '¿Qué supuestos de valuación salen de la macro?', answer: answer('supuestos'), sources: 'lecturas macro propias, Damodaran'}) +
  `  <div class="split">${why('Por qué estos supuestos', D.reasons['Supuestos'].concat(D.reasons['Riesgo']))}
  <div class="card table-wrap"><table><thead><tr><th>Mercado</th><th>Libre de riesgo</th><th>Prima</th><th>Riesgo país</th><th>Infl. esperada</th>
  <th>Crec. terminal</th><th>Costo de capital</th></tr></thead><tbody>` + D.assumptions.map(a => `<tr>
  <td>${esc(a.market)} <span style="color:var(--muted)">${esc(a.currency)}</span></td><td>${pct(a.rf)}</td><td>${pct(a.erp)}</td><td>${pct(a.crp)}</td>
  <td>${pct(a.infl)}</td><td>${pct(a.g)}</td><td class="strong">${pct(a.coe)}</td></tr>`).join('') + `</tbody></table>
  <p class="note" style="margin-top:10px">Costo de capital con beta 1, en moneda local. Libre de riesgo: bono a 10 años de EE.UU.</p></div></div>`},
]});
