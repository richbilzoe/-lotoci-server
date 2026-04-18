// ================================================
// LOTO CI - Serveur de résultats automatiques
// Node.js - Déploiement sur Render.com GRATUIT
// ================================================

const https = require('https');
const http = require('http');

// Cache des résultats
let cache = {
  resultats: [],
  derniereMaj: null,
  status: 'initialisation'
};

// Tirages connus avec horaires
const TIRAGES_CI = [
  {nom:'Special Weekend 1h', heure:'01h00'},
  {nom:'Special Weekend 3h', heure:'03h00'},
  {nom:'Digital Reveil 7h', heure:'07h00'},
  {nom:'Reveil', heure:'07h30'},
  {nom:'Digital Reveil 8h', heure:'08h00'},
  {nom:'Etoile', heure:'08h30'},
  {nom:'Akwaba', heure:'09h30'},
  {nom:'Matinale', heure:'10h30'},
  {nom:'Emergence', heure:'12h00'},
  {nom:'Sika', heure:'13h00'},
  {nom:'Lucky Tuesday', heure:'13h30'},
  {nom:'Monday Special', heure:'13h30'},
  {nom:'Fortune', heure:'14h00'},
  {nom:'Fortune Thursday', heure:'14h00'},
  {nom:'Baraka', heure:'14h30'},
  {nom:'Midweek', heure:'15h00'},
  {nom:'Kado', heure:'15h30'},
  {nom:'Privilege', heure:'15h30'},
  {nom:'Moaye', heure:'15h55'},
  {nom:'Monni', heure:'16h00'},
  {nom:'Cash', heure:'16h30'},
  {nom:'Wari', heure:'17h00'},
  {nom:'Day Off', heure:'17h00'},
  {nom:'Friday Bonanza', heure:'17h30'},
  {nom:'Afterwork', heure:'18h00'},
  {nom:'Soutra', heure:'18h00'},
  {nom:'Solution', heure:'18h00'},
  {nom:'Espoir', heure:'18h00'},
  {nom:'Awale', heure:'18h00'},
  {nom:'Diamant', heure:'18h30'},
  {nom:'National', heure:'19h00'},
  {nom:'Benediction', heure:'19h30'},
  {nom:'Prestige', heure:'20h00'},
  {nom:'Digital 21h', heure:'21h00'},
  {nom:'Digital 22h', heure:'22h00'},
  {nom:'Digital 23h', heure:'23h00'}
];

// Fonction pour récupérer les résultats depuis lotobonheur.ci
function fetchResultats(callback) {
  const options = {
    hostname: 'lotobonheur.ci',
    path: '/resultats',
    method: 'GET',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36',
      'Accept': 'text/html,application/xhtml+xml',
      'Accept-Language': 'fr-FR,fr;q=0.9'
    },
    timeout: 10000
  };

  const req = https.request(options, (res) => {
    let data = '';
    res.on('data', (chunk) => { data += chunk; });
    res.on('end', () => {
      try {
        const parsed = parseResultats(data);
        callback(null, parsed);
      } catch(e) {
        callback(e, []);
      }
    });
  });

  req.on('error', (e) => callback(e, []));
  req.on('timeout', () => { req.destroy(); callback(new Error('timeout'), []); });
  req.end();
}

// Parser le HTML de lotobonheur.ci
function parseResultats(html) {
  const resultats = [];
  
  // Date d'aujourd'hui en CI (UTC+0)
  const now = new Date();
  const today = new Date(Date.UTC(
    now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()
  ));
  const dateCode = today.getUTCFullYear() + '-' + 
    String(today.getUTCMonth()+1).padStart(2,'0') + '-' + 
    String(today.getUTCDate()).padStart(2,'0');
  
  // Chercher chaque tirage dans le HTML
  for (const tirage of TIRAGES_CI) {
    const nom = tirage.nom;
    const pos = html.indexOf(nom);
    if (pos < 0) continue;
    
    // Chercher les numéros dans un segment autour du nom
    const segment = html.substring(pos, pos + 800);
    
    // Pattern: numéros séparés par - ou espaces
    const numMatches = segment.match(/\b([1-9]|[1-8][0-9]|90)\b/g);
    if (!numMatches || numMatches.length < 5) continue;
    
    // Dédupliquer et prendre les 10 premiers
    const nums = [];
    for (const n of numMatches) {
      const num = parseInt(n);
      if (num >= 1 && num <= 90 && !nums.includes(num)) {
        nums.push(num);
        if (nums.length >= 10) break;
      }
    }
    
    if (nums.length >= 5) {
      resultats.push({
        nom: nom,
        heure: tirage.heure,
        dateCode: dateCode,
        gagnants: nums.slice(0, 5),
        machine: nums.length >= 10 ? nums.slice(5, 10) : [],
        source: 'auto'
      });
    }
  }
  
  return resultats;
}

// Mettre à jour le cache
function majCache() {
  console.log('[' + new Date().toISOString() + '] Mise à jour résultats...');
  
  fetchResultats((err, resultats) => {
    if (err) {
      console.error('Erreur fetch:', err.message);
      cache.status = 'erreur: ' + err.message;
    } else {
      cache.resultats = resultats;
      cache.derniereMaj = new Date().toISOString();
      cache.status = 'ok';
      console.log('OK - ' + resultats.length + ' tirages récupérés');
    }
  });
}

// Serveur HTTP
const server = http.createServer((req, res) => {
  // CORS pour permettre à l'app de se connecter
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  if (req.url === '/resultats' || req.url === '/') {
    // Retourner les résultats du jour
    res.writeHead(200);
    res.end(JSON.stringify({
      status: cache.status,
      derniereMaj: cache.derniereMaj,
      resultats: cache.resultats,
      total: cache.resultats.length
    }));
    return;
  }

  if (req.url === '/health') {
    res.writeHead(200);
    res.end(JSON.stringify({ status: 'running', uptime: process.uptime() }));
    return;
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: 'Not found' }));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('Serveur LOTO CI démarré sur port ' + PORT);
  // Premier chargement immédiat
  majCache();
  // Mise à jour toutes les 30 minutes
  setInterval(majCache, 30 * 60 * 1000);
});
