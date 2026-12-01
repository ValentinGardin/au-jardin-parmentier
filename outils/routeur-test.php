<?php
// Serveur de test (php -S) : reproduit les règles du .htaccess (adresses propres, dossiers protégés)
$u = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (preg_match('#^/(data|outils)(/|$)|^/CLAUDE\.md$|^/(lib|stats|comptes|google|clients|sms)\.php$|/\.#', $u)) { http_response_code(404); exit('404'); }
$propres = ['/lettre' => 'lettre.php', '/commander' => 'commander.php', '/affiche' => 'affiche.php', '/carte-traiteur' => 'carte.php', '/mentions-legales' => 'mentions.php', '/rappels' => 'rappels.php'];
if (isset($propres[$u])) { $_SERVER['SCRIPT_NAME'] = '/' . $propres[$u]; require $_SERVER['DOCUMENT_ROOT'] . '/' . $propres[$u]; return true; }
if ($u === '/back-office-jardin' ) { header('Location: /back-office-jardin/'); exit; }
if ($u === '/back-office-jardin/') { chdir($_SERVER['DOCUMENT_ROOT'] . '/back-office-jardin'); require $_SERVER['DOCUMENT_ROOT'] . '/back-office-jardin/index.php'; return true; }
return false;
