# Cache des photos

Le Worker `wedding-photos-cdn` sert uniquement `pictures` et `photograph` depuis le stockage Azure `stoweh`. Les réponses réussies restent en cache périphérique 24 heures et dans le navigateur une heure. Une photo remplacée sous le même nom peut rester visible pendant 24 heures.

L’API conserve les URL Azure en base et réécrit les réponses, y compris pour les photos existantes. `BlobSettings__PictureCdnBaseUrl` permet de remplacer l’adresse configurée en production. En développement, elle est vide et les URL Azure restent utilisées.

Les téléchargements validés passent aussi par le CDN. En cas d’échec du CDN, l’API conserve la lecture Azure comme solution de secours.

Le domaine personnalisé prévu est `https://images.mariage-edwige-henri.fr`. Son activation nécessite une zone Cloudflare active. Le domaine temporaire du Worker est `https://wedding-photos-cdn.florian-drevet.workers.dev`.

Vérifications locales

```powershell
rtk proxy node --test infra/cloudflare/pictures-worker.test.mjs
rtk proxy dotnet run --project tests/PictureCdnChecks/PictureCdnChecks.csproj
```

Après activation et déploiement de l’API, charger deux fois une photo et vérifier `CF-Cache-Status` sur la seconde réponse. Le code du Worker se trouve dans `pictures-worker.mjs` et peut être repris dans l’éditeur Cloudflare.
