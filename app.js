const data = window.RESEARCH_DATA || { reports: [], workspaces: [] };
let state = { query: '', tag: '', sort: 'date-desc', selected: data.reports[0]?.id };

const $ = (id) => document.getElementById(id);
const fmt = new Intl.NumberFormat('ko-KR');

function escapeHtml(s='') { return s.replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function domains(links){ return links.map(u => { try { return new URL(u).hostname.replace(/^www\./,''); } catch { return ''; } }).filter(Boolean); }
function allText(r){ return [r.title,r.summary,r.meta,...r.questions,...r.findings,r.content].join(' ').toLowerCase(); }
function highlight(s){
  const q = state.query.trim();
  const safe = escapeHtml(s || '');
  if(!q) return safe;
  return safe.replace(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')})`, 'gi'), '<mark>$1</mark>');
}
function markdown(md){
  let html = escapeHtml(md)
    .replace(/^# (.*)$/gm,'<h1>$1</h1>')
    .replace(/^## (.*)$/gm,'<h2>$1</h2>')
    .replace(/^### (.*)$/gm,'<h3>$1</h3>')
    .replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>')
    .replace(/`([^`]+)`/g,'<code>$1</code>')
    .replace(/(https?:\/\/[^\s<]+)/g,'<a href="$1" target="_blank" rel="noreferrer">$1</a>')
    .replace(/\n/g,'<br>');
  return html;
}

function filtered(){
  let rows = [...data.reports];
  if(state.query) rows = rows.filter(r => allText(r).includes(state.query.toLowerCase()));
  if(state.tag) rows = rows.filter(r => r.tags.includes(state.tag));
  const score = r => r.confidence['고신뢰'] || 0;
  rows.sort((a,b)=>{
    if(state.sort==='title-asc') return a.title.localeCompare(b.title,'ko');
    if(state.sort==='words-desc') return b.wordCount-a.wordCount;
    if(state.sort==='confidence-desc') return score(b)-score(a);
    return (b.date||'').localeCompare(a.date||'') || b.title.localeCompare(a.title,'ko');
  });
  return rows;
}

function renderStats(){
  const reports = data.reports;
  const links = reports.flatMap(r=>r.links);
  const high = reports.reduce((s,r)=>s+(r.confidence['고신뢰']||0),0);
  $('generatedAt').textContent = (data.generatedAt || '').replace('T',' ');
  $('stats').innerHTML = [
    [`${fmt.format(reports.length)}`, '종합 리서치 보고서'],
    [`${fmt.format(reports.reduce((s,r)=>s+r.wordCount,0))}`, '총 단어 수'],
    [`${fmt.format(new Set(domains(links)).size)}`, '참조 도메인'],
    [`${fmt.format(high)}`, '고신뢰 근거 표시']
  ].map(([n,l])=>`<article class="stat"><b>${n}</b><span>${l}</span></article>`).join('');
}

function renderFilters(){
  const tags = [...new Set(data.reports.flatMap(r=>r.tags))].sort((a,b)=>a.localeCompare(b,'ko'));
  $('tagFilter').innerHTML = '<option value="">모든 태그</option>' + tags.map(t=>`<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
  $('tagCloud').innerHTML = tags.map(t=>`<button class="tag" data-tag="${escapeHtml(t)}">#${escapeHtml(t)} <small>${data.reports.filter(r=>r.tags.includes(t)).length}</small></button>`).join('');
  $('tagCloud').onclick = e => { const b=e.target.closest('[data-tag]'); if(b){ state.tag=b.dataset.tag; $('tagFilter').value=state.tag; render(); } };
}

function renderList(){
  const rows = filtered();
  $('resultCount').textContent = rows.length;
  if(rows.length && !rows.find(r=>r.id===state.selected)) state.selected = rows[0].id;
  $('reportList').innerHTML = rows.map(r=>`
    <button class="report-card ${r.id===state.selected?'active':''}" data-id="${r.id}">
      <div class="meta-row"><span>${r.date}</span><span>·</span><span>${fmt.format(r.wordCount)} words</span></div>
      <h3>${highlight(r.title)}</h3>
      <div class="meta-row">${r.tags.slice(0,5).map(t=>`<span class="pill">#${escapeHtml(t)}</span>`).join('')}</div>
    </button>`).join('') || '<div class="empty">검색 결과가 없습니다.</div>';
  $('reportList').onclick = e => { const b=e.target.closest('[data-id]'); if(b){ state.selected=b.dataset.id; render(); } };
}

function renderDetail(){
  const r = data.reports.find(x=>x.id===state.selected);
  if(!r){ $('detailPanel').innerHTML='<div class="empty">보고서를 선택하세요.</div>'; return; }
  const maxConf = Math.max(1, ...Object.values(r.confidence));
  $('detailPanel').innerHTML = `<article class="detail">
    <div class="meta-row"><span class="pill">${r.date}</span><span class="pill">${fmt.format(r.charCount)} chars</span><span class="pill">${r.links.length} sources</span></div>
    <h2>${highlight(r.title)}</h2>
    <p class="summary">${highlight(r.summary)}</p>
    <div class="actions"><a class="button" href="${r.file}" target="_blank">원문 Markdown 열기</a><a class="button secondary" download href="${r.file}">다운로드</a></div>
    <div class="confidence">${Object.entries(r.confidence).map(([k,v])=>`<div class="conf"><strong>${k}</strong><div>${v}</div><div class="bar"><i style="width:${(v/maxConf)*100}%"></i></div></div>`).join('')}</div>
    <div class="section"><h3>핵심 질문</h3><ol>${r.questions.map(q=>`<li>${highlight(q)}</li>`).join('') || '<li>추출된 질문 없음</li>'}</ol></div>
    <div class="section"><h3>주요 발견 / 섹션</h3><ul class="findings">${r.findings.map(f=>`<li>${highlight(f)}</li>`).join('')}</ul></div>
    <div class="section"><h3>본문 미리보기</h3><div class="markdown">${markdown(r.content.slice(0,9000))}${r.content.length>9000?'<br><br>…':''}</div></div>
  </article>`;
}

function renderDomains(){
  const count = {};
  data.reports.flatMap(r=>domains(r.links)).forEach(d=>count[d]=(count[d]||0)+1);
  $('domainList').innerHTML = Object.entries(count).sort((a,b)=>b[1]-a[1]).slice(0,18)
    .map(([d,c])=>`<div class="domain"><strong>${escapeHtml(d)}</strong><span>${c}</span></div>`).join('');
}
function renderWorkspaces(){
  $('workspaceList').innerHTML = data.workspaces.map(w=>`<div class="workspace"><h3>${escapeHtml(w.dir)}</h3>${w.files.map(f=>`<a href="${f.file}" target="_blank">${escapeHtml(f.name)} · ${fmt.format(f.chars)} chars</a>`).join('')}</div>`).join('');
}
function render(){ renderStats(); renderList(); renderDetail(); renderDomains(); renderWorkspaces(); }

$('searchInput').addEventListener('input', e=>{ state.query=e.target.value.trim(); render(); });
$('tagFilter').addEventListener('change', e=>{ state.tag=e.target.value; render(); });
$('sortSelect').addEventListener('change', e=>{ state.sort=e.target.value; render(); });
renderFilters();
render();
