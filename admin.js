// Back-office : une rubrique à la fois, enregistrement en un clic, aperçu en direct.
// Les champs portent leur chemin dans les données (data-p="semaine.jours.0.nom") : une saisie met à jour l'état,
// les boutons (data-act) modifient la structure puis l'écran est redessiné.
(function () {
  'use strict';

  var E = JSON.parse(document.getElementById('etat').textContent);
  var site = E.site;
  var saved = clone(site);
  var app = document.getElementById('app');
  var JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  var NOMS = { evenements: 'les événements', semaine: 'le menu de la semaine', semaine_suivante: 'le menu de la semaine suivante', menus: 'les cartes traiteur', commandes: 'les commandes spéciales', mots: 'les mots défilants', avis: 'les avis', faq: 'les questions fréquentes' };
  var onglet = lire('onglet') || 'resas';
  var PARTS = ['evenements', 'semaine', 'semaine_suivante', 'menus', 'commandes', 'mots', 'avis', 'faq'];
  var SEM = lire('sem') === 'semaine_suivante' ? 'semaine_suivante' : 'semaine';   // semaine affichée dans l'onglet Menu de la semaine
  function partActive() { return onglet === 'semaine' ? SEM : onglet; }
  function aSpecial(s) { return !!(s.special.nom || s.special.lignes.length || s.special.titre); }
  var VISITE = E.moi.role === 'visiteur';   // compte de démonstration : on peut tout essayer, rien n'est enregistré
  var carteOuverte = null;          // index de la carte en cours de modification
  var catsOuvertes = {};            // catégories dépliées : { "carte-cat": true }
  var specialOuvert = aSpecial(site[SEM]);

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function lire(k) { try { return sessionStorage.getItem('jp-' + k); } catch (e) { return null; } }
  function ecrire(k, v) { try { sessionStorage.setItem('jp-' + k, v); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ico(n) { return '<svg class="ico" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function get(p) { return p.split('.').reduce(function (o, k) { return o == null ? o : o[k]; }, site); }
  function set(p, v) { var k = p.split('.'), last = k.pop(); (k.length ? get(k.join('.')) : site)[last] = v; }
  // « modifié ? » : la version enregistrée n'est convertie en texte qu'une fois (elle ne change qu'à l'enregistrement)
  var cacheSaved = new WeakMap();
  function jsonSaved(part) {
    var o = saved[part]; if (!o || typeof o !== 'object') return JSON.stringify(o);
    var s = cacheSaved.get(o); if (s === undefined) { s = JSON.stringify(o); cacheSaved.set(o, s); }
    return s;
  }
  function sale(part) { return JSON.stringify(site[part]) !== jsonSaved(part); }
  function pluriel(n, s, pl) { return n + ' ' + (n > 1 ? pl || s + 's' : s); }

  // ---------- Prix : « 9,5 » devient « 9.50 € » ----------
  function formatPrix(v) {
    var m = String(v).trim().match(/^(\d+)(?:[.,](\d{1,2}))?\s*(?:€|eur|euros?)?$/i);
    if (!m) return String(v).trim();
    return m[1] + '.' + ((m[2] || '') + '00').slice(0, 2) + ' €';
  }

  // ---------- Dates ----------
  function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function parse(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; }
  function plus(s, n) { var d = parse(s); if (!d) return ''; d.setDate(d.getDate() + n); return iso(d); }
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  function dateFr(s) { var d = parse(s); return d ? (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + MOIS[d.getMonth()] : ''; }
  function periode(du, au) {
    var a = parse(du), b = parse(au);
    if (!a) return '';
    if (!b || b < a) return 'à partir du ' + dateFr(du);
    return 'du ' + (a.getMonth() === b.getMonth() ? (a.getDate() === 1 ? '1er' : a.getDate()) : dateFr(du)) + ' au ' + dateFr(au) + ' ' + b.getFullYear();
  }
  // Même règle que le serveur : le dimanche de la semaine, ou le lendemain du dernier jour s'il tombe avant
  function dateBascule(s) {
    if (!s.du) return '';
    var d = parse(s.du), dim = plus(s.du, (7 - d.getDay()) % 7), lend = s.au ? plus(s.au, 1) : dim;
    return lend < dim ? lend : dim;
  }
  function statutSemaine(s) {
    var t = E.aujourdhui;
    if (s === site.semaine_suivante) {
      if (!s.du) return ['gris', 'Dates à renseigner'];
      var b = dateBascule(site.semaine), apres = b && b < s.du ? jourNom(b).toLowerCase() + ' ' + dateFr(b) + ' à minuit' : 'le ' + dateFr(s.du);
      return s.publie ? ['vert', 'Publiée : visible sur le site, remplace le menu actuel ' + (b && b < s.du ? 'le ' : '') + apres] : ['gris', 'Brouillon : remplacera automatiquement le menu actuel ' + (b && b < s.du ? 'le ' : '') + apres];
    }
    if (s.conges && s.conges.actif) return ['orange', 'Fermeture affichée à la place du menu'];
    if (!s.du) return ['gris', 'Dates à renseigner'];
    if (s.du > t) return ['vert', 'En ligne sur le site · commence le ' + dateFr(s.du)];
    if (s.au && s.au < t) return ['orange', 'Semaine terminée : pensez à préparer la suivante'];
    return ['vert', 'En ligne en ce moment'];
  }

  // ---------- Modèles ----------
  var MODELES = {
    jour: function (arr) {
      var dernier = arr.length ? JOURS.indexOf(arr[arr.length - 1].jour) : 0;
      return { jour: JOURS[Math.min(6, dernier + 1)] || 'Mardi', nom: '', desc: '', prix: '', ferme: false, motif: '', message: '', epuise: false };
    },
    plat: function () { return { nom: '', desc: '', prix: '' }; },
    cat: function () { return { titre: '', desc: '', prix: '', plats: [{ nom: '', desc: '', prix: '' }] }; },
    commande: function () { return { actif: false, titre: '', accroche: '', delai: '', photo: '', items: [{ nom: '', prix: '', epuise: false, cat: false, desc: '', accomp: '', formats: [], option: { titre: '', choix: [] } }], note: '' }; },
    carte: function () { return { actif: false, titre: 'Nouvelle carte', photo: '', intro: '', prix: '', cats: [{ titre: '', desc: '', prix: '', plats: [{ nom: '', desc: '', prix: '' }] }], note: '', encart: [] }; },
    avis: function () { return { nom: '', note: 5, texte: '' }; },
    item: function () { return { nom: '', prix: '', epuise: false, cat: false, desc: '', accomp: '', formats: [], option: { titre: '', choix: [] } }; },
    catEvt: function () { return { nom: '', prix: '', epuise: false, cat: true }; },
    faq: function () { return { q: '', r: '' }; },
    evenement: function () { return { actif: false, titre: 'Nouvel événement', date: '', date_fin: '', accroche: '', items: [{ nom: '', prix: '' }], lignes: [], cta: 'N’oubliez pas de réserver !', reservation: { active: false, date: '', en_ligne: true }, num_depart: 1, couleur: '#700954', photo: '', popup: false, masquer_apres: true }; }
  };

  // ---------- Champs ----------
  function champ(label, p, o) {
    o = o || {};
    var v = get(p), val = o.lignes ? (v || []).join('\n') : v;
    var attrs = ' data-p="' + p + '"' + (o.lignes ? ' data-lignes' : '') + (o.prix ? ' data-prix' : '') +
      ' placeholder="' + esc(o.ph || '') + '"' + (o.max ? ' maxlength="' + o.max + '"' : '');
    var input = o.zone || o.lignes
      ? '<textarea rows="' + (o.rows || 3) + '"' + attrs + '>' + esc(val) + '</textarea>'
      : '<input type="' + (o.type || 'text') + '"' + attrs + ' value="' + esc(val) + '"' + (o.prix ? ' inputmode="decimal"' : '') + '>';
    return '<label class="champ' + (o.cls ? ' ' + o.cls : '') + '"><span>' + label + (o.opt ? ' <em>facultatif</em>' : '') + '</span>' + input +
      (o.aide ? '<small>' + o.aide + '</small>' : '') + '</label>';
  }
  function boutonsOrdre(p, i, n, o) {
    o = o || {};
    return '<div class="ordre">' +
      '<button type="button" class="ib" data-act="up" data-p="' + p + '" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + ' title="Monter" aria-label="Monter">' + ico('haut') + '</button>' +
      '<button type="button" class="ib" data-act="down" data-p="' + p + '" data-i="' + i + '"' + (i === n - 1 ? ' disabled' : '') + ' title="Descendre" aria-label="Descendre">' + ico('bas') + '</button>' +
      '<button type="button" class="ib ib-suppr" data-act="del" data-p="' + p + '" data-i="' + i + '"' + (o.quoi ? ' data-quoi="' + esc(o.quoi) + '"' : '') + ' title="Supprimer" aria-label="Supprimer">' + ico('suppr') + '</button></div>';
  }
  // Choix d'une photo existante, ou envoi d'une nouvelle photo depuis l'ordinateur ou le téléphone
  function photosChoix(p, nom, val, petites) {
    return '<div class="photos-choix' + (petites ? ' petites' : '') + '" role="radiogroup" aria-label="Photo">' +
      '<label class="photo-opt envoyer"><input type="file" accept="image/jpeg,image/png,image/webp" data-envoi="' + p + '"><span class="sans">' + ico('upload') + 'Ajouter une photo</span></label>' +
      '<label class="photo-opt"><input type="radio" name="' + nom + '" data-p="' + p + '" value=""' + (val ? '' : ' checked') + '><span class="sans">Sans photo</span></label>' +
      E.photos.map(function (ph) {
        return '<span class="photo-case"><label class="photo-opt"><input type="radio" name="' + nom + '" data-p="' + p + '" value="' + esc(ph.nom) + '"' + (val === ph.nom ? ' checked' : '') + '><img src="' + esc(ph.url) + '" alt="' + esc(ph.nom) + '" loading="lazy"></label>' +
          (ph.fixe ? '' : '<button type="button" class="photo-suppr" data-act="photo-suppr" data-nom="' + esc(ph.nom) + '" aria-label="Supprimer cette photo" title="Supprimer cette photo">' + ico('suppr') + '</button>') + '</span>';
      }).join('') + '</div>';
  }
  function tete(titre, aide, actions) {
    return '<div class="tete"><div><h1>' + titre + '</h1>' + (aide ? '<p class="aide">' + aide + '</p>' : '') + '</div>' + (actions ? '<div class="tete-actions">' + actions + '</div>' : '') + '</div>';
  }

  // =============== Menu de la semaine ===============
  function vueSemaine() {
    var s = site[SEM], st = statutSemaine(s), n = s.jours.length;
    var jours = s.jours.map(function (j, i) {
      var p = SEM + '.jours.' + i;
      return '<div class="jour-ligne' + (j.ferme ? (j.ouvert ? ' est-info' : ' est-ferme') : '') + '"><div class="jour-col">' +
        '<select data-p="' + p + '.jour" aria-label="Jour">' + JOURS.map(function (d) { return '<option' + (d === j.jour ? ' selected' : '') + '>' + d + '</option>'; }).join('') +
        (JOURS.indexOf(j.jour) < 0 ? '<option selected>' + esc(j.jour) + '</option>' : '') + '</select>' +
        '<select class="jour-etat" data-jour="' + p + '" aria-label="Ce jour-là" title="Plat du jour, pas de plat (boutique ouverte), ou fermé">' +
          [['', 'Plat du jour'], ['info', 'Pas de plat'], ['ferme', 'Fermé']].map(function (o) { var v = j.ferme ? (j.ouvert ? 'info' : 'ferme') : ''; return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
        (!j.ferme ? '<label class="interrupteur petit epuise" title="Tout est parti : le plat reste affiché mais ne peut plus être réservé"><input type="checkbox" data-p="' + p + '.epuise"' + (j.epuise ? ' checked' : '') + '><span></span>Épuisé</label>' : '') + '</div>' +
        (j.ferme
          ? '<div class="jour-champs">' +
              '<input class="fort" data-p="' + p + '.motif" value="' + esc(j.motif) + '" placeholder="' + (j.ouvert ? 'Titre, ex. Retrait des commandes de Noël (sinon « Pas de plat du jour »)' : 'Titre, ex. Férié, Fermeture exceptionnelle') + '" aria-label="Titre">' +
              '<input data-p="' + p + '.message" value="' + esc(j.message) + '" placeholder="' + (j.ouvert ? 'Message, ex. La boutique est ouverte, appelez-nous pour toute demande' : 'Message, ex. Bon 11 novembre à tous !') + '" aria-label="Message">' +
            '</div>' + (j.ouvert ? '<span class="badge-ferme badge-tel" title="Sur le site : pas de réservation en ligne ce jour-là, un bouton Appeler à la place">' + ico('tel') + 'Appeler</span>' : '<span class="badge-ferme">Fermé</span>')
          : '<div class="jour-champs">' +
              '<input class="fort" data-p="' + p + '.nom" value="' + esc(j.nom) + '" placeholder="Plat, ex. Waterzooï de volaille" aria-label="Plat du ' + esc(j.jour) + '">' +
              '<input data-p="' + p + '.desc" value="' + esc(j.desc) + '" placeholder="Accompagnement, ex. légumes et riz pilaf" aria-label="Accompagnement">' +
            '</div>' +
            '<input class="prix" data-p="' + p + '.prix" data-prix value="' + esc(j.prix) + '" placeholder="9.50 €" inputmode="decimal" aria-label="Prix">') +
        boutonsOrdre(SEM + '.jours', i, n) + '</div>';
    }).join('');
    var sp = specialOuvert
      ? '<div class="grille-2">' + champ('Quand', SEM + '.special.titre', { ph: 'ex. Vendredi et samedi' }) + champ('Prix', SEM + '.special.prix', { ph: '19.00 €', prix: true }) + '</div>' +
        champ('Nom de l’offre', SEM + '.special.nom', { ph: 'ex. Plateau apéritif « Halloween »' }) +
        champ('Contenu', SEM + '.special.lignes', { lignes: true, rows: 4, ph: 'Une ligne par élément\nex. Tapenade aux olives noires et ses gressins', aide: 'Une ligne par élément.' })
      : '';
    var cur = site.semaine, nx = site.semaine_suivante;
    var choix = '<div class="choix-sem" role="tablist" aria-label="Semaine à modifier">' +
      '<button type="button" role="tab" data-act="sem" data-s="semaine" aria-selected="' + (SEM === 'semaine') + '"><b>Semaine en cours</b><small>' + esc(cur.du ? periode(cur.du, cur.au) : 'dates à renseigner') + '</small></button>' +
      '<button type="button" role="tab" data-act="sem" data-s="semaine_suivante" aria-selected="' + (SEM === 'semaine_suivante') + '"><b>Semaine suivante</b><small>' +
        (nx.du ? esc(periode(nx.du, nx.au)) + ' · ' + (nx.publie ? 'publiée' : 'brouillon') : 'à préparer') + '</small></button></div>';
    var publication = SEM === 'semaine_suivante'
      ? '<section class="bloc bloc-publication' + (s.publie ? ' actif' : '') + '"><div class="bloc-tete"><h2>Publication</h2>' +
          '<label class="interrupteur"><input type="checkbox" data-p="semaine_suivante.publie"' + (s.publie ? ' checked' : '') + '><span></span>' + (s.publie ? 'Publiée en avance' : 'Brouillon') + '</label></div>' +
          '<p class="aide">' + (s.publie
            ? 'Visible dès maintenant sur le site grâce au bouton « Semaine suivante », à côté des dates du menu actuel.'
            : 'Préparez le menu tranquillement : il n’est pas visible sur le site. Activez « Publiée en avance » pour l’afficher avant le début de la semaine.') +
          (s.du ? ' Dans tous les cas, il <b>remplacera automatiquement le menu actuel le ' + esc(dateFr(s.du)) + '</b>, sans rien faire.' : '') + '</p>' +
          '<div class="g-actions"><button type="button" class="btn btn-ligne" data-act="copier-semaine">' + ico('copie') + 'Reprendre les plats de la semaine en cours</button>' +
          '<button type="button" class="lien" data-act="vider-semaine">Tout effacer</button></div></section>'
      : '';
    return tete('Menu de la semaine', SEM === 'semaine' ? 'Les plats du jour affichés sur le site. Le plat du jour est mis en avant automatiquement.' : 'Préparez la semaine prochaine à l’avance : affiche, publications et vidéo sont disponibles comme pour la semaine en cours.',
        (SEM === 'semaine' ? '<button type="button" class="btn btn-discret" data-act="sem" data-s="semaine_suivante">' + ico('suivant') + 'Préparer la semaine suivante</button>' : '') +
        '<button type="button" class="btn btn-ligne" data-act="aller" data-cible="visuels">' + ico('imprim') + 'Visuels et affiche</button>') +
      choix +
      '<div class="deux-cols"><div class="col-form">' + publication +
        '<section class="bloc"><div class="bloc-tete"><h2>1. La semaine</h2><span class="statut statut-' + st[0] + '" id="statut-sem">' + st[1] + '</span></div>' +
          '<div class="grille-3">' + champ('Du', SEM + '.du', { type: 'date' }) + champ('Au', SEM + '.au', { type: 'date' }) + champ('Titre', SEM + '.titre', { ph: 'Inspirations de la semaine' }) + '</div></section>' +
        '<section class="bloc bloc-conges' + (s.conges.actif ? ' actif' : '') + '"><div class="bloc-tete"><h2>Fermeture de la semaine <em>congés, travaux…</em></h2>' +
          '<label class="interrupteur"><input type="checkbox" data-p="' + SEM + '.conges.actif"' + (s.conges.actif ? ' checked' : '') + '><span></span>' + (s.conges.actif ? 'Activée' : 'Désactivée') + '</label></div>' +
          (s.conges.actif
            ? '<p class="alerte-info">Le menu est remplacé sur le site par ce message. Les plats restent enregistrés pour plus tard.</p>' +
              champ('Titre', SEM + '.conges.titre', { ph: 'Fermeture pour congés' }) +
              champ('Message', SEM + '.conges.message', { zone: true, rows: 3, ph: 'ex. Nous sommes en congés du 24 décembre au 4 janvier. Réouverture le mardi 5 janvier, à très vite !' })
            : '<p class="aide">À activer si la boutique est fermée toute la semaine : un titre et un message remplacent le menu sur le site et sur les visuels. Pour un seul jour (férié…), utilisez plutôt le bouton « Fermé » du jour concerné.</p>') + '</section>' +
        '<div class="' + (s.conges.actif ? 'attenue' : '') + '">' +
        '<section class="bloc"><div class="bloc-tete"><h2>2. Les plats du jour</h2><span class="compte">' + pluriel(n, 'jour') + '</span></div>' +
          '<div class="jours-liste">' + (jours || '<p class="vide">Aucun jour. Ajoutez le premier plat.</p>') + '</div>' +
          '<button type="button" class="btn-ajout" data-act="add" data-p="' + SEM + '.jours" data-tpl="jour">' + ico('plus') + 'Ajouter un jour</button></section>' +
        '<section class="bloc"><div class="bloc-tete"><h2>3. Offre spéciale <em>facultatif</em></h2>' +
          '<div class="tete-actions">' + (specialOuvert ? '<label class="interrupteur epuise" title="Tout est parti : l’offre reste affichée mais ne peut plus être réservée"><input type="checkbox" data-p="' + SEM + '.special.epuise"' + (site[SEM].special.epuise ? ' checked' : '') + '><span></span>Épuisée</label>' : '') +
          '<label class="interrupteur"><input type="checkbox" data-act="special"' + (specialOuvert ? ' checked' : '') + '><span></span>' + (specialOuvert ? 'Affichée' : 'Masquée') + '</label></div></div>' +
          (specialOuvert ? sp : '<p class="aide">Un plateau ou une formule pour quelques jours (ex. plateau apéritif du week-end). Elle apparaît dans un encadré à côté des plats.</p>') + '</section>' +
        '<section class="bloc">' + champ('Petite note sous le menu', SEM + '.note', { opt: true, ph: 'ex. Commandes la veille avant 18 h' }) + '</section>' +
        '</div>' +
        vueVisuels() +
      '</div><aside class="col-apercu"><p class="apercu-titre">Aperçu de l’affiche</p><div class="affiche-mini" id="apercu">' + apercu() + '</div></aside></div>';
  }
  // ---------- Visuels à télécharger (dessinés par visuels.js) ----------
  function donneesVisuels() {
    var s = site[SEM];
    return { titre: s.titre, du: s.du, au: s.au, jours: s.jours, special: specialOuvert ? s.special : null, conges: s.conges.actif ? s.conges : null };
  }
  function vueVisuels() {
    var fv = window.Visuels && Visuels.formatVideo(), mp4 = fv && fv.indexOf('mp4') >= 0;
    function carte(fmt, titre, sous, boutons) {
      return '<div class="visuel"><div class="visuel-cadre"><canvas class="v-apercu" data-format="' + fmt + '" width="270" height="340" aria-hidden="true"></canvas></div>' +
        '<strong>' + titre + '</strong><small>' + sous + '</small><div class="visuel-actions">' + boutons + '</div></div>';
    }
    return '<section class="bloc" id="visuels"><div class="bloc-tete"><h2>4. Visuels à télécharger</h2><span class="compte">Créés automatiquement à partir du menu ci-dessus</span></div>' +
      '<div class="visuels-grille">' +
        carte('a4', 'Affiche A4', 'Pour la vitrine et le comptoir', '<button type="button" class="btn btn-violet" data-act="visuel" data-format="a4">Télécharger (PNG)</button><button type="button" class="btn btn-discret" data-act="imprimer">' + ico('imprim') + 'Imprimer / PDF</button>') +
        carte('post', 'Publication', '1080 × 1350 · Instagram, Facebook', '<button type="button" class="btn btn-violet" data-act="visuel" data-format="post">Télécharger (PNG)</button>') +
        carte('story', 'Story', '1080 × 1920 · Instagram, Facebook, WhatsApp', '<button type="button" class="btn btn-violet" data-act="visuel" data-format="story">Télécharger (PNG)</button>') +
        carte('story', 'Story vidéo 15 s', '1080 × 1920 · ' + (fv ? (mp4 ? 'vidéo MP4' : 'vidéo WebM') : 'non disponible sur ce navigateur'),
          '<button type="button" class="btn btn-violet" data-act="video"' + (fv ? '' : ' disabled') + '>Créer la vidéo</button><button type="button" class="btn btn-discret" data-act="video-apercu">▶ Aperçu</button>').replace('class="visuel"', 'class="visuel visuel-video"') +
      '</div>' +
      (fv && !mp4 ? '<p class="aide petit">Ce navigateur crée la vidéo au format WebM, qu’Instagram n’accepte pas toujours. Pour un MP4, utilisez Chrome ou Edge à jour, ou Safari.</p>' : '') +
      '<p class="aide petit">Les visuels reprennent ce qui est affiché à l’écran, même avant d’enregistrer. Pendant la création de la vidéo (15 secondes), gardez cette page ouverte.</p></section>';
  }
  var apercusT;
  function dessinerApercus() {
    if (!window.Visuels) return;
    app.querySelectorAll('canvas.v-apercu').forEach(function (cv) { Visuels.apercu(cv, cv.dataset.format, donneesVisuels()); });
  }
  function apercu() {
    var s = site[SEM], sp = s.special;
    var tete_ = '<div class="af-tete"><b>' + esc(s.titre || 'Inspirations de la semaine') + '</b><small>' + esc(periode(s.du, s.au) ? 'semaine ' + periode(s.du, s.au) : '') + '</small></div>';
    if (s.conges.actif) return tete_ + '<div class="af-conges"><strong>' + esc(s.conges.titre || 'Fermeture pour congés') + '</strong><span>' + esc(s.conges.message) + '</span></div>';
    return tete_ +
      s.jours.map(function (j) {
        if (j.ferme) return '<div class="af-jour af-ferme"><b>' + esc(j.jour) + '</b><span><strong>' + esc(j.motif || (j.ouvert ? 'Pas de plat du jour' : 'Fermé')) + '</strong>' + esc(j.message) + '</span><em>' + (j.ouvert ? 'Appeler' : 'Fermé') + '</em></div>';
        return '<div class="af-jour"><b>' + esc(j.jour) + '</b><span><strong>' + (esc(j.nom) || '<i>Plat à saisir</i>') + '</strong>' + esc(j.desc) + '</span><em>' + esc(j.prix) + '</em></div>';
      }).join('') +
      (specialOuvert && (sp.nom || sp.lignes.join('')) ? '<div class="af-special"><b>' + esc(sp.titre) + '</b><strong>' + esc(sp.nom) + (sp.prix ? ' · ' + esc(sp.prix) : '') + '</strong>' +
        sp.lignes.filter(Boolean).map(function (l) { return '<span>' + esc(l) + '</span>'; }).join('') + '</div>' : '');
  }

  // =============== Cartes traiteur ===============
  function vueCartes() {
    if (carteOuverte !== null && site.menus[carteOuverte]) return vueCarte(carteOuverte);
    carteOuverte = null;
    var n = site.menus.length;
    var liste = site.menus.map(function (c, i) {
      var nb = c.cats.reduce(function (t, k) { return t + k.plats.length; }, 0);
      var ph = E.photos.filter(function (x) { return x.nom === c.photo; })[0];
      return '<article class="carte-item' + (c.actif ? '' : ' hors-ligne') + '">' +
        '<button type="button" class="carte-ouvrir" data-act="ouvrir" data-i="' + i + '">' +
          (ph ? '<img src="' + esc(ph.url) + '" alt="">' : '<span class="carte-vignette">' + esc((c.titre || '?').charAt(0)) + '</span>') +
          '<span class="carte-item-txt"><strong>' + esc(c.titre) + '</strong><small>' + pluriel(c.cats.length, 'catégorie') + ' · ' + pluriel(nb, 'plat') + (c.prix ? ' · ' + esc(c.prix) : '') + '</small></span>' +
          '<span class="carte-modifier">' + ico('crayon') + 'Modifier</span></button>' +
        '<div class="carte-item-actions"><label class="interrupteur petit carte-enligne" title="' + (c.actif ? 'Visible sur le site' : 'Invisible sur le site') + '"><input type="checkbox" data-p="menus.' + i + '.actif"' + (c.actif ? ' checked' : '') + '><span></span>' + (c.actif ? 'En ligne' : 'Pas en ligne') + '</label>' +
        '<button type="button" class="ib" data-act="imprimer-carte" data-i="' + i + '" title="Imprimer ou télécharger en PDF" aria-label="Imprimer la carte ' + esc(c.titre) + '">' + ico('imprim') + '</button>' +
        '<button type="button" class="ib" data-act="dup" data-i="' + i + '" title="Dupliquer" aria-label="Dupliquer">' + ico('copie') + '</button>' +
        boutonsOrdre('menus', i, n, { quoi: 'la carte « ' + c.titre + ' » et tous ses plats' }) + '</div></article>';
    }).join('');
    return tete('Cartes traiteur', 'Chaque carte en ligne devient un onglet sur le site, dans cet ordre. L’interrupteur « En ligne » l’affiche ou la masque. Cliquez sur une carte pour modifier ses plats.',
        '<button type="button" class="btn btn-ligne" data-act="imprimer-carte" data-i="tout">' + ico('imprim') + 'Imprimer toutes les cartes</button>' +
        '<button type="button" class="btn btn-violet" data-act="add" data-p="menus" data-tpl="carte">' + ico('plus') + 'Nouvelle carte</button>') +
      '<div class="cartes-liste">' + (liste || '<p class="vide">Aucune carte pour le moment.</p>') + '</div>';
  }
  function vueCarte(ci) {
    var c = site.menus[ci], base = 'menus.' + ci, nk = c.cats.length;
    var photos = photosChoix(base + '.photo', 'photo', c.photo);
    var cats = c.cats.map(function (k, i) {
      var p = base + '.cats.' + i, cle = ci + '-' + i, np = k.plats.length;
      var plats = k.plats.map(function (pl, j) {
        var pp = p + '.plats.' + j;
        return '<div class="plat-ligne">' +
          '<input class="fort" data-p="' + pp + '.nom" value="' + esc(pl.nom) + '" placeholder="Nom du plat" aria-label="Nom du plat">' +
          '<input data-p="' + pp + '.desc" value="' + esc(pl.desc) + '" placeholder="Description, accompagnement…" aria-label="Description">' +
          '<input class="prix" data-p="' + pp + '.prix" data-prix data-dernier="' + (j === np - 1 ? p + '.plats' : '') + '" value="' + esc(pl.prix) + '" placeholder="Prix" inputmode="decimal" aria-label="Prix">' +
          boutonsOrdre(p + '.plats', j, np) + '</div>';
      }).join('');
      return '<details class="cat-bloc" data-cle="' + cle + '"' + (catsOuvertes[cle] ? ' open' : '') + '>' +
        '<summary><span class="cat-resume"><strong>' + (esc(k.titre) || '<i>Catégorie sans nom</i>') + '</strong><small>' + pluriel(np, 'plat') + (k.prix ? ' · ' + esc(k.prix) : '') + '</small></span>' +
          '<span class="cat-ouvrir">' + ico('bas') + '</span></summary>' +
        '<div class="cat-corps">' +
          '<div class="cat-champs">' + champ('Nom de la catégorie', p + '.titre', { ph: 'ex. Bœuf, Entrées, Formule « Terre »…' }) +
            champ('Prix de la catégorie', p + '.prix', { opt: true, ph: 'ex. 20.90 € / pers.', prix: true }) +
            champ('Précision', p + '.desc', { opt: true, ph: 'ex. Pour 6 personnes', cls: 'large' }) +
            boutonsOrdre(base + '.cats', i, nk, { quoi: 'la catégorie « ' + (k.titre || 'sans nom') + ' » et ses ' + pluriel(np, 'plat') }) + '</div>' +
          '<div class="plats-entete" aria-hidden="true"><span>Plat</span><span>Description</span><span>Prix</span></div>' +
          '<div class="plats-liste">' + plats + '</div>' +
          '<div class="cat-pied"><button type="button" class="btn-ajout" data-act="add" data-p="' + p + '.plats" data-tpl="plat">' + ico('plus') + 'Ajouter un plat</button>' +
          '<button type="button" class="btn-ajout discret" data-act="coller" data-p="' + p + '.plats">' + ico('coller') + 'Coller une liste depuis Word</button></div>' +
        '</div></details>';
    }).join('');
    return '<button type="button" class="retour" data-act="retour">' + ico('retour') + 'Toutes les cartes</button>' +
      tete(esc(c.titre || 'Carte sans nom'), (c.actif ? 'En ligne sur le site.' : 'Pas en ligne : cette carte est invisible sur le site.') + ' Les modifications apparaissent après « Enregistrer ». <label class="interrupteur petit carte-enligne"><input type="checkbox" data-p="menus.' + ci + '.actif"' + (c.actif ? ' checked' : '') + '><span></span>En ligne</label>',
        '<button type="button" class="btn btn-ligne" data-act="imprimer-carte" data-i="' + ci + '">' + ico('imprim') + 'Imprimer / PDF</button>') +
      '<section class="bloc"><div class="bloc-tete"><h2>Présentation</h2></div>' +
        '<div class="grille-2">' + champ('Nom de la carte', base + '.titre', { ph: 'ex. Plats cuisinés' }) + champ('Prix unique', base + '.prix', { opt: true, ph: 'ex. 17.90 € par personne' }) + '</div>' +
        champ('Phrase d’introduction', base + '.intro', { zone: true, rows: 2, opt: true, ph: 'ex. Présentation sur plateaux, avec sauces d’accompagnement.' }) +
        champ('Conditions de commande', base + '.note', { opt: true, ph: 'ex. Commande de 10 personnes minimum à 50 personnes maximum.' }) +
        champ('Informations encadrées', base + '.encart', { lignes: true, rows: 2, opt: true, ph: 'ex. Inclus : couverts, serviette, pain et beurre', aide: 'Une information par ligne, affichée dans un encadré sous les plats.' }) +
        '<div class="champ"><span>Photo</span>' + photos + '<small>Les photos ajoutées sont converties en WebP (plus légères) et reçoivent automatiquement un texte alternatif pour Google. La corbeille supprime une photo.</small></div></section>' +
      '<section class="bloc"><div class="bloc-tete"><h2>Catégories et plats</h2>' +
        '<span class="bloc-outils"><button type="button" class="lien" data-act="tout-ouvrir">Tout déplier</button><button type="button" class="lien" data-act="tout-fermer">Tout replier</button></span></div>' +
        '<div class="cats-liste">' + (cats || '<p class="vide">Aucune catégorie.</p>') + '</div>' +
        '<button type="button" class="btn-ajout" data-act="add" data-p="' + base + '.cats" data-tpl="cat">' + ico('plus') + 'Ajouter une catégorie</button></section>';
  }

  // =============== Mots défilants ===============
  function vueMots() {
    return tete('Mots défilants', 'Les mots qui défilent dans le fin bandeau juste sous le haut de la page d’accueil.') +
      '<section class="bloc">' + champ('Un mot ou une expression par ligne', 'mots', { lignes: true, rows: 9, ph: 'épicerie fine\ntraiteur\nfromagerie' }) +
      '<p class="apercu-titre">Aperçu sur le site</p><div class="mots-apercu" id="mots-apercu">' + motsApercu() + '</div>' +
      '<p class="aide petit">Le bandeau défile en continu sur le site (il se met en pause au survol). Un mot sur deux s’affiche en violet.</p></section>';
  }
  // Même rendu que le bandeau du site : petites capitales espacées, un mot sur deux en violet, symbole entre les mots
  function motsApercu() {
    var l = site.mots.filter(function (m) { return m.trim(); });
    if (!l.length) return '<p class="aide">Aucun mot : les mots par défaut seront affichés.</p>';
    var groupe = '<div class="ma-groupe">' + l.concat(l).map(function (m) { return '<span class="ma-mot">' + esc(m) + '</span><img class="ma-sep" src="img/logo/symbole-violet.svg" alt="">'; }).join('') + '</div>';
    return '<div class="ma-piste">' + groupe + groupe + '</div>';
  }

  // =============== Avis ===============
  function vueAvis() {
    var n = site.avis.length;
    var liste = site.avis.map(function (a, i) {
      var p = 'avis.' + i;
      return '<div class="avis-ligne"><div class="grille-avis">' + champ('Prénom', p + '.nom', { ph: 'ex. Marie' }) +
        '<label class="champ"><span>Note</span><select data-p="' + p + '.note" data-nombre>' + [5, 4, 3, 2, 1, 0].map(function (v) {
          return '<option value="' + v + '"' + (+a.note === v ? ' selected' : '') + '>' + (v ? '★★★★★'.slice(0, v) + ' (' + v + '/5)' : 'Sans note') + '</option>';
        }).join('') + '</select></label>' + boutonsOrdre('avis', i, n) + '</div>' +
        champ('Avis', p + '.texte', { zone: true, rows: 2, ph: 'Le texte de l’avis' }) + '</div>';
    }).join('');
    if (!G) chargerGoogle();
    return tete('Avis', 'La note Google et vos avis clients, affichés dans la section « Avis » du site.') +
      '<section class="bloc" id="google">' + (G ? blocGoogle() : '<p class="chargement">Chargement…</p>') + '</section>' +
      '<section class="bloc"><div class="bloc-tete"><h2>Avis choisis à la main <em>facultatif</em></h2>' +
        '<button type="button" class="btn btn-ligne" data-act="add" data-p="avis" data-tpl="avis">' + ico('plus') + 'Ajouter un avis</button></div>' +
        '<p class="aide petit">Pour mettre en avant un avis précis (Google, Facebook, livre d’or…). Ils s’affichent après les avis Google.</p>' +
        (liste || '<p class="vide">Aucun avis ajouté à la main.</p>') + '</section>';
  }

  // ---------- Avis Google ----------
  var G = null, gResultats = null;
  function chargerGoogle() {
    fetch(E.api + '?api=google', { credentials: 'same-origin' }).then(function (r) { return r.json(); })
      .then(function (j) { G = j; majGoogle(); }).catch(function () {});
  }
  function majGoogle() { var z = document.getElementById('google'); if (z && onglet === 'avis') z.innerHTML = blocGoogle(); }
  function etoiles(n) { var p = Math.round((n || 0) / 5 * 100); return '<span class="g-etoiles"><span>★★★★★</span><span style="width:' + p + '%">★★★★★</span></span>'; }
  function blocGoogle() {
    var admin = E.moi.role === 'admin', h = '<div class="bloc-tete"><h2>Avis Google</h2>';
    if (VISITE && G.cle && G.place_id) return h + '<span class="statut statut-vert">Connecté</span></div><div class="g-resume"><div class="g-note">' + (G.note ? String(G.note).replace('.', ',') : '–') + '</div><div>' + etoiles(G.note) + '<p><strong>' + (G.nombre || 0) + ' avis</strong> · ' + esc(G.nom) + '</p><small>Mis à jour automatiquement chaque jour.</small></div></div>';
    if (VISITE) return h + '</div><p class="aide">La note Google s’affiche ici une fois Google connecté par un administrateur.</p>';
    if (!G.cle) {
      if (!admin) return h + '</div><p class="aide">Pas encore configuré. Un administrateur peut le faire depuis cet onglet.</p>';
      return h + '<span class="statut statut-gris">Non configuré</span></div>' +
        '<p class="aide">Affichez automatiquement votre <b>note Google</b>, le <b>nombre d’avis</b> et vos meilleurs avis, mis à jour chaque jour.</p>' +
        '<ol class="etapes"><li><b>Étape 1 :</b> créez votre clé d’accès Google (Claude vous guide pas à pas).</li><li><b>Étape 2 :</b> collez-la ci-dessous. Elle reste sur votre serveur, elle n’est jamais visible sur le site.</li><li><b>Étape 3 :</b> choisissez votre commerce dans la liste.</li></ol>' +
        '<div class="g-ligne"><label class="champ"><span>Clé d’accès Google</span><input type="password" id="g-cle" placeholder="AIza…" autocomplete="off" spellcheck="false"></label>' +
        '<button type="button" class="btn btn-violet" data-act="g-cle">Enregistrer la clé</button></div>';
    }
    if (!G.place_id) {
      if (!admin) return h + '</div><p class="aide">Configuration en cours par un administrateur.</p>';
      return h + '<span class="statut statut-bleu">Clé enregistrée ' + esc(G.cle) + '</span></div>' +
        '<p class="aide">Dernière étape : retrouvez votre commerce sur Google.</p>' +
        '<div class="g-ligne"><label class="champ"><span>Nom et ville du commerce</span><input id="g-q" value="Au Jardin Parmentier Montdidier"></label>' +
        '<button type="button" class="btn btn-violet" data-act="g-recherche">Rechercher</button></div>' +
        (gResultats ? (gResultats.length ? '<ul class="g-resultats">' + gResultats.map(function (r, i) {
          return '<li><div><strong>' + esc(r.nom) + '</strong><small>' + esc(r.adresse) + '</small>' + (r.note ? '<small>' + etoiles(r.note) + ' ' + String(r.note).replace('.', ',') + ' · ' + r.nombre + ' avis</small>' : '') + '</div>' +
            '<button type="button" class="btn btn-violet" data-act="g-choisir" data-i="' + i + '">C’est mon commerce</button></li>';
        }).join('') + '</ul>' : '<p class="vide">Aucun résultat. Essayez avec l’adresse complète.</p>') : '') +
        '<button type="button" class="lien" data-act="g-oublier">Changer de clé</button>';
    }
    return h + (G.erreur ? '<span class="statut statut-orange">Problème de mise à jour</span>' : '<span class="statut statut-vert">Connecté</span>') + '</div>' +
      '<div class="g-resume"><div class="g-note">' + (G.note ? String(G.note).replace('.', ',') : '–') + '</div><div>' + etoiles(G.note) +
        '<p><strong>' + (G.nombre || 0) + ' avis</strong> · ' + esc(G.nom) + '</p><small>' + esc(G.adresse) + '</small>' +
        '<small>' + (G.maj ? 'Mis à jour le ' + esc(G.maj) + ' · ' + G.nb_avis + ' avis récupérés (Google en fournit 5 au maximum)' : 'Pas encore mis à jour') + '</small></div></div>' +
      (G.erreur ? '<p class="alerte">' + esc(G.erreur) + '</p>' : '') +
      (admin ? '<div class="g-options">' +
        '<label class="interrupteur"><input type="checkbox" data-g="afficher_note"' + (G.afficher_note ? ' checked' : '') + '><span></span>Afficher la note et le nombre d’avis</label>' +
        '<label class="interrupteur"><input type="checkbox" data-g="afficher_avis"' + (G.afficher_avis ? ' checked' : '') + '><span></span>Afficher les avis Google</label>' +
        '<label class="champ g-min"><span>Seulement les avis de</span><select data-g="note_min"' + (G.afficher_avis ? '' : ' disabled') + '>' + [5, 4, 3, 1].map(function (v) {
          return '<option value="' + v + '"' + (G.note_min === v ? ' selected' : '') + '>' + (v === 1 ? 'toutes les notes' : v + ' étoiles' + (v < 5 ? ' et plus' : '')) + '</option>'; }).join('') + '</select></label></div>' : '') +
      '<div class="g-actions"><button type="button" class="btn btn-ligne" data-act="g-actualiser">Mettre à jour maintenant</button>' +
        (admin ? '<button type="button" class="lien" data-act="g-changer">Changer de commerce</button><button type="button" class="lien" data-act="g-oublier">Déconnecter Google</button>' : '') + '</div>';
  }
  function actionGoogle(a, b) {
    function ok(j) { G = j; gResultats = null; majGoogle(); }
    function ko(e) { toast(e.message, true); majGoogle(); }
    if (a === 'g-cle') {
      var v = document.getElementById('g-cle').value.trim();
      if (!v) return toast('Collez d’abord la clé.', true);
      api('google-cle', { cle: v }).then(function (j) { ok(j); toast('Clé enregistrée.'); }).catch(ko);
    } else if (a === 'g-recherche') {
      b.disabled = true; b.textContent = 'Recherche…';
      api('google-recherche', { q: document.getElementById('g-q').value }).then(function (j) { gResultats = j.resultats; majGoogle(); }).catch(ko);
    } else if (a === 'g-choisir') {
      var r = gResultats[+b.dataset.i]; b.disabled = true; b.textContent = 'Connexion…';
      api('google-choisir', { id: r.id, nom: r.nom, adresse: r.adresse }).then(function (j) { ok(j); toast('C’est fait : la note Google est sur le site.'); }).catch(ko);
    } else if (a === 'g-actualiser') {
      b.disabled = true; b.textContent = 'Mise à jour…';
      api('google-actualiser', {}).then(function (j) { ok(j); toast('Avis Google mis à jour.'); }).catch(ko);
    } else if (a === 'g-changer') {
      G.place_id = ''; gResultats = null; majGoogle();
    } else if (a === 'g-oublier') {
      demander('Déconnecter Google ?', 'La note et les avis Google ne seront plus affichés sur le site. Vous pourrez reconnecter Google plus tard.', [{ txt: 'Annuler', val: false }, { txt: 'Déconnecter', val: true, cls: 'btn-danger' }])
        .then(function (o) { if (o) api('google-oublier', {}).then(ok).catch(ko); });
    }
  }


  // =============== Événements ===============
  var THEMES = [['Violet', '#700954'], ['Bordeaux', '#5e1426'], ['Sapin (Noël)', '#1c4634'], ['Printemps (Pâques)', '#4f7a2b'], ['Noir et or', '#2a2118'], ['Rouge', '#b3261e'], ['Bleu nuit', '#1d3557'], ['Orange', '#c2571a'], ['Rose', '#f4c6d4'], ['Crème', '#f2e6d3']];
  function statutEvt(e) {
    var t = E.aujourdhui;
    if (!e.actif) return ['gris', 'Masqué sur le site'];
    if (e.masquer_apres && e.date && evtFin(e) < t) return ['gris', 'Date passée : masqué automatiquement'];
    if (e.reservation.active && e.reservation.date && e.reservation.date < t) return ['orange', 'En ligne · réservations closes'];
    if (e.reservation.en_ligne === false) return ['bleu', 'En ligne · commandes par téléphone'];
    return ['vert', 'En ligne · commande en ligne ouverte'];
  }
  // Formats de vente (Entier, Demi, Tranche, Au kilo, Douzaine…) et un choix (Ouvertes / Fermées…) pour un produit d'événement
  var varOuverts = {};
  // unité du prix d'un format : [libellé par défaut, suffixe, choix du sélecteur]
  var UNITES = { '': ['Format', '', 'À l’unité'], kg: ['Au kilo', '/kg', 'Prix au kilo'], '500g': ['Les 500 g', '/500 g', 'Les 500 g'], portion: ['La portion', '/portion', 'La portion'], pers: ['Par personne', '/pers.', 'Par personne'] };
  function uniteDe(f) { return f ? (f.unite != null && UNITES[f.unite] ? f.unite : f.kg ? 'kg' : '') : ''; }
  function formatNom(f) { return f.nom || UNITES[uniteDe(f)][0]; }
  function formatSuffixe(f) { return UNITES[uniteDe(f)][1]; }
  var PRESETS_FORMATS = { entier: ['Entier', 'Demi', 'Tranche'], douzaine: ['Douzaine', 'Demi-douzaine'], kg: ['Au kilo'], piece: ['À la pièce'], format: [''] };
  var PRESETS_CHOIX = { ouvertes: ['Ouvertes', 'Fermées'], cuisson: ['Cuit', 'Cru'], choix: [''] };
  function panneauVariantes(it, pi, prixCat) {
    var fs = it.formats || [], ch = it.option ? it.option.choix : [];
    var lf = fs.map(function (f, k) {
      var u = uniteDe(f);
      return '<div class="var-ligne"><input data-p="' + pi + '.formats.' + k + '.nom" value="' + esc(f.nom) + '" placeholder="' + (u ? UNITES[u][0] : 'ex. Entier, Demi, Tranche…') + '" aria-label="Format">' +
        '<span class="var-prix"><input class="prix" data-p="' + pi + '.formats.' + k + '.prix" data-prix value="' + esc(f.prix) + '" placeholder="' + esc(prixCat || (u === 'kg' ? '79.00 €' : '12.00 €')) + '" inputmode="decimal" aria-label="Prix"></span>' +
        '<select class="var-unite" data-p="' + pi + '.formats.' + k + '.unite" aria-label="Le prix est…" title="Au kilo et les 500 g : le client choisit le poids (par 100 g), le prix exact se fait à la pesée">' +
          Object.keys(UNITES).map(function (x) { return '<option value="' + x + '"' + (x === u ? ' selected' : '') + '>' + UNITES[x][2] + '</option>'; }).join('') + '</select>' +
        boutonsOrdre(pi + '.formats', k, fs.length) + '</div>';
    }).join('');
    var lc = ch.map(function (c, k) {
      return '<div class="var-ligne var-ligne-choix"><input data-p="' + pi + '.option.choix.' + k + '.nom" value="' + esc(c.nom) + '" placeholder="ex. Ouvertes" aria-label="Choix">' +
        '<span class="var-prix"><i>+</i><input class="prix" data-p="' + pi + '.option.choix.' + k + '.prix" data-prix value="' + esc(c.prix) + '" placeholder="0.00 €" inputmode="decimal" aria-label="Supplément"></span>' +
        boutonsOrdre(pi + '.option.choix', k, ch.length) + '</div>';
    }).join('');
    function puce(type, cle, txt) { return '<button type="button" class="var-puce" data-act="var-ajout" data-p="' + pi + '" data-t="' + type + '" data-k="' + cle + '">' + ico('plus') + txt + '</button>'; }
    return '<div class="var-panneau">' +
      '<div class="var-bloc"><p class="var-titre">Formats de vente <small>Chaque format a son prix, et le menu à droite dit à quoi il correspond : à l’unité, au kilo, les 500 g, la portion ou par personne. Au kilo et les 500 g : le client choisit le poids, le prix exact se fait à la pesée.</small></p>' + lf +
        '<div class="var-puces">' + puce('f', 'entier', 'Entier · Demi · Tranche') + puce('f', 'douzaine', 'Douzaine · Demi-douzaine') + puce('f', 'kg', 'Au kilo') + puce('f', 'piece', 'À la pièce') + puce('f', 'format', 'Autre format') + '</div></div>' +
      '<div class="var-bloc"><p class="var-titre">Choix pour le client <small>ex. huîtres ouvertes ou fermées. Supplément facultatif, ajouté au prix de chaque format.</small></p>' +
        (ch.length ? '<input class="var-question" data-p="' + pi + '.option.titre" value="' + esc(it.option.titre) + '" placeholder="Intitulé du choix (facultatif), ex. Ouverture" aria-label="Intitulé du choix">' : '') + lc +
        '<div class="var-puces">' + puce('c', 'ouvertes', 'Ouvertes · Fermées') + puce('c', 'cuisson', 'Cuit · Cru') + puce('c', 'choix', 'Autre choix') + '</div></div>' +
      '<label class="champ var-desc"><span>Précision <em>facultatif</em></span><input data-p="' + pi + '.desc" value="' + esc(it.desc || '') + '" placeholder="ex. Pièce d’environ 1 kg · fait maison · pour 6 personnes"></label>' +
      apercuVariantes(it, prixCat) + '</div>';
  }
  // Ce que le client verra (une ligne par façon de commander), pour vérifier d'un coup d'œil
  function apercuVariantes(it, prixCat) {
    var fs = (it.formats || []).length ? it.formats : [null], os = it.option && it.option.choix.length ? it.option.choix : [null];
    if (fs[0] === null && os[0] === null) return '';
    var l = [];
    os.forEach(function (o) { fs.forEach(function (f) {
      var px = prixNum(f && f.prix ? f.prix : prixCat) + (o ? prixNum(o.prix) : 0);
      l.push('<li><span>' + esc([f ? formatNom(f) : '', o ? o.nom || 'Choix' : ''].filter(Boolean).join(' · ')) + '</span><b>' + (px ? euros(px) + (f ? formatSuffixe(f) : '') : '<em>prix ?</em>') + '</b></li>');
    }); });
    return '<div class="var-apercu"><p>Le client pourra commander :</p><ul>' + l.join('') + '</ul></div>';
  }
  // Événements repliables : replié, on ne voit que l'en-tête (activé, statut, nom, date). Choix gardé pendant la session.
  // Par défaut : déplié s'il n'y a qu'un événement, replié sinon.
  function evtOuvert(i, v) {
    var o = {}; try { o = JSON.parse(lire('evtOuverts') || '{}'); } catch (e) {}
    if (v === undefined) return i in o ? o[i] : site.evenements.length < 2;
    o[i] = v; ecrire('evtOuverts', JSON.stringify(o));
  }
  // Aperçu de la carte de l'événement telle qu'elle apparaît sur le site (couleurs, plats, formules, formats)
  function couleursEvt(hex) {
    var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '') || [0, '70', '09', '54'];
    var c = [1, 2, 3].map(function (k) { return parseInt(m[k], 16); });
    var lin = function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
    var clair = .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]) > .35, t = clair ? 0 : 255;
    var mix = 'rgb(' + c.map(function (v) { return Math.round(v + (t - v) * .72); }).join(',') + ')';
    return { fond: '#' + m[1] + m[2] + m[3], texte: clair ? '#1d171b' : '#fff', accent: mix, clair: clair };
  }
  // 2e ligne sous le nom d'un plat : son accompagnement
  function ligneAccomp(it, pi) {
    return '<label class="accomp-ligne"><span aria-hidden="true">↳</span><input data-p="' + pi + '.accomp" value="' + esc(it.accomp || '') + '" placeholder="Accompagnement (2e ligne, facultatif) · ex. Gratin dauphinois et marrons" aria-label="Accompagnement"></label>';
  }
  // Liste des produits dans les aperçus (événement et offre « Sur commande ») ; epuise : afficher l'étiquette « Épuisé »
  function apercuProduits(items, epuise) {
    return items.map(function (it, k) {
      if (!it.nom) return '';
      var acc = it.accomp ? '<small class="ap-accomp">' + esc(it.accomp) + '</small>' : '', ep = epuise && it.epuise ? ' <em>Épuisé</em>' : '';
      if (it.cat) return '<li class="ap-cat"><span>' + esc(it.nom) + (it.prix ? ' <i>tout compris</i>' + ep : '') + '</span>' + (it.prix ? '<b>' + esc(it.prix) + '</b>' : '') + '</li>';
      if (prixCatEvt(items, k)) return '<li class="ap-inclus"><span>' + esc(it.nom) + acc + '</span></li>';
      var fs = it.formats || [], ch = it.option ? it.option.choix : [];
      var chips = fs.map(function (f) { var px = f.prix || prixEvt(items, k); return '<span>' + esc(formatNom(f)) + (px ? ' <b>' + esc(px) + formatSuffixe(f) + '</b>' : '') + '</span>'; }).join('') +
        (ch.length ? '<span class="ap-choix">' + esc((it.option.titre ? it.option.titre + ' : ' : '') + ch.map(function (x) { return x.nom + (x.prix ? ' (+' + x.prix + ')' : ''); }).join(' ou ')) + '</span>' : '');
      return '<li' + (ep ? ' class="ap-epuise"' : '') + '><span>' + esc(it.nom) + ep + acc + '</span>' + (!fs.length && !ch.length && it.prix ? '<b>' + esc(it.prix) + '</b>' : '') +
        (it.desc || chips ? '<small>' + (it.desc ? '<span class="ap-desc">' + esc(it.desc) + '</span>' : '') + chips + '</small>' : '') + '</li>';
    }).join('');
  }
  function apercuEvt(e) {
    var cl = couleursEvt(e.couleur), ph = E.photos.filter(function (x) { return x.nom === e.photo; })[0];
    var quand = e.date ? evtQuand(e) : '';
    var items = apercuProduits(e.items, true);
    return '<div class="ap-evt' + (cl.clair ? ' ap-clair' : '') + '" style="--f:' + cl.fond + ';--t:' + cl.texte + ';--a:' + cl.accent + '">' +
      (ph ? '<img src="' + esc(ph.url) + '" alt="">' : '') +
      (quand ? '<span class="ap-quand">' + esc(quand.charAt(0).toUpperCase() + quand.slice(1)) + '</span>' : '<span class="ap-quand ap-vide">Pas encore de date</span>') +
      '<h3>' + esc(e.titre || 'Nom de l’événement') + '</h3>' + (e.accroche ? '<p class="ap-accroche">' + esc(e.accroche) + '</p>' : '') +
      (items ? '<ul>' + items + '</ul>' : '<p class="ap-vide">Ajoutez des plats ou produits…</p>') +
      (Array.isArray(e.lignes) ? e.lignes : String(e.lignes || '').split('\n')).filter(Boolean).map(function (l) { return '<p class="ap-ligne">' + esc(l) + '</p>'; }).join('') +
      (e.cta ? '<p class="ap-cta">' + esc(e.cta) + '</p>' : '') + '<span class="ap-btn">Réserver en ligne</span>' +
      (e.actif ? '' : '<p class="ap-off">Désactivé : non visible sur le site</p>') + '</div>';
  }
  // Données des visuels « réseaux » d'un événement (dessinés par visuels.js) : couleurs, produits, prix, bouton de réservation
  function donneesVisuelEvt(e) {
    var lignes = [];
    e.items.forEach(function (it, k) {
      if (!it.nom) return;
      if (it.cat && !it.prix) return lignes.push({ t: 'cat', nom: it.nom });
      if (it.cat) {   // formule : son contenu en dessous
        var cont = []; for (var j = k + 1; j < e.items.length && !e.items[j].cat; j++) if (e.items[j].nom) cont.push(e.items[j].nom);
        return lignes.push({ t: 'formule', nom: it.nom, prix: euros(prixNum(it.prix)).replace(' €', ' €'), sous: cont.join(' · '), epuise: it.epuise });
      }
      if (prixCatEvt(e.items, k)) return;   // contenu d'une formule
      var vs = evtVariantes(e.items, k), px = '';
      if (vs.length > 1) { var m = null; vs.forEach(function (v) { if (prixNum(v.prix) && (!m || prixNum(v.prix) < prixNum(m.prix))) m = v; }); if (m) px = 'dès ' + m.prix + (m.suffixe || ''); }
      else if (vs.length) px = vs[0].prix ? vs[0].prix + (vs[0].suffixe || '') : '';
      lignes.push({ t: 'prod', nom: it.nom, prix: px, sous: it.accomp || it.desc || '', epuise: it.epuise });
    });
    var ouvert = !(e.reservation.active && e.reservation.date && e.reservation.date < E.aujourdhui);
    var enLigne = ouvert && E.commande.actif && e.reservation.en_ligne !== false;
    var ph = E.photos.filter(function (x) { return x.nom === e.photo; })[0];
    var q = e.date ? evtQuand(e) : '';
    return {
      titre: e.titre || 'Événement', quand: q ? q.charAt(0).toUpperCase() + q.slice(1) : '', accroche: e.accroche || '',
      couleurs: couleursEvt(e.couleur), photo: ph ? ph.url : '', lignes: lignes,
      phrases: (Array.isArray(e.lignes) ? e.lignes : String(e.lignes || '').split('\n')).filter(Boolean),
      cta: !ouvert ? 'Réservations closes · merci !' : enLigne ? 'Réservez sur lejardinparmentier.fr' : 'Réservations au 09 50 17 39 62',
      sous_cta: (ouvert && e.reservation.active && e.reservation.date ? 'Jusqu’au ' + dateLongue(e.reservation.date).toLowerCase() + ' · ' : '') + (enLigne ? '09 50 17 39 62 · ' : '') + '9 place Parmentier, Montdidier',
      nomFichier: (e.titre || 'evenement').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    };
  }
  function blocVisuelsEvt(i) {
    var fv = window.Visuels && Visuels.formatVideo(), mp4 = fv && fv.indexOf('mp4') >= 0;
    function carte(fmt, titre, sous, boutons, cls) {
      return '<div class="visuel' + (cls || '') + '"><div class="visuel-cadre"><canvas class="ve-apercu" data-format="' + fmt + '" data-i="' + i + '" width="270" height="340" aria-hidden="true"></canvas></div>' +
        '<strong>' + titre + '</strong><small>' + sous + '</small><small class="ve-pages" data-pages="' + fmt + '-' + i + '"></small><div class="visuel-actions">' + boutons + '</div></div>';
    }
    return '<div class="ve-bloc"><p class="ve-titre"><b>Visuels pour les réseaux</b><small>Aux couleurs de l’événement, créés à partir de ce formulaire (même avant d’enregistrer). Trop de produits pour une image : plusieurs images à publier en carrousel.</small></p>' +
      '<div class="visuels-grille">' +
        carte('carre', 'Carré', '1080 × 1080 · fil Instagram, Facebook', '<button type="button" class="btn btn-violet" data-act="ve-image" data-format="carre" data-i="' + i + '">Télécharger</button>') +
        carte('post', 'Publication', '1080 × 1350 · Instagram, Facebook', '<button type="button" class="btn btn-violet" data-act="ve-image" data-format="post" data-i="' + i + '">Télécharger</button>') +
        carte('story', 'Story', '1080 × 1920 · image fixe', '<button type="button" class="btn btn-violet" data-act="ve-image" data-format="story" data-i="' + i + '">Télécharger</button>') +
        carte('story', 'Story animée', '1080 × 1920 · ' + (fv ? (mp4 ? 'vidéo MP4' : 'vidéo WebM') : 'non disponible sur ce navigateur'),
          '<button type="button" class="btn btn-violet" data-act="ve-video" data-i="' + i + '"' + (fv ? '' : ' disabled') + '>Créer la vidéo</button><button type="button" class="btn btn-discret" data-act="ve-jouer" data-i="' + i + '">▶ Aperçu</button>', ' visuel-video') +
      '</div>' + (fv && !mp4 ? '<p class="aide petit">Ce navigateur crée la vidéo en WebM, qu’Instagram n’accepte pas toujours : pour un MP4, utilisez Chrome, Edge ou Safari à jour.</p>' : '') + '</div>';
  }
  var veT;
  function dessinerVisuelsEvt() {
    if (!window.Visuels || !Visuels.evt) return;
    app.querySelectorAll('canvas.ve-apercu').forEach(function (cv) {
      var e = site.evenements[+cv.dataset.i]; if (!e) return;
      Visuels.evt.apercu(cv, cv.dataset.format, donneesVisuelEvt(e)).then(function (n) {
        var z = app.querySelector('[data-pages="' + cv.dataset.format + '-' + cv.dataset.i + '"]');
        if (z) z.textContent = n > 1 ? n + ' images (carrousel)' : '';
      });
    });
  }
  function majApercuEvt(i) { var z = document.getElementById('ap-evt-' + i); if (z && site.evenements[i]) z.innerHTML = apercuEvt(site.evenements[i]); }
  // Éditeur de la liste de produits (événements et commandes spéciales) : catégories, formules, produits, formats et choix
  function editeurItems(p, e) {
    var ni = e.items.length;
    return e.items.map(function (it, j) {
        if (it.cat) return '<div class="item-ligne item-cat"><span class="item-cat-tag">' + (it.prix ? 'Formule' : 'Catégorie') + '</span><input class="fort" data-p="' + p + '.items.' + j + '.nom" value="' + esc(it.nom) + '" placeholder="ex. Entrées, Plats, Desserts" aria-label="Catégorie">' +
          '<input class="prix" data-p="' + p + '.items.' + j + '.prix" data-prix value="' + esc(it.prix) + '" placeholder="Prix formule" inputmode="decimal" aria-label="Prix de la formule" title="Avec un prix, la catégorie devient une formule tout compris : le client la commande en entier">' +
          (it.prix ? '<label class="interrupteur petit epuise" title="La formule reste affichée mais ne peut plus être réservée"><input type="checkbox" data-p="' + p + '.items.' + j + '.epuise"' + (it.epuise ? ' checked' : '') + '><span></span>Épuisé</label>' : '') +
          boutonsOrdre(p + '.items', j, ni) + '</div>' +
          (it.prix ? '<p class="formule-info">' + ico('ok') + '<span><b>Formule tout compris</b> : le client commande « ' + esc(it.nom || 'cette catégorie') + ' » en entier à ' + esc(it.prix) + '. Les produits en dessous sont son contenu.</span></p>' : '');
        var pi = p + '.items.' + j, nf = (it.formats || []).length, nc = it.option ? it.option.choix.length : 0, ouvert = varOuverts[pi];
        if (prixCatEvt(e.items, j)) return '<div class="item-groupe"><div class="item-ligne item-inclus"><input class="fort" data-p="' + pi + '.nom" value="' + esc(it.nom) + '" placeholder="ex. Foie gras maison" aria-label="Produit inclus">' +
          '<span class="prix-formats prix-cat" title="Inclus dans la formule de la catégorie">Inclus<small>formule</small></span>' + boutonsOrdre(p + '.items', j, ni) + '</div>' + ligneAccomp(it, pi) + '</div>';
        var resume = [nf ? pluriel(nf, 'format') : '', nc ? pluriel(nc, 'choix', 'choix') : ''].filter(Boolean).join(' · ');
        return '<div class="item-groupe' + (ouvert ? ' ouvert' : '') + '"><div class="item-ligne"><input class="fort" data-p="' + pi + '.nom" value="' + esc(it.nom) + '" placeholder="ex. Foie gras maison, Huîtres n°3…" aria-label="Produit">' +
          (nf ? '<span class="prix-formats" title="Les prix sont dans les formats">' + pluriel(nf, 'prix', 'prix') + '</span>' :
            prixCatEvt(e.items, j) ? '<span class="prix-formats prix-cat" title="Prix fixé par la catégorie : modifiez-le sur la ligne de la catégorie">' + esc(prixCatEvt(e.items, j)) + '<small>catégorie</small></span>' :
            '<input class="prix" data-p="' + pi + '.prix" data-prix value="' + esc(it.prix) + '" placeholder="' + esc(prixEvt(e.items, j) || '17.00 €') + '" inputmode="decimal" aria-label="Prix"' + (prixEvt(e.items, j) ? ' title="Vide : prix de la catégorie"' : '') + '>') +
          '<label class="interrupteur petit epuise" title="Tout est parti : le produit reste affiché mais ne peut plus être réservé"><input type="checkbox" data-p="' + pi + '.epuise"' + (it.epuise ? ' checked' : '') + '><span></span>Épuisé</label>' +
          boutonsOrdre(p + '.items', j, ni) + '</div>' + ligneAccomp(it, pi) +
          '<button type="button" class="var-btn' + (resume ? ' actif' : '') + '" data-act="var-ouvrir" data-p="' + pi + '" aria-expanded="' + !!ouvert + '">' + ico(ouvert ? 'haut' : 'bas') +
            (resume ? esc(resume) + (it.desc ? ' · précision' : '') : 'Formats, choix, précision' + (it.desc ? ' · précision ✓' : '')) + '</button>' +
          (ouvert ? panneauVariantes(it, pi, prixEvt(e.items, j)) : '') + '</div>';
      }).join('');
  }
  function vueEvenements() {
    var liste = site.evenements.map(function (e, i) {
      var p = 'evenements.' + i, st = statutEvt(e), ni = e.items.length;
      var items = editeurItems(p, e);
      var themes = THEMES.map(function (t) {
        return '<button type="button" class="pastille-couleur' + (e.couleur === t[1] ? ' choisie' : '') + '" data-act="couleur" data-p="' + p + '.couleur" data-c="' + t[1] + '" aria-pressed="' + (e.couleur === t[1]) + '"><span style="background:' + t[1] + '"></span>' + t[0] + '</button>';
      }).join('') + '<label class="pastille-couleur perso' + (THEMES.some(function (t) { return t[1] === e.couleur; }) ? '' : ' choisie') + '" title="Choisir n’importe quelle couleur"><input type="color" data-p="' + p + '.couleur" value="' + esc(e.couleur) + '"><span class="arc"></span>Autre couleur…</label>';
      var photos = photosChoix(p + '.photo', 'photo-' + i, e.photo, true);
      var ouv = evtOuvert(i), nbp = e.items.filter(function (x) { return !x.cat; }).length;
      var tete = '<div class="evt-bloc-tete"><label class="interrupteur grand"><input type="checkbox" data-p="' + p + '.actif"' + (e.actif ? ' checked' : '') + '><span></span><b>' + (e.actif ? 'Activé' : 'Désactivé') + '</b></label>' +
          '<span class="statut statut-' + st[0] + '">' + st[1] + '</span>' +
          '<div class="evt-bloc-actions"><button type="button" class="ib" data-act="dup-evt" data-i="' + i + '" title="Dupliquer (ex. pour l’an prochain)" aria-label="Dupliquer">' + ico('copie') + '</button>' +
          '<button type="button" class="ib ib-suppr" data-act="del" data-p="evenements" data-i="' + i + '" data-quoi="l’événement « ' + esc(e.titre) + ' »" title="Supprimer" aria-label="Supprimer">' + ico('suppr') + '</button></div>' +
          '<button type="button" class="evt-plier" data-act="evt-plier" data-i="' + i + '" aria-expanded="' + ouv + '"><span class="evt-plier-txt"><strong>' + esc(e.titre || 'Événement sans nom') + '</strong><small>' +
            esc([e.date ? evtQuand(e) : 'Pas de date', pluriel(nbp, 'produit')].join(' · ')) + '</small></span><span class="evt-plier-ico">' + ico(ouv ? 'haut' : 'bas') + (ouv ? 'Replier' : 'Déplier') + '</span></button></div>';
      if (!ouv) return '<section class="bloc evt-bloc ferme" style="border-top-color:' + esc(e.couleur) + '">' + tete + '</section>';
      return '<section class="bloc evt-bloc" style="border-top-color:' + esc(e.couleur) + '">' + tete + '<div class="evt-edition"><div class="evt-form">' +
        champ('Nom de l’événement', p + '.titre', { ph: 'ex. Beaujolais nouveau, Menu de Noël…' }) +
        '<div class="grille-2">' + champ('Date de l’événement', p + '.date', { type: 'date' }) + champ('Dernier jour', p + '.date_fin', { type: 'date', opt: true, aide: 'Seulement s’il dure plusieurs jours (ex. Noël : 24 → 25 décembre). Les clients choisissent leur jour de retrait.' }) + '</div>' +
        champ('Petit texte d’accroche', p + '.accroche', { zone: true, rows: 2, opt: true, ph: 'ex. On fête l’arrivée du Beaujolais nouveau !' }) +
        '<div class="champ"><span>Ce que vous proposez</span><div class="items-liste">' + items + '</div>' +
          '<div class="ajouts"><button type="button" class="btn-ajout" data-act="add" data-p="' + p + '.items" data-tpl="item">' + ico('plus') + 'Ajouter un produit ou un plat</button>' +
          '<button type="button" class="btn-ajout discret" data-act="add" data-p="' + p + '.items" data-tpl="catEvt">' + ico('plus') + 'Ajouter une catégorie <em>(Entrées, Plats…)</em></button></div></div>' +
        champ('Phrases mises en avant', p + '.lignes', { lignes: true, rows: 2, opt: true, ph: '« Sans oublier nos huîtres de Normandie »', aide: 'Une phrase par ligne, affichée en couleur sous les produits.' }) +
        champ('Phrase au-dessus du bouton Réserver', p + '.cta', { opt: true, ph: 'N’oubliez pas de réserver !' }) +
        '<div class="resa-bloc"><label class="champ num-depart"><span>Numérotation des commandes : premier numéro</span><input type="number" min="1" max="99999" inputmode="numeric" data-p="' + p + '.num_depart" value="' + (e.num_depart || 1) + '"><small>Par défaut 1. Mettez 21 si les n° 1 à 20 ont été pris sur papier. Ensuite, chaque commande prend le plus grand numéro + 1.</small></label></div>' +
        '<div class="resa-bloc resa-enligne"><label class="interrupteur"><input type="checkbox" data-p="' + p + '.reservation.en_ligne"' + (e.reservation.en_ligne !== false ? ' checked' : '') + '><span></span><b>Prise de commande en ligne</b></label>' +
          '<p class="aide">' + (e.reservation.en_ligne !== false ? (E.commande.actif ? 'Activée : les clients réservent sur le site (bouton « Réserver en ligne »).' : 'Activée ici, mais la réservation en ligne est fermée pour tout le site (onglet Réservations).') : 'Désactivée : l’événement reste affiché, avec seulement le bouton « Réserver au 09 50 17 39 62 ».') + '</p></div>' +
        '<div class="resa-bloc"><label class="interrupteur"><input type="checkbox" data-p="' + p + '.reservation.active"' + (e.reservation.active ? ' checked' : '') + '><span></span>Date limite de réservation</label>' +
          (e.reservation.active ? champ('Réservations acceptées jusqu’au (inclus)', p + '.reservation.date', { type: 'date', aide: 'Après cette date, le bouton Réserver est remplacé par « Réservations closes ».' }) : '<p class="aide">Désactivée : le bouton « Réserver » reste affiché jusqu’à l’événement.</p>') + '</div>' +
        '<div class="champ"><span>Couleur du bandeau</span><div class="couleurs">' + themes + '</div><small>Choisissez une suggestion ou « Autre couleur… ». Le texte passe automatiquement en blanc ou en noir pour rester lisible.</small></div>' +
        '<div class="champ"><span>Photo <em>facultatif</em></span>' + photos + '</div>' +
        '<label class="case"><input type="checkbox" data-p="' + p + '.popup"' + (e.popup ? ' checked' : '') + '> Afficher en fenêtre (pop-up) à l’arrivée des visiteurs sur le site</label>' +
        '<label class="case"><input type="checkbox" data-p="' + p + '.masquer_apres"' + (e.masquer_apres ? ' checked' : '') + '> Retirer automatiquement du site le lendemain de l’événement</label>' +
        '<div class="sim-bloc"><div><b>Tester la prise de commande</b><small>Ouvre la vraie fenêtre de réservation du site pour cet événement, comme un client. Rien n’est enregistré, aucun e-mail ne part. Fonctionne aussi avant d’enregistrer et pour un événement désactivé.</small></div>' +
          '<span class="sim-boutons"><button type="button" class="btn btn-ligne" data-act="simuler" data-i="' + i + '">' + ico('resa') + 'Simuler une prise de commande</button>' +
          (e.id ? '<button type="button" class="btn btn-discret" data-act="evt-commandes" data-id="' + esc(e.id) + '">' + ico('livre') + 'Voir ses commandes</button>' : '') + '</span></div>' +
        blocVisuelsEvt(i) +
        '</div><aside class="evt-apercu"><p class="evt-apercu-t">Aperçu sur le site <small>mis à jour en direct</small></p><div id="ap-evt-' + i + '">' + apercuEvt(e) + '</div>' +
          '<a class="lien evt-apercu-lien" href="./#evenements" target="_blank" rel="noopener">' + ico('oeil') + 'Voir la page en vrai (après enregistrement)</a></aside></div>' +
        '</section>';
    }).join('');
    return tete('Événements et menus spéciaux', 'Beaujolais nouveau, Noël, Pâques… Un événement activé apparaît en grand en haut du site, avec une annonce dans le haut de page.',
        '<a class="btn btn-discret" href="./#evenements" target="_blank" rel="noopener">' + ico('oeil') + 'Voir sur le site</a>' +
        '<button type="button" class="btn btn-violet" data-act="add" data-p="evenements" data-tpl="evenement">' + ico('plus') + 'Nouvel événement</button>') +
      (site.evenements.length > 1 ? '<p class="evt-tout"><button type="button" class="lien" data-act="evt-tout" data-v="1">Tout déplier</button><button type="button" class="lien" data-act="evt-tout" data-v="0">Tout replier</button></p>' : '') +
      (liste || '<p class="vide">Aucun événement. Créez-en un pour Noël, Pâques, le Beaujolais nouveau…</p>');
  }

  // =============== Sur commande (raclette, corbeilles de fruits, plateaux de fromages…) ===============
  function plierOuvert(cle, i, v) {
    var o = {}; try { o = JSON.parse(lire(cle + 'Ouverts') || '{}'); } catch (e) {}
    if (v === undefined) return i in o ? o[i] : (site.commandes || []).length < 2;
    o[i] = v; ecrire(cle + 'Ouverts', JSON.stringify(o));
  }
  function apercuCmd(c) {
    var ph = E.photos.filter(function (x) { return x.nom === c.photo; })[0];
    var items = apercuProduits(c.items, false);
    return '<div class="ap-cmd">' + (ph ? '<img src="' + esc(ph.url) + '" alt="">' : '') + '<div class="ap-cmd-corps">' +
      (c.delai ? '<span class="ap-cmd-delai">' + esc(c.delai) + '</span>' : '') +
      '<h3>' + esc(c.titre || 'Nom de l’offre') + '</h3>' + (c.accroche ? '<p class="ap-accroche">' + esc(c.accroche) + '</p>' : '') +
      (items ? '<ul>' + items + '</ul>' : '<p class="ap-vide">Ajoutez des produits…</p>') +
      (c.note ? '<p class="ap-cmd-note">' + esc(c.note) + '</p>' : '') + '<span class="ap-btn">Commander · 09 50 17 39 62</span>' +
      (c.actif ? '' : '<p class="ap-off">Pas en ligne : invisible sur le site</p>') + '</div></div>';
  }
  function majApercuCmd(i) { var z = document.getElementById('ap-cmd-' + i); if (z && site.commandes[i]) z.innerHTML = apercuCmd(site.commandes[i]); }
  function vueCommandes() {
    if (!site.commandes) site.commandes = [];
    var nbEnLigne = site.commandes.filter(function (c) { return c.actif; }).length;
    var liste = site.commandes.map(function (c, i) {
      var p = 'commandes.' + i, ouv = plierOuvert('cmd', i), nbp = c.items.filter(function (x) { return !x.cat; }).length;
      var tete = '<div class="evt-bloc-tete"><label class="interrupteur grand"><input type="checkbox" data-p="' + p + '.actif"' + (c.actif ? ' checked' : '') + '><span></span><b>' + (c.actif ? 'En ligne' : 'Pas en ligne') + '</b></label>' +
          '<span class="statut statut-' + (c.actif ? 'vert' : 'gris') + '">' + (c.actif ? 'Visible sur le site' : 'Brouillon : invisible sur le site') + '</span>' +
          '<div class="evt-bloc-actions"><button type="button" class="ib" data-act="dup-cmd" data-i="' + i + '" title="Dupliquer" aria-label="Dupliquer">' + ico('copie') + '</button>' +
          boutonsOrdre('commandes', i, site.commandes.length, { quoi: '« ' + (c.titre || 'cette offre') + ' »' }) + '</div>' +
          '<button type="button" class="evt-plier" data-act="cmd-plier" data-i="' + i + '" aria-expanded="' + ouv + '"><span class="evt-plier-txt"><strong>' + esc(c.titre || 'Offre sans nom') + '</strong><small>' +
            esc([pluriel(nbp, 'produit'), c.delai].filter(Boolean).join(' · ')) + '</small></span><span class="evt-plier-ico">' + ico(ouv ? 'haut' : 'bas') + (ouv ? 'Replier' : 'Déplier') + '</span></button></div>';
      if (!ouv) return '<section class="bloc evt-bloc cmd-bloc ferme">' + tete + '</section>';
      return '<section class="bloc evt-bloc cmd-bloc">' + tete + '<div class="evt-edition"><div class="evt-form">' +
        champ('Nom de l’offre', p + '.titre', { ph: 'ex. Soirée raclette, Corbeille de fruits, Plateau de fromages…' }) +
        champ('Petit texte de présentation', p + '.accroche', { zone: true, rows: 2, opt: true, ph: 'ex. Tout pour une raclette réussie : fromage au lait cru, charcuterie et pommes de terre.' }) +
        champ('Délai pour commander', p + '.delai', { opt: true, ph: 'ex. À commander 48 h à l’avance' }) +
        '<div class="champ"><span>Ce que vous proposez</span><div class="items-liste">' + editeurItems(p, c) + '</div>' +
          '<div class="ajouts"><button type="button" class="btn-ajout" data-act="add" data-p="' + p + '.items" data-tpl="item">' + ico('plus') + 'Ajouter un produit</button>' +
          '<button type="button" class="btn-ajout discret" data-act="add" data-p="' + p + '.items" data-tpl="catEvt">' + ico('plus') + 'Ajouter une catégorie ou une formule</button></div>' +
          '<small>Astuce : une catégorie avec un prix devient une formule tout compris (ex. « Raclette pour 4 · 60 € »). Les formats servent pour « par personne », « pour 4 », « au kilo »…</small></div>' +
        champ('Information en bas', p + '.note', { opt: true, ph: 'ex. Appareil à raclette prêté contre caution' }) +
        '<div class="champ"><span>Photo <em>facultatif</em></span>' + photosChoix(p + '.photo', 'photo-cmd-' + i, c.photo, true) + '</div>' +
        '</div><aside class="evt-apercu"><p class="evt-apercu-t">Aperçu sur le site <small>mis à jour en direct</small></p><div id="ap-cmd-' + i + '">' + apercuCmd(c) + '</div>' +
          '<a class="lien evt-apercu-lien" href="./#sur-commande" target="_blank" rel="noopener">' + ico('oeil') + 'Voir la page en vrai (une fois en ligne)</a></aside></div></section>';
    }).join('');
    return tete('Sur commande', 'Raclette, corbeilles de fruits, plateaux de fromages… Préparez vos offres ici : elles n’apparaissent sur le site qu’une fois passées « En ligne », dans une rubrique « Sur commande ».',
        (nbEnLigne ? '<a class="btn btn-discret" href="./#sur-commande" target="_blank" rel="noopener">' + ico('oeil') + 'Voir sur le site</a>' : '') +
        '<button type="button" class="btn btn-violet" data-act="add" data-p="commandes" data-tpl="commande">' + ico('plus') + 'Nouvelle offre</button>') +
      '<p class="cmd-etat">' + (nbEnLigne ? ico('ok') + pluriel(nbEnLigne, 'offre') + ' en ligne sur le site' : 'Rien n’est en ligne pour l’instant : la rubrique « Sur commande » n’apparaît pas encore sur le site.') + '</p>' +
      (site.commandes.length > 1 ? '<p class="evt-tout"><button type="button" class="lien" data-act="cmd-tout" data-v="1">Tout déplier</button><button type="button" class="lien" data-act="cmd-tout" data-v="0">Tout replier</button></p>' : '') +
      (liste || '<p class="vide">Aucune offre pour l’instant. Créez-en une : soirée raclette, corbeille de fruits, plateau de fromages…</p>');
  }

  // =============== Tableau de bord ===============
  var periodeStats = +(lire('periodeStats') || 30), cache = {};
  var PERIODES = [[7, '7 jours'], [30, '30 jours'], [90, '3 mois'], [365, '12 mois']];
  var SOURCES = { recherche: 'Recherche Google, Bing…', direct: 'Accès direct (adresse, favori)', facebook: 'Facebook, Instagram', maps: 'Google Maps', autre: 'Autres sites' };
  var APPAREILS = { mobile: 'Téléphone', ordinateur: 'Ordinateur', tablette: 'Tablette' };
  var JCOURTS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  function nf(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function evol(a, b) {
    if (!b) return a ? '<span class="evol neutre">nouveau</span>' : '';
    var v = Math.round((a - b) / b * 100);
    return '<span class="evol ' + (v > 0 ? 'hausse' : v < 0 ? 'baisse' : 'neutre') + '" title="par rapport à la période précédente">' + (v > 0 ? '↑ +' : v < 0 ? '↓ ' : '') + v + ' %</span>';
  }
  function vueStats() {
    var chips = PERIODES.map(function (p) { return '<button type="button" data-act="periodeStats" data-i="' + p[0] + '" aria-pressed="' + (p[0] === periodeStats) + '">' + p[1] + '</button>'; }).join('');
    var d = cache[periodeStats];
    if (!d) charger(periodeStats);
    return tete('Statistiques', 'Vos ventes (réservations), vos plats qui marchent le mieux, vos clients et la fréquentation du site.', '<div class="periodes" role="group" aria-label="Période">' + chips + '</div>') +
      '<div id="stats">' + (d ? stats(d) : '<p class="chargement">Chargement des statistiques…</p>') + '</div>';
  }
  function charger(n) {
    fetch(E.api + '?api=stats&jours=' + n, { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (j) {
      if (j.erreur) throw new Error(j.erreur);
      cache[n] = j;
      if (onglet === 'stats' && periodeStats === n) { var z = document.getElementById('stats'); if (z) z.innerHTML = stats(j); }
    }).catch(function (e) { var z = document.getElementById('stats'); if (z) z.innerHTML = '<p class="vide">' + esc(e.message) + '</p>'; });
  }
  function euro(n) { return (Math.round(n * 100) / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' €'; }
  function pct(a, b) { return b ? Math.round(a / b * 100) + ' %' : '–'; }
  function stats(d) {
    return ventesStats(d) + '<h2 class="stats-section">Site internet</h2>' + siteStats(d);
  }
  // ---------- Ventes : à partir des réservations ----------
  function ventesStats(d) {
    var V = d.ventes, T = V.total, A = V.avant;
    var tete_ = '<h2 class="stats-section">Ventes <small>réservations retirées ' + (periodeStats === 7 ? 'ces 7 derniers jours' : periodeStats === 30 ? 'ces 30 derniers jours' : periodeStats === 90 ? 'ces 3 derniers mois' : 'ces 12 derniers mois') + '</small></h2>';
    if (!V.premiere) return tete_ + '<div class="vide grand">Pas encore de réservation enregistrée.<br>Dès les premières commandes (au téléphone ou sur le site), vous verrez ici votre chiffre d’affaires, vos plats stars et vos clients fidèles.</div>';
    var tuiles = [
      ['Chiffre d’affaires', euro(T.ca), evol(T.ca, A.ca) + ' sur les plats réservés'],
      ['Commandes', nf(T.commandes), evol(T.commandes, A.commandes) + ' ' + (T.en_ligne ? T.en_ligne + ' en ligne' : 'réservations')],
      ['Parts vendues', nf(T.parts), evol(T.parts, A.parts) + ' plats et offres'],
      ['Panier moyen', T.commandes ? euro(T.ca / T.commandes) : '–', evol(T.commandes ? T.ca / T.commandes : 0, A.commandes ? A.ca / A.commandes : 0) + ' par commande']
    ].map(function (t) { return '<div class="tuile"><p>' + t[0] + '</p><strong>' + t[1] + '</strong><small>' + t[2] + '</small></div>'; }).join('');
    var max = V.plats.length ? V.plats[0].parts : 1;
    var palmares = '<div class="bloc stats-large"><div class="bloc-tete"><h2>Vos plats stars</h2><span class="compte">classés par parts vendues</span></div>' +
      (V.plats.length ? '<div class="pal-tab"><table class="palmares"><thead><tr><th>#</th><th>Plat</th><th class="n">Parts</th><th class="n">Chiffre d’affaires</th><th class="n">Servi</th><th></th></tr></thead><tbody>' + V.plats.map(function (p, i) {
        return '<tr><td class="rang' + (i < 3 ? ' podium' : '') + '">' + (i + 1) + '</td><td><b>' + esc(p.nom) + '</b>' + (p.epuise ? ' <span class="r-badge-epuise">épuisé ' + (p.epuise > 1 ? p.epuise + ' fois' : '1 fois') + '</span>' : '') + (p.type === 'special' ? ' <span class="r-orig">offre</span>' : p.type === 'evenement' ? ' <span class="r-orig">événement</span>' : '') +
          '<span class="pal-piste"><span style="width:' + (p.parts / max * 100) + '%"></span></span></td><td class="n"><b>' + p.parts + '</b></td><td class="n">' + euro(p.ca) + '</td><td class="n">' + (p.type === 'autre' ? '–' : pluriel(p.jours, 'jour')) + '</td><td class="n petit">' + (p.type !== 'autre' && p.jours ? (Math.round(p.parts / p.jours * 10) / 10).toString().replace('.', ',') + ' / jour' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="aide petit">Pas de réservation sur cette période.</p>') + '</div>';
    var C = V.clients, L = V.lettre;
    var clientsBloc = '<div class="bloc"><h2>Vos clients</h2><div class="mini-tuiles"><div><strong>' + C.uniques + '</strong><small>clients</small></div><div><strong>' + C.nouveaux + '</strong><small>nouveaux</small></div><div><strong>' + C.fideles + '</strong><small>déjà venus avant</small></div></div>' +
      (C.top.length ? '<p class="aide petit">Les plus fidèles sur la période</p><ol class="top-clients">' + C.top.map(function (c) { return '<li><span>' + esc(c.nom) + '</span><b>' + pluriel(c.n, 'commande') + '</b><small>' + euro(c.ca) + '</small></li>'; }).join('') + '</ol>' : '') + '</div>';
    var service = '<div class="bloc"><h2>Le service</h2><ul class="jauges">' +
      jauge('Payées', T.payees, T.commandes, 'vert') +
      jauge('Récupérées', T.recup, T.passees, 'violet', T.passees - T.recup ? (T.passees - T.recup) + ' non récupérée' + (T.passees - T.recup > 1 ? 's' : '') + ' (jours passés)' : 'aucun oubli') +
      jauge('Réservées en ligne', T.en_ligne, T.commandes, 'bleu') + '</ul>' +
      (V.avenir.commandes ? '<p class="a-venir">' + ico('cal') + '<span><b>' + pluriel(V.avenir.commandes, 'commande') + ' à venir</b> · ' + euro(V.avenir.ca) + ' déjà réservés</span></p>' : '') + '</div>';
    var messages = '<div class="bloc"><h2>Vos messages</h2><div class="mini-tuiles"><div><strong>' + L.inscrits + '</strong><small>reçoivent le menu</small></div><div><strong>' + (L.nouveaux ? '+' + L.nouveaux : '0') + '</strong><small>nouveaux inscrits</small></div><div><strong>' + L.sms_ok + '</strong><small>SMS de rappel</small></div></div>' +
      (L.desabo ? '<p class="aide petit">' + pluriel(L.desabo, 'désinscription') + ' sur la période.</p>' : '') + '<p class="aide petit">' + pluriel(L.clients, 'client') + ' dans votre fichier.</p></div>';
    var toujours = V.toujours.length ? '<div class="bloc"><h2>Le palmarès depuis le début</h2><ol class="top-clients">' + V.toujours.map(function (p) { return '<li><span>' + esc(p.nom) + '</span><b>' + p.parts + ' parts</b></li>'; }).join('') + '</ol><p class="aide petit">Depuis la première réservation, le ' + dateFr(V.premiere) + ' ' + V.premiere.slice(0, 4) + '.</p></div>' : '';
    return tete_ + '<div class="tuiles">' + tuiles + '</div>' +
      '<div class="bloc"><div class="bloc-tete"><h2>Chiffre d’affaires ' + (periodeStats <= 30 ? 'par jour' : periodeStats <= 90 ? 'par semaine' : 'par mois') + '</h2><span class="compte">Survolez une barre pour le détail</span></div>' +
        histoG(V.jours, function (x) { return x.ca; }, function (v) { return euro(v); }, function (x) { return [pluriel(x.commandes, 'commande'), pluriel(x.parts, 'part')]; }, 'Chiffre d’affaires sur la période') + '</div>' +
      '<div class="a-retenir bloc"><h2>À retenir</h2><ul>' + conseilsVentes(V).map(function (c) { return '<li>' + c + '</li>'; }).join('') + '</ul></div>' +
      '<div class="stats-grille">' + palmares +
        colonnes('Les jours qui vendent le plus', V.semaine, JCOURTS, null, 'part') + service + clientsBloc + messages + toujours +
      '</div>';
  }
  function jauge(nom, a, b, coul, aide) {
    var p = b ? Math.round(a / b * 100) : 0;
    return '<li><span class="jg-nom">' + nom + '</span><span class="jg-val">' + (b ? p + ' %' : '–') + ' <small>' + a + ' / ' + b + '</small></span><span class="jg-piste"><span class="jg-' + coul + '" style="width:' + p + '%"></span></span>' + (aide ? '<small class="jg-aide">' + aide + '</small>' : '') + '</li>';
  }
  function conseilsVentes(V) {
    var T = V.total, out = [], p = V.plats[0];
    if (p) out.push('Votre plat star : <b>' + esc(p.nom) + '</b>, avec ' + pluriel(p.parts, 'part') + ' (' + euro(p.ca) + ')' + (p.epuise ? ', et il a été épuisé ' + (p.epuise > 1 ? p.epuise + ' fois' : 'une fois') + ' : à refaire, en prévoyant un peu plus.' : '.'));
    var j = V.semaine.indexOf(Math.max.apply(null, V.semaine));
    if (Math.max.apply(null, V.semaine)) out.push('Le <b>' + JOURS[j].toLowerCase() + '</b> est le jour qui vend le plus : c’est le bon jour pour votre plat le plus généreux.');
    if (T.commandes) out.push('<b>' + pct(T.en_ligne, T.commandes) + '</b> des commandes ont été passées en ligne' + (T.en_ligne ? '.' : ' : pensez à partager le lien de réservation (lejardinparmentier.fr/#reserver) sur Facebook et Instagram.'));
    if (T.passees && T.passees - T.recup) out.push('<b>' + (T.passees - T.recup) + '</b> commande' + (T.passees - T.recup > 1 ? 's' : '') + ' passée' + (T.passees - T.recup > 1 ? 's' : '') + ' n’' + (T.passees - T.recup > 1 ? 'ont' : 'a') + ' pas été marquée' + (T.passees - T.recup > 1 ? 's' : '') + ' « récupérée ». Oubli de clic ou client pas venu ? Le rappel SMS aide à éviter ça.');
    if (V.clients.fideles) out.push('<b>' + V.clients.fideles + '</b> client' + (V.clients.fideles > 1 ? 's' : '') + ' sur ' + V.clients.uniques + ' étaient déjà venus avant : vos habitués comptent.');
    return out.length ? out : ['Pas encore assez de réservations sur cette période pour en tirer des conclusions.'];
  }
  // ---------- Site internet : la fréquentation ----------
  function siteStats(d) {
    var T = d.total, A = d.avant;
    var appels = T.tel + T.evt, appelsAvant = A.tel + A.evt;
    if (!d.premier) return '<div class="vide grand"><strong>Les statistiques démarrent dès la mise en ligne.</strong><br>Revenez d’ici quelques jours : vous verrez ici vos visiteurs, les appels et les itinéraires demandés depuis le site.</div>';
    var tuiles = [
      ['Visiteurs', T.visiteurs, A.visiteurs, nf(T.vues) + ' pages vues'],
      ['Appels depuis le site', appels, appelsAvant, 'clics sur le numéro'],
      ['Itinéraires demandés', T.itin, A.itin, 'ouverture de Google Maps'],
      ['E-mails', T.mail, A.mail, 'clics sur l’adresse e-mail']
    ].map(function (t) { return '<div class="tuile"><p>' + t[0] + '</p><strong>' + nf(t[1]) + '</strong><small>' + evol(t[1], t[2]) + ' ' + t[3] + '</small></div>'; }).join('');
    return '<div class="tuiles">' + tuiles + '</div>' +
      '<div class="bloc"><div class="bloc-tete"><h2>Visiteurs ' + (periodeStats <= 30 ? 'par jour' : periodeStats <= 90 ? 'par semaine' : 'par mois') + '</h2><span class="compte">Survolez une barre pour le détail</span></div>' + histo(d.jours) + '</div>' +
      '<div class="a-retenir bloc"><h2>À retenir</h2><ul>' + conseils(d).map(function (c) { return '<li>' + c + '</li>'; }).join('') + '</ul></div>' +
      '<div class="stats-grille">' +
        barres('D’où viennent vos visiteurs', d.sources, SOURCES) +
        barres('Sur quel appareil', d.appareils, APPAREILS) +
        barres('Cartes traiteur consultées', d.cartes, null, 'Nombre de fois où un onglet a été ouvert.') +
        barres('Réservations d’événements', d.evenements, null, 'Clics sur « Réserver » (appel téléphonique).') +
        (T.resa ? '<div class="bloc"><h2>Réservation en ligne</h2><ul class="jauges">' + jauge('Visiteurs qui ouvrent la réservation', T.resa, T.visiteurs, 'violet') + jauge('Réservations confirmées', T['resa-ok'], T.resa, 'vert', 'sur les fenêtres de réservation ouvertes') + '</ul></div>' : '') +
        colonnes('Jours de visite', d.semaine, JCOURTS) +
        colonnes('Heures de visite', d.heures, d.heures.map(function (x, h) { return h % 3 ? '' : h + 'h'; }), d.heures.map(function (x, h) { return h + ' h – ' + (h + 1) + ' h'; })) +
        barres('Clics vers vos réseaux', (function () { var r = {}; if (T.insta) r.Instagram = T.insta; if (T.fb) r.Facebook = T.fb; if (T.avis) r['Avis Google'] = T.avis; return r; })(), null, 'Visiteurs partis voir vos pages depuis le site.') +
        (Object.keys(d.sites).length ? barres('Autres sites qui vous envoient des visiteurs', d.sites) : '') +
      '</div>' +
      '<p class="stats-pied">Statistiques enregistrées depuis le ' + dateFr(d.premier) + ' ' + d.premier.slice(0, 4) + '. Mesure anonyme et sans cookie : aucune adresse IP n’est conservée, les robots et vos propres visites (quand vous êtes connecté ici) ne sont pas comptés. Les données de plus de 13 mois sont effacées automatiquement.</p>';
  }
  function conseils(d) {
    var T = d.total, out = [], tot = 0, k;
    for (k in d.appareils) tot += d.appareils[k];
    var mob = tot ? Math.round((d.appareils.mobile || 0) / tot * 100) : 0;
    if (tot) out.push('<b>' + mob + ' %</b> de vos visiteurs sont sur téléphone' + (mob >= 50 ? ' : le bouton « Appeler » en bas de l’écran est votre meilleur vendeur.' : '.'));
    var actions = T.tel + T.evt + T.itin + T.mail;
    if (T.visiteurs) out.push('<b>' + Math.round(actions / T.visiteurs * 100) + ' %</b> des visites se terminent par un appel, un itinéraire ou un e-mail (' + nf(actions) + ' actions).');
    var j = d.semaine.indexOf(Math.max.apply(null, d.semaine)), h = d.heures.indexOf(Math.max.apply(null, d.heures));
    if (T.visiteurs) out.push('Le jour le plus fréquenté est le <b>' + JOURS[j].toLowerCase() + '</b>, surtout vers <b>' + h + ' h</b> : le bon moment pour mettre à jour le menu de la semaine la veille.');
    var src = Object.keys(d.sources)[0];
    if (src) out.push('Première source de visiteurs : <b>' + (SOURCES[src] || src) + '</b>' + (src === 'facebook' ? ' : continuez à publier vos menus sur Facebook.' : src === 'recherche' ? ' : pensez à garder votre fiche Google à jour (horaires, photos).' : '.'));
    var c = Object.keys(d.cartes)[0];
    if (c) out.push('La carte traiteur la plus consultée : <b>' + esc(c) + '</b>.');
    return out.length ? out : ['Pas encore assez de visites sur cette période pour en tirer des conclusions.'];
  }
  // Histogramme générique : val(x) la valeur, fmt(v) son affichage, plus(x) les lignes de détail de l'infobulle
  function histoG(jours, val, fmt, plus, titre) {
    var g = [], cle = periodeStats <= 30 ? function (x) { return x.d; } : periodeStats <= 90 ? function (x) { var t = parse(x.d), l = (t.getDay() + 6) % 7; t.setDate(t.getDate() - l); return iso(t); } : function (x) { return x.d.slice(0, 7); };
    jours.forEach(function (x) {
      var k = cle(x), last = g[g.length - 1];
      if (!last || last.k !== k) g.push(last = { k: k, v: 0, x: {} });
      last.v += val(x); Object.keys(x).forEach(function (c) { if (typeof x[c] === 'number') last.x[c] = (last.x[c] || 0) + x[c]; });
    });
    var W = 800, H = 220, pg = 52, pb = 26, max = Math.max(4, Math.max.apply(null, g.map(function (x) { return x.v; })));
    var pas = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / pas) * pas; if (top / pas > 5) { pas *= 2; top = Math.ceil(max / pas) * pas; }
    var bw = (W - pg) / g.length, out = '';
    for (var y = 0; y <= top; y += pas) { var yy = H - pb - (y / top) * (H - pb - 10); out += '<line x1="' + pg + '" x2="' + W + '" y1="' + yy + '" y2="' + yy + '" class="grille"/><text x="' + (pg - 8) + '" y="' + (yy + 4) + '" class="axe" text-anchor="end">' + nf(y) + '</text>'; }
    var lbl = Math.ceil(g.length / 10);
    g.forEach(function (x, i) {
      var h = (x.v / top) * (H - pb - 10), bx = pg + i * bw + 1, w = Math.max(2, bw - 2), by = H - pb - h, r = Math.min(4, w / 2, h);
      var nom = periodeStats <= 30 ? dateFr(x.k) : periodeStats <= 90 ? 'semaine du ' + dateFr(x.k) : MOIS[+x.k.slice(5) - 1] + ' ' + x.k.slice(0, 4);
      var tip = esc(nom) + '|' + fmt(x.v) + '|' + plus(x.x).join('|');
      out += '<g class="b" data-tip="' + tip + '"><rect class="hit" x="' + (pg + i * bw) + '" y="0" width="' + bw + '" height="' + (H - pb) + '"/>' +
        (h > 0 ? '<path class="barre" d="M' + bx + ',' + (H - pb) + 'V' + (by + r) + 'q0,-' + r + ' ' + r + ',-' + r + 'h' + (w - 2 * r) + 'q' + r + ',0 ' + r + ',' + r + 'V' + (H - pb) + 'z"/>' : '') + '</g>';
      if (i % lbl === 0) out += '<text x="' + (pg + i * bw + bw / 2) + '" y="' + (H - 6) + '" class="axe" text-anchor="middle">' + (periodeStats <= 90 ? (parse(x.k).getDate() + '/' + (parse(x.k).getMonth() + 1)) : MOIS[+x.k.slice(5) - 1].slice(0, 4) + '.') + '</text>';
    });
    out += '<line x1="' + pg + '" x2="' + W + '" y1="' + (H - pb) + '" y2="' + (H - pb) + '" class="base"/>';
    return '<div class="graph"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(titre) + '">' + out + '</svg></div>';
  }
  // Histogramme vertical en SVG (une seule série, regroupée par semaine ou par mois sur les longues périodes)
  function histo(jours) {
    var g = [], cle = periodeStats <= 30 ? function (x) { return x.d; } : periodeStats <= 90 ? function (x) { var t = parse(x.d), l = (t.getDay() + 6) % 7; t.setDate(t.getDate() - l); return iso(t); } : function (x) { return x.d.slice(0, 7); };
    jours.forEach(function (x) { var k = cle(x), last = g[g.length - 1]; if (!last || last.k !== k) g.push(last = { k: k, v: 0, a: 0, d: x.d }); last.v += x.visiteurs; last.a += x.actions; });
    var W = 800, H = 220, pg = 34, pb = 26, max = Math.max(4, Math.max.apply(null, g.map(function (x) { return x.v; })));
    var pas = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / pas) * pas; if (top / pas > 5) { pas *= 2; top = Math.ceil(max / pas) * pas; }
    var bw = (W - pg) / g.length, out = '';
    for (var y = 0; y <= top; y += pas) { var yy = H - pb - (y / top) * (H - pb - 10); out += '<line x1="' + pg + '" x2="' + W + '" y1="' + yy + '" y2="' + yy + '" class="grille"/><text x="' + (pg - 8) + '" y="' + (yy + 4) + '" class="axe" text-anchor="end">' + y + '</text>'; }
    var lbl = Math.ceil(g.length / 10);
    g.forEach(function (x, i) {
      var h = (x.v / top) * (H - pb - 10), bx = pg + i * bw + 1, w = Math.max(2, bw - 2), by = H - pb - h, r = Math.min(4, w / 2, h);
      var nom = periodeStats <= 30 ? dateFr(x.k) : periodeStats <= 90 ? 'semaine du ' + dateFr(x.k) : MOIS[+x.k.slice(5) - 1] + ' ' + x.k.slice(0, 4);
      var tip = esc(nom) + '|' + x.v + ' visiteur' + (x.v > 1 ? 's' : '') + '|' + x.a + ' action' + (x.a > 1 ? 's' : '') + ' (appel, itinéraire, e-mail)';
      out += '<g class="b" data-tip="' + tip + '"><rect class="hit" x="' + (pg + i * bw) + '" y="0" width="' + bw + '" height="' + (H - pb) + '"/>' +
        (h > 0 ? '<path class="barre" d="M' + bx + ',' + (H - pb) + 'V' + (by + r) + 'q0,-' + r + ' ' + r + ',-' + r + 'h' + (w - 2 * r) + 'q' + r + ',0 ' + r + ',' + r + 'V' + (H - pb) + 'z"/>' : '') + '</g>';
      if (i % lbl === 0) out += '<text x="' + (pg + i * bw + bw / 2) + '" y="' + (H - 6) + '" class="axe" text-anchor="middle">' + (periodeStats <= 90 ? (parse(x.k).getDate() + '/' + (parse(x.k).getMonth() + 1)) : MOIS[+x.k.slice(5) - 1].slice(0, 4) + '.') + '</text>';
    });
    out += '<line x1="' + pg + '" x2="' + W + '" y1="' + (H - pb) + '" y2="' + (H - pb) + '" class="base"/>';
    return '<div class="graph"><svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Visiteurs sur la période">' + out + '</svg><div class="infobulle" hidden></div></div>';
  }
  function barres(titre, obj, noms, aide) {
    var k = Object.keys(obj || {}), tot = k.reduce(function (t, x) { return t + obj[x]; }, 0), max = k.length ? obj[k[0]] : 0;
    return '<div class="bloc"><h2>' + titre + '</h2>' + (aide ? '<p class="aide petit">' + aide + '</p>' : '') +
      (k.length ? '<ul class="hbarres">' + k.map(function (x) {
        return '<li><span class="hb-nom">' + esc(noms && noms[x] || x) + '</span><span class="hb-val">' + nf(obj[x]) + ' <small>' + Math.round(obj[x] / tot * 100) + ' %</small></span><span class="hb-piste"><span style="width:' + (obj[x] / max * 100) + '%"></span></span></li>';
      }).join('') + '</ul>' : '<p class="aide petit">Pas encore de données sur cette période.</p>') + '</div>';
  }
  function colonnes(titre, vals, labels, tips, unite) {
    unite = unite || 'visiteur';
    var max = Math.max.apply(null, vals) || 1;
    return '<div class="bloc"><h2>' + titre + '</h2><div class="colonnes" style="--n:' + vals.length + '">' + vals.map(function (v, i) {
      return '<div class="col" data-tip="' + esc((tips ? tips[i] : labels[i]) + '|' + v + ' ' + unite + (v > 1 ? 's' : '')) + '"><span class="col-b' + (v === max && v ? ' max' : '') + '" style="height:' + (v / max * 100) + '%"></span><small>' + labels[i] + '</small></div>';
    }).join('') + '</div></div>';
  }
  // Infobulle commune aux graphiques
  app.addEventListener('mousemove', function (e) {
    var b = e.target.closest('[data-tip]'), g = e.target.closest('.graph, .colonnes');
    document.querySelectorAll('.infobulle-flottante').forEach(function (x) { if (!b) x.remove(); });
    if (!b || !g) return;
    var tip = document.querySelector('.infobulle-flottante') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'infobulle-flottante' }));
    var p = b.dataset.tip.split('|');
    tip.innerHTML = '<b>' + p[0] + '</b>' + p.slice(1).map(function (x) { return '<span>' + x + '</span>'; }).join('');
    var x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = x + 'px'; tip.style.top = (e.clientY - tip.offsetHeight - 12) + 'px';
    document.querySelectorAll('.b.on, .col.on').forEach(function (z) { z.classList.remove('on'); }); b.classList.add('on');
  });
  app.addEventListener('mouseleave', function () { document.querySelectorAll('.infobulle-flottante').forEach(function (x) { x.remove(); }); }, true);

  function envoyerPhoto(input) {
    var f = input.files[0]; if (!f) return;
    if (VISITE) { input.value = ''; return toast('Mode visite : l’envoi de photos est désactivé.'); }
    var lab = input.closest('.envoyer'); lab.classList.add('envoi');
    lab.querySelector('.sans').textContent = 'Envoi…';
    var fd = new FormData(); fd.append('photo', f);
    fetch(E.api + '?api=photo', { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF': E.csrf }, body: fd })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) throw new Error(j.erreur || 'Envoi impossible.');
        E.photos.unshift({ nom: j.nom, url: j.url });
        set(input.dataset.envoi, j.nom); render(true);
        toast('Photo ajoutée. Pensez à enregistrer.');
      })
      .catch(function (e) { toast(e.message, true); render(true); });
  }

  // Corbeille sur une photo : confirmation (en précisant où elle est utilisée), puis suppression sur le serveur
  function supprimerPhoto(nom) {
    var ph = E.photos.filter(function (x) { return x.nom === nom; })[0]; if (!ph) return;
    if (VISITE) return toast('Mode visite : rien n’est supprimé.');
    var usages = [];
    site.menus.forEach(function (c) { if (c.photo === nom) usages.push('la carte « ' + esc(c.titre) + ' »'); });
    site.evenements.forEach(function (e) { if (e.photo === nom) usages.push('l’événement « ' + esc(e.titre) + ' »'); });
    demander('Supprimer cette photo ?', '<img src="' + esc(ph.url) + '" alt="" class="modale-photo">' +
      (usages.length ? 'Elle est utilisée par ' + usages.join(', ') + ' : ' + (usages.length > 1 ? 'ils seront affichés' : 'elle sera affichée') + ' sans photo.<br>' : '') +
      'La photo sera effacée définitivement du site.', [{ txt: 'Garder', val: false }, { txt: 'Supprimer', val: true, cls: 'btn-danger' }])
      .then(function (r) {
        if (!r) return;
        api('photo-suppr', { nom: nom }).then(function () {
          E.photos = E.photos.filter(function (x) { return x.nom !== nom; });
          [site, saved].forEach(function (s) { s.menus.concat(s.evenements, s.commandes || []).forEach(function (x) { if (x.photo === nom) x.photo = ''; }); }); cacheSaved = new WeakMap();
          render(true);
          toast('Photo supprimée.');
        }).catch(function (e) { toast(e.message, true); });
      });
  }

  // =============== Utilisateurs / Mon compte ===============
  // Garde la session active tant que le back-office est ouvert (toutes les 10 minutes, et au retour sur l'onglet)
  function ping() {
    fetch(E.api + '?api=ping', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) {
      if (r.status === 401) toast('Vous avez été déconnecté : rechargez la page pour vous reconnecter.', true);
    }).catch(function () {});
  }
  setInterval(ping, 10 * 60 * 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) ping(); });
  function api(action, data) {
    return fetch(E.api + '?api=' + action, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF': E.csrf }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return { erreur: 'Réponse inattendue du serveur.' }; }); })
      .then(function (j) { if (!j.ok) throw new Error(j.erreur || 'Erreur.'); return j; });
  }
  function dateHeure(s) { if (!s) return 'jamais'; var d = s.slice(0, 10); return dateFr(d) + ' ' + d.slice(0, 4) + (s.length > 10 ? ' à ' + s.slice(11, 16).replace(':', 'h') : ''); }
  function vueComptes() {
    if (VISITE) return tete('Mon compte', '') + '<section class="bloc"><p><b>Compte visiteur</b> (' + esc(E.moi.email) + ')</p><p class="aide">Ce compte sert à découvrir le back-office : vous pouvez parcourir tous les onglets et essayer les champs, mais aucune modification n’est enregistrée sur le site.</p></section>';
    var admin = E.moi.role === 'admin';
    var liste = admin ? '<section class="bloc"><div class="bloc-tete"><h2>Utilisateurs</h2><span class="compte">' + pluriel(E.comptes.length, 'compte') + '</span></div><div class="comptes-liste">' +
      E.comptes.map(function (u) {
        return '<div class="compte-ligne"><span class="avatar grand">' + esc((u.nom || u.identifiant).charAt(0).toUpperCase()) + '</span>' +
          '<div class="compte-txt"><strong>' + esc(u.nom || u.identifiant) + (u.id === E.moi.id ? ' <em>(vous)</em>' : '') + '</strong><small>' + esc(u.identifiant) + ' · ' + esc(u.email) + '</small></div>' +
          '<span class="statut statut-' + (u.role === 'admin' ? 'violet' : 'gris') + '">' + esc(E.roles[u.role]) + '</span>' +
          '<small class="compte-der">Dernière connexion : ' + dateHeure(u.derniere) + '</small>' +
          '<div class="compte-actions"><button type="button" class="btn btn-discret" data-act="compte-modif" data-id="' + u.id + '">' + ico('crayon') + 'Modifier</button>' +
          (u.id !== E.moi.id ? '<button type="button" class="ib ib-suppr" data-act="compte-suppr" data-id="' + u.id + '" title="Supprimer" aria-label="Supprimer ' + esc(u.identifiant) + '">' + ico('suppr') + '</button>' : '') + '</div></div>';
      }).join('') + '</div></section>' : '';
    return tete(admin ? 'Utilisateurs' : 'Mon compte', admin ? 'Les personnes qui peuvent se connecter au back-office, avec leur identifiant ou leur adresse e-mail. Les éditeurs gèrent le contenu ; seuls les administrateurs gèrent les comptes.' : 'Votre compte et votre mot de passe.',
        admin ? '<button type="button" class="btn btn-violet" data-act="compte-modif">' + ico('plus') + 'Nouvel utilisateur</button>' : '') + liste +
      '<section class="bloc mon-mdp"><div class="bloc-tete"><h2>Changer mon mot de passe</h2><span class="compte">' + esc(E.moi.identifiant) + ' · ' + esc(E.moi.email) + '</span></div>' +
        '<div class="grille-3"><label class="champ"><span>Mot de passe actuel</span><input type="password" id="mdp-actuel" autocomplete="current-password"></label>' +
        '<label class="champ"><span>Nouveau mot de passe</span><input type="password" id="mdp-nouveau" autocomplete="new-password" minlength="10"></label>' +
        '<label class="champ"><span>Confirmation</span><input type="password" id="mdp-conf" autocomplete="new-password"></label></div>' +
        '<p class="aide petit">10 caractères minimum, avec au moins une lettre et un chiffre.</p>' +
        '<button type="button" class="btn btn-violet" data-act="mdp">Changer le mot de passe</button></section>' +
      (admin ? '<div id="smtp">' + blocSmtp() + '</div>' : '');
  }
  // ---------- Envoi des e-mails : boîte mail OVH connectée en SMTP ----------
  var SMTP = null, smtpEdition = false;
  function blocSmtp() {
    if (!SMTP) { getJSON('smtp').then(function (j) { SMTP = j; var z = document.getElementById('smtp'); if (z) z.innerHTML = blocSmtp(); }).catch(function () {}); return ''; }
    var S = SMTP, form = !S.pret || smtpEdition;
    return '<section class="bloc"><div class="bloc-tete"><div><h2>Envoi des e-mails</h2><p class="aide">Confirmations de réservation, menu de la semaine, mot de passe oublié… Pour qu’ils arrivent bien, et pas dans les indésirables, le site les envoie depuis votre boîte mail OVH.</p></div>' +
      '<span class="statut statut-' + (S.pret ? 'vert">Boîte connectée' : 'orange">Pas encore connectée') + '</span></div>' +
      (form ? '<div class="grille-2"><label class="champ"><span>Adresse de la boîte mail</span><input id="smtp-u" type="email" value="' + esc(S.utilisateur || 'info@lejardinparmentier.fr') + '" autocomplete="off"></label>' +
          '<label class="champ"><span>Mot de passe de cette boîte</span><input id="smtp-m" type="password" autocomplete="new-password" placeholder="' + (S.pret ? 'inchangé si vide' : '') + '"></label></div>' +
          '<p class="aide petit">C’est le mot de passe de la boîte mail elle-même (OVH → Web Cloud → E-mails), pas celui du compte OVH. Il reste sur le serveur du site et n’est jamais affiché.</p>' +
          '<details class="sms-avance"><summary>Réglages avancés</summary><div class="grille-2"><label class="champ"><span>Serveur d’envoi</span><input id="smtp-h" value="' + esc(S.hote) + '"></label><label class="champ"><span>Port</span><input id="smtp-p" inputmode="numeric" value="' + S.port + '"></label></div><p class="aide petit">Pour une boîte OVH : ssl0.ovh.net, port 465.</p></details>' +
          '<div class="lettre-actions"><button type="button" class="btn btn-violet" data-act="smtp-ok">' + ico('envoyer') + 'Connecter et m’envoyer un essai</button>' + (S.pret ? '<button type="button" class="btn btn-discret" data-act="smtp-annuler">Annuler</button>' : '<button type="button" class="btn btn-ligne" data-act="smtp-exemple" title="Avec l’envoi de base de l’hébergement">' + ico('mail') + 'M’envoyer un exemple de commande</button>') + '</div>'
        : '<p class="lettre-etat">' + ico('ok') + '<span>Les e-mails du site partent de <b>' + esc(S.utilisateur) + '</b> (' + esc(S.hote) + ').</span></p>' +
          '<div class="lettre-actions"><button type="button" class="btn btn-ligne" data-act="smtp-exemple">' + ico('mail') + 'M’envoyer un exemple de commande</button><button type="button" class="btn btn-ligne" data-act="smtp-changer">Changer de boîte ou de mot de passe</button><button type="button" class="btn btn-discret fc-suppr" data-act="smtp-oublier">Déconnecter</button></div>') +
      '</section>';
  }
  function actionSmtp(a, b) {
    function maj() { var z = document.getElementById('smtp'); if (z) z.innerHTML = blocSmtp(); }
    if (a === 'smtp-changer') { smtpEdition = true; return maj(); }
    if (a === 'smtp-annuler') { smtpEdition = false; return maj(); }
    if (VISITE) return toast('Mode visite : rien n’est enregistré.');
    if (a === 'smtp-exemple') {
      b.disabled = true;
      return api('smtp-exemple', {}).then(function (j) { toast('Deux e-mails d’exemple envoyés à ' + j.a + ' : le récapitulatif client et l’alerte boutique.'); })
        .catch(function (e) { toast(e.message, true); }).then(function () { b.disabled = false; });
    }
    if (a === 'smtp-oublier') return demander('Déconnecter la boîte mail ?', 'Les e-mails repartiront par l’envoi de base de l’hébergement, souvent classé en indésirable.', [{ txt: 'Annuler', val: false }, { txt: 'Déconnecter', val: true, cls: 'btn-danger' }])
      .then(function (r) { if (r) api('smtp-oublier', {}).then(function (j) { SMTP = j; maj(); }).catch(function (e) { toast(e.message, true); }); });
    b.disabled = true; b.textContent = 'Essai en cours…';
    api('smtp-enregistrer', { utilisateur: document.getElementById('smtp-u').value, mdp: document.getElementById('smtp-m').value, hote: document.getElementById('smtp-h').value, port: document.getElementById('smtp-p').value })
      .then(function (j) { SMTP = j; smtpEdition = false; maj(); toast('C’est connecté ! Un e-mail d’essai vient d’être envoyé à ' + j.a + '.'); })
      .catch(function (e) { toast(e.message, true); b.disabled = false; b.innerHTML = ico('envoyer') + 'Connecter et m’envoyer un essai'; });
  }
  function formCompte(u) {
    var nouveau = !u; u = u || { identifiant: '', email: '', nom: '', role: 'editeur' };
    var d = document.createElement('div');
    d.className = 'modale-fond';
    d.innerHTML = '<form class="modale" role="dialog" aria-modal="true" aria-labelledby="ft"><h2 id="ft">' + (nouveau ? 'Nouvel utilisateur' : 'Modifier ' + esc(u.nom || u.identifiant)) + '</h2>' +
      '<div class="grille-2"><label class="champ"><span>Prénom ou nom</span><input name="nom" value="' + esc(u.nom) + '" placeholder="ex. Angel"></label>' +
      '<label class="champ"><span>Identifiant</span><input name="identifiant" required value="' + esc(u.identifiant) + '" placeholder="ex. angel" autocomplete="off"></label></div>' +
      '<label class="champ"><span>Adresse e-mail</span><input type="email" name="email" required value="' + esc(u.email) + '" autocomplete="off"></label>' +
      '<label class="champ"><span>Rôle</span><select name="role"' + (u.id === E.moi.id ? ' disabled' : '') + '>' + Object.keys(E.roles).map(function (r) { return '<option value="' + r + '"' + (u.role === r ? ' selected' : '') + '>' + E.roles[r] + ({ admin: ' : tout, y compris les comptes', editeur: ' : contenu du site uniquement', visiteur: ' : découverte, aucune modification possible' }[r] || '') + '</option>'; }).join('') + '</select></label>' +
      '<label class="champ"><span>' + (nouveau ? 'Mot de passe' : 'Nouveau mot de passe <em>laisser vide pour ne pas changer</em>') + '</span><span class="mdp-zone"><input name="mdp" type="text" autocomplete="new-password"' + (nouveau ? ' required' : '') + '><button type="button" class="voir-mdp" data-gen>Générer</button></span><small>10 caractères minimum, avec au moins une lettre et un chiffre. Communiquez-le à la personne, elle pourra le changer dans « Mon compte ».</small></label>' +
      '<p class="alerte" hidden></p><div class="modale-actions"><button type="button" class="btn btn-discret" data-r="0">Annuler</button><button class="btn btn-violet">' + (nouveau ? 'Créer le compte' : 'Enregistrer') + '</button></div></form>';
    document.body.appendChild(d);
    var f = d.querySelector('form'), al = d.querySelector('.alerte');
    f.querySelector('input').focus();
    function fin() { d.remove(); }
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-r="0"]')) return fin();
      if (e.target.closest('[data-gen]')) {
        var a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', n = '23456789', s = '', r = new Uint32Array(12); crypto.getRandomValues(r);
        for (var i = 0; i < 12; i++) s += (i % 4 === 3 ? n : a).charAt(r[i] % (i % 4 === 3 ? n : a).length);
        f.mdp.value = s;
      }
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      api('compte', { id: u.id || '', nom: f.nom.value, identifiant: f.identifiant.value, email: f.email.value, role: f.role.disabled ? u.role : f.role.value, mdp: f.mdp.value })
        .then(function (j) { E.comptes = j.comptes; fin(); render(true); toast(nouveau ? 'Compte créé.' : 'Compte modifié.'); })
        .catch(function (er) { al.textContent = er.message; al.hidden = false; });
    });
  }

  // =============== Réservations ===============
  // Une journée à la fois : qui a commandé quoi, payé ou non, récupéré ou non. Tout se fait en un clic.
  var JC = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  var R = { date: E.aujourdhui, filtre: 'tout', q: '', data: null, charge: '' };
  var CL = null, LETTRE = null, clFiltre = 'tout', clQ = '';
  function lundi(s) { var d = parse(s), l = (d.getDay() + 6) % 7; d.setDate(d.getDate() - l); return iso(d); }
  function jourNom(s) { return JOURS[(parse(s).getDay() + 6) % 7]; }
  function dateLongue(s) { return jourNom(s) + ' ' + dateFr(s) + (s.slice(0, 4) !== E.aujourdhui.slice(0, 4) ? ' ' + s.slice(0, 4) : ''); }
  function prixNum(p) { var m = String(p || '').replace(',', '.').match(/\d+(\.\d+)?/); return m ? +m[0] : 0; }
  function euros(n) { return n.toFixed(2) + ' €'; }
  function totalResa(r) { return r.lignes.reduce(function (t, l) { return t + prixNum(l.prix) * l.qte; }, 0); }
  function sansAccent(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function nomClient(c) { return ((c.prenom || '') + ' ' + (c.nom || '')).trim(); }
  function heure(s) { return s ? s.slice(11, 16).replace(':', 'h') : ''; }
  // « 2026-10-30 10:12 · Valentin » → « aujourd’hui à 10h12 par Valentin »
  function quand(s) {
    if (!s) return '';
    var p = s.split(' · '), d = p[0].slice(0, 10);
    return (d === E.aujourdhui ? 'aujourd’hui' : 'le ' + dateFr(d)) + ' à ' + heure(p[0]) + (p[1] ? ' par ' + p[1] : '');
  }
  // Plat du jour et offre spéciale prévus à une date (menu de la semaine en cours ou suivante, version enregistrée)
  function menuDu(date) {
    var out = { plat: null, special: null };
    ['semaine', 'semaine_suivante'].forEach(function (k) {
      var s = saved[k];
      if (!s || !s.du || date < s.du || (s.au && date > s.au) || s.conges.actif) return;
      var j = s.jours.filter(function (x) { return sansAccent(x.jour) === sansAccent(jourNom(date)); })[0];
      if (j && j.nom && !j.ferme && !out.plat) out.plat = j;
      if (s.special.nom && !out.special) out.special = s.special;
    });
    return out;
  }
  // Événements : dernier jour, jours, libellé (« jeudi 24 et vendredi 25 décembre »)
  function evtFin(e) { return e.date_fin || e.date; }
  function evtDans(e, date) { return !!e.date && date >= e.date && date <= evtFin(e); }
  function evtQuand(e) {
    if (!e.date) return '';
    if (!e.date_fin) return jourNom(e.date).toLowerCase() + ' ' + dateFr(e.date);
    var n = Math.round((parse(e.date_fin) - parse(e.date)) / 864e5) + 1;
    var a = parse(e.date), memeMois = a.getMonth() === parse(e.date_fin).getMonth();
    return (n === 2 ? '' : 'du ') + jourNom(e.date).toLowerCase() + ' ' + (memeMois ? (a.getDate() === 1 ? '1er' : a.getDate()) : dateFr(e.date)) + (n === 2 ? ' et ' : ' au ') + jourNom(e.date_fin).toLowerCase() + ' ' + dateFr(e.date_fin);
  }
  // premier jour de retrait encore possible (aujourd'hui au plus tôt)
  function evtPremierJour(e) { return !e.date ? '' : e.date >= E.aujourdhui ? e.date : evtFin(e) >= E.aujourdhui ? E.aujourdhui : e.date; }
  // Prix d'un produit d'événement : le sien, sinon celui de sa catégorie
  function prixCatEvt(items, k) { for (var i = k; i >= 0; i--) if (items[i].cat) return items[i].prix || ''; return ''; }
  // prix de la catégorie s'il y en a un (il s'impose à tous ses produits), sinon celui du produit
  function prixEvt(items, k) { return (items[k].cat ? items[k].prix : prixCatEvt(items, k)) || items[k].prix || ''; }
  // Façons de commander un produit d'événement (format × choix), comme sur le site
  function evtVariantes(items, k) {
    var it = items[k], base = prixEvt(items, k), fs = (it.formats || []).length ? it.formats : [null], os = it.option && it.option.choix.length ? it.option.choix : [null], out = [];
    if (it.cat) return it.prix ? [{ cle: k + ':-1:-1', kg: false, par: 1000, suffixe: '', prix: euros(prixNum(it.prix)), detail: '', label: it.nom }] : [];   // formule
    if (prixCatEvt(items, k)) return [];   // inclus dans une formule
    os.forEach(function (o, oi) { fs.forEach(function (f, fi) {
      var fnom = f ? formatNom(f) : '', u = uniteDe(f), px = prixNum(f && f.prix ? f.prix : base) + (o ? prixNum(o.prix) : 0);
      var detail = [fnom, o ? o.nom : ''].filter(Boolean).join(' · ');
      out.push({ cle: k + ':' + (f ? fi : -1) + ':' + (o ? oi : -1), kg: u === 'kg' || u === '500g', par: u === '500g' ? 500 : 1000, suffixe: f ? formatSuffixe(f) : '', prix: px ? euros(px) : '', detail: detail, label: it.nom + (detail ? ' · ' + detail : '') });
    }); });
    return out;
  }
  function poidsTxt(g) { return g >= 1000 ? String(+(g / 1000).toFixed(2)).replace('.', ',') + ' kg' : g + ' g'; }
  // ligne de réservation pour une variante (au kilo : prix selon le poids)
  function ligneVariante(it, v, poids, evtId) {
    if (v.kg) { poids = poids || 500; var pkg = v.prix ? euros(prixNum(v.prix) * 1000 / v.par) : ''; return { type: 'evenement', nom: v.label + ' · ' + poidsTxt(poids), prix: pkg ? euros(Math.round(prixNum(pkg) * poids / 10) / 100) : '', qte: 1, article: it.nom, poids: poids, pkg: pkg, base: v.label, evt: evtId || '' }; }
    return { type: 'evenement', nom: v.label, prix: v.prix, qte: 1, article: it.nom, evt: evtId || '' };
  }
  // Numéro de commande affiché : « Menu de Noël · n° 3 » pour une réservation d'événement (numérotation propre à l'événement)
  function evtNomResa(r) { var e = (saved.evenements || []).filter(function (x) { return x.id === r.evt; })[0]; return e ? e.titre : (r.evt_titre || 'Événement'); }
  function numResa(r) { return r.evt_num ? evtNomResa(r) + ' · n° ' + r.evt_num : 'n° ' + r.num; }
  function aProduits(e) { return e.items.some(function (it) { return !it.cat; }); }
  function evtsAVenir(date) {
    return saved.evenements.map(function (e, i) { return { e: e, i: i }; }).filter(function (x) {
      return x.e.actif && aProduits(x.e) && (!x.e.date || evtFin(x.e) >= E.aujourdhui || evtDans(x.e, date));
    }).sort(function (a, b) { return (a.e.date || '9') < (b.e.date || '9') ? -1 : 1; });
  }
  function evtsDu(date) {
    return saved.evenements.map(function (e, i) { return { e: e, i: i }; }).filter(function (x) { return x.e.actif && evtDans(x.e, date) && aProduits(x.e); });
  }
  // Parts réservées d'une offre (offre spéciale ou produit d'événement) à une date
  function offreParts(type, nom, date) {
    return (R.data ? R.data.resas : []).reduce(function (t, r) {
      return r.date !== date ? t : t + r.lignes.reduce(function (u, l) { return u + (l.type === type && (l.article || l.nom) === nom ? l.qte : 0); }, 0);
    }, 0);
  }
  function getJSON(q) {
    return fetch(E.api + '?api=' + q, { credentials: 'same-origin' }).then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.erreur || 'Erreur.'); return j; });
  }
  function chargerResas() {
    var du = lundi(R.date);
    if (R.charge === du) return;
    R.charge = du;
    getJSON('resas&du=' + du + '&au=' + plus(du, 6)).then(function (j) {
      if (lundi(R.date) !== du) return;
      if (R.data && R.data.du === du) {
        var connues = R.data.resas.map(function (r) { return r.id; });
        j.resas.filter(function (r) { return r.source === 'site' && connues.indexOf(r.id) < 0; }).forEach(function (r) {
          toast('Nouvelle réservation en ligne : ' + numResa(r) + ', ' + (nomClient(r.c) || 'client') + ' pour ' + dateLongue(r.date).toLowerCase() + '.');
        });
      }
      R.data = j; if (onglet === 'resas') majResas();
    }).catch(function (e) { R.charge = ''; toast(e.message, true); });
  }
  function chargerClients() {
    return getJSON('clients').then(function (j) { CL = j.clients; LETTRE = j.lettre; if (onglet === 'clients') majClients(); return j; })
      .catch(function (e) { toast(e.message, true); });
  }
  function majResas() { var z = document.getElementById('resas'); if (z) z.innerHTML = resasContenu(); }
  function majListe() { var z = document.getElementById('r-liste'); if (z) z.innerHTML = resasListe(); }

  function vueResas() {
    if (!R.data || R.data.du !== lundi(R.date) || !R.charge) chargerResas();
    return tete('Réservations', 'Les plats réservés, jour par jour. Un clic pour noter qu’une commande est payée, puis récupérée.',
      '<button type="button" class="btn btn-ligne" data-act="r-historique">' + ico('livre') + 'Historique</button>' +
      '<button type="button" class="btn btn-ligne" data-act="r-imprimer">' + ico('imprim') + 'Imprimer la liste</button>' +
      '<button type="button" class="btn btn-violet" data-act="resa-nouvelle">' + ico('plus') + 'Nouvelle réservation</button>') +
      blocCommande() + '<div id="resas">' + resasContenu() + '</div>';
  }
  // Interrupteur « réservation en ligne » (page d'accueil du site)
  function blocCommande() {
    var c = E.commande, lect = VISITE ? ' disabled' : '';
    return '<div class="cmd-bloc' + (c.actif ? ' actif' : '') + '"><label class="interrupteur grand"><input type="checkbox" data-cmd="actif"' + (c.actif ? ' checked' : '') + lect + '><span></span>Réservation en ligne sur le site</label>' +
      '<span class="statut statut-' + (c.actif ? (c.jours ? 'vert">Ouverte · ' + pluriel(c.jours, 'jour') + ' réservable' + (c.jours > 1 ? 's' : '') : 'orange">Ouverte, mais aucun jour réservable (menu à remplir ?)') : 'gris">Fermée : les clients appellent') + '</span>' +
      '<label class="cmd-limite">Jusqu’à la veille à <input type="time" data-cmd="limite" value="' + esc(c.limite) + '"' + lect + '></label>' +
      '<a class="lien" href="./#reserver" target="_blank" rel="noopener">Voir sur le site ↗</a></div>';
  }
  // Parts du plat du jour réservées pour une date (y compris celles mises de côté pour un autre jour)
  function partsDu(date) {
    return (R.data ? R.data.resas : []).reduce(function (t, r) {
      return t + r.lignes.reduce(function (u, l) { return u + (l.type === 'plat' && (l.jour || r.date) === date ? l.qte : 0); }, 0);
    }, 0);
  }
  function resasDuJour() { return R.data && R.data.du === lundi(R.date) ? R.data.resas.filter(function (r) { return r.date === R.date; }) : null; }
  function resasContenu() {
    var du = lundi(R.date), toutes = R.data && R.data.du === du ? R.data.resas : [];
    var jours = '';
    for (var i = 0; i < 7; i++) {
      var d = plus(du, i), n = toutes.filter(function (r) { return r.date === d; }).length, pd = menuDu(d).plat;
      jours += '<button type="button" class="r-jour' + (d === R.date ? ' actif' : '') + (d === E.aujourdhui ? ' auj' : '') + (pd ? '' : ' sans-plat') + (pd && pd.epuise ? ' epuise' : partsDu(d) >= E.forte ? ' forte' : '') + '" data-act="r-date" data-d="' + d + '" title="' + esc(dateLongue(d) + (pd ? ' · ' + pd.nom : '')) + '">' +
        '<span>' + JC[parse(d).getDay()] + '</span><b>' + parse(d).getDate() + '</b>' + (n ? '<em>' + n + '</em>' : '') + '</button>';
    }
    var semaine = '<div class="r-semaine"><button type="button" class="ib" data-act="r-date" data-d="' + plus(du, -7) + '" title="Semaine précédente" aria-label="Semaine précédente">' + ico('retour') + '</button>' +
      '<div class="r-jours">' + jours + '</div>' +
      '<button type="button" class="ib" data-act="r-date" data-d="' + plus(du, 7) + '" title="Semaine suivante" aria-label="Semaine suivante">' + ico('suivant') + '</button>' +
      '<div class="r-aller">' + (R.date !== E.aujourdhui ? '<button type="button" class="btn btn-discret" data-act="r-date" data-d="' + E.aujourdhui + '">Aujourd’hui</button>' : '') +
      '<label class="r-cal" title="Aller à une date">' + ico('cal') + '<input type="date" id="r-cal" value="' + R.date + '" aria-label="Aller à une date"></label></div></div>';
    var m = menuDu(R.date);
    var titre = '<div class="r-titre"><h2>' + (R.date === E.aujourdhui ? 'Aujourd’hui · ' : '') + esc(dateLongue(R.date)) + '</h2><p>' +
      (m.plat ? 'Plat du jour : <b' + (m.plat.epuise ? ' class="raye"' : '') + '>' + esc(m.plat.nom) + '</b>' + (m.plat.prix ? ' · ' + esc(m.plat.prix) : '') +
        (m.plat.epuise ? ' <span class="r-badge-epuise">Épuisé</span>' : partsDu(R.date) >= E.forte ? ' <span class="r-forte">Forte demande · ' + partsDu(R.date) + ' parts</span>' : '') +
        (VISITE ? '' : ' <button type="button" class="r-epuise-btn" data-act="r-epuise">' + (m.plat.epuise ? 'Remettre en vente' : 'Marquer comme épuisé') + '</button>')
        : 'Pas de plat du jour prévu dans le menu de la semaine.') + '</p>' +
      offresDuJour() +
      (R.data && R.data.sms && R.data.sms.auto && R.date === E.aujourdhui ? '<p class="r-sms-info">' + ico('note') + 'Rappel SMS automatique à ' + R.data.sms.heure.replace(':', 'h') + ' pour les commandes pas encore récupérées.</p>' : '') + '</div>';
    var jour = resasDuJour();
    if (!jour) return semaine + titre + '<p class="chargement">Chargement…</p>';
    var total = 0, encaisse = 0, nbP = 0, nbR = 0, nbPlats = 0;
    jour.forEach(function (r) {
      var t = totalResa(r); total += t;
      if (r.paye) { nbP++; encaisse += t; }
      if (r.recupere) nbR++;
      r.lignes.forEach(function (l) { nbPlats += l.qte; });
    });
    var n = jour.length;
    var resume = n ? '<div class="r-resume">' +
      '<div class="tuile"><p>Commandes</p><strong>' + n + '</strong><small>' + pluriel(nbPlats, 'plat') + (total ? ' · ' + euros(total) : '') + '</small></div>' +
      '<div class="tuile"><p>Payées</p><strong>' + nbP + '<em>/' + n + '</em></strong><small>' + (total ? euros(encaisse) + ' encaissés sur ' + euros(total) : (n - nbP ? (n - nbP) + ' à encaisser' : 'tout est réglé')) + '</small></div>' +
      '<div class="tuile"><p>Récupérées</p><strong>' + nbR + '<em>/' + n + '</em></strong><small>' + (n - nbR ? (n - nbR) + ' encore à venir' : 'tout le monde est passé') + '</small></div></div>' : '';
    var f = [['tout', 'Toutes', n], ['attente', 'À récupérer', n - nbR], ['impaye', 'Non payées', n - nbP], ['fait', 'Récupérées', nbR]];
    var outils = '<div class="r-outils">' + (n ? '<div class="periodes" role="group" aria-label="Filtrer">' + f.map(function (x) {
      return '<button type="button" data-act="r-filtre" data-f="' + x[0] + '" aria-pressed="' + (R.filtre === x[0]) + '">' + x[1] + ' <span>' + x[2] + '</span></button>';
    }).join('') + '</div>' : '') + '<input type="search" id="r-q" class="r-q" value="' + esc(R.q) + '" placeholder="Rechercher un nom, un téléphone, un n° de commande…" aria-label="Rechercher"></div>';
    var aVenir = evtsAVenir('').filter(function (x) { return x.e.date; }).map(function (x) {
      return '<span class="r-evt-groupe"><button type="button" class="r-evt-btn" data-act="resa-evt" data-e="' + x.i + '" style="--c:' + esc(x.e.couleur) + '">' + ico('plus') + '<span>Réservation pour <b>' + esc(x.e.titre) + '</b><small>retrait ' + esc(evtQuand(x.e)) + '</small></span></button>' +
        '<button type="button" class="r-evt-liste" data-act="evt-commandes" data-id="' + esc(x.e.id) + '" style="--c:' + esc(x.e.couleur) + '">' + ico('livre') + 'Ses commandes</button></span>';
    }).join('');
    return semaine + titre + (aVenir ? '<div class="r-evts">' + aVenir + '</div>' : '') + resume + deCote() + outils + '<div id="r-liste">' + resasListe() + '</div>' + recapJour(jour);
  }
  function offresDuJour() {
    var m = menuDu(R.date), h = '';
    function etat(epuise, n, seuil) { return epuise ? ' <span class="r-badge-epuise">Épuisé</span>' : n >= seuil ? ' <span class="r-forte">Forte demande · ' + n + '</span>' : n ? ' <span class="r-offre-n">' + n + ' réservé' + (n > 1 ? 's' : '') + '</span>' : ''; }
    function bouton(attrs, epuise) { return VISITE ? '' : ' <button type="button" class="r-epuise-btn" data-act="r-epuise" ' + attrs + '>' + (epuise ? 'Remettre en vente' : 'Épuisé') + '</button>'; }
    if (m.special) h += '<p class="r-offre">Offre spéciale : <b' + (m.special.epuise ? ' class="raye"' : '') + '>' + esc(m.special.nom) + '</b>' + etat(m.special.epuise, offreParts('special', m.special.nom, R.date), E.forteOffre) + bouton('data-quoi="special"', m.special.epuise) + '</p>';
    evtsDu(R.date).forEach(function (x) {
      h += '<div class="r-offre r-evt" style="--c:' + esc(x.e.couleur) + '"><b>' + esc(x.e.titre) + '</b><ul>' + x.e.items.map(function (it, k) {
        if (it.cat && it.prix) return '<li class="r-evt-cat r-evt-formule"><span' + (it.epuise ? ' class="raye"' : '') + '>Formule ' + esc(it.nom) + ' · ' + esc(it.prix) + '</span>' + etat(it.epuise, offreParts('evenement', it.nom, R.date), E.forteOffre) + bouton('data-quoi="evenement" data-e="' + x.i + '" data-k="' + k + '"', it.epuise) + '</li>';
        if (it.cat) return '<li class="r-evt-cat">' + esc(it.nom) + '</li>';
        if (prixCatEvt(x.e.items, k)) return '<li class="r-evt-inclus">' + esc(it.nom) + '</li>';
        return '<li><span' + (it.epuise ? ' class="raye"' : '') + '>' + esc(it.nom) + '</span>' + etat(it.epuise, offreParts('evenement', it.nom, R.date), E.forteOffre) + bouton('data-quoi="evenement" data-e="' + x.i + '" data-k="' + k + '"', it.epuise) + '</li>';
      }).join('') + '</ul></div>';
    });
    return h;
  }
  // Plats de ce jour réservés pour un jour suivant : à mettre de côté aujourd'hui
  function lignesDeCote() {
    var out = [];
    (R.data ? R.data.resas : []).forEach(function (r) {
      if (r.date === R.date) return;
      r.lignes.forEach(function (l) { if (l.jour === R.date) out.push({ r: r, l: l }); });
    });
    return out.sort(function (a, b) { return a.r.date < b.r.date ? -1 : 1; });
  }
  function deCote() {
    var l = lignesDeCote();
    if (!l.length) return '';
    return '<div class="r-cote"><p>' + ico('note') + '<b>À mettre de côté aujourd’hui</b> pour un autre jour</p><ul>' + l.map(function (x) {
      return '<li><b>' + x.l.qte + ' ×</b> ' + esc(x.l.nom) + ' <span>· ' + esc(nomClient(x.r.c) || 'client') + ', à récupérer ' + esc(dateLongue(x.r.date).toLowerCase()) + ' · <button type="button" class="lien" data-act="r-num" data-n="' + x.r.num + '">n° ' + x.r.num + '</button></span></li>';
    }).join('') + '</ul></div>';
  }
  // Récapitulatif du jour : un plat par ligne, quantité totale, prix, montant, puis le total de la journée
  function recapJour(jour) {
    if (!jour.length && !lignesDeCote().length) return '';
    var lignes = {}, ordre = [], qte = 0, total = 0, encaisse = 0;
    jour.forEach(function (r) {
      r.lignes.forEach(function (l) {
        var nom = (l.nom.trim() || 'Autre') + (l.jour && l.jour !== r.date ? ' (plat du ' + jourNom(l.jour).toLowerCase() + ')' : ''), k = nom + '|' + l.prix;
        if (!lignes[k]) { lignes[k] = { nom: nom, prix: prixNum(l.prix), qte: 0, recup: 0 }; ordre.push(k); }
        lignes[k].qte += l.qte; if (r.recupere) lignes[k].recup += l.qte;
        qte += l.qte; total += prixNum(l.prix) * l.qte; if (r.paye) encaisse += prixNum(l.prix) * l.qte;
      });
    });
    ordre.sort(function (a, b) { return lignes[b].qte - lignes[a].qte; });
    var cote = {};
    lignesDeCote().forEach(function (x) { cote[x.l.nom] = (cote[x.l.nom] || 0) + x.l.qte; });
    return '<section class="bloc r-recap"><h2>Récapitulatif du jour</h2><div class="r-recap-tab"><table><thead><tr><th>Plat</th><th class="n">Quantité</th><th class="n">Déjà récupérés</th><th class="n">Prix</th><th class="n">Montant</th></tr></thead><tbody>' +
      ordre.map(function (k) { var x = lignes[k];
        return '<tr><td>' + esc(x.nom) + '</td><td class="n"><b>' + x.qte + '</b></td><td class="n">' + x.recup + ' / ' + x.qte + '</td><td class="n">' + (x.prix ? euros(x.prix) : '–') + '</td><td class="n">' + (x.prix ? euros(x.prix * x.qte) : '–') + '</td></tr>';
      }).join('') +
      Object.keys(cote).map(function (k) { return '<tr class="r-recap-cote"><td>' + esc(k) + ' <small>à mettre de côté pour un autre jour</small></td><td class="n"><b>' + cote[k] + '</b></td><td class="n">–</td><td class="n">–</td><td class="n">–</td></tr>'; }).join('') +
      '</tbody>' + (jour.length ? '<tfoot><tr><td>Total</td><td class="n">' + qte + '</td><td></td><td></td><td class="n">' + euros(total) + '</td></tr></tfoot>' : '') + '</table></div>' +
      (jour.length ? '<p class="r-recap-pied"><span>Encaissé <b>' + euros(encaisse) + '</b></span><span>Reste à encaisser <b>' + euros(total - encaisse) + '</b></span></p>' : '') + '</section>';
  }
  // Impression de la journée : une feuille compacte (récap en une ligne + tableau serré), pour économiser le papier
  function imprimerJour() {
    var jour = (resasDuJour() || []).slice().sort(function (a, b) { return (a.num || 0) - (b.num || 0); });
    var recap = {}, ordre = [], parts = 0, total = 0, encaisse = 0;
    jour.forEach(function (r) { r.lignes.forEach(function (l) {
      var nom = (l.nom.trim() || 'Autre') + (l.jour && l.jour !== r.date ? ' (plat du ' + jourNom(l.jour).toLowerCase() + ')' : '');
      if (!recap[nom]) { recap[nom] = 0; ordre.push(nom); }
      recap[nom] += l.qte; parts += l.qte; total += prixNum(l.prix) * l.qte; if (r.paye) encaisse += prixNum(l.prix) * l.qte;
    }); });
    ordre.sort(function (a, b) { return recap[b] - recap[a]; });
    var cote = {}; lignesDeCote().forEach(function (x) { cote[x.l.nom] = (cote[x.l.nom] || 0) + x.l.qte; });
    var maintenant = new Date();
    var h = '<div class="imp-tete"><b>Réservations · ' + esc(dateLongue(R.date)) + '</b><span>' + pluriel(jour.length, 'commande') + ' · ' + pluriel(parts, 'part') + (total ? ' · ' + euros(total) + ' (encaissé ' + euros(encaisse) + ')' : '') + '</span>' +
      '<small>Au Jardin Parmentier · imprimé le ' + maintenant.toLocaleDateString('fr-FR') + ' à ' + maintenant.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + '</small></div>' +
      (ordre.length ? '<p class="imp-recap"><b>À préparer :</b> ' + ordre.map(function (n) { return '<span><b>' + recap[n] + '</b> × ' + esc(n) + '</span>'; }).join(' · ') + '</p>' : '') +
      (Object.keys(cote).length ? '<p class="imp-recap"><b>À mettre de côté (autre jour) :</b> ' + Object.keys(cote).map(function (n) { return '<span><b>' + cote[n] + '</b> × ' + esc(n) + '</span>'; }).join(' · ') + '</p>' : '') +
      (jour.length ? '<table class="imp-table"><thead><tr><th>Récup.</th><th>N°</th><th>Client</th><th>Commande</th><th class="n">Total</th><th>Payé</th></tr></thead><tbody>' + jour.map(function (r) {
        var t = r.lignes.reduce(function (s, l) { return s + prixNum(l.prix) * l.qte; }, 0);
        return '<tr><td class="c">' + (r.recupere ? '✓' : '☐') + '</td><td>' + (r.evt_num ? '<small>' + esc(evtNomResa(r)) + '</small> ' + r.evt_num : (r.num || '')) + '</td><td><b>' + esc(nomClient(r.c) || '?') + '</b>' + (r.c.tel ? ' <small>' + esc(r.c.tel) + '</small>' : '') + '</td>' +
          '<td>' + r.lignes.map(function (l) { return '<b>' + l.qte + '</b>× ' + esc(l.nom); }).join(' · ') + (r.note ? ' <i>— ' + esc(r.note) + '</i>' : '') + '</td>' +
          '<td class="n">' + (t ? euros(t) : '') + '</td><td class="c">' + (r.paye ? '✓' : '☐') + '</td></tr>';
      }).join('') + '</tbody></table>' + recapImpression(jour) : '<p>Aucune réservation ce jour-là.</p>');
    imprimerCompact(h);
  }
  // Récapitulatif global (en bas des impressions) : quantité, prix et montant par plat, total, encaissé et reste à encaisser
  function recapImpression(resas) {
    var t = {}, ordre = [], qte = 0, total = 0, enc = 0;
    resas.forEach(function (r) { r.lignes.forEach(function (l) {
      var nom = (l.nom.trim() || 'Autre') + (l.jour && l.jour !== r.date ? ' (plat du ' + jourNom(l.jour).toLowerCase() + ')' : ''), k = nom + '|' + l.prix;
      if (!t[k]) { t[k] = { nom: nom, prix: prixNum(l.prix), qte: 0, recup: 0 }; ordre.push(k); }
      t[k].qte += l.qte; if (r.recupere) t[k].recup += l.qte;
      qte += l.qte; total += prixNum(l.prix) * l.qte; if (r.paye) enc += prixNum(l.prix) * l.qte;
    }); });
    if (!ordre.length) return '';
    ordre.sort(function (a, b) { return t[b].qte - t[a].qte; });
    return '<table class="imp-table imp-recap-tab"><thead><tr><th>Récapitulatif global</th><th class="n">Qté</th><th class="n">Récupérés</th><th class="n">Prix</th><th class="n">Montant</th></tr></thead><tbody>' +
      ordre.map(function (k) { var x = t[k]; return '<tr><td>' + esc(x.nom) + '</td><td class="n"><b>' + x.qte + '</b></td><td class="n">' + x.recup + ' / ' + x.qte + '</td><td class="n">' + (x.prix ? euros(x.prix) : '–') + '</td><td class="n">' + (x.prix ? euros(x.prix * x.qte) : '–') + '</td></tr>'; }).join('') +
      '</tbody><tfoot><tr><td>Total</td><td class="n">' + qte + '</td><td></td><td></td><td class="n">' + euros(total) + '</td></tr>' +
      '<tr><td colspan="5" class="n">Encaissé <b>' + euros(enc) + '</b> · Reste à encaisser <b>' + euros(total - enc) + '</b></td></tr></tfoot></table>';
  }
  function imprimerCompact(h) {
    var z = document.getElementById('impression') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'impression' }));
    z.innerHTML = h;
    document.body.classList.add('impression-compacte');
    window.print();
  }
  window.addEventListener('afterprint', function () { document.body.classList.remove('impression-compacte'); });
  function resasListe() {
    var jour = resasDuJour() || [];
    if (!jour.length && numCherche(R.q)) return '<p class="vide">Aucune réservation ce jour-là.<br><button type="button" class="btn btn-violet" data-act="r-num" data-n="' + numCherche(R.q) + '">Chercher la commande n° ' + numCherche(R.q) + ' sur tous les jours</button></p>';
    if (!jour.length) return '<div class="vide grand">Aucune réservation pour ce jour.<br><button type="button" class="btn btn-violet" data-act="resa-nouvelle">' + ico('plus') + 'Nouvelle réservation</button></div>';
    var q = sansAccent(R.q).trim(), qc = q.replace(/\D/g, ''), qn = numCherche(R.q);
    var l = jour.filter(function (r) {
      if (R.filtre === 'attente' && r.recupere) return false;
      if (R.filtre === 'impaye' && r.paye) return false;
      if (R.filtre === 'fait' && !r.recupere) return false;
      if (!q) return true;
      if (qn && r.num === qn) return true;
      return sansAccent(nomClient(r.c) + ' ' + r.c.email + ' ' + r.note + ' ' + r.lignes.map(function (x) { return x.nom; }).join(' ')).indexOf(q) >= 0 || (qc.length > 2 && r.c.tel.replace(/\D/g, '').indexOf(qc) >= 0);
    });
    // Les commandes déjà récupérées passent en bas de la liste
    l.sort(function (a, b) { return (a.recupere - b.recupere) || (a.cree < b.cree ? -1 : 1); });
    if (!l.length) return '<p class="vide">Aucune réservation ne correspond ce jour-là.' + (qn ? '<br><button type="button" class="btn btn-violet" data-act="r-num" data-n="' + qn + '">Chercher la commande n° ' + qn + ' sur tous les jours</button>' : '') + '</p>';
    return '<div class="r-liste">' + l.map(ligneResa).join('') + '</div>';
  }
  function ligneResa(r) {
    var c = r.c, t = totalResa(r);
    return '<article class="r-ligne' + (r.recupere ? ' fait' : '') + '">' +
      '<div class="r-client"><strong>' + esc(nomClient(c) || 'Sans nom') + ' <span class="r-num' + (r.evt_num ? ' r-num-evt' : '') + '">' + esc(numResa(r)) + '</span>' + (r.source === 'site' ? ' <span class="r-web">En ligne</span>' : '') + '</strong>' +
        (c.tel ? '<a href="tel:' + esc(c.tel.replace(/[^\d+]/g, '')) + '">' + ico('tel') + esc(c.tel) + '</a>' : '') +
        '<small>' + (r.source === 'site' ? 'Réservée sur le site' : 'Prise par ' + esc(r.par)) + ' · ' + quand(r.cree).replace(/ par .*$/, '') + '</small>' +
        (r.rappel ? '<small class="r-sms-ok" title="SMS de rappel envoyé ' + esc(quand(r.rappel)) + '">' + ico('ok') + 'SMS envoyé à ' + heure(r.rappel) + '</small>' : '') + '</div>' +
      '<div class="r-cmd"><ul>' + r.lignes.map(function (x) { return '<li><b>' + x.qte + ' ×</b> ' + esc(x.nom) + (x.jour && x.jour !== r.date ? ' <small class="r-orig">plat du ' + jourNom(x.jour).toLowerCase() + ' ' + dateFr(x.jour) + '</small>' : '') + '</li>'; }).join('') + '</ul>' +
        (r.note ? '<p class="r-note">' + ico('note') + esc(r.note) + '</p>' : '') + '</div>' +
      '<div class="r-total">' + (t ? euros(t) : '') + '</div>' +
      '<div class="r-etats">' +
        '<button type="button" class="r-etat r-paye' + (r.paye ? ' on' : '') + '" data-act="r-etat" data-champ="paye" data-id="' + r.id + '" aria-pressed="' + r.paye + '" title="' + esc(r.paye ? 'Payé ' + quand(r.paye_le) + ' · cliquer pour annuler' : 'Cliquer quand le client a payé') + '">' + (r.paye ? ico('ok') + 'Payé' : 'Non payé') + '</button>' +
        '<button type="button" class="r-etat r-recup' + (r.recupere ? ' on' : '') + '" data-act="r-etat" data-champ="recupere" data-id="' + r.id + '" aria-pressed="' + r.recupere + '" title="' + esc(r.recupere ? 'Récupéré ' + quand(r.recupere_le) + ' · cliquer pour annuler' : 'Cliquer quand le client est passé') + '">' + (r.recupere ? ico('ok') + 'Récupéré' : 'À récupérer') + '</button>' +
      '</div>' +
      '<div class="r-actions">' + (R.data.sms && R.data.sms.pret && !r.recupere && /^0[67]/.test(c.tel.replace(/\D/g, '')) && (c.sms || {}).statut !== 'non' ? '<button type="button" class="ib" data-act="r-sms" data-id="' + r.id + '" title="Envoyer un SMS de rappel" aria-label="Envoyer un SMS de rappel">' + ico('note') + '</button>' : '') +
        '<button type="button" class="ib" data-act="resa-modif" data-id="' + r.id + '" title="Modifier" aria-label="Modifier">' + ico('crayon') + '</button>' +
        '<button type="button" class="ib ib-suppr" data-act="resa-suppr" data-id="' + r.id + '" title="Supprimer" aria-label="Supprimer">' + ico('suppr') + '</button></div>' +
      '</article>';
  }
  // « 12 », « #12 », « n° 12 » → 12 (numéro de commande)
  function numCherche(q) { var m = String(q || '').trim().match(/^(?:#|n°|no|n)?\s*(\d{1,5})$/i); return m ? +m[1] : 0; }
  function allerNum(n) {
    getJSON('resas&num=' + n).then(function (j) {
      if (!j.resas.length) return toast('Aucune commande n° ' + n + '.', true);
      var r = j.resas[0]; R.date = r.date; R.q = String(n); R.filtre = 'tout'; R.data = null; R.charge = ''; render(true);
      toast('Commande n° ' + n + ' : ' + (nomClient(r.c) || 'client') + ', ' + dateLongue(r.date).toLowerCase() + '.');
    }).catch(function (e) { toast(e.message, true); });
  }
  function resaParId(id) { return R.data ? R.data.resas.filter(function (r) { return r.id === id; })[0] : null; }
  function changerEtat(b) {
    var r = resaParId(b.dataset.id), ch = b.dataset.champ, v = !r[ch];
    r[ch] = v; r[ch + '_le'] = v ? E.aujourdhui + ' ' + new Date().toTimeString().slice(0, 5) + ' · ' + E.qui : '';
    majResas();
    if (VISITE) return toast('Mode visite : ce changement n’est pas enregistré.');
    api('resa-etat', { id: r.id, champ: ch, valeur: v }).then(function (j) { remplacerResa(j.resa); })
      .catch(function (e) { r[ch] = !v; majResas(); toast(e.message, true); });
  }
  function remplacerResa(n) {
    if (!R.data) return;
    var i = R.data.resas.map(function (r) { return r.id; }).indexOf(n.id);
    var dedans = n.date >= R.data.du && n.date <= R.data.au;
    if (i >= 0) { if (dedans) R.data.resas[i] = n; else R.data.resas.splice(i, 1); }
    else if (dedans) R.data.resas.push(n);
    if (onglet === 'resas') majResas();
  }

  // ---------- Historique de toutes les commandes (fenêtre, filtres jour / client, impression) ----------
  function historique(opts) {
    opts = opts || {};
    var H = { toutes: null, jour: '', quel: 'retrait', client: '', evt: opts.evt || '' };   // evt : '' tout, 'jour' hors événements, ou l'identifiant d'un événement
    var d = document.createElement('div');
    d.className = 'modale-fond histo-fond';
    d.innerHTML = '<div class="modale histo" role="dialog" aria-modal="true" aria-labelledby="h-t">' +
      '<div class="histo-tete"><div><h2 id="h-t">Historique des commandes</h2><p class="histo-filtres-txt" id="h-resume">Chargement…</p></div>' +
      '<div class="histo-actions"><button type="button" class="btn btn-ligne" data-h="imprimer">' + ico('imprim') + 'Imprimer</button><button type="button" class="ib histo-x" data-h="fermer" aria-label="Fermer">×</button></div></div>' +
      '<div class="histo-filtres"><label class="champ"><span>Jour</span><span class="histo-jour"><input type="date" id="h-jour">' +
        '<select id="h-quel" aria-label="Type de date"><option value="retrait">de retrait</option><option value="commande">de commande</option></select></span></label>' +
        '<label class="champ"><span>Commandes</span><select id="h-evt"><option value="">Toutes</option></select></label>' +
        '<label class="champ"><span>Client</span><input type="search" id="h-client" list="h-clients" placeholder="Nom, téléphone ou e-mail…"><datalist id="h-clients"></datalist></label>' +
        '<button type="button" class="btn btn-discret" data-h="effacer">Tout afficher</button></div>' +
      '<div class="histo-liste" id="h-liste"><p class="chargement">Chargement…</p></div></div>';
    document.body.appendChild(d);
    function fin() { d.remove(); document.removeEventListener('keydown', echap); }
    function echap(e) { if (e.key === 'Escape') fin(); }
    document.addEventListener('keydown', echap);
    function filtrees() {
      var q = sansAccent(H.client).trim(), qc = q.replace(/\D/g, '');
      return (H.toutes || []).filter(function (r) {
        if (H.jour && (H.quel === 'retrait' ? r.date : r.cree.slice(0, 10)) !== H.jour) return false;
        if (H.evt === 'jour' ? r.evt : H.evt && r.evt !== H.evt) return false;
        if (q && sansAccent(nomClient(r.c) + ' ' + r.c.email).indexOf(q) < 0 && !(qc.length > 2 && r.c.tel.replace(/\D/g, '').indexOf(qc) >= 0) && String(r.num) !== q) return false;
        return true;
      });
    }
    function dessiner() {
      var l = filtrees(), tot = 0, enc = 0;
      // un événement choisi : ses commandes dans l'ordre de leurs numéros (n° 1, 2, 3…)
      if (H.evt && H.evt !== 'jour') l = l.slice().sort(function (a, b) { return a.evt_num - b.evt_num; });
      var nomEvt = H.evt && H.evt !== 'jour' ? (H.toutes.filter(function (r) { return r.evt === H.evt; })[0] ? evtNomResa(H.toutes.filter(function (r) { return r.evt === H.evt; })[0]) : evtNomResa({ evt: H.evt })) : '';
      d.querySelector('#h-t').textContent = nomEvt ? 'Commandes · ' + nomEvt : H.evt === 'jour' ? 'Commandes hors événements' : 'Historique des commandes';
      l.forEach(function (r) { var t = totalResa(r); tot += t; if (r.paye) enc += t; });
      var res = [];
      if (H.jour) res.push((H.quel === 'retrait' ? 'retrait le ' : 'commandées le ') + dateLongue(H.jour).toLowerCase());
      if (H.client) res.push('client « ' + H.client + ' »');
      d.querySelector('#h-resume').textContent = pluriel(l.length, 'commande') + (res.length ? ' · ' + res.join(' · ') : ' · toutes') + (tot ? ' · ' + euros(tot) + ' (dont ' + euros(enc) + ' encaissés)' : '');
      d.querySelector('#h-liste').innerHTML = l.length ? '<table class="histo-table"><thead><tr><th>N°</th><th>Retrait</th><th>Client</th><th>Commande</th><th class="n">Total</th><th>État</th><th>Prise</th></tr></thead><tbody>' + l.map(function (r) {
        var t = totalResa(r);
        return '<tr data-id="' + r.id + '" data-d="' + r.date + '" title="Ouvrir ce jour dans les réservations"><td class="h-num">' + (r.evt_num ? (H.evt === r.evt ? '' : '<small>' + esc(evtNomResa(r)) + '</small>') + 'n° ' + r.evt_num : r.num) + '</td>' +
          '<td><b>' + esc(dateLongue(r.date)) + '</b><small>commandée ' + esc(quand(r.cree).replace(/ par .*$/, '')) + '</small></td>' +
          '<td><b>' + esc(nomClient(r.c) || 'Sans nom') + '</b><small>' + esc(r.c.tel || r.c.email || '') + '</small></td>' +
          '<td>' + r.lignes.map(function (x) { return x.qte + ' × ' + esc(x.nom); }).join('<br>') + (r.note ? '<small class="h-note">« ' + esc(r.note) + ' »</small>' : '') + '</td>' +
          '<td class="n">' + (t ? euros(t) : '–') + '</td>' +
          '<td><span class="h-etat ' + (r.paye ? 'ok' : 'non') + '">' + (r.paye ? 'Payé' : 'Non payé') + '</span><span class="h-etat ' + (r.recupere ? 'ok' : 'non') + '">' + (r.recupere ? 'Récupéré' : 'À récupérer') + '</span></td>' +
          '<td><small>' + (r.source === 'site' ? 'En ligne' : esc(r.par)) + '</small></td></tr>';
      }).join('') + '</tbody></table>' : '<p class="vide">Aucune commande ne correspond.</p>';
    }
    getJSON('resas&du=2000-01-01&au=2100-12-31').then(function (j) {
      H.toutes = j.resas.slice().sort(function (a, b) { return (b.date + b.cree).localeCompare(a.date + a.cree); });
      var noms = {};
      H.toutes.forEach(function (r) { var n = nomClient(r.c); if (n) noms[n] = 1; });
      // choix des commandes : toutes, hors événements, ou un événement (y compris un événement supprimé depuis, grâce à l'historique)
      var evts = {}; (saved.evenements || []).forEach(function (e) { evts[e.id] = e.titre; });
      H.toutes.forEach(function (r) { if (r.evt && !evts[r.evt]) evts[r.evt] = (r.evt_titre || 'Événement') + ' (supprimé)'; });
      d.querySelector('#h-evt').innerHTML = '<option value="">Toutes</option><option value="jour">Plats du jour et autres (hors événements)</option>' +
        Object.keys(evts).map(function (id) { var n = H.toutes.filter(function (r) { return r.evt === id; }).length; return '<option value="' + esc(id) + '">' + esc(evts[id]) + ' (' + n + ')</option>'; }).join('');
      d.querySelector('#h-evt').value = H.evt;
      d.querySelector('#h-clients').innerHTML = Object.keys(noms).sort(function (a, b) { return a.localeCompare(b, 'fr'); }).map(function (n) { return '<option value="' + esc(n) + '">'; }).join('');
      dessiner();
    }).catch(function (e) { d.querySelector('#h-liste').innerHTML = '<p class="vide">' + esc(e.message) + '</p>'; });
    d.addEventListener('input', function (e) {
      if (e.target.id === 'h-client') { H.client = e.target.value; dessiner(); }
    });
    d.addEventListener('change', function (e) {
      if (e.target.id === 'h-jour') { H.jour = e.target.value; dessiner(); }
      if (e.target.id === 'h-quel') { H.quel = e.target.value; dessiner(); }
      if (e.target.id === 'h-evt') { H.evt = e.target.value; dessiner(); }
    });
    d.addEventListener('click', function (e) {
      if (e.target === d) return fin();
      var b = e.target.closest('[data-h]');
      if (b) {
        if (b.dataset.h === 'fermer') fin();
        else if (b.dataset.h === 'effacer') { H.jour = ''; H.client = ''; H.evt = ''; d.querySelector('#h-jour').value = ''; d.querySelector('#h-client').value = ''; d.querySelector('#h-evt').value = ''; dessiner(); }
        else if (b.dataset.h === 'imprimer') {
          // feuille compacte : une ligne par commande, police réduite
          var l = filtrees(), tot = 0, enc = 0;
          l.forEach(function (r) { var t = totalResa(r); tot += t; if (r.paye) enc += t; });
          var maint = new Date();
          imprimerCompact('<div class="imp-tete"><b>' + esc(d.querySelector('#h-t').textContent) + '</b><span>' + esc(d.querySelector('#h-resume').textContent) + '</span><small>Au Jardin Parmentier · imprimé le ' + maint.toLocaleDateString('fr-FR') + '</small></div>' +
            '<table class="imp-table imp-histo"><colgroup><col style="width:5%"><col style="width:6%"><col style="width:25%"><col><col style="width:8%"><col style="width:5%"><col style="width:5%"></colgroup><thead><tr><th>N°</th><th>Retrait</th><th>Client</th><th>Commande</th><th class="n">Total</th><th>Payé</th><th>Récup.</th></tr></thead><tbody>' + l.map(function (r) {
              var t = totalResa(r);
              return '<tr><td>' + (r.evt_num ? (H.evt === r.evt ? '' : '<small>' + esc(evtNomResa(r)) + '</small> ') + r.evt_num : (r.num || '')) + '</td><td class="nw">' + r.date.slice(8, 10) + '/' + r.date.slice(5, 7) + '</td><td><b>' + esc(nomClient(r.c) || '?') + '</b>' + (r.c.tel ? ' <small>' + esc(r.c.tel) + '</small>' : '') + '</td>' +
                '<td>' + r.lignes.map(function (x) { return '<b>' + x.qte + '</b>× ' + esc(x.nom); }).join(' · ') + (r.note ? ' <i>— ' + esc(r.note) + '</i>' : '') + '</td>' +
                '<td class="n">' + (t ? euros(t) : '') + '</td><td class="c">' + (r.paye ? '✓' : '☐') + '</td><td class="c">' + (r.recupere ? '✓' : '☐') + '</td></tr>';
            }).join('') + '</tbody></table>' + recapImpression(l));
        }
        return;
      }
      var tr = e.target.closest('tr[data-d]');
      if (tr) { fin(); R.date = tr.dataset.d; R.q = ''; R.filtre = 'tout'; onglet = 'resas'; ecrire('onglet', onglet); render(); }
    });
  }
  window.addEventListener('afterprint', function () { document.body.classList.remove('impression-histo'); });

  // ---------- Fenêtre « Nouvelle réservation » ----------
  // Pensée pour aller vite au téléphone : on tape le nom (les clients connus sont proposés), le jour est déjà choisi,
  // le plat du jour est déjà dans la commande ; il reste la quantité, puis Entrée.
  function ligneVide(date, type) {
    // « jour:2026-10-28 » : le plat d'un jour précédent, à mettre de côté ce jour-là
    if (String(type).indexOf('jour:') === 0) { var j = type.slice(5), pj = menuDu(j).plat; if (pj && !pj.epuise) return { type: 'plat', nom: pj.nom, prix: pj.prix, qte: 1, jour: j }; }
    if (String(type).indexOf('evt:') === 0) {
      var pe = type.split(':'), ev = saved.evenements[+pe[1]], it = ev && ev.items[+pe[2]];
      var vs0 = it ? evtVariantes(ev.items, +pe[2]) : [];
      if (vs0.length) { var vs = vs0, cle = pe.length > 3 ? pe.slice(2).join(':') : vs[0].cle; return ligneVariante(it, vs.filter(function (x) { return x.cle === cle; })[0] || vs[0], 0, ev.id); }
    }
    var m = menuDu(date);
    if (type !== 'autre' && type !== 'special' && String(type).indexOf('evt:') !== 0 && m.plat && !m.plat.epuise) return { type: 'plat', nom: m.plat.nom, prix: m.plat.prix, qte: 1 };
    if (type === 'special' && m.special && !m.special.epuise) return { type: 'special', nom: m.special.nom, prix: m.special.prix, qte: 1 };
    return { type: 'autre', nom: '', prix: '', qte: 1 };
  }
  function formResa(r, clientInit, depart) {
    var nouveau = !r;
    var f = r ? { id: r.id, date: r.date, c: { id: r.c.id, prenom: r.c.prenom, nom: r.c.nom, tel: r.c.tel, email: r.c.email, lettre: '', sms: '' }, lignes: clone(r.lignes), note: r.note, paye: r.paye }
              : { id: '', date: R.date, c: { id: '', prenom: '', nom: '', tel: '', email: '', lettre: '', sms: '' }, lignes: [ligneVide(R.date)], note: '', paye: false };
    if (depart) { f.date = depart.date; f.lignes = depart.lignes; }
    if (clientInit) f.c = { id: clientInit.id, prenom: clientInit.prenom, nom: clientInit.nom, tel: clientInit.tel, email: clientInit.email, lettre: '', sms: '' };
    // Mode événement (bouton « Réservation pour … » ou modification d'une réservation d'événement) : seulement les jours
    // et les produits de cet événement, avec des boutons + / − comme sur le site. f.q : quantité (ou grammes) par façon de commander.
    var EV = null, EVV = [];
    var evtId = depart && depart.evt ? depart.evt : (r && r.evt ? r.evt : '');
    if (evtId) EV = (saved.evenements || []).filter(function (e) { return e.id === evtId; })[0] || null;
    if (EV) {
      EV.items.forEach(function (it, k) { evtVariantes(EV.items, k).forEach(function (v) { EVV.push({ it: it, k: k, v: v }); }); });
      f.q = {};
      // lignes existantes : celles qui correspondent à un produit vont dans les compteurs, les autres restent en « autre chose »
      f.lignes = f.lignes.filter(function (l) {
        if (l.type !== 'evenement') return l.type === 'autre' && l.nom.trim();
        var x = EVV.filter(function (y) { return l.nom === y.v.label || (y.v.kg && l.poids && l.nom.indexOf(y.v.label + ' · ') === 0); })[0];
        if (!x) return true;
        f.q[x.v.cle] = (f.q[x.v.cle] || 0) + (x.v.kg ? l.poids : l.qte);
        return false;
      });
      if (!evtDans(EV, f.date)) f.date = evtPremierJour(EV);
      f.evtNum = r && r.evt === EV.id ? r.evt_num : '';   // numéro dans l'événement (modifiable)
    }
    function lignesEvt() {   // les compteurs → lignes de la réservation
      return EVV.filter(function (x) { return f.q[x.v.cle] > 0; }).map(function (x) {
        var l = ligneVariante(x.it, x.v, x.v.kg ? f.q[x.v.cle] : 0, EV.id); if (!x.v.kg) l.qte = f.q[x.v.cle]; return l;
      });
    }
    function totalForm() { return (EV ? lignesEvt() : []).concat(f.lignes).reduce(function (a, x) { return a + prixNum(x.prix) * x.qte; }, 0); }
    var d = document.createElement('div');
    d.className = 'modale-fond';
    document.body.appendChild(d);
    function connu() { return f.c.id && CL ? CL.filter(function (c) { return c.id === f.c.id; })[0] : null; }
    function suggestions() {
      if (f.c.id || !CL) return [];
      var q = sansAccent((f.c.prenom + ' ' + f.c.nom).trim()), t = f.c.tel.replace(/\D/g, '');
      if (q.length < 2 && t.length < 3) return [];
      return CL.filter(function (c) {
        var n = sansAccent(nomClient(c)), n2 = sansAccent((c.nom || '') + ' ' + (c.prenom || ''));
        return (q.length >= 2 && (n.indexOf(q) >= 0 || n2.indexOf(q) >= 0 || q.split(' ').every(function (m) { return n.indexOf(m) >= 0; }))) || (t.length >= 3 && c.tel.replace(/\D/g, '').indexOf(t) >= 0);
      }).slice(0, 4);
    }
    function htmlSugg() {
      var s = suggestions();
      return s.length ? '<div class="fr-sugg"><p>Client déjà connu ?</p>' + s.map(function (c) {
        return '<button type="button" data-f="choisir" data-id="' + c.id + '"><span class="avatar">' + esc((nomClient(c) || '?').charAt(0).toUpperCase()) + '</span><span><b>' + esc(nomClient(c)) + '</b><small>' + esc([c.tel, c.email].filter(Boolean).join(' · ')) + (c.nb ? ' · ' + pluriel(c.nb, 'commande') : '') + '</small></span>' + ico('suivant') + '</button>';
      }).join('') + '</div>' : '';
    }
    function htmlLettre() { return htmlSms() + htmlMail(); }
    function htmlSms() {
      var k = connu();
      if (f.c.tel.replace(/\D/g, '').length < 10) return '';
      if (k && k.sms.statut === 'oui') return '<p class="fr-lettre deja">' + ico('ok') + 'Accepte de recevoir des SMS</p>';
      return '<div class="fr-lettre"><span>Accepte de recevoir des SMS de la boutique ?</span><div class="seg" role="group" aria-label="SMS">' +
        '<button type="button" data-f="sms" data-v="oui" aria-pressed="' + (f.c.sms === 'oui') + '">Oui</button>' +
        '<button type="button" data-f="sms" data-v="non" aria-pressed="' + (f.c.sms === 'non') + '">Non</button></div></div>';
    }
    function htmlMail() {
      var k = connu();
      if (!f.c.email.trim()) return '';
      if (k && k.lettre.statut === 'oui' && k.email === f.c.email.trim().toLowerCase()) return '<p class="fr-lettre deja">' + ico('ok') + 'Reçoit déjà le menu de la semaine par e-mail</p>';
      return '<div class="fr-lettre"><span>Envoyer le menu de la semaine par e-mail chaque vendredi midi ?</span><div class="seg" role="group" aria-label="Menu par e-mail">' +
        '<button type="button" data-f="lettre" data-v="oui" aria-pressed="' + (f.c.lettre === 'oui') + '">Oui, il accepte</button>' +
        '<button type="button" data-f="lettre" data-v="non" aria-pressed="' + (f.c.lettre === 'non') + '">Non</button></div></div>';
    }
    function optionsLigne(l) {
      if (EV) return '<option value="autre" selected>Autre chose…</option>';
      var m = menuDu(f.date), o = [];
      var dj0 = l.type === 'plat' && !l.jour;
      if (m.plat || dj0) o.push(['plat', 'Plat du jour · ' + (dj0 ? l.nom : m.plat.nom) + ((dj0 ? l.prix : m.plat.prix) ? ' · ' + (dj0 ? l.prix : m.plat.prix) : '') + (m.plat && m.plat.epuise ? ' · ÉPUISÉ' : ''), m.plat && m.plat.epuise && !dj0]);
      if (m.special || l.type === 'special') o.push(['special', 'Offre spéciale · ' + (l.type === 'special' ? l.nom : m.special.nom) + (m.special && m.special.epuise ? ' · ÉPUISÉE' : ''), m.special && m.special.epuise && l.type !== 'special']);
      // produits des événements à venir (un groupe par événement) : on peut les choisir depuis n'importe quel jour
      var evts = evtsAVenir(f.date).map(function (x) {
        return { label: x.e.titre + (x.e.date ? ' · ' + evtQuand(x.e) : ''), o: x.e.items.map(function (it, k) {
          var vs = evtVariantes(x.e.items, k);
          if (it.cat && !vs.length) return [['cat:' + k, '— ' + it.nom + ' —', true]];
          return vs.map(function (v) {
            return ['evt:' + x.i + ':' + v.cle, (it.cat ? 'Formule ' : '') + v.label + (v.prix ? ' · ' + v.prix + v.suffixe : '') + (it.epuise ? ' · ÉPUISÉ' : ''), it.epuise && !(l.type === 'evenement' && (l.article || l.nom) === it.nom)];
          });
        }).reduce(function (a, x) { return a.concat(x); }, []) };
      });
      if (l.type === 'evenement' && !evts.some(function (g) { return g.o.some(function (x) { return x[1].indexOf(l.base || l.nom) === 0; }); })) o.push(['evt:-', 'Événement · ' + l.nom]);
      // plats des 6 jours précédents (pour un client qui veut le plat de mercredi le vendredi)
      var avant = [], v = l.jour ? 'jour:' + l.jour : l.type;
      if (l.type === 'evenement') { v = 'evt:-'; evtsAVenir(f.date).forEach(function (x) { x.e.items.forEach(function (it, k) { evtVariantes(x.e.items, k).forEach(function (vr) { if (l.nom === vr.label || (vr.kg && l.nom.indexOf(vr.label + ' · ') === 0 && l.poids)) v = 'evt:' + x.i + ':' + vr.cle; }); }); }); }
      for (var k = 6; k >= 1; k--) {
        var dj = plus(f.date, -k), pj = menuDu(dj).plat;
        if (pj || dj === l.jour) avant.push(['jour:' + dj, jourNom(dj) + ' ' + dateFr(dj) + ' · ' + (dj === l.jour ? l.nom : pj.nom) + ((dj === l.jour ? l.prix : pj.prix) ? ' · ' + (dj === l.jour ? l.prix : pj.prix) : '') + (pj && pj.epuise ? ' · ÉPUISÉ' : ''), pj && pj.epuise && dj !== l.jour]);
      }
      o.push(['autre', 'Autre chose…']);
      function opt(x) { return '<option value="' + x[0] + '"' + (x[0] === v ? ' selected' : '') + (x[2] ? ' disabled' : '') + '>' + esc(x[1]) + '</option>'; }
      return o.slice(0, -1).map(opt).join('') +
        evts.map(function (g) { return '<optgroup label="Événement : ' + esc(g.label) + '">' + g.o.map(opt).join('') + '</optgroup>'; }).join('') +
        (avant.length ? '<optgroup label="Plats des jours précédents (à mettre de côté)">' + avant.map(opt).join('') + '</optgroup>' : '') + opt(o[o.length - 1]);
    }
    function htmlLignes() {
      if (!EV) return htmlLignesListe();
      var dernierCat = null;
      var cat = EV.items.map(function (it, k) {
        if (it.cat && !it.prix) return '<p class="fr-evt-cat">' + esc(it.nom) + '</p>';
        if (!it.cat && prixCatEvt(EV.items, k)) return '<p class="fr-evt-inclus">' + esc(it.nom) + (it.accomp ? ' <small>' + esc(it.accomp) + '</small>' : '') + '</p>';
        return EVV.filter(function (x) { return x.k === k; }).map(function (x, j) {
          var v = x.v, q = f.q[v.cle] || 0;
          return '<div class="fr-prod' + (q ? ' choisi' : '') + (it.epuise ? ' epuise' : '') + '">' +
            '<span class="fr-prod-nom">' + (j === 0 ? '<b>' + (it.cat ? 'Formule ' : '') + esc(it.nom) + (it.epuise ? ' <em>épuisé</em>' : '') + '</b>' : '') + (v.detail ? '<small>' + esc(v.detail) + '</small>' : '') + '</span>' +
            '<span class="fr-prod-px">' + (v.prix ? esc(v.prix) + esc(v.suffixe || '') : '') + '</span>' +
            (v.kg ? '<label class="fr-poids"><input type="number" min="0" max="20000" step="100" data-qkg="' + v.cle + '" value="' + (q || '') + '" placeholder="0" aria-label="Poids en grammes"><span>g</span></label>'
                  : '<div class="qte"><button type="button" data-f="q-moins" data-cle="' + v.cle + '" aria-label="Un de moins"' + (q ? '' : ' disabled') + '>−</button><output>' + q + '</output><button type="button" data-f="q-plus" data-cle="' + v.cle + '" aria-label="Un de plus">+</button></div>') + '</div>';
        }).join('');
      }).join('');
      var tot = totalForm();
      return '<div class="fr-evt-prods">' + cat + '</div>' +
        (f.lignes.length ? '<p class="fr-evt-cat">Autre chose</p>' + htmlLignesListe(true) : '') +
        '<div class="fr-pied-cmd"><button type="button" class="btn btn-discret" data-f="ajouter">' + ico('plus') + 'Autre chose</button>' + (tot ? '<span class="fr-total">Total <b>' + euros(tot) + '</b></span>' : '') + '</div>';
    }
    function htmlLignesListe(seulesLignes) {
      var tot = 0;
      var h = f.lignes.map(function (l, i) {
        tot += prixNum(l.prix) * l.qte;
        return '<div class="fr-ligne' + (l.type === 'autre' ? ' autre' : '') + '">' +
          '<select data-l="' + i + '" data-k="type" aria-label="Plat">' + optionsLigne(l) + '</select>' +
          (l.type === 'autre' ? '<input data-l="' + i + '" data-k="nom" value="' + esc(l.nom) + '" placeholder="Quoi ? ex. Quiche lorraine" aria-label="Quoi ?"><input class="prix" data-l="' + i + '" data-k="prix" value="' + esc(l.prix) + '" placeholder="Prix" inputmode="decimal" aria-label="Prix à l’unité">' : '') +
          (l.pkg ? '<label class="fr-poids"><input type="number" min="50" max="20000" step="50" data-l="' + i + '" data-k="poids" value="' + l.poids + '" aria-label="Poids en grammes"><span>g</span></label>' :
          '<div class="qte"><button type="button" data-f="moins" data-i="' + i + '" aria-label="Un de moins">−</button><input type="number" min="1" max="99" data-l="' + i + '" data-k="qte" value="' + l.qte + '" aria-label="Quantité"><button type="button" data-f="plus" data-i="' + i + '" aria-label="Un de plus">+</button></div>') +
          (f.lignes.length > 1 || EV ? '<button type="button" class="ib ib-suppr" data-f="retirer" data-i="' + i + '" title="Retirer" aria-label="Retirer">' + ico('suppr') + '</button>' : '') + '</div>' +
          (l.jour ? '<p class="fr-cote">' + ico('note') + 'Plat du ' + jourNom(l.jour).toLowerCase() + ' ' + dateFr(l.jour) + ' : il sera noté « à mettre de côté » ce jour-là.</p>' : '');
      }).join('');
      if (seulesLignes) return h;
      return h + '<div class="fr-pied-cmd"><button type="button" class="btn btn-discret" data-f="ajouter">' + ico('plus') + 'Ajouter un plat</button>' + (tot ? '<span class="fr-total">Total <b>' + euros(tot) + '</b></span>' : '') + '</div>';
    }
    function htmlDates() {
      if (EV) {   // seulement les jours de l'événement
        var jours = [], x = EV.date;
        while (x && x <= evtFin(EV) && jours.length < 14) { jours.push(x); x = plus(x, 1); }
        return '<div class="fr-dates fr-dates-evt" style="--c:' + esc(EV.couleur) + '"><span class="fr-evt-nom">' + esc(EV.titre) + '</span>' +
          (jours.length > 1 ? '<div class="r-jours">' + jours.map(function (j) { return '<button type="button" class="r-jour' + (j === f.date ? ' actif' : '') + '" data-f="date" data-d="' + j + '"><span>' + JC[parse(j).getDay()] + '</span><b>' + parse(j).getDate() + '</b></button>'; }).join('') + '</div>' : '') +
          '</div><p class="fr-date-txt">Retrait ' + esc(dateLongue(f.date).toLowerCase()) + '</p>';
      }
      var du = lundi(f.date), h = '';
      for (var i = 0; i < 7; i++) {
        var x = plus(du, i), pd = menuDu(x).plat;
        h += '<button type="button" class="r-jour' + (x === f.date ? ' actif' : '') + (x === E.aujourdhui ? ' auj' : '') + (pd ? '' : ' sans-plat') + '" data-f="date" data-d="' + x + '" title="' + esc(dateLongue(x) + (pd ? ' · ' + pd.nom : ' · pas de plat du jour')) + '"><span>' + JC[parse(x).getDay()] + '</span><b>' + parse(x).getDate() + '</b></button>';
      }
      return '<div class="fr-dates"><button type="button" class="ib" data-f="date" data-d="' + plus(du, -7) + '" aria-label="Semaine précédente">' + ico('retour') + '</button><div class="r-jours">' + h + '</div>' +
        '<button type="button" class="ib" data-f="date" data-d="' + plus(du, 7) + '" aria-label="Semaine suivante">' + ico('suivant') + '</button></div><p class="fr-date-txt">' + esc(dateLongue(f.date)) + '</p>';
    }
    function dessiner() {
      var k = connu();
      d.innerHTML = '<form class="modale modale-resa" role="dialog" aria-modal="true" aria-labelledby="fr-t" novalidate>' +
        '<h2 id="fr-t">' + (nouveau ? (EV ? 'Réservation · ' + esc(EV.titre) : 'Nouvelle réservation') : 'Modifier la réservation <span class="r-num">' + esc(numResa(r)) + '</span>') + '</h2>' +
        '<fieldset class="fr-bloc"><legend>Client' + (k ? ' <span class="statut statut-violet">' + ico('ok') + 'Client connu' + (k.nb ? ' · ' + pluriel(k.nb, 'commande') : '') + '</span> <button type="button" class="lien" data-f="oublier">Autre client</button>' : '') + '</legend>' +
          '<div class="grille-2"><label class="champ"><span>Prénom</span><input data-c="prenom" value="' + esc(f.c.prenom) + '" autocomplete="off" placeholder="ex. Marie"></label>' +
          '<label class="champ"><span>Nom</span><input data-c="nom" value="' + esc(f.c.nom) + '" autocomplete="off" placeholder="ex. Dupont"></label></div>' +
          '<div id="fr-sugg">' + htmlSugg() + '</div>' +
          '<div class="grille-2"><label class="champ"><span>Téléphone</span><input data-c="tel" type="tel" value="' + esc(f.c.tel) + '" autocomplete="off" placeholder="06 12 34 56 78"></label>' +
          '<label class="champ"><span>E-mail <em>facultatif</em></span><input data-c="email" type="email" value="' + esc(f.c.email) + '" autocomplete="off" placeholder="marie@exemple.fr"></label></div>' +
          '<div id="fr-lettre">' + htmlLettre() + '</div></fieldset>' +
        '<fieldset class="fr-bloc"><legend>Pour quel jour ?</legend><div id="fr-dates">' + htmlDates() + '</div></fieldset>' +
        (EV ? '<label class="champ fr-evtnum"><span>N° de commande <em>' + esc(EV.titre) + '</em></span><input type="number" min="1" max="99999" inputmode="numeric" data-evtnum value="' + (f.evtNum || '') + '" placeholder="' + (nouveau ? 'Automatique : n° ' + ((E.evtProchain || {})[EV.id] || 1) : '') + '"><small>Laissez vide pour le numéro suivant. Les commandes d’après repartent du plus grand numéro.</small></label>' : '') +
        '<fieldset class="fr-bloc"><legend>Commande</legend><div id="fr-lignes">' + htmlLignes() + '</div></fieldset>' +
        '<label class="champ"><span>Note <em>facultatif</em></span><textarea rows="2" data-n placeholder="ex. sans sauce, passe vers 12 h 30">' + esc(f.note) + '</textarea></label>' +
        '<label class="interrupteur grand fr-paye"><input type="checkbox" data-paye' + (f.paye ? ' checked' : '') + '><span></span>Déjà payé</label>' +
        '<p class="alerte" hidden></p>' +
        '<div class="modale-actions"><button type="button" class="btn btn-discret" data-f="fermer">Annuler</button><button class="btn btn-violet">' + (nouveau ? 'Enregistrer la réservation' : 'Enregistrer') + '</button></div></form>';
    }
    function part(id, html) { var z = d.querySelector('#' + id); if (z) z.innerHTML = html; }
    function fin() { d.remove(); document.removeEventListener('keydown', echap); }
    function echap(e) { if (e.key === 'Escape') fin(); }
    document.addEventListener('keydown', echap);
    dessiner();
    // la liste des clients (pour les suggestions) arrive en arrière-plan
    if (CL === null) chargerClients().then(function () { if (d.isConnected) { part('fr-sugg', htmlSugg()); part('fr-lettre', htmlLettre()); } });
    var fc = f.c.id ? d.querySelector('[data-l="0"][data-k="qte"], [data-f="q-plus"]') : d.querySelector('[data-c="prenom"]'); if (fc) fc.focus();
    d.addEventListener('input', function (e) {
      var t = e.target;
      if (t.dataset.c) {
        f.c[t.dataset.c] = t.value;
        if (t.dataset.c !== 'email') part('fr-sugg', htmlSugg());
        part('fr-lettre', htmlLettre());
      } else if (t.dataset.l != null) {
        var l = f.lignes[+t.dataset.l];
        if (t.dataset.k === 'qte') l.qte = Math.max(1, Math.min(99, parseInt(t.value, 10) || 1));
        else if (t.dataset.k === 'poids') {   // au kilo : le prix suit le poids
          l.poids = Math.max(0, Math.min(20000, parseInt(t.value, 10) || 0));
          if (!l.base) l.base = l.nom.replace(/ · [\d,]+ k?g$/, '');
          l.nom = l.base + ' · ' + poidsTxt(l.poids); l.prix = l.pkg ? euros(Math.round(prixNum(l.pkg) * l.poids / 10) / 100) : '';
        }
        else if (t.dataset.k !== 'type') l[t.dataset.k] = t.value;
        if (t.dataset.k === 'prix' || t.dataset.k === 'qte' || t.dataset.k === 'poids') { var tt = d.querySelector('.fr-total'); var s = totalForm(); if (tt) tt.innerHTML = 'Total <b>' + euros(s) + '</b>'; else if (s) part('fr-lignes', htmlLignes()); }
      } else if (t.dataset.qkg) {   // poids d'un produit au kilo (mode événement)
        f.q[t.dataset.qkg] = Math.max(0, Math.min(20000, parseInt(t.value, 10) || 0));
        t.closest('.fr-prod').classList.toggle('choisi', f.q[t.dataset.qkg] > 0);
        var tt2 = d.querySelector('.fr-total'), s2 = totalForm(); if (tt2) tt2.innerHTML = 'Total <b>' + euros(s2) + '</b>'; else if (s2) part('fr-lignes', htmlLignes());
      } else if ('evtnum' in t.dataset) f.evtNum = Math.max(0, parseInt(t.value, 10) || 0);
      else if ('n' in t.dataset) f.note = t.value;
    });
    d.addEventListener('change', function (e) {
      var t = e.target;
      if (t.dataset.k === 'type') {
        var i = +t.dataset.l, nv = ligneVide(f.date, t.value);
        if (!nv.pkg) nv.qte = f.lignes[i].qte; f.lignes[i] = nv;
        if (t.value.indexOf('evt:') === 0) {
          var ev = saved.evenements[+t.value.split(':')[1]];
          if (ev && ev.date && !evtDans(ev, f.date)) {
            f.date = evtPremierJour(ev);
            f.lignes = f.lignes.map(function (l) { if (l.type === 'autre' || l.type === 'evenement' || l.jour) return l; var n = ligneVide(f.date, l.type); if (n.type !== l.type) { n = l; n.type = 'autre'; } n.qte = l.qte; return n; });
            part('fr-dates', htmlDates());
            toast('Retrait le jour de l’événement : ' + dateLongue(f.date).toLowerCase() + '.');
          }
        }
        part('fr-lignes', htmlLignes());
        if (nv.type === 'autre') d.querySelector('[data-l="' + i + '"][data-k="nom"]').focus();
      } else if (t.dataset.k === 'prix') { var fp = formatPrix(t.value); f.lignes[+t.dataset.l].prix = fp; t.value = fp; }
      else if ('paye' in t.dataset) f.paye = t.checked;
    });
    d.addEventListener('click', function (e) {
      if (e.target === d) return fin();
      var b = e.target.closest('[data-f]'); if (!b) return;
      var a = b.dataset.f, i = +b.dataset.i;
      if (a === 'fermer') fin();
      else if (a === 'choisir') {
        var c = CL.filter(function (x) { return x.id === b.dataset.id; })[0];
        f.c = { id: c.id, prenom: c.prenom, nom: c.nom, tel: c.tel, email: c.email, lettre: '', sms: '' };
        dessiner(); var fq = d.querySelector('[data-l="0"][data-k="qte"], [data-f="q-plus"]'); if (fq) fq.focus();
      } else if (a === 'oublier') { f.c = { id: '', prenom: '', nom: '', tel: '', email: '', lettre: '', sms: '' }; dessiner(); d.querySelector('[data-c="prenom"]').focus(); }
      else if (a === 'lettre' || a === 'sms') { f.c[a] = f.c[a] === b.dataset.v ? '' : b.dataset.v; part('fr-lettre', htmlLettre()); }
      else if (a === 'date') {
        f.date = b.dataset.d;
        // le plat du jour suit le jour choisi
        f.lignes = f.lignes.map(function (l) {
          if (l.type === 'autre' && !l.nom.trim()) { var v = ligneVide(f.date); v.qte = l.qte; return v; }   // ligne encore vide : le plat du jour de ce jour-là
          if (l.type === 'autre' || l.type === 'evenement' || l.jour) return l;
          var n = ligneVide(f.date, l.type); if (n.type !== l.type) { n = l; n.type = 'autre'; } n.qte = l.qte; return n;
        });
        part('fr-dates', htmlDates()); part('fr-lignes', htmlLignes());
      } else if (a === 'q-plus' || a === 'q-moins') {
        var cq = b.dataset.cle; f.q[cq] = Math.max(0, Math.min(99, (f.q[cq] || 0) + (a === 'q-plus' ? 1 : -1)));
        part('fr-lignes', htmlLignes());
        var nb = d.querySelector('[data-f="' + a + '"][data-cle="' + cq + '"]'); if (nb && !nb.disabled) nb.focus();
      } else if (a === 'plus' || a === 'moins') { f.lignes[i].qte = Math.max(1, Math.min(99, f.lignes[i].qte + (a === 'plus' ? 1 : -1))); part('fr-lignes', htmlLignes()); }
      else if (a === 'retirer') { f.lignes.splice(i, 1); part('fr-lignes', htmlLignes()); }
      else if (a === 'ajouter') {
        // deuxième ligne : « autre chose » (le plat du jour est déjà dans la commande, il suffit d'augmenter la quantité)
        f.lignes.push(ligneVide(f.date, EV || f.lignes.some(function (l) { return l.type === 'plat'; }) ? 'autre' : 'plat'));
        part('fr-lignes', htmlLignes());
        var n = d.querySelectorAll('.fr-ligne'); var z = n[n.length - 1].querySelector('select'); if (z) z.focus();
      }
    });
    d.addEventListener('submit', function (e) {
      e.preventDefault();
      var al = d.querySelector('.alerte');
      function erreur(m) { al.textContent = m; al.hidden = false; }
      if (!f.c.prenom.trim() && !f.c.nom.trim()) { d.querySelector('[data-c="prenom"]').focus(); return erreur('Indiquez le nom ou le prénom du client.'); }
      var lignes = (EV ? lignesEvt() : []).concat(f.lignes.filter(function (l) { return l.nom.trim(); }));
      if (!lignes.length) return erreur(EV ? 'Choisissez au moins un produit.' : 'Ajoutez au moins un plat à la commande.');
      if (VISITE) { fin(); return toast('Mode visite : la réservation n’est pas enregistrée.'); }
      var btn = d.querySelector('.modale-actions .btn-violet'); btn.disabled = true;
      api('resa', { id: f.id, date: f.date, c: f.c, lignes: lignes, note: f.note, paye: f.paye, evt_num: EV && f.evtNum ? f.evtNum : 0 })
        .then(function (j) {
          fin(); chargerClients();
          // le numéro proposé pour la prochaine commande de l'événement suit le plus grand numéro
          if (j.resa.evt_num) { E.evtProchain = E.evtProchain || {}; E.evtProchain[j.resa.evt] = Math.max(E.evtProchain[j.resa.evt] || 1, j.resa.evt_num + 1); }
          if (lundi(j.resa.date) !== lundi(R.date)) { R.date = j.resa.date; R.data = null; R.charge = ''; }
          else { R.date = j.resa.date; remplacerResa(j.resa); }
          if (onglet === 'resas') render(true); else if (onglet === 'clients') chargerClients();
          toast((nouveau ? 'Réservation ' + numResa(j.resa) + ' enregistrée' : 'Réservation ' + numResa(j.resa) + ' modifiée') + ' pour ' + dateLongue(j.resa.date).toLowerCase() + '.');
        })
        .catch(function (er) { btn.disabled = false; erreur(er.message); });
    });
  }

  // =============== Clients ===============
  function majClients() {
    var z = document.getElementById('clients'); if (z) z.innerHTML = clientsContenu();
    var l = document.getElementById('lettre-zone'); if (l && LETTRE) l.innerHTML = blocLettre();
  }
  function vueClients() {
    if (CL === null) chargerClients();
    if (SMS === null || SMS.erreurChargement) chargerSms();
    return tete('Clients', 'Toutes les personnes qui ont réservé ou qui reçoivent le menu par e-mail. Un client est reconnu automatiquement par son téléphone ou son e-mail.',
      (VISITE ? '' : '<button type="button" class="btn btn-ligne" data-act="clients-import">' + ico('upload') + 'Importer</button><a class="btn btn-ligne" href="' + E.api + '?api=clients-csv" download>' + ico('telecharger') + 'Exporter (Excel)</a>') +
      '<button type="button" class="btn btn-violet" data-act="client-fiche">' + ico('plus') + 'Nouveau client</button>') +
      '<div class="messages-clients"><div id="lettre-zone">' + (LETTRE ? blocLettre() : '') + '</div><div id="sms">' + blocSms() + '</div></div>' +
      '<div id="clients">' + clientsContenu() + '</div>';
  }
  // Pastilles « E-mail » et « SMS » : vert = accepte, barré orange = refuse, gris = pas encore demandé
  function pastilles(c) {
    return '<span class="accords">' + [['lettre', 'mail', 'E-mail', 'le menu par e-mail'], ['sms', 'tel', 'SMS', 'les SMS']].map(function (x) {
      var s = (c[x[0]] || {}).statut || '';
      var t = s === 'oui' ? 'Accepte ' + x[3] : s === 'non' ? 'Refuse ' + x[3] : 'Pas encore demandé pour ' + x[3];
      return '<span class="accord accord-' + (s || 'vide') + '" title="' + t + '">' + ico(x[1]) + x[2] + '</span>';
    }).join('') + '</span>';
  }
  function filtreClient(c) {
    var l = c.lettre.statut, m = (c.sms || {}).statut || '';
    if (clFiltre === 'oui') return l === 'oui';
    if (clFiltre === 'sms') return m === 'oui';
    if (clFiltre === 'non') return l === 'non' || m === 'non';
    // à demander : seulement ce qu'on peut leur proposer (l'e-mail s'ils ont une adresse, le SMS s'ils ont un numéro)
    if (clFiltre === '') return (c.email && l === '') || (c.tel && m === '');
    return true;
  }
  function blocLettre() {
    var L = LETTRE, s = L.semaine, txt;
    var dernier = L.envois.filter(function (e) { return e.mode !== 'test'; })[0];
    if (!s) txt = 'Aucun menu à envoyer pour l’instant. Préparez le menu de la semaine prochaine (onglet « Menu de la semaine » → « Semaine suivante ») : il partira vendredi à partir de 12 h.';
    else if (s.envoye) txt = ico('ok') + 'Le menu ' + esc(periode(s.du, s.au)) + ' a été envoyé ' + quand(s.envoye.date) + (s.envoye.en_cours ? ' (envoi en cours).' : ' à ' + pluriel(s.envoye.ok, 'personne') + '.');
    else if (!L.auto) txt = 'Envoi automatique désactivé : le menu ' + esc(periode(s.du, s.au)) + ' ne partira que si vous cliquez sur « Envoyer maintenant ».';
    else if (!s.complete) txt = 'Le menu ' + esc(periode(s.du, s.au)) + ' n’est pas complet : il partira automatiquement dès que chaque jour aura son plat (ou sera marqué fermé).';
    else txt = 'Le menu ' + esc(periode(s.du, s.au)) + ' partira automatiquement ' + (s.du > E.aujourdhui ? 'vendredi à partir de 12 h' : 'à la prochaine visite du site (jusqu’à mercredi)') + '.';
    return '<section class="bloc lettre-bloc"><div class="bloc-tete"><div><h2>Le menu de la semaine par e-mail</h2><p class="aide">Les inscrits reçoivent chaque vendredi à 12 h le menu de la semaine suivante, avec un lien pour se désinscrire. Ils s’inscrivent sur le site, ou vous les inscrivez avec leur accord.</p></div>' +
      '<span class="lettre-nb"><b>' + L.inscrits + '</b> inscrit' + (L.inscrits > 1 ? 's' : '') + '</span></div>' +
      '<label class="interrupteur"><input type="checkbox" data-lettre-auto' + (L.auto ? ' checked' : '') + (VISITE ? ' disabled' : '') + '><span></span>Envoi automatique le vendredi à 12 h</label>' +
      '<p class="lettre-etat">' + txt + '</p>' +
      '<div class="lettre-actions"><button type="button" class="btn btn-ligne" data-act="lettre-test">' + ico('mail') + 'M’envoyer un essai</button>' +
      '<button type="button" class="btn btn-ligne" data-act="lettre-envoyer"' + (L.inscrits ? '' : ' disabled') + '>' + ico('envoyer') + 'Envoyer maintenant</button>' +
      (VISITE ? '' : '<a class="btn btn-discret" href="' + E.api + '?api=clients-csv&f=lettre" download>Liste des inscrits (Excel)</a>') + '</div>' +
      (dernier ? '<p class="aide petit">Dernier envoi : ' + quand(dernier.date) + ' · ' + pluriel(dernier.ok, 'e-mail') + (dernier.mode === 'auto' ? ' (automatique)' : '') + '</p>' : '') +
      '</section>';
  }
  function clientsContenu() {
    if (CL === null) return '<p class="chargement">Chargement…</p>';
    var nb = {}, garde = clFiltre;
    ['tout', 'oui', 'sms', 'non', ''].forEach(function (k) { clFiltre = k; nb[k] = CL.filter(filtreClient).length; });
    clFiltre = garde;
    var q = sansAccent(clQ).trim(), qc = q.replace(/\D/g, '');
    var l = trierClients(CL.filter(function (c) {
      if (!filtreClient(c)) return false;
      return !q || sansAccent(nomClient(c) + ' ' + c.email).indexOf(q) >= 0 || (qc.length > 2 && c.tel.replace(/\D/g, '').indexOf(qc) >= 0);
    }));
    var f = [['tout', 'Tous'], ['oui', 'Menu par e-mail'], ['sms', 'SMS'], ['non', 'Ont refusé'], ['', 'À demander']];
    return '<div class="r-outils"><div class="periodes" role="group" aria-label="Filtrer">' + f.map(function (x) {
        return '<button type="button" data-act="cl-filtre" data-f="' + x[0] + '" aria-pressed="' + (clFiltre === x[0]) + '">' + x[1] + ' <span>' + nb[x[0]] + '</span></button>';
      }).join('') + '</div><input type="search" id="cl-q" class="r-q" value="' + esc(clQ) + '" placeholder="Rechercher un nom, un téléphone, un e-mail…" aria-label="Rechercher">' +
      '<label class="cl-tri"><span class="sr-only">Trier par</span><select id="cl-tri">' + TRIS.map(function (t) { return '<option value="' + t[0] + '"' + (t[0] === clTri ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select></label></div>' +
      '<div id="cl-liste">' + clientsListe(l) + '</div>';
  }
  // Tri de la liste des clients (gardé pendant la session)
  var TRIS = [['az', 'Tri : A → Z'], ['za', 'Tri : Z → A'], ['cmd', 'Tri : plus de commandes'], ['der', 'Tri : dernière commande'], ['recent', 'Tri : ajoutés récemment']];
  var clTri = lire('clTri') || 'az';
  function cleNom(c) { return sansAccent((c.nom || '') + ' ' + (c.prenom || '')).trim(); }
  // les contacts sans nom passent toujours après les autres (classés par e-mail)
  function parNom(a, b, sens) {
    var x = cleNom(a), y = cleNom(b);
    if (!x !== !y) return x ? -1 : 1;
    return sens * (x || a.email).localeCompare(y || b.email, 'fr');
  }
  function trierClients(l) {
    var f = {
      az: function (a, b) { return parNom(a, b, 1); },
      za: function (a, b) { return parNom(a, b, -1); },
      cmd: function (a, b) { return (b.nb - a.nb) || parNom(a, b, 1); },
      der: function (a, b) { return (b.der || '').localeCompare(a.der || '') || parNom(a, b, 1); },
      recent: function (a, b) { return (b.cree || '').localeCompare(a.cree || ''); }
    }[clTri] || null;
    return f ? l.slice().sort(f) : l;
  }
  function clientsListe(l) {
    if (!CL.length) return '<div class="vide grand">Pas encore de client. Ils s’ajoutent tout seuls à chaque réservation et à chaque inscription au menu par e-mail.</div>';
    if (!l.length) return '<p class="vide">Aucun client ne correspond.</p>';
    return '<div class="cl-liste">' + l.map(function (c) {
      return '<button type="button" class="cl-ligne" data-act="client-fiche" data-id="' + c.id + '"><span class="avatar grand">' + esc((nomClient(c) || '?').charAt(0).toUpperCase()) + '</span>' +
        '<span class="cl-nom"><strong>' + esc(nomClient(c) || 'Sans nom') + '</strong><small>' + esc([c.tel, c.email].filter(Boolean).join(' · ') || 'pas de coordonnées') + '</small></span>' +
        pastilles(c) +
        '<span class="cl-cmd">' + (c.nb ? pluriel(c.nb, 'commande') + '<small>dernière le ' + dateFr(c.der) + '</small>' : '<small>aucune commande</small>') + '</span></button>';
    }).join('') + '</div>';
  }
  function majClientsListe() {
    var z = document.getElementById('cl-liste'); if (!z) return;
    var q = sansAccent(clQ).trim(), qc = q.replace(/\D/g, '');
    z.innerHTML = clientsListe(trierClients(CL.filter(function (c) {
      if (!filtreClient(c)) return false;
      return !q || sansAccent(nomClient(c) + ' ' + c.email).indexOf(q) >= 0 || (qc.length > 2 && c.tel.replace(/\D/g, '').indexOf(qc) >= 0);
    })));
  }
  function ficheClient(c) {
    var nouveau = !c; c = c || { id: '', prenom: '', nom: '', tel: '', email: '', note: '', lettre: { statut: '', historique: [] } };
    var d = document.createElement('div');
    d.className = 'modale-fond';
    c.sms = c.sms || { statut: '', historique: [] };
    function hist(a, oui, non) {
      var h = (a.historique || []).slice().reverse().map(function (x) {
        return '<li>' + (x.statut === 'oui' ? oui : non) + ' ' + quand(x.date) + ' · ' + esc(x.source === 'site' ? 'depuis le site' : x.source === 'désinscription' ? 'avec le lien de l’e-mail' : x.source.replace('back-office · ', 'dans le back-office par ')) + '</li>';
      }).join('');
      return h ? '<ul class="fc-hist">' + h + '</ul>' : '';
    }
    function accord(nom, a, titre, aide, oui, non) {
      return '<div class="fc-accord"><div class="fc-accord-t">' + ico(nom === 'sms' ? 'tel' : 'mail') + '<span><b>' + titre + '</b><small>' + aide + '</small></span></div><div class="seg" role="radiogroup" aria-label="' + titre + '">' +
        [['oui', 'Oui, il accepte'], ['non', 'Non']].concat(a.statut === '' ? [['', 'Pas demandé']] : []).map(function (x) {
          return '<label><input type="radio" name="' + nom + '" value="' + x[0] + '"' + (a.statut === x[0] ? ' checked' : '') + '><span>' + x[1] + '</span></label>';
        }).join('') + '</div>' + hist(a, oui, non) + '</div>';
    }
    d.innerHTML = '<form class="modale modale-large" role="dialog" aria-modal="true" aria-labelledby="fc-t"><h2 id="fc-t">' + (nouveau ? 'Nouveau client' : esc(nomClient(c) || 'Client')) + '</h2>' +
      (nouveau ? '' : '<p>Client depuis le ' + dateFr(c.cree.slice(0, 10)) + ' ' + c.cree.slice(0, 4) + (c.nb ? ' · ' + pluriel(c.nb, 'commande') : '') + '</p>') +
      '<div class="grille-2"><label class="champ"><span>Prénom</span><input name="prenom" value="' + esc(c.prenom) + '"></label><label class="champ"><span>Nom</span><input name="nom" value="' + esc(c.nom) + '"></label></div>' +
      '<div class="grille-2"><label class="champ"><span>Téléphone</span><input name="tel" type="tel" value="' + esc(c.tel) + '"></label><label class="champ"><span>E-mail</span><input name="email" type="email" value="' + esc(c.email) + '"></label></div>' +
      '<label class="champ"><span>Note <em>facultatif</em></span><textarea name="note" rows="2" placeholder="ex. allergique aux fruits à coque, préfère être appelé le matin">' + esc(c.note) + '</textarea></label>' +
      '<div class="champ"><span>Ce qu’il accepte de recevoir</span>' +
        accord('lettre', c.lettre, 'Le menu de la semaine par e-mail', 'chaque vendredi midi, à son adresse e-mail', 'Inscrit', 'Désinscrit') +
        accord('sms', c.sms, 'Des messages par SMS', 'sur son téléphone : menu, rappel de commande…', 'Accepte les SMS', 'Refuse les SMS') + '</div>' +
      (nouveau ? '' : '<div class="champ"><span>Commandes</span><div id="fc-cmd" class="fc-cmd"><p class="aide">Chargement…</p></div></div>') +
      '<p class="alerte" hidden></p><div class="modale-actions">' +
        (nouveau ? '' : '<button type="button" class="btn btn-discret fc-suppr" data-r="suppr">' + ico('suppr') + 'Supprimer</button><button type="button" class="btn btn-ligne" data-r="resa">' + ico('plus') + 'Réservation</button>') +
        '<button type="button" class="btn btn-discret" data-r="0">Annuler</button><button class="btn btn-violet">Enregistrer</button></div></form>';
    document.body.appendChild(d);
    var f = d.querySelector('form'), al = d.querySelector('.alerte');
    f.querySelector('input').focus();
    function fin() { d.remove(); document.removeEventListener('keydown', echap); }
    function echap(e) { if (e.key === 'Escape') fin(); }
    document.addEventListener('keydown', echap);
    if (!nouveau) getJSON('resas&client=' + c.id).then(function (j) {
      var z = d.querySelector('#fc-cmd'); if (!z) return;
      z.innerHTML = j.resas.length ? '<ul>' + j.resas.slice().reverse().slice(0, 12).map(function (r) {
        return '<li><b>' + esc(dateLongue(r.date)) + '</b><span>' + r.lignes.map(function (x) { return x.qte + ' × ' + esc(x.nom); }).join(', ') + '</span><em class="statut statut-' + (r.paye ? 'vert' : 'orange') + '">' + (r.paye ? 'Payé' : 'Non payé') + '</em></li>';
      }).join('') + '</ul>' : '<p class="aide">Aucune commande pour l’instant.</p>';
    }).catch(function () {});
    d.addEventListener('click', function (e) {
      if (e.target === d) return fin();
      var b = e.target.closest('[data-r]'); if (!b) return;
      if (b.dataset.r === '0') fin();
      else if (b.dataset.r === 'resa') { fin(); formResa(null, c); }
      else if (b.dataset.r === 'suppr') {
        demander('Supprimer ce client ?', esc(nomClient(c) || 'Ce client') + ' sera effacé (nom, téléphone, e-mail, inscription au menu). Ses anciennes réservations restent dans l’historique, sans son nom.', [{ txt: 'Garder', val: false }, { txt: 'Supprimer', val: true, cls: 'btn-danger' }])
          .then(function (r) { if (!r) return; if (VISITE) return toast('Mode visite : rien n’est supprimé.'); api('client-suppr', { id: c.id }).then(function (j) { CL = j.clients; LETTRE = j.lettre; fin(); majClients(); toast('Client supprimé.'); }).catch(function (er) { toast(er.message, true); }); });
      }
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (VISITE) { fin(); return toast('Mode visite : rien n’est enregistré.'); }
      var lt = f.querySelector('[name=lettre]:checked'), sm = f.querySelector('[name=sms]:checked');
      api('client', { id: c.id, prenom: f.prenom.value, nom: f.nom.value, tel: f.tel.value, email: f.email.value, note: f.note.value, lettre: lt ? lt.value : '', sms: sm ? sm.value : '' })
        .then(function (j) { CL = j.clients; LETTRE = j.lettre; fin(); majClients(); toast(nouveau ? 'Client ajouté.' : 'Fiche client enregistrée.'); })
        .catch(function (er) { al.textContent = er.message; al.hidden = false; });
    });
  }
  // ---------- Import d'une liste de contacts (CSV exporté d'une messagerie, d'Excel…) ----------
  function lireCsv(txt) {
    var lignes = [], l = [], champ = '', q = false;
    var sep = (txt.split('\n')[0].match(/;/g) || []).length > (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    for (var i = 0; i < txt.length; i++) {
      var c = txt[i];
      if (q) { if (c === '"') { if (txt[i + 1] === '"') { champ += '"'; i++; } else q = false; } else champ += c; }
      else if (c === '"') q = true;
      else if (c === sep) { l.push(champ); champ = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; l.push(champ); lignes.push(l); l = []; champ = ''; }
      else champ += c;
    }
    if (champ || l.length) { l.push(champ); lignes.push(l); }
    return lignes.filter(function (x) { return x.some(function (v) { return v.trim(); }); });
  }
  function contactsCsv(lignes) {
    var tete = (lignes[0] || []).map(function (h) { return sansAccent(h).trim(); }), corps = lignes.slice(1);
    function col(tests) { for (var t = 0; t < tests.length; t++) for (var i = 0; i < tete.length; i++) if (tests[t](tete[i])) return i; return -1; }
    var cMail = col([function (h) { return h.indexOf('mail') >= 0 && h.indexOf('principal') >= 0; }, function (h) { return h.indexOf('mail') >= 0; }]);
    var cPrenom = col([function (h) { return h === 'prenom' || h === 'first name' || h === 'firstname'; }]);
    var cNom = col([function (h) { return h === 'nom de famille' || h === 'nom' || h === 'last name' || h === 'lastname'; }]);
    var cAff = col([function (h) { return h.indexOf('afficher') >= 0 || h === 'display name' || h === 'name' || h === 'nom complet'; }]);
    var cTel = col([function (h) { return h.indexOf('portable') >= 0 || h.indexOf('mobile') >= 0; }, function (h) { return h.indexOf('tel') === 0 || h.indexOf('telephone') >= 0; }]);
    var vus = {}, out = [];
    corps.forEach(function (r) {
      var email = (cMail >= 0 ? r[cMail] : '') || '';
      if (!/@/.test(email)) email = (r.filter(function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()); })[0] || '');
      email = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || vus[email]) return;
      vus[email] = 1;
      var prenom = cPrenom >= 0 ? (r[cPrenom] || '').trim() : '', nom = cNom >= 0 ? (r[cNom] || '').trim() : '', aff = cAff >= 0 ? (r[cAff] || '').trim() : '';
      if (prenom && nom && sansAccent(prenom) === sansAccent(nom)) prenom = '';
      // sans prénom ni nom : le « nom à afficher » s'il n'est pas l'adresse elle-même
      if (!prenom && !nom && aff && aff.indexOf('@') < 0) nom = aff;
      out.push({ prenom: prenom, nom: nom, email: email, tel: cTel >= 0 ? (r[cTel] || '').trim() : '' });
    });
    return out;
  }
  function importClients() {
    var d = document.createElement('div'), contacts = [];
    d.className = 'modale-fond';
    d.innerHTML = '<div class="modale modale-large" role="dialog" aria-modal="true" aria-labelledby="imp-t"><h2 id="imp-t">Importer des contacts</h2>' +
      '<p>Un fichier CSV exporté de votre messagerie (Thunderbird, Outlook, Gmail…) ou d’Excel. Les personnes déjà présentes sont reconnues par leur e-mail : pas de doublon.</p>' +
      '<label class="imp-fichier"><input type="file" accept=".csv,text/csv" id="imp-f">' + ico('upload') + '<span>Choisir le fichier CSV</span></label>' +
      '<div id="imp-apercu"></div>' +
      '<label class="case imp-accord"><input type="checkbox" id="imp-accord" checked> Ces personnes ont donné leur accord pour recevoir le menu de la semaine par e-mail</label>' +
      '<p class="aide petit">Une personne qui s’était désinscrite ou avait refusé n’est jamais réinscrite.</p>' +
      '<div class="modale-actions"><button type="button" class="btn btn-discret" data-r="0">Annuler</button><button type="button" class="btn btn-violet" id="imp-ok" disabled>Importer</button></div></div>';
    document.body.appendChild(d);
    function fin() { d.remove(); }
    d.addEventListener('click', function (e) { if (e.target === d || e.target.closest('[data-r="0"]')) fin(); });
    d.querySelector('#imp-f').addEventListener('change', function (e) {
      var fichier = e.target.files[0]; if (!fichier) return;
      fichier.arrayBuffer().then(function (buf) {
        var txt;
        // les exports de messagerie sont souvent en Windows-1252 et non en UTF-8
        try { txt = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (er) { txt = new TextDecoder('windows-1252').decode(buf); }
        contacts = contactsCsv(lireCsv(txt.replace(/^﻿/, '')));
        var connus = CL ? contacts.filter(function (c) { return CL.some(function (k) { return k.email === c.email; }); }).length : 0;
        d.querySelector('.imp-fichier span').textContent = fichier.name;
        d.querySelector('#imp-apercu').innerHTML = contacts.length ? '<p class="imp-resume"><b>' + pluriel(contacts.length, 'contact') + '</b> avec une adresse e-mail valide' + (connus ? ', dont ' + connus + ' déjà dans vos clients' : '') + '.</p>' +
          '<div class="imp-table"><table><thead><tr><th>Nom</th><th>E-mail</th></tr></thead><tbody>' + contacts.map(function (c) {
            return '<tr><td>' + (esc(nomClient(c)) || '<em>sans nom</em>') + '</td><td>' + esc(c.email) + '</td></tr>';
          }).join('') + '</tbody></table></div>' : '<p class="alerte">Aucune adresse e-mail trouvée dans ce fichier.</p>';
        var b = d.querySelector('#imp-ok'); b.disabled = !contacts.length; b.textContent = 'Importer ' + pluriel(contacts.length, 'contact');
      });
    });
    d.querySelector('#imp-ok').addEventListener('click', function () {
      if (VISITE) { fin(); return toast('Mode visite : rien n’est importé.'); }
      var b = this; b.disabled = true; b.textContent = 'Import…';
      api('clients-import', { contacts: contacts, accord: d.querySelector('#imp-accord').checked }).then(function (j) {
        CL = j.clients; LETTRE = j.lettre; fin(); majClients();
        var r = j.resultat;
        toast(pluriel(r.ajoutes, 'client') + ' ajouté' + (r.ajoutes > 1 ? 's' : '') + (r.maj ? ', ' + r.maj + ' déjà connu' + (r.maj > 1 ? 's' : '') : '') + (r.inscrits ? ' · ' + r.inscrits + ' inscrit' + (r.inscrits > 1 ? 's' : '') + ' au menu par e-mail' : '') + (r.refus ? ' · ' + r.refus + ' laissé' + (r.refus > 1 ? 's' : '') + ' désinscrit' + (r.refus > 1 ? 's' : '') : '') + '.');
      }).catch(function (er) { b.disabled = false; b.textContent = 'Importer'; toast(er.message, true); });
    });
  }

  function actionLettre(a, b) {
    if (VISITE) return toast('Mode visite : aucun e-mail n’est envoyé.');
    if (a === 'lettre-test') {
      b.disabled = true;
      api('lettre-test', {}).then(function (j) { CL = j.clients; LETTRE = j.lettre; majClients(); toast('Essai envoyé à ' + j.a + '. Regardez votre boîte mail (et les indésirables).'); })
        .catch(function (e) { toast(e.message, true); }).then(function () { b.disabled = false; });
      return;
    }
    var s = LETTRE.semaine;
    demander('Envoyer le menu maintenant ?', 'Le menu de la semaine va partir par e-mail à ' + pluriel(LETTRE.inscrits, 'inscrit') + '.' + (s && s.envoye ? '<br><b>Attention : il a déjà été envoyé ' + quand(s.envoye.date) + '.</b>' : ''), [{ txt: 'Annuler', val: false }, { txt: 'Envoyer', val: true, cls: 'btn-violet' }])
      .then(function (r) {
        if (!r) return;
        b.disabled = true; b.textContent = 'Envoi en cours…';
        api('lettre-envoyer', {}).then(function (j) { CL = j.clients; LETTRE = j.lettre; majClients(); toast('Menu envoyé à ' + pluriel(j.n, 'personne') + '.' + (j.avert ? ' ' + j.avert : '')); })
          .catch(function (e) { toast(e.message, true); majClients(); });
      });
  }

  // =============== SMS (rappel « votre commande vous attend ») ===============
  var SMS = null;
  function chargerSms() {
    return getJSON('sms').then(function (j) { SMS = j; if (onglet === 'clients') majSms(); return j; })
      .catch(function (e) { SMS = { erreurChargement: e.message }; if (onglet === 'clients') majSms(); });
  }
  function majSms() { var z = document.getElementById('sms'); if (z) z.innerHTML = blocSms(); }
  var GSM = /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-.\/0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\\[~\]|€]*$/;
  function compteSms(modele) {
    var t = modele.replace(/\{prenom\}/g, 'Marie').replace(/\{nom\}/g, 'Dupont').replace(/\{plats\}/g, '2 Blanquette de veau').trim();
    var gsm = GSM.test(t), n = t.length + (gsm ? (t.match(/[\^{}\\\[~\]|€]/g) || []).length : 0);
    var nb = gsm ? (n <= 160 ? 1 : Math.ceil(n / 153)) : (n <= 70 ? 1 : Math.ceil(n / 67));
    return n + ' caractères avec un exemple · <b>' + pluriel(nb, 'SMS') + '</b> par envoi' + (gsm ? '' : ' <span class="sms-unicode">(un caractère spécial comme « ’ », « À » ou « ê » réduit un SMS à 70 caractères)</span>');
  }
  function blocSms() {
    var S = SMS, admin = E.moi.role === 'admin';
    var tete_ = '<div class="bloc-tete"><div><h2>Rappel par SMS</h2><p class="aide">Un SMS « votre commande vous attend » aux clients qui ne sont pas encore passés récupérer leur commande du jour, à l’heure de votre choix.</p></div>' +
      (S && S.pret && S.credits != null ? '<span class="lettre-nb"><b>' + S.credits + '</b> crédit' + (S.credits > 1 ? 's' : '') + ' SMS</span>' : '') + '</div>';
    if (!S) return '<section class="bloc">' + tete_ + '<p class="chargement">Chargement…</p></section>';
    if (S.erreurChargement) return '<section class="bloc">' + tete_ + '<p class="vide">' + esc(S.erreurChargement) + '</p></section>';
    if (!S.pret) {
      if (!admin) return '<section class="bloc">' + tete_ + '<p class="vide">Le service SMS n’est pas encore connecté : demandez à un administrateur.</p></section>';
      return '<section class="bloc sms-bloc">' + tete_ + '<ol class="etapes">' +
        '<li><b>Commandez des crédits SMS chez OVH</b><span>Dans votre espace client OVH : Télécom → SMS → Commander des crédits (quelques centimes par SMS). Une centaine de crédits suffit pour commencer.</span></li>' +
        '<li><b>Créez les clés d’accès du site</b><span>Ouvrez <a href="https://eu.api.ovh.com/createToken/?GET=/sms&GET=/sms/*&POST=/sms/*" target="_blank" rel="noopener">cette page OVH</a>, connectez-vous avec votre compte OVH, donnez un nom (ex. « Site Jardin Parmentier »), choisissez « Unlimited » pour la durée, puis validez.</span></li>' +
        '<li><b>Copiez ici les 3 clés affichées par OVH</b><div class="grille-3 sms-cles"><label class="champ"><span>Application Key</span><input id="sms-ak" autocomplete="off" spellcheck="false"></label><label class="champ"><span>Application Secret</span><input id="sms-as" type="password" autocomplete="off"></label><label class="champ"><span>Consumer Key</span><input id="sms-ck" type="password" autocomplete="off"></label></div>' +
        '<button type="button" class="btn btn-violet" data-act="sms-cles">Connecter le service SMS</button></li></ol>' +
        (S.erreur ? '<p class="alerte">' + esc(S.erreur) + '</p>' : '') + '</section>';
    }
    var etat;
    if (!S.auto) etat = 'Envoi automatique désactivé : utilisez « Envoyer maintenant », ou le bouton SMS sur une réservation.';
    else if (S.fait && !S.parti) etat = 'Activé après ' + S.heure.replace(':', 'h') + ' : les rappels partiront automatiquement à partir de demain.' + (S.a_rappeler ? ' Pour aujourd’hui, utilisez « Envoyer maintenant ».' : '');
    else if (S.fait) etat = ico('ok') + 'Les rappels d’aujourd’hui sont partis.' + (S.a_rappeler ? ' ' + pluriel(S.a_rappeler, 'commande') + ' non récupérée' + (S.a_rappeler > 1 ? 's' : '') + ' n’en ont pas encore reçu (ajoutée' + (S.a_rappeler > 1 ? 's' : '') + ' après l’envoi).' : '') ;
    else etat = 'Aujourd’hui à ' + S.heure.replace(':', 'h') + ', ' + (S.a_rappeler ? '<b>' + pluriel(S.a_rappeler, 'client') + '</b> recevr' + (S.a_rappeler > 1 ? 'ont' : 'a') + ' un SMS (commandes pas encore récupérées).' : 'les clients qui n’auront pas récupéré leur commande recevront un SMS. Pour l’instant, personne.');
    var dernier = S.envois.filter(function (e) { return e.mode.indexOf('essai') !== 0; })[0];
    var lect = VISITE || !admin ? ' disabled' : '';
    return '<section class="bloc sms-bloc">' + tete_ +
      '<div class="sms-auto"><label class="interrupteur"><input type="checkbox" data-sms="auto"' + (S.auto ? ' checked' : '') + lect + '><span></span>Envoi automatique chaque jour à</label>' +
      '<input type="time" class="sms-heure" data-sms="heure" value="' + esc(S.heure) + '" aria-label="Heure d’envoi"' + lect + '></div>' +
      '<p class="lettre-etat">' + etat + '</p>' +
      '<div class="champ"><span>À qui ?</span><div class="seg" role="radiogroup" aria-label="À qui ?">' +
        [['tous', 'Tous les clients, sauf ceux qui refusent les SMS'], ['accord', 'Seulement ceux qui ont accepté les SMS']].map(function (x) {
          return '<label><input type="radio" name="sms-cible" data-sms="cible" value="' + x[0] + '"' + (S.cible === x[0] ? ' checked' : '') + lect + '><span>' + x[1] + '</span></label>';
        }).join('') + '</div></div>' +
      '<label class="champ"><span>Message</span><textarea rows="3" data-sms="message" maxlength="600"' + lect + '>' + esc(S.message) + '</textarea>' +
        '<small>{prenom} et {plats} sont remplacés par le prénom du client et sa commande. <span id="sms-compte">' + compteSms(S.message) + '</span>' +
        (S.message !== S.defaut && !lect ? ' · <button type="button" class="lien" data-act="sms-defaut">Message d’origine</button>' : '') + '</small></label>' +
      '<div class="sms-actions"><div class="sms-essai"><input type="tel" id="sms-tel" value="' + esc(S.tel_essai) + '" placeholder="Votre portable : 06…" aria-label="Numéro pour l’essai"><button type="button" class="btn btn-ligne" data-act="sms-test">' + ico('note') + 'M’envoyer un SMS d’essai</button></div>' +
        '<button type="button" class="btn btn-ligne" data-act="sms-rappels"' + (S.a_rappeler ? '' : ' disabled') + '>' + ico('envoyer') + 'Envoyer maintenant' + (S.a_rappeler ? ' (' + S.a_rappeler + ')' : '') + '</button></div>' +
      (dernier ? '<p class="aide petit">Dernier envoi : ' + quand(dernier.date) + ' · ' + pluriel(dernier.ok, 'SMS') + (dernier.mode === 'automatique' ? ' (automatique)' : '') + (dernier.erreur ? ' · <span class="txt-rouge">' + esc(dernier.erreur) + '</span>' : '') + '</p>' : '') +
      (S.erreur ? '<p class="alerte">' + esc(S.erreur) + '</p>' : '') +
      (admin && !VISITE ? '<details class="sms-avance"><summary>Réglages avancés</summary>' +
        '<p class="aide">L’envoi automatique part dès qu’une page du site ou du back-office est ouverte après ' + S.heure.replace(':', 'h') + ' (l’onglet Réservations ouvert à la boutique suffit). Pour qu’il parte pile à l’heure même quand tout est fermé, faites appeler cette adresse à ' + S.heure.replace(':', 'h') + ' par une tâche planifiée (OVH → Hébergement → Tâches planifiées, ou un service comme cron-job.org) :</p>' +
        '<p class="sms-cron"><code>' + esc(S.cron) + '</code> <button type="button" class="lien" data-act="sms-copier">Copier</button></p>' +
        '<label class="champ"><span>Nom d’expéditeur <em>facultatif</em></span><input data-sms="expediteur" value="' + esc(S.expediteur) + '" maxlength="11" placeholder="ex. JPARMENTIER"><small>11 lettres maximum, à faire valider d’abord chez OVH (Télécom → SMS → Expéditeurs). Vide : le SMS part d’un numéro OVH.</small></label>' +
        '<button type="button" class="btn btn-discret fc-suppr" data-act="sms-oublier">Déconnecter le service SMS</button></details>' : '') +
      '</section>';
  }
  function actionSms(a, b) {
    function ok(j) { SMS = j; majSms(); }
    function ko(e) { toast(e.message, true); }
    if (a === 'sms-copier') { navigator.clipboard.writeText(SMS.cron).then(function () { toast('Adresse copiée.'); }); return; }
    if (VISITE) return toast('Mode visite : aucun SMS n’est envoyé.');
    if (a === 'sms-cles') {
      b.disabled = true; b.textContent = 'Connexion…';
      api('sms-cles', { app_key: document.getElementById('sms-ak').value, app_secret: document.getElementById('sms-as').value, consumer_key: document.getElementById('sms-ck').value })
        .then(function (j) { ok(j); toast('Service SMS connecté.'); }).catch(function (e) { ko(e); b.disabled = false; b.textContent = 'Connecter le service SMS'; });
    } else if (a === 'sms-test') {
      b.disabled = true;
      api('sms-test', { tel: document.getElementById('sms-tel').value }).then(function (j) { ok(j); toast('SMS d’essai envoyé : il arrive en général en quelques secondes.'); })
        .catch(ko).then(function () { b.disabled = false; });
    } else if (a === 'sms-rappels') {
      demander('Envoyer les rappels maintenant ?', pluriel(SMS.a_rappeler, 'client') + ' qui n’' + (SMS.a_rappeler > 1 ? 'ont' : 'a') + ' pas encore récupéré sa commande d’aujourd’hui ' + (SMS.a_rappeler > 1 ? 'vont' : 'va') + ' recevoir le SMS.', [{ txt: 'Annuler', val: false }, { txt: 'Envoyer', val: true, cls: 'btn-violet' }])
        .then(function (r) { if (r) api('sms-rappels', {}).then(function (j) { ok(j); R.charge = ''; toast(pluriel(j.n, 'SMS') + ' envoyé' + (j.n > 1 ? 's' : '') + '.' + (j.avert ? ' ' + j.avert : '')); }).catch(ko); });
    } else if (a === 'sms-defaut') {
      api('sms-options', { message: SMS.defaut }).then(ok).catch(ko);
    } else if (a === 'sms-oublier') {
      demander('Déconnecter le service SMS ?', 'Plus aucun SMS ne partira. Vous pourrez le reconnecter avec de nouvelles clés.', [{ txt: 'Annuler', val: false }, { txt: 'Déconnecter', val: true, cls: 'btn-danger' }])
        .then(function (r) { if (r) api('sms-oublier', {}).then(ok).catch(ko); });
    }
  }
  // Bouton SMS sur une réservation
  function smsUne(r) {
    var c = r.c;
    demander('Envoyer un SMS de rappel ?', esc(nomClient(c) || 'Le client') + ' (' + esc(c.tel) + ') va recevoir : « ' + esc((SMS && SMS.message || '{prenom}, votre commande vous attend').replace(/\{prenom\}/g, c.prenom || c.nom).replace(/\{nom\}/g, c.nom).replace(/\{plats\}/g, r.lignes.map(function (l) { return (l.qte > 1 ? l.qte + ' ' : '') + l.nom; }).join(', '))) + ' »', [{ txt: 'Annuler', val: false }, { txt: 'Envoyer le SMS', val: true, cls: 'btn-violet' }])
      .then(function (ok) {
        if (!ok) return;
        if (VISITE) return toast('Mode visite : aucun SMS n’est envoyé.');
        api('sms-une', { id: r.id }).then(function (j) { remplacerResa(j.resa); toast('SMS envoyé à ' + (nomClient(c) || c.tel) + '.'); }).catch(function (e) { toast(e.message, true); });
      });
  }

  // =============== Questions fréquentes ===============
  function vueFaq() {
    var n = site.faq.length;
    var liste = site.faq.map(function (x, i) {
      var p = 'faq.' + i;
      return '<div class="faq-ligne"><span class="faq-num">' + (i + 1) + '</span><div class="faq-champs">' +
        '<input class="fort" data-p="' + p + '.q" value="' + esc(x.q) + '" placeholder="La question, comme un client la taperait dans Google" aria-label="Question ' + (i + 1) + '" maxlength="200">' +
        '<textarea rows="3" data-p="' + p + '.r" placeholder="La réponse : 2 à 4 phrases claires, avec les bons mots (Montdidier, traiteur, plat du jour…)" aria-label="Réponse ' + (i + 1) + '" maxlength="1500">' + esc(x.r) + '</textarea></div>' +
        boutonsOrdre('faq', i, n, { quoi: 'la question « ' + x.q + ' »' }) + '</div>';
    }).join('');
    return tete('Questions fréquentes', 'Affichées en bas de la page d’accueil. Google peut les reprendre directement dans ses résultats de recherche.',
        '<a class="btn btn-discret" href="./#faq" target="_blank" rel="noopener">' + ico('oeil') + 'Voir sur le site</a>' +
        '<button type="button" class="btn btn-violet" data-act="add" data-p="faq" data-tpl="faq">' + ico('plus') + 'Nouvelle question</button>') +
      '<div class="deux-cols"><section class="bloc"><div class="bloc-tete"><h2>' + pluriel(n, 'question') + '</h2><span class="compte">Flèches : changer l’ordre</span></div><div class="faq-liste">' +
        (liste || '<p class="vide">Aucune question : la rubrique est masquée sur le site.</p>') + '</div>' +
        '<button type="button" class="btn-ajout" data-act="add" data-p="faq" data-tpl="faq">' + ico('plus') + 'Ajouter une question</button></section>' +
      '<aside class="faq-cote"><div class="bloc apercu-faq"><div class="bloc-tete"><h2>Aperçu sur le site</h2><a class="lien" href="./#faq" target="_blank" rel="noopener">Ouvrir ↗</a></div>' +
        '<div id="faq-apercu">' + faqApercu() + '</div></div>' +
        '<details class="bloc a-retenir faq-conseils"><summary>Conseils pour plaire à Google</summary><ul>' +
        '<li>Écrivez la question <b>comme un client la tape</b> : « Où acheter un plat du jour à Montdidier ? »</li>' +
        '<li>Commencez la réponse par <b>la réponse directe</b>, puis le détail. 2 à 4 phrases suffisent.</li>' +
        '<li>Glissez naturellement les mots qu’on recherche : <b>Montdidier, traiteur, plat du jour, buffet, épicerie fine</b>…</li>' +
        '<li>Une question par sujet. 8 à 12 questions, c’est idéal.</li>' +
        '<li>Ne mettez que des informations exactes (horaires, délais…) : Google les affiche telles quelles.</li></ul></details></aside></div>';
  }
  // Aperçu fidèle à la rubrique du site : la question en cours de saisie est ouverte
  var faqOuverte = 0;
  function faqApercu() {
    var l = site.faq.filter(function (x) { return x.q.trim() && x.r.trim(); });
    if (!l.length) return '<p class="aide">Aucune question complète : la rubrique est masquée sur le site.</p>';
    return '<p class="ap-eyebrow">Questions fréquentes</p><p class="ap-titre">Vous vous demandez peut-être…</p><div class="ap-faq">' + l.map(function (x, i) {
      return '<details class="ap-q"' + (i === faqOuverte ? ' open' : '') + '><summary><span>' + esc(x.q) + '</span><i aria-hidden="true"></i></summary><p>' + esc(x.r).replace(/\n/g, '<br>') + '</p></details>';
    }).join('') + '</div>' + (l.length < site.faq.length ? '<p class="aide petit">' + pluriel(site.faq.length - l.length, 'question incomplète') + ' (sans question ou sans réponse) : pas affichée.</p>' : '');
  }

  // =============== Affichage ===============
  var VUES = { comptes: vueComptes, stats: vueStats, resas: vueResas, clients: vueClients, faq: vueFaq, evenements: vueEvenements, semaine: vueSemaine, menus: vueCartes, commandes: vueCommandes, mots: vueMots, avis: vueAvis };
  function render(garderScroll) {
    var y = window.scrollY;
    document.querySelectorAll('[data-onglet]').forEach(function (b) {
      b.setAttribute('aria-selected', String(b.dataset.onglet === onglet));
      b.classList.toggle('modifie', sale(b.dataset.onglet) || (b.dataset.onglet === 'semaine' && sale('semaine_suivante')));
    });
    var actif = document.querySelector('.onglets [aria-selected="true"], .onglets .plus-btn.actif');
    // centre l'onglet actif en ne faisant défiler QUE la barre d'onglets (scrollIntoView décalait toute la page sur iPhone)
    var nav = actif && actif.closest('.onglets');
    if (nav && window.innerWidth <= 1180) {
      var rn = nav.getBoundingClientRect(), ra = actif.getBoundingClientRect();
      nav.scrollLeft += (ra.left - rn.left) - (rn.width - ra.width) / 2;
    }
    // « Plus » : affiché en violet (avec le nom de la rubrique) quand on est dans l'un de ses onglets
    var dansPlus = document.querySelector('#plus-liste [data-onglet="' + onglet + '"]');
    document.getElementById('plus-btn').classList.toggle('actif', !!dansPlus);
    document.getElementById('retour-arriere').hidden = VISITE || PARTS.indexOf(partActive()) < 0;
    document.getElementById('plus-txt').textContent = dansPlus ? dansPlus.textContent : 'Plus';
    app.innerHTML = (VISITE ? '<p class="bandeau-visite">' + ico('oeil') + '<span><b>Mode visite</b> : explorez librement, essayez les champs et les aperçus. Rien n’est enregistré sur le site.</span></p>' : '') +
      '<div class="panneau" data-panneau="' + onglet + '">' + VUES[onglet]() + '</div>';
    if (garderScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
    barre();
    if (onglet === 'semaine') dessinerApercus();
    if (onglet === 'evenements') dessinerVisuelsEvt();
  }
  var bar = document.getElementById('enreg'), barTxt = document.getElementById('enreg-txt');
  var barreT = 0;
  function barre() {
    // regroupe les mises à jour pendant la frappe : une seule par image affichée
    if (barreT) return;
    barreT = requestAnimationFrame(function () { barreT = 0; barreMaj(); });
  }
  function barreMaj() {
    bar.hidden = !sale(partActive());
    barTxt.textContent = VISITE ? 'Mode visite : ces essais ne seront pas enregistrés' : 'Modifications non enregistrées sur ' + NOMS[partActive()];
    document.getElementById('enregistrer').hidden = VISITE;
    document.getElementById('annuler').textContent = VISITE ? 'Revenir à l’original' : 'Annuler';
    var memo = {}; function s(p) { return p in memo ? memo[p] : (memo[p] = PARTS.indexOf(p) >= 0 && sale(p)); }
    document.querySelectorAll('[data-onglet]').forEach(function (b) { b.classList.toggle('modifie', s(b.dataset.onglet) || (b.dataset.onglet === 'semaine' && s('semaine_suivante'))); });
    document.querySelectorAll('.choix-sem [data-s]').forEach(function (b) { b.classList.toggle('modifie', sale(b.dataset.s)); });
  }
  function apresSaisie() {
    barre();
    if (onglet === 'semaine') { var a = document.getElementById('apercu'); if (a) a.innerHTML = apercu(); clearTimeout(apercusT); apercusT = setTimeout(dessinerApercus, 450); }
    if (onglet === 'mots') { var m = document.getElementById('mots-apercu'); if (m) m.innerHTML = motsApercu(); }
    if (onglet === 'faq') {
      var fa = document.getElementById('faq-apercu'), af = document.activeElement;
      if (af && af.dataset && /^faq\.\d+\./.test(af.dataset.p || '')) faqOuverte = site.faq.slice(0, +af.dataset.p.split('.')[1]).filter(function (x) { return x.q.trim() && x.r.trim(); }).length;
      if (fa) fa.innerHTML = faqApercu();
    }
  }
  var toastT;
  function toast(msg, erreur) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.className = 'toast' + (erreur ? ' erreur' : ''); t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, erreur ? 7000 : 3200);
  }
  // Message avec un bouton (ex. « Annuler » juste après un enregistrement) ; il reste affiché un peu plus longtemps
  // genre : « annuler » (bouton rouge) ou « retablir » (bouton bleu)
  function toastAction(msg, libelle, fn, genre) {
    var t = document.getElementById('toast');
    t.className = 'toast toast-action'; t.hidden = false;
    t.innerHTML = '<span>' + esc(msg) + '</span><button type="button" class="ta-' + (genre || 'annuler') + '">' + ico(genre === 'retablir' ? 'redo' : 'annuler') + esc(libelle) + '</button>';
    t.querySelector('button').onclick = function () { t.hidden = true; fn(); };
    clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 10000);
  }

  // =============== Revenir en arrière (annuler un enregistrement fait par erreur) ===============
  // Avant chaque enregistrement, le serveur garde une copie du site : on peut remettre une partie (menu, cartes…) comme avant.
  // retablir : on remet ce qu'on venait d'annuler ; c'est la fin (pas de nouveau bouton, pour ne pas tourner en rond)
  function restaurer(part, f, retablir) {
    if (VISITE) return toast('Mode visite : rien n’est modifié.');
    return api('restaurer', { part: part, f: f, retablir: !!retablir }).then(function (j) {
      site[part] = j.data; saved[part] = clone(j.data);
      if (part === SEM) specialOuvert = aSpecial(j.data);
      render(true);
      if (retablir) return toast('C’est rétabli : ' + NOMS[part] + ' ' + (NOMS[part].indexOf('les ') === 0 ? 'sont' : 'est') + ' comme avant l’annulation.');
      toastAction('Annulé : ' + NOMS[part] + ' ' + (NOMS[part].indexOf('les ') === 0 ? 'sont revenus' : 'est revenu') + ' comme avant.', 'Rétablir', function () { restaurer(part, j.copie, true); }, 'retablir');
    }).catch(function (e) { toast(e.message, true); });
  }
  function fenetreVersions() {
    var part = partActive();
    if (PARTS.indexOf(part) < 0) return;
    getJSON('versions&part=' + part).then(function (j) {
      var l = j.versions || [];
      var d = document.createElement('div'); d.className = 'modale-fond';
      d.innerHTML = '<div class="modale versions" role="dialog" aria-modal="true" aria-labelledby="v-t"><h2 id="v-t">Revenir en arrière</h2>' +
        '<p>Choisissez l’enregistrement à annuler : ' + esc(NOMS[part]) + ' ' + (NOMS[part].indexOf('les ') === 0 ? 'redeviennent' : 'redevient') + ' tel' + (NOMS[part].indexOf('les ') === 0 ? 's' : '') + ' qu’avant cet enregistrement (et ceux qui ont suivi). Les autres onglets ne changent pas.</p>' +
        (sale(part) ? '<p class="alerte">Vos modifications pas encore enregistrées sur cet onglet seront perdues.</p>' : '') +
        (l.length ? '<ul class="versions-liste">' + l.map(function (v, k) {
          return '<li><span><b>' + esc(v.quoi || 'Enregistrement') + (k === 0 ? ' <em>le plus récent</em>' : '') + '</b><small>' + esc(quand(v.date)) + (v.qui ? ' · ' + esc(v.qui) : '') + '</small></span>' +
            '<button type="button" class="btn btn-annuler' + (k === 0 ? ' plein' : '') + '" data-v="' + esc(v.f) + '">' + ico('annuler') + 'Revenir avant</button></li>';
        }).join('') + '</ul>' : '<p class="vide">Aucun enregistrement récent à annuler pour cet onglet.</p>') +
        '<div class="modale-actions"><button type="button" class="btn btn-discret" data-v="">Fermer</button></div></div>';
      document.body.appendChild(d);
      d.addEventListener('click', function (e) {
        var b = e.target.closest('[data-v]');
        if (e.target === d || (b && !b.dataset.v)) return d.remove();
        if (b) { d.remove(); restaurer(part, b.dataset.v); }
      });
    }).catch(function (e) { toast(e.message, true); });
  }
  document.getElementById('retour-arriere').addEventListener('click', fenetreVersions);

  // Fenêtre de dialogue simple (remplace confirm)
  function demander(titre, texte, boutons) {
    return new Promise(function (ok) {
      var d = document.createElement('div');
      d.className = 'modale-fond';
      d.innerHTML = '<div class="modale" role="dialog" aria-modal="true" aria-labelledby="mt"><h2 id="mt">' + titre + '</h2><p>' + texte + '</p><div class="modale-actions">' +
        boutons.map(function (b, i) { return '<button type="button" class="btn ' + (b.cls || 'btn-discret') + '" data-r="' + i + '">' + b.txt + '</button>'; }).join('') + '</div></div>';
      document.body.appendChild(d);
      var dernier = d.querySelectorAll('button'); dernier[dernier.length - 1].focus();
      function fin(r) { d.remove(); document.removeEventListener('keydown', esc_); ok(r); }
      function esc_(e) { if (e.key === 'Escape') fin(null); }
      document.addEventListener('keydown', esc_);
      d.addEventListener('click', function (e) {
        if (e.target === d) return fin(null);
        var b = e.target.closest('[data-r]'); if (b) fin(boutons[+b.dataset.r].val);
      });
    });
  }

  // =============== Coller une liste depuis Word ===============
  function analyser(texte) {
    var lignes = texte.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var puce = /^[-–—•*·]\s*/;
    var modePuces = lignes.some(function (l) { return puce.test(l); });
    var out = [], cur = null;
    lignes.forEach(function (l) {
      var prix = '', m = l.match(/\s*(\d+(?:[.,]\d{1,2})?)\s*€(.*)$/);
      if (m) { prix = formatPrix(m[1]) + (m[2].trim() ? ' ' + m[2].trim() : ''); l = l.slice(0, m.index).trim(); }
      l = l.replace(/[,;:]\s*$/, '');
      var nouveau = !modePuces || puce.test(l) || !cur;
      l = l.replace(puce, '');
      if (nouveau) {
        var v = l.indexOf(', '), nom = v > 0 ? l.slice(0, v) : l, desc = v > 0 ? l.slice(v + 2) : '';
        cur = { nom: nom.charAt(0).toUpperCase() + nom.slice(1), desc: desc, prix: prix };
        out.push(cur);
      } else {
        if (l) cur.desc = cur.desc ? cur.desc + ', ' + l : l;
        if (prix) cur.prix = prix;
      }
    });
    return out.filter(function (p) { return p.nom || p.desc; });
  }
  function coller(path) {
    var d = document.createElement('div');
    d.className = 'modale-fond';
    d.innerHTML = '<div class="modale modale-large" role="dialog" aria-modal="true" aria-labelledby="ct"><h2 id="ct">Coller une liste de plats</h2>' +
      '<p>Copiez les plats depuis votre document Word et collez-les ci-dessous. Une ligne par plat ; les lignes commençant par un tiret sont reconnues, ainsi que les prix en €.</p>' +
      '<textarea id="colle" rows="8" placeholder="- Carbonnade de bœuf à la bière,\npommes de terre vapeur et chou rouge à la flamande 8.50 €\n- Blanquette de veau, petits légumes et riz pilaf 9.50 €"></textarea>' +
      '<p class="apercu-titre" id="colle-n">Aperçu</p><div class="colle-apercu" id="colle-ap"><p class="vide">Collez votre texte pour voir le résultat.</p></div>' +
      '<label class="case"><input type="checkbox" id="colle-remplacer"> Remplacer les plats déjà présents dans cette catégorie</label>' +
      '<div class="modale-actions"><button type="button" class="btn btn-discret" data-r="0">Annuler</button><button type="button" class="btn btn-violet" data-r="1" disabled>Ajouter les plats</button></div></div>';
    document.body.appendChild(d);
    var ta = d.querySelector('#colle'), ap = d.querySelector('#colle-ap'), ok = d.querySelector('[data-r="1"]'), res = [];
    ta.focus();
    ta.addEventListener('input', function () {
      res = analyser(ta.value);
      d.querySelector('#colle-n').textContent = res.length ? pluriel(res.length, 'plat') + ' reconnu' + (res.length > 1 ? 's' : '') : 'Aperçu';
      ap.innerHTML = res.length ? '<ul>' + res.map(function (p) { return '<li><strong>' + esc(p.nom) + '</strong> <span>' + esc(p.desc) + '</span><em>' + esc(p.prix) + '</em></li>'; }).join('') + '</ul>' : '<p class="vide">Collez votre texte pour voir le résultat.</p>';
      ok.disabled = !res.length;
      ok.textContent = res.length ? 'Ajouter ' + pluriel(res.length, 'plat') : 'Ajouter les plats';
    });
    function fin() { d.remove(); document.removeEventListener('keydown', echap); }
    function echap(e) { if (e.key === 'Escape') fin(); }
    document.addEventListener('keydown', echap);
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('[data-r="0"]')) return fin();
      if (!e.target.closest('[data-r="1"]')) return;
      var arr = get(path);
      var vides = arr.every(function (p) { return !p.nom && !p.desc && !p.prix; });
      if (d.querySelector('#colle-remplacer').checked || vides) arr.length = 0;
      res.forEach(function (p) { arr.push(p); });
      fin(); render(true); toast(pluriel(res.length, 'plat') + ' ajouté' + (res.length > 1 ? 's' : '') + '. Vérifiez puis enregistrez.');
    });
  }

  // =============== Enregistrement ===============
  var enCours = false;
  function enregistrer(part) {
    if (VISITE) { toast('Mode visite : les modifications ne sont pas enregistrées.'); return Promise.resolve(false); }
    if (enCours) return Promise.resolve(false);
    enCours = true;
    var btn = document.getElementById('enregistrer');
    btn.disabled = true; btn.textContent = 'Enregistrement…';
    return fetch(E.api + '?api=save', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF': E.csrf },
      body: JSON.stringify({ part: part, data: site[part] })
    }).then(function (r) {
      return r.json().catch(function () { return { erreur: 'Réponse inattendue du serveur (' + r.status + ').' }; });
    }).then(function (j) {
      if (!j.ok) throw new Error(j.erreur || 'Erreur inconnue.');
      site[part] = j.data; saved[part] = clone(j.data);
      if (part === SEM) specialOuvert = aSpecial(j.data);
      render(true);
      var msg = 'Enregistré : ' + NOMS[part] + ' ' + (NOMS[part].indexOf('les ') === 0 ? 'sont' : 'est') + ' à jour sur le site.';
      if (j.copie) toastAction(msg, 'Annuler', function () { restaurer(part, j.copie); }); else toast(msg);
      return true;
    }).catch(function (e) {
      toast(e.message === 'Failed to fetch' ? 'Pas de connexion internet : rien n’a été perdu, réessayez dans un instant.' : e.message, true);
      return false;
    }).then(function (r) { enCours = false; btn.disabled = false; btn.textContent = 'Enregistrer'; return r; });
  }
  document.getElementById('enregistrer').addEventListener('click', function () { enregistrer(partActive()); });
  document.getElementById('annuler').addEventListener('click', function () {
    var part = partActive();
    demander('Annuler les modifications ?', 'Vous revenez à la dernière version enregistrée de ' + NOMS[part] + '.', [
      { txt: 'Garder mes modifications', val: false }, { txt: 'Annuler les modifications', val: true, cls: 'btn-danger' }
    ]).then(function (r) {
      if (!r) return;
      site[part] = clone(saved[part]);
      if (onglet === 'semaine') specialOuvert = aSpecial(site[SEM]);
      render(true);
    });
  });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (sale(partActive())) enregistrer(partActive()); }
  });
  window.addEventListener('beforeunload', function (e) {
    if (VISITE) return;
    if (PARTS.some(sale)) { e.preventDefault(); e.returnValue = ''; }
  });

  // =============== Événements ===============
  // Menu « Plus » (Avis, Mots défilants, Statistiques)
  var plusBtn = document.getElementById('plus-btn'), plusListe = document.getElementById('plus-liste');
  function plusOuvrir(o) {
    plusListe.hidden = !o; plusBtn.setAttribute('aria-expanded', String(o));
    if (!o) return;
    var r = plusBtn.getBoundingClientRect();
    plusListe.style.top = (r.bottom + 6) + 'px';
    plusListe.style.left = Math.max(8, Math.min(r.left, window.innerWidth - plusListe.offsetWidth - 8)) + 'px';
    plusListe.querySelector('[aria-selected="true"]') ? plusListe.querySelector('[aria-selected="true"]').focus() : plusListe.querySelector('button').focus();
  }
  plusBtn.addEventListener('click', function (e) { e.stopPropagation(); plusOuvrir(plusListe.hidden); });
  plusListe.addEventListener('click', function (e) {
    var b = e.target.closest('[data-onglet]'); if (!b) return;
    e.stopPropagation();
    plusOuvrir(false);
    onglet = b.dataset.onglet; ecrire('onglet', onglet); carteOuverte = null; render();
  });
  plusListe.addEventListener('keydown', function (e) {
    var l = Array.prototype.slice.call(plusListe.querySelectorAll('button')), i = l.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[(i + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus(); }
    if (e.key === 'Escape' || e.key === 'Tab') { plusOuvrir(false); if (e.key === 'Escape') plusBtn.focus(); }
  });
  document.addEventListener('click', function (e) { if (!plusListe.hidden && !plusListe.contains(e.target)) plusOuvrir(false); });
  window.addEventListener('resize', function () { plusOuvrir(false); });
  document.querySelector('.onglets').addEventListener('scroll', function () { plusOuvrir(false); });

  document.querySelector('.barre-haut').addEventListener('click', function (e) {
    var b = e.target.closest('[data-onglet]'); if (!b) return;
    onglet = b.dataset.onglet; ecrire('onglet', onglet);
    if (onglet === 'resas') R.charge = '';   // on recharge : quelqu'un d'autre a pu prendre des réservations
    if (onglet === 'clients') { CL = null; SMS = null; }
    if (onglet !== 'menus') carteOuverte = null;
    render();
  });

  app.addEventListener('input', function (e) {
    var t = e.target, p = t.dataset.p;
    if (t.id === 'r-q') { R.q = t.value; majListe(); return; }
    if (t.id === 'cl-q') { clQ = t.value; majClientsListe(); return; }
    if (t.dataset.sms === 'message') { var sc = document.getElementById('sms-compte'); if (sc) sc.innerHTML = compteSms(t.value); return; }
    if (!p || t.type === 'radio' || t.type === 'color' || t.type === 'checkbox') return;
    var v = t.value;
    if ('lignes' in t.dataset) v = v.split('\n');
    else if ('nombre' in t.dataset) v = +v;
    set(p, v);
    if (/^semaine(_suivante)?\.du$/.test(p) && v) {
      var sw = site[p.split('.')[0]];
      if (!sw.au || sw.au < v) { sw.au = plus(v, 4); var f = app.querySelector('[data-p="' + p.split('.')[0] + '.au"]'); if (f) f.value = sw.au; }
    }
    if (/\.titre$/.test(p) && onglet === 'menus') {
      var r = t.closest('details'); if (r) r.querySelector('.cat-resume strong').textContent = v || 'Catégorie sans nom';
    }
    var me = /^evenements\.(\d+)\./.exec(p); if (me) { majApercuEvt(+me[1]); clearTimeout(veT); veT = setTimeout(dessinerVisuelsEvt, 500); }
    var mcs = /^commandes\.(\d+)\./.exec(p); if (mcs) majApercuCmd(+mcs[1]);
    // formats / choix d'un produit d'événement : l'aperçu « Le client pourra commander » suit la saisie
    var mv = /^((evenements|commandes)\.(\d+)\.items\.(\d+))\.(formats|option)\./.exec(p);
    if (mv) { var ap = t.closest('.var-panneau') && t.closest('.var-panneau').querySelector('.var-apercu'), ev0 = site[mv[2]][+mv[3]]; mv[3] = mv[4];
      if (ap) ap.outerHTML = apercuVariantes(get(mv[1]), prixEvt(ev0.items, +mv[3])) || '<div class="var-apercu" hidden></div>'; }
    apresSaisie();
  });
  app.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'cl-tri') { clTri = t.value; ecrire('clTri', clTri); majClientsListe(); return; }
    if (t.id === 'r-cal') { if (t.value) { R.date = t.value; render(true); } return; }
    // état d'un jour du menu : plat du jour / pas de plat du jour (boutique ouverte) / fermé
    if (t.classList.contains('jour-etat')) { set(t.dataset.jour + '.ferme', t.value !== ''); set(t.dataset.jour + '.ouvert', t.value === 'info'); apresSaisie(); render(true); return; }
    // unité du prix d'un format (à l'unité, au kilo, les 500 g, la portion, par personne)
    if (t.classList.contains('var-unite')) { set(t.dataset.p, t.value); set(t.dataset.p.replace(/unite$/, 'kg'), t.value === 'kg' || t.value === '500g'); apresSaisie(); render(true); return; }
    if (t.dataset.sms) {
      var o = {}; o[t.dataset.sms] = t.type === 'checkbox' ? t.checked : t.value;
      api('sms-options', o).then(function (j) { SMS = j; majSms(); R.charge = ''; toast(t.dataset.sms === 'auto' ? (t.checked ? 'Rappel automatique activé : chaque jour à ' + j.heure.replace(':', 'h') + '.' : 'Rappel automatique désactivé.') : 'Réglage enregistré.'); })
        .catch(function (er) { toast(er.message, true); });
      return;
    }
    if (t.dataset.cmd) {
      var oc = {}; oc[t.dataset.cmd] = t.type === 'checkbox' ? t.checked : t.value;
      api('commande-options', oc).then(function (j) {
        E.commande = j.commande; E.commande.jours = j.jours; render(true);
        toast(t.dataset.cmd === 'actif' ? (t.checked ? 'Réservation en ligne ouverte : le bouton « Réserver » est sur le site.' : 'Réservation en ligne fermée.') : 'Heure limite enregistrée.');
      }).catch(function (er) { toast(er.message, true); render(true); });
      return;
    }
    if ('lettreAuto' in t.dataset) {
      api('lettre-auto', { auto: t.checked }).then(function (j) { CL = j.clients; LETTRE = j.lettre; majClients(); toast(t.checked ? 'Envoi automatique activé : le menu de la semaine suivante partira chaque vendredi à 12 h.' : 'Envoi automatique désactivé.'); })
        .catch(function (er) { t.checked = !t.checked; toast(er.message, true); });
      return;
    }
    if (t.type === 'radio' && t.dataset.p) { set(t.dataset.p, t.value); apresSaisie(); render(true); return; }
    if (t.type === 'checkbox' && t.dataset.p) { set(t.dataset.p, t.checked); render(true); return; }
    if (t.type === 'color' && t.dataset.p) { set(t.dataset.p, t.value); render(true); return; }
    if ('g' in t.dataset) {
      var o = { afficher_note: G.afficher_note, afficher_avis: G.afficher_avis, note_min: G.note_min };
      o[t.dataset.g] = t.type === 'checkbox' ? t.checked : +t.value;
      api('google-options', o).then(function (j) { G = j; majGoogle(); toast('Réglage enregistré.'); }).catch(function (e) { toast(e.message, true); });
      return;
    }
    if (t.type === 'file' && t.dataset.envoi) { envoyerPhoto(t); return; }
    if ('prix' in t.dataset && t.dataset.p) { var f = formatPrix(t.value); if (f !== t.value) { t.value = f; set(t.dataset.p, f); apresSaisie(); }
      // prix d'une catégorie d'événement : les produits en dessous se mettent à jour (prix verrouillé)
      var mc = /^((?:evenements|commandes)\.\d+\.items\.\d+)\.prix$/.exec(t.dataset.p); if (mc && get(mc[1]).cat) render(true); }
    if (t.dataset.p && /^semaine(_suivante)?\.(du|au)$/.test(t.dataset.p)) {
      var st = statutSemaine(site[SEM]), el = document.getElementById('statut-sem');
      if (el) { el.className = 'statut statut-' + st[0]; el.textContent = st[1]; }
    }
    if (t.matches('select[data-p$=".jour"]')) apresSaisie();
  });
  // Entrée sur le prix du dernier plat : ajoute une ligne
  app.addEventListener('keydown', function (e) {
    var t = e.target;
    if (e.key !== 'Enter' || t.tagName !== 'INPUT') return;
    if (t.id === 'r-q') {
      // Entrée sur un numéro de commande absent de ce jour : on va le chercher sur tous les jours
      var n = numCherche(t.value), jr = resasDuJour() || [];
      if (n && !jr.some(function (r) { return r.num === n; })) allerNum(n);
      e.preventDefault(); return;
    }
    if (t.id === 'cl-q') { e.preventDefault(); return; }
    e.preventDefault();
    if (t.dataset.dernier) {
      t.dispatchEvent(new Event('change', { bubbles: true }));
      get(t.dataset.dernier).push(MODELES.plat());
      render(true);
      var l = app.querySelectorAll('[data-p^="' + t.dataset.dernier + '."][data-p$=".nom"]');
      if (l.length) l[l.length - 1].focus();
      return;
    }
    var champs = Array.prototype.slice.call(app.querySelectorAll('input:not([type=radio]):not([type=checkbox]),select,textarea'));
    var s = champs[champs.indexOf(t) + 1]; if (s) s.focus();
  });
  app.addEventListener('toggle', function (e) {
    var d = e.target; if (d.tagName !== 'DETAILS') return;
    if (d.open) catsOuvertes[d.dataset.cle] = true; else delete catsOuvertes[d.dataset.cle];
  }, true);

  app.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var a = b.dataset.act, p = b.dataset.p, i = +b.dataset.i, arr = p ? get(p) : null;
    if (a === 'add') {
      arr.push(MODELES[b.dataset.tpl](arr));
      if (b.dataset.tpl === 'carte') { carteOuverte = arr.length - 1; catsOuvertes[carteOuverte + '-0'] = true; render(); }
      else {
        if (b.dataset.tpl === 'cat') catsOuvertes[carteOuverte + '-' + (arr.length - 1)] = true;
        if (b.dataset.tpl === 'evenement') evtOuvert(arr.length - 1, true);
        if (b.dataset.tpl === 'commande') plierOuvert('cmd', arr.length - 1, true);
        render(true);
        var champs = app.querySelectorAll('[data-p^="' + p + '.' + (arr.length - 1) + '."]:not([type=radio]):not([type=checkbox])');
        var cible = Array.prototype.filter.call(champs, function (x) { return x.tagName !== 'SELECT'; })[0] || champs[0];
        if (cible) cible.focus();
      }
    } else if (a === 'del') {
      var vide = JSON.stringify(arr[i]).replace(/"[a-z]+":|[\[\]{},"]/g, '') === '';
      (vide || !b.dataset.quoi ? Promise.resolve(true) : demander('Supprimer ?', 'Vous allez supprimer ' + esc(b.dataset.quoi) + '. Vous pourrez encore annuler tant que vous n’avez pas enregistré.', [
        { txt: 'Garder', val: false }, { txt: 'Supprimer', val: true, cls: 'btn-danger' }
      ])).then(function (r) {
        if (!r) return;
        arr.splice(i, 1);
        if (p === 'menus') catsOuvertes = {};
        render(true);
      });
    } else if (a === 'up' || a === 'down') {
      var j = a === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= arr.length) return;
      arr.splice(j, 0, arr.splice(i, 1)[0]);
      if (/\.cats$/.test(p)) catsOuvertes = {};
      render(true);
      var bt = app.querySelector('[data-act="' + a + '"][data-p="' + p + '"][data-i="' + j + '"]');
      if (bt && !bt.disabled) bt.focus();
    } else if (a === 'ouvrir') {
      carteOuverte = i; catsOuvertes = {}; render();
    } else if (a === 'retour') {
      carteOuverte = null; render();
    } else if (a === 'dup') {
      var copie = clone(site.menus[i]); copie.titre += ' (copie)';
      site.menus.splice(i + 1, 0, copie); render(true);
    } else if (a === 'tout-ouvrir' || a === 'tout-fermer') {
      app.querySelectorAll('details.cat-bloc').forEach(function (d) { d.open = a === 'tout-ouvrir'; });
    } else if (a === 'coller') {
      coller(p);
    } else if (a === 'special') {
      specialOuvert = b.checked;
      if (!specialOuvert) site[SEM].special = { titre: '', nom: '', prix: '', lignes: [], epuise: false };
      render(true);
    } else if (a.indexOf('g-') === 0) {
      actionGoogle(a, b);
    } else if (a === 'compte-modif') {
      formCompte(E.comptes.filter(function (u) { return u.id === b.dataset.id; })[0]);
    } else if (a === 'compte-suppr') {
      var cu = E.comptes.filter(function (u) { return u.id === b.dataset.id; })[0];
      demander('Supprimer ce compte ?', esc(cu.nom || cu.identifiant) + ' ne pourra plus se connecter au back-office.', [{ txt: 'Garder', val: false }, { txt: 'Supprimer', val: true, cls: 'btn-danger' }])
        .then(function (r) { if (r) api('compte-suppr', { id: cu.id }).then(function (j) { E.comptes = j.comptes; render(true); toast('Compte supprimé.'); }).catch(function (er) { toast(er.message, true); }); });
    } else if (a === 'mdp') {
      var n1 = document.getElementById('mdp-nouveau').value;
      if (n1 !== document.getElementById('mdp-conf').value) return toast('Les deux nouveaux mots de passe ne sont pas identiques.', true);
      api('mdp', { actuel: document.getElementById('mdp-actuel').value, nouveau: n1 })
        .then(function () { render(true); toast('Mot de passe changé.'); }).catch(function (er) { toast(er.message, true); });
    } else if (a === 'couleur') {
      set(p, b.dataset.c); render(true);
    } else if (a === 'visuel') {
      b.disabled = true;
      Visuels.image(b.dataset.format, donneesVisuels())
        .then(function () { toast('Image téléchargée : retrouvez-la dans vos Téléchargements.'); })
        .catch(function (e) { toast(e.message || 'Impossible de créer l’image.', true); })
        .then(function () { b.disabled = false; });
    } else if (a === 've-image') {
      b.disabled = true;
      Visuels.evt.images(b.dataset.format, donneesVisuelEvt(site.evenements[i]))
        .then(function (n) { toast(n > 1 ? n + ' images téléchargées (à publier ensemble, en carrousel).' : 'Image téléchargée : retrouvez-la dans vos Téléchargements.'); })
        .catch(function (er) { toast(er.message || 'Impossible de créer l’image.', true); })
        .then(function () { b.disabled = false; });
    } else if (a === 've-jouer') {
      var cvj = b.closest('.visuel').querySelector('canvas'); b.disabled = true;
      Visuels.evt.jouer(cvj, donneesVisuelEvt(site.evenements[i])).then(function () { b.disabled = false; });
    } else if (a === 've-video') {
      var cvv = b.closest('.visuel'), tv = b.textContent;
      cvv.classList.add('en-cours'); app.querySelectorAll('[data-act=ve-video],[data-act=ve-jouer]').forEach(function (x) { x.disabled = true; });
      Visuels.evt.video(donneesVisuelEvt(site.evenements[i]), function (pr, du) { b.textContent = 'Création… ' + Math.round(pr * du) + ' s / ' + Math.round(du); })
        .then(function (ext) { toast('Vidéo ' + ext.toUpperCase() + ' téléchargée : retrouvez-la dans vos Téléchargements.'); })
        .catch(function (er) { toast(er.message || 'Impossible de créer la vidéo.', true); })
        .then(function () { b.textContent = tv; cvv.classList.remove('en-cours'); app.querySelectorAll('[data-act=ve-video],[data-act=ve-jouer]').forEach(function (x) { x.disabled = false; }); });
    } else if (a === 'video-apercu') {
      var cv = b.closest('.visuel').querySelector('canvas');
      b.disabled = true;
      Visuels.jouer(cv, donneesVisuels()).then(function () { b.disabled = false; });
    } else if (a === 'video') {
      var carteV = b.closest('.visuel'), txt = b.textContent;
      carteV.classList.add('en-cours');
      app.querySelectorAll('[data-act=video],[data-act=video-apercu]').forEach(function (x) { x.disabled = true; });
      Visuels.video(donneesVisuels(), function (p) { b.textContent = 'Création… ' + Math.round(p * Visuels.DUREE) + ' s / ' + Visuels.DUREE; })
        .then(function (ext) { toast('Vidéo ' + ext.toUpperCase() + ' téléchargée : retrouvez-la dans vos Téléchargements.'); })
        .catch(function (e) { toast(e.message || 'Impossible de créer la vidéo.', true); })
        .then(function () { b.textContent = txt; carteV.classList.remove('en-cours'); app.querySelectorAll('[data-act=video],[data-act=video-apercu]').forEach(function (x) { x.disabled = false; }); });
    } else if (a === 'periodeStats') {
      periodeStats = i; ecrire('periodeStats', String(i)); render(true);
    } else if (a === 'simuler') {
      // l'événement tel qu'il est à l'écran (même non enregistré) part dans un nouvel onglet, en mode simulation
      var fs = document.createElement('form');
      fs.method = 'post'; fs.action = './?simulation=' + i; fs.target = '_blank'; fs.hidden = true;
      var champ = document.createElement('input'); champ.name = 'evt'; champ.value = JSON.stringify(site.evenements[i]);
      fs.appendChild(champ); document.body.appendChild(fs); fs.submit(); fs.remove();
    } else if (a === 'cmd-plier') {
      plierOuvert('cmd', i, !plierOuvert('cmd', i)); render(true);
    } else if (a === 'cmd-tout') {
      site.commandes.forEach(function (x, k) { plierOuvert('cmd', k, b.dataset.v === '1'); }); render(true);
    } else if (a === 'dup-cmd') {
      var cc = clone(site.commandes[i]); cc.titre += ' (copie)'; cc.actif = false;
      site.commandes.splice(i + 1, 0, cc); plierOuvert('cmd', i + 1, true); render(true);
    } else if (a === 'evt-plier') {
      evtOuvert(i, !evtOuvert(i)); render(true);
    } else if (a === 'evt-tout') {
      site.evenements.forEach(function (e, k) { evtOuvert(k, b.dataset.v === '1'); }); render(true);
    } else if (a === 'dup-evt') {
      evtOuvert(i + 1, true);
      var ce = clone(site.evenements[i]); ce.titre += ' (copie)'; ce.actif = false; ce.id = ''; ce.num_depart = 1;   // nouvel événement : sa propre numérotation
      site.evenements.splice(i + 1, 0, ce); render(true);
    } else if (a === 'sem') {
      SEM = b.dataset.s; ecrire('sem', SEM);
      if (SEM === 'semaine_suivante' && !site.semaine_suivante.du && !semaineRemplie(site.semaine_suivante)) preparerSuivante(false);
      specialOuvert = aSpecial(site[SEM]); render(true);
    } else if (a === 'copier-semaine' || a === 'vider-semaine') {
      var copier = a === 'copier-semaine';
      (semaineRemplie(site.semaine_suivante) ? demander(copier ? 'Reprendre les plats de la semaine en cours ?' : 'Tout effacer ?', copier ? 'Les plats déjà saisis pour la semaine suivante seront remplacés.' : 'Les plats de la semaine suivante seront effacés (les dates sont conservées).', [{ txt: 'Annuler', val: false }, { txt: copier ? 'Reprendre' : 'Effacer', val: true, cls: copier ? 'btn-violet' : 'btn-danger' }]) : Promise.resolve(true))
        .then(function (r) { if (r) { preparerSuivante(copier); specialOuvert = aSpecial(site.semaine_suivante); render(true); } });
    } else if (a === 'imprimer') {
      ouvrirApres(SEM, SEM === 'semaine_suivante' ? 'affiche?s=suivante' : 'affiche');
    } else if (a === 'imprimer-carte') {
      ouvrirApres('menus', 'carte-traiteur?c=' + b.dataset.i);
    } else if (a === 'r-date') {
      R.date = b.dataset.d; render(true);
    } else if (a === 'r-epuise') {
      var quoi = b.dataset.quoi || 'plat', mm = menuDu(R.date), cible, v;
      if (quoi === 'special') cible = mm.special;
      else if (quoi === 'evenement') cible = saved.evenements[+b.dataset.e].items[+b.dataset.k];
      else cible = mm.plat;
      v = !cible.epuise;
      api('epuise', { date: R.date, quoi: quoi, e: b.dataset.e, k: b.dataset.k, valeur: v }).then(function (j) {
        saved[j.part] = clone(j.data);
        // on reporte le changement sans perdre une modification en cours dans un autre onglet
        if (quoi === 'evenement') site.evenements[+b.dataset.e].items[+b.dataset.k].epuise = v;
        else if (quoi === 'special') site[j.part].special.epuise = v;
        else site[j.part].jours.forEach(function (x) { if (x.jour === jourNom(R.date)) x.epuise = v; });
        render(true);
        toast(v ? cible.nom + ' : épuisé, ne peut plus être réservé.' : cible.nom + ' : de nouveau disponible.');
      }).catch(function (er) { toast(er.message, true); });
    } else if (a === 'r-num') {
      allerNum(+b.dataset.n);
    } else if (a === 'r-filtre') {
      R.filtre = b.dataset.f; majResas();
    } else if (a === 'r-etat') {
      changerEtat(b);
    } else if (a === 'resa-nouvelle') {
      formResa(null);
    } else if (a === 'resa-evt') {
      var ev = saved.evenements[+b.dataset.e];
      formResa(null, null, { date: evtPremierJour(ev), lignes: [], evt: ev.id });   // seulement les produits de l'événement
    } else if (a === 'resa-modif') {
      formResa(resaParId(b.dataset.id));
    } else if (a === 'resa-suppr') {
      var rs = resaParId(b.dataset.id);
      demander('Supprimer cette réservation ?', 'La commande de ' + esc(nomClient(rs.c) || 'ce client') + ' pour ' + esc(dateLongue(rs.date)) + ' sera supprimée.', [{ txt: 'Garder', val: false }, { txt: 'Supprimer', val: true, cls: 'btn-danger' }])
        .then(function (r) {
          if (!r) return;
          if (VISITE) return toast('Mode visite : rien n’est supprimé.');
          api('resa-suppr', { id: rs.id }).then(function () { R.data.resas = R.data.resas.filter(function (x) { return x.id !== rs.id; }); chargerClients(); majResas(); toast('Réservation supprimée.'); }).catch(function (er) { toast(er.message, true); });
        });
    } else if (a === 'evt-commandes') {
      historique({ evt: b.dataset.id });
    } else if (a === 'r-historique') {
      historique();
    } else if (a === 'r-imprimer') {
      imprimerJour();
    } else if (a === 'cl-filtre') {
      clFiltre = b.dataset.f; majClients();
    } else if (a === 'clients-import') {
      importClients();
    } else if (a === 'client-fiche') {
      ficheClient(b.dataset.id ? CL.filter(function (c) { return c.id === b.dataset.id; })[0] : null);
    } else if (a === 'var-ouvrir') {
      varOuverts[p] = !varOuverts[p]; render(true);
    } else if (a === 'var-ajout') {
      var itv = get(p);
      if (!itv.formats) itv.formats = [];
      if (!itv.option) itv.option = { titre: '', choix: [] };
      if (b.dataset.t === 'f') PRESETS_FORMATS[b.dataset.k].forEach(function (n) { itv.formats.push({ nom: n === 'Au kilo' ? '' : n, prix: '', unite: n === 'Au kilo' ? 'kg' : '', kg: n === 'Au kilo' }); });
      else PRESETS_CHOIX[b.dataset.k].forEach(function (n) { itv.option.choix.push({ nom: n, prix: '' }); });
      render(true);
      var vide = app.querySelectorAll('[data-p^="' + p + (b.dataset.t === 'f' ? '.formats.' : '.option.choix.') + '"][data-p$=".nom"]');
      for (var vi = 0; vi < vide.length; vi++) if (!vide[vi].value) { vide[vi].focus(); break; }
      if (b.dataset.k !== 'format' && b.dataset.k !== 'choix') { var px1 = app.querySelector('[data-p="' + p + (b.dataset.t === 'f' ? '.formats.' + (itv.formats.length - PRESETS_FORMATS[b.dataset.k].length) : '.option.choix.' + (itv.option.choix.length - PRESETS_CHOIX[b.dataset.k].length)) + '.prix"]'); if (px1) px1.focus(); }
    } else if (a === 'photo-suppr') {
      supprimerPhoto(b.dataset.nom);
    } else if (a.indexOf('smtp-') === 0) {
      actionSmtp(a, b);
    } else if (a.indexOf('sms-') === 0) {
      actionSms(a, b);
    } else if (a === 'r-sms') {
      if (SMS === null) chargerSms();
      smsUne(resaParId(b.dataset.id));
    } else if (a === 'lettre-test' || a === 'lettre-envoyer') {
      actionLettre(a, b);
    } else if (a === 'aller') {
      var cible = document.getElementById(b.dataset.cible);
      if (cible) cible.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });

  // Ouvre une page à imprimer, après avoir enregistré les modifications en cours (elle lit les données enregistrées)
  function ouvrirApres(part, url) {
    if (VISITE) { window.open(url, '_blank'); return; }
    var w = window.open('about:blank', '_blank');
    (sale(part) ? enregistrer(part) : Promise.resolve(true)).then(function (ok) {
      if (!w) return toast('Autorisez les fenêtres pop-up pour imprimer.', true);
      if (ok) w.location.href = url; else w.close();
    });
  }
  function semaineRemplie(s) { return s.conges.actif || s.jours.some(function (j) { return j.nom || j.ferme; }); }
  // Semaine suivante : dates de la semaine en cours + 7 jours, mêmes jours ; plats repris (copier) ou vides
  function preparerSuivante(copier) {
    var s = site.semaine, n = site.semaine_suivante, du = n.du || (s.du ? plus(s.du, 7) : ''), au = n.au || (s.au ? plus(s.au, 7) : (du ? plus(du, 4) : ''));
    site.semaine_suivante = {
      titre: s.titre || 'Inspirations de la semaine', du: du, au: au, publie: n.publie || false, note: copier ? s.note : '',
      jours: s.jours.map(function (j) { if (copier) { var cj = clone(j); cj.epuise = false; return cj; } return copier ? clone(j) : { jour: j.jour, nom: '', desc: '', prix: '', ferme: false, motif: '', message: '' }; }),
      special: copier ? Object.assign(clone(s.special), { epuise: false }) : { titre: '', nom: '', prix: '', lignes: [], epuise: false },
      conges: { actif: false, titre: '', message: '' }
    };
    if (!site.semaine_suivante.jours.length) site.semaine_suivante.jours = ['Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'].map(function (d) { return { jour: d, nom: '', desc: '', prix: '', ferme: false, motif: '', message: '' }; });
  }


  // Réservations : mise à jour toutes les minutes (plusieurs personnes peuvent prendre des commandes en même temps)
  setInterval(function () {
    if (onglet !== 'resas' || document.hidden || document.querySelector('.modale-fond') || document.activeElement.id === 'r-q') return;
    R.charge = ''; chargerResas();
  }, 60000);

  // =============== Notifications récentes (cloche) ===============
  var NOTIFS = [], cloche = document.getElementById('cloche'), panneauN = document.getElementById('notifs');
  var cleVu = 'jp-notifs-' + E.moi.id;
  function vuLe() { try { return localStorage.getItem(cleVu) || ''; } catch (e) { return ''; } }
  function chargerNotifs() {
    getJSON('notifs').then(function (j) { NOTIFS = j.notifs; majCloche(); if (!panneauN.hidden) dessinerNotifs(); }).catch(function () {});
  }
  function majCloche() {
    var n = NOTIFS.filter(function (x) { return x.t > vuLe(); }).length, b = document.getElementById('cloche-nb');
    b.hidden = !n; b.textContent = n > 9 ? '9+' : n;
    cloche.classList.toggle('nouveau', !!n);
  }
  var ICO_N = { web: 'sac', resa: 'resa', lettre: 'mail', desabo: 'mail', envoi: 'envoyer', sms: 'note', erreur: 'note' };
  function dessinerNotifs() {
    var vu = vuLe();
    panneauN.innerHTML = '<div class="notifs-tete"><b>Notifications</b><span>14 derniers jours</span></div>' +
      (NOTIFS.length ? '<ul>' + NOTIFS.map(function (x, i) {
        return '<li><button type="button" class="notif notif-' + x.type + (x.t > vu ? ' neuve' : '') + '" data-n="' + i + '"><span class="notif-ico">' + ico(ICO_N[x.type] || 'note') + '</span><span class="notif-txt">' + esc(x.txt) + '<small>' + quand(x.t) + '</small></span></button></li>';
      }).join('') + '</ul>' : '<p class="notifs-vide">Rien de nouveau pour l’instant.</p>');
  }
  function ouvrirNotifs(o) {
    panneauN.hidden = !o; cloche.setAttribute('aria-expanded', String(o));
    if (!o) return;
    dessinerNotifs();
    var r = cloche.getBoundingClientRect();
    panneauN.style.top = (r.bottom + 8) + 'px';
    panneauN.style.right = Math.max(8, window.innerWidth - r.right - 8) + 'px';
    // tout est vu dès l'ouverture (les nouvelles restent en surbrillance tant que le panneau est ouvert)
    if (NOTIFS[0]) { try { localStorage.setItem(cleVu, NOTIFS[0].t); } catch (e) {} }
    majCloche();
  }
  cloche.addEventListener('click', function (e) { e.stopPropagation(); ouvrirNotifs(panneauN.hidden); });
  panneauN.addEventListener('click', function (e) {
    e.stopPropagation();
    var b = e.target.closest('[data-n]'); if (!b) return;
    var x = NOTIFS[+b.dataset.n];
    ouvrirNotifs(false);
    if (x.date) { onglet = 'resas'; R.date = x.date; R.charge = ''; }
    else if (x.onglet) { onglet = x.onglet; if (onglet === 'clients') { CL = null; SMS = null; } }
    ecrire('onglet', onglet); render();
  });
  document.addEventListener('click', function () { if (!panneauN.hidden) ouvrirNotifs(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panneauN.hidden) { ouvrirNotifs(false); cloche.focus(); } });
  chargerNotifs();
  setInterval(function () { if (!document.hidden) chargerNotifs(); }, 60000);

  if (!VUES[onglet]) onglet = 'resas';
  render();
})();
