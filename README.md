# Signal Rouge / Vert

Petite app web : un téléphone **Télécommande** (boutons rouge / vert) commande un autre téléphone
**Écran** qui affiche la couleur en plein écran, en temps réel, chacun sur son réseau (wifi / 4G).
Nouveau : quand l'Écran est **verrouillé ou fermé**, la couleur arrive en **notification** (🔴 ROUGE / 🟢 VERT),
et iOS fait vibrer/sonner le téléphone.

## Fichiers

| Fichier | Où l'héberger | Rôle |
|---|---|---|
| `index.html` | GitHub Pages | l'app |
| `service-worker.js` | GitHub Pages | reçoit le push, affiche la notification |
| `manifest.webmanifest` | GitHub Pages | rend l'app installable |
| `icon-32/180/192/512.png`, `favicon.svg` | GitHub Pages | icônes |
| `worker.js` | **Cloudflare Workers** | relais qui envoie les push (signés VAPID) |

> GitHub Pages ne sert que des fichiers statiques : il **ne peut pas** envoyer de push.
> C'est le rôle du Worker Cloudflare (gratuit). Les deux hébergements coexistent.

## 1. Héberger l'app (GitHub Pages)

1. Envoie **tous les fichiers sauf `worker.js`** dans un dépôt (ex. `signal-rv`).
2. Réglages du dépôt → **Pages** → branche `main`, dossier `/root` → Enregistrer.
3. L'app est servie à `https://TON-USER.github.io/signal-rv/`.

## 2. Déployer le relais push (Cloudflare Workers, gratuit, ~2 min)

1. Crée un compte sur **dash.cloudflare.com** (gratuit, sans carte).
2. **Workers & Pages → Create → Worker** → donne-lui un nom → **Deploy** (le code par défaut sera remplacé).
3. **Edit code** : colle le contenu de `worker.js` → **Deploy**.
4. Crée le stockage : **Storage & Databases → KV → Create namespace** (ex. `rv-colors`).
5. Reviens sur le Worker → **Settings → Bindings → Add → KV namespace** :
   - Variable name : `COLORS`  ·  KV namespace : `rv-colors`.
6. **Settings → Variables and Secrets** → ajoute :
   - `VAPID_SUBJECT` (Text) = `mailto:ton-email@exemple.com`
   - `VAPID_PUBLIC` (Text) = *(voir ci-dessous)*
   - `VAPID_JWK` (**Secret**) = *(voir ci-dessous)*
7. Note l'URL du Worker (ex. `https://rv-push.TON-USER.workers.dev`).

### Clés VAPID à coller (déjà générées pour toi)

```
VAPID_PUBLIC = BPol9WQhwybATwH82s040Ee0eQZmyx56Clzqqy9fw2fBEVIXsvgO5STdQyR_iPIcMy_XJ9qnYYiiC1XkuZ_5B20

VAPID_JWK    = {"kty":"EC","crv":"P-256","x":"-iX1ZCHDJsBPAfzazTjQR7R5BmbLHnoKXOqrL1_DZ8E","y":"EVIXsvgO5STdQyR_iPIcMy_XJ9qnYYiiC1XkuZ_5B20","d":"FfUjCNnSQ7LyJTiIn_Z1LkWXjlNReyiddeRTAG_NAko"}
```

> `VAPID_PUBLIC` doit être **identique** dans le Worker et dans `index.html`.
> `VAPID_JWK` est la clé privée : garde-la en **Secret**, ne la mets pas dans l'app.

## 3. Relier l'app au Worker

Remplace `https://YOUR-WORKER.workers.dev` par **ton** URL de Worker dans **deux** fichiers :

- `index.html`  → variable `PUSH_RELAY`
- `service-worker.js` → variable `PUSH_RELAY`

Puis renvoie ces fichiers sur GitHub.

## 4. Utilisation (iOS)

1. Sur les **deux** iPhone : ouvre l'URL, **Partager → Sur l'écran d'accueil**, puis lance l'app **depuis l'icône**
   (le push iOS ne marche **que** pour une app ajoutée à l'écran d'accueil, pas dans un onglet Safari).
2. Un appareil : **Écran** → autorise les notifications quand c'est demandé.
3. L'autre : **Télécommande**. La ligne du haut indique « notification activée 🔔 » quand l'écran est joignable.
4. Appuie sur **ROUGE** / **VERT** :
   - écran **allumé & au premier plan** → la couleur s'affiche en direct (aucune notification) ;
   - écran **verrouillé ou fermé** → notification 🔴/🟢 + vibration iOS.

## Bon à savoir

- La **vibration** est celle du système iOS (déclenchée à l'arrivée de la notification). Elle suit les réglages
  du téléphone (sonnerie/silencieux, mode Concentration) et n'est pas personnalisable depuis le web.
  L'API web `navigator.vibrate` n'existe pas sur iOS — seul le push permet un retour haptique.
- Le mode Écran garde l'écran allumé tant qu'il est au premier plan (idéal en « panneau » posé).
- Latence directe mesurée sous les boutons (aller-retour ÷ 2).

## Détails techniques

- Temps réel écran allumé : broker **MQTT public** (EMQX, secours HiveMQ), messages `retained`.
- Notifications : **Web Push** (VAPID / ES256). Push **sans payload** ; le service worker récupère la couleur
  auprès du Worker (`GET /color`), ce qui évite le chiffrement de charge utile.
- La télécommande n'envoie une notification que si l'écran semble absent (battement `awake` périmé),
  pour éviter de doubler l'affichage direct.
