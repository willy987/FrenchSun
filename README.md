# FrenchSun

FrenchSun est un site consacré à l’exploration des données solaires et climatiques et à l’estimation du potentiel de production solaire.

Le projet comprend une interface web, une carte interactive, des graphiques et une API serveur.

## Auteur

Copyright © 2026 William Lafarge — Tous droits réservés.

## Restrictions de réutilisation

Aucune licence libre ni autorisation générale de réutilisation n’est accordée sur les éléments originaux du projet dont William Lafarge détient les droits.

Sauf autorisation écrite préalable de William Lafarge, exceptions prévues par la loi ou droits déjà valablement accordés, il est interdit de :

- copier ou réutiliser tout ou partie du code pour un autre projet ;
- modifier, adapter ou redistribuer le code ;
- republier ou commercialiser le site ou une version dérivée ;
- reproduire les textes, visuels, logos et autres contenus originaux protégés du projet.

La consultation du site ne constitue pas une autorisation de réutiliser son code ou ses contenus protégés.

Pour demander une autorisation, contactez William Lafarge via le formulaire de contact du site FrenchSun et précisez les éléments concernés ainsi que l’usage envisagé.

## Composants et données de tiers

Les bibliothèques, services cartographiques, jeux de données, images et autres éléments appartenant à des tiers restent soumis à leurs licences et conditions respectives.

Les restrictions ci-dessus ne remplacent pas ces conditions et ne revendiquent aucun droit exclusif sur ces éléments tiers. Leurs mentions de licence et de droit d’auteur doivent être conservées lorsque leurs conditions l’exigent.

## Versions antérieures et GitHub

Ces restrictions n’annulent pas rétroactivement les droits déjà accordés sur d’éventuelles versions antérieures distribuées sous licence MIT ou sous une autre licence.

Si ce dépôt est public, les possibilités de consultation et de fork accordées par les conditions de GitHub restent applicables. Elles ne constituent pas une autorisation générale de réutiliser le projet en dehors des droits ainsi accordés.

## Organisation du projet

| Emplacement | Contenu |
| --- | --- |
| `frontend/` | Pages HTML du site |
| `frontend/assets/css/` | Feuilles de style |
| `frontend/assets/js/` | Scripts et configuration publique |
| `frontend/assets/images/` | Images du site |
| `frontend/assets/icons/` | Icônes et favicon |
| `backend/` | API serveur et accès aux données |
| `.gitignore` | Règles d’exclusion du suivi Git |

## Configuration privée

Le fichier `backend/.env` contient la configuration privée du serveur et ne doit pas être publié. Le fichier `backend/.env.example` fournit uniquement un modèle sans identifiants réels.

Le dossier `node_modules/` n’est pas versionné. Les dépendances sont décrites dans `package.json` et `package-lock.json`.

## Mention de droits

Ce README doit être cohérent avec le fichier `LICENSE` du dépôt et les métadonnées des fichiers `package.json`. Une mention MIT encore présente pour le code original du projet doit être retirée si elle ne correspond plus aux conditions retenues pour la version actuelle. Les licences des composants tiers doivent être conservées.
