const API = 'https://api.tvmaze.com';
const $ = id => document.getElementById(id);
let episodes = [];
let latest = 0;          // ignores replies from older requests
let retryAction = null;

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

function say(message, retry = null) {
  $('status').textContent = message;
  retryAction = retry;
  $('retry').hidden = !retry;
}

async function search(query) {
  const id = ++latest;
  $('results').replaceChildren();
  $('details').hidden = true;
  say('Searching...');
  try {
    const data = await getJSON(`${API}/search/shows?q=${encodeURIComponent(query)}`);
    if (id !== latest) return;
    if (!data.length) return say(`No shows found for "${query}".`);
    say(`${data.length} result(s). Select a show.`);
    data.forEach(({ show }) => {
      const button = document.createElement('button');
      button.type = 'button';
      const year = show.premiered ? show.premiered.slice(0, 4) : 'Year unknown';
      button.textContent = `${show.name} (${year}), ${show.language || 'Language unknown'}, ${show.genres.join('/') || 'No genre listed'}`;
      button.setAttribute('aria-pressed', 'false');
      const img = document.createElement(show.image ? 'img' : 'span');
      if (show.image) { img.src = show.image.medium; img.alt = ''; }
      else { img.textContent = 'No image'; img.className = 'noimg'; }
      button.prepend(img);
      button.onclick = () => select(show, button);
      const li = document.createElement('li');
      li.append(button);
      $('results').append(li);
    });
  } catch (err) {
    if (id === latest) say('Search failed. Check your connection and retry.', () => search(query));
  }
}

async function select(show, button) {
  const id = ++latest;
  document.querySelectorAll('#results button').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
  $('details').hidden = true;
  say('Loading episodes...');
  try {
    const data = await getJSON(`${API}/shows/${show.id}/episodes`);
    if (id !== latest) return;
    episodes = data;
    if (!episodes.length) return say('No episodes are listed for this show.');
    $('show-title').textContent = show.name;
    $('poster').hidden = !show.image;
    if (show.image) $('poster').src = show.image.medium;
    $('poster').alt = `Poster for ${show.name}`;
    $('meta').textContent = `★ Rating: ${show.rating?.average ?? 'none'} · Premiered: ${show.premiered?.slice(0, 4) || 'unknown'} · ${show.genres.join(', ') || 'No genre listed'}`;
    $('hero').style.backgroundImage = show.image
      ? `linear-gradient(90deg, rgba(20,20,27,.97), rgba(20,20,27,.7)), url("${show.image.original}")` : '';
    const doc = new DOMParser().parseFromString(show.summary || '', 'text/html');
    $('summary').textContent = doc.body.textContent || 'No description available.';
    const seasons = [...new Set(episodes.map(e => e.season))];
    $('season').replaceChildren(...seasons.map(n => new Option(`Season ${n}`, n)));
    $('details').hidden = false;
    say(`Loaded ${show.name}.`);
    $('details').scrollIntoView({ behavior: 'smooth' });
    update();
  } catch (err) {
    if (id === latest) say('Could not load episodes.', () => select(show, button));
  }
}

function update() {
  const season = Number($('season').value);
  const list = episodes.filter(e => e.season === season);
  const minutes = list.reduce((sum, e) => sum + (e.runtime || 0), 0);
  const missing = list.filter(e => !e.runtime).length;
  const hours = Number($('hours').value);
  let text = `Season ${season}: ${list.length} episodes, ${Math.floor(minutes / 60)} h ${minutes % 60} min.`;
  if (hours > 0 && hours <= 24 && minutes) text += ` About ${Math.ceil(minutes / (hours * 60))} day(s) at ${hours} h per day.`;
  else text += ' Enter 0.5 to 24 hours to estimate days.';
  if (missing) text += ` ${missing} episode(s) have no runtime and are not counted.`;
  $('plan').textContent = text;
  $('episodes').replaceChildren(...list.map(e => {
    const li = document.createElement('li');
    li.value = e.number || 0;
    li.textContent = `${e.name} (${e.runtime ? e.runtime + ' min' : 'runtime unknown'})`;
    return li;
  }));
  drawChart(season);
}

function drawChart(selected) {
  const counts = {};
  episodes.forEach(e => counts[e.season] = (counts[e.season] || 0) + 1);
  const entries = Object.entries(counts);
  const canvas = $('chart'), ctx = canvas.getContext('2d');
  const slot = canvas.width / entries.length;
  const max = Math.max(...Object.values(counts));
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.font = `${Math.min(14, slot / 2.5)}px sans-serif`;
  entries.forEach(([season, count], i) => {
    const h = count / max * 190, x = i * slot + slot / 2;
    ctx.fillStyle = Number(season) === selected ? '#ff3d62' : '#4b6bdc';
    ctx.fillRect(i * slot + slot * .1, 215 - h, slot * .8, h);
    ctx.fillStyle = '#f5f5fa';
    ctx.fillText(count, x, 210 - h);
    ctx.fillText('S' + season, x, 232);
  });
  $('chart-text').textContent = entries.map(([s, c]) => `Season ${s}: ${c}`).join('; ') + `. Selected: season ${selected}.`;
}

$('search-form').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('query').value.trim();
  if (q) search(q); else say('Type a show title first.');
});
$('retry').onclick = () => retryAction && retryAction();
$('season').onchange = update;
$('hours').oninput = update;
