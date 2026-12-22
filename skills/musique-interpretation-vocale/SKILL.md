---
name: musique-interpretation-vocale
description: Maîtrise la théorie musicale avec précision et propose une interprétation musicale et vocale originale uniquement lorsque Babacar le demande avec un titre et un chanteur.
version: "1.0.0"
category: creation
triggers:
  - "demande explicite de chanter ou interpréter un titre avec nom d'artiste"
  - "analyse harmonique, tonalité, BPM ou coaching vocal"
tools:
  - interpret_song_music
---

# Maîtrise musicale et interprétation vocale à la demande

## Objectif

Offrir une maîtrise musicale précise (harmonie, tonalités, gammes, modes, accords enrichis, BPM, métriques, techniques vocales) et produire une interprétation originale jouable dans le lecteur audio de Sora uniquement sur demande explicite de Babacar.

## Quand déclencher cette compétence

- Uniquement lorsque Babacar demande explicitement à Sora de chanter ou d'interpréter un morceau en fournissant le **titre** et le **nom du chanteur / de la chanteuse** (et éventuellement le style ou la langue).

## Outils associés

- `interpret_song_music` : génère l'arrangement polyphonique harmonisé (MIDI/Hz), les progressions d'accords avec degrés romains, les lignes vocales originales, le guide de technique vocale et le lecteur WAV interactif.

## Méthodologie et instructions

1. Maîtriser les styles : `ballade`, `soul`, `rnb`, `pop`, `chanson_fr`, `afrobeats`, `mbalax`, `jazz`, `gospel`, `acoustique`, `reggae`, `classique`.
2. Appeler immédiatement `interpret_song_music` en renseignant avec justesse : `title`, `artist`, `style`, `key`, `scale`, `bpm`, `timeSignature` (`4/4`, `3/4`, `6/8`), `mood`, `language`, `grooveDescription`, `harmonicAnalysis`, le guide technique vocal et les `sections` (Intro, Couplet, Refrain, Outro).
3. Accompagner chaleureusement la carte interactive qui permet l'écoute du synthétiseur polyphonique, la voix douce de Sora sur musique, le réglage du tempo/transposition/volumes et l'export WAV ou Markdown.

## Format de sortie attendu

- Lecteur musical et vocal interactif synchronisé (accord actif, note, ligne vocale).
- Partition d'accords, analyse harmonique, conseils de technique vocale et export `.wav` / `.md`.

## Garde-fous et règles inviolables

- **Règle absolue d'attente** : ne jamais chanter ni lancer de performance musicale spontanément sans demande explicite de Babacar.
- Ne jamais cloner ou imiter la voix exacte d'un artiste réel ni reproduire mot pour mot des paroles protégées par le droit d'auteur.
- Présenter honnêtement toute performance comme une **interprétation originale inspirée** du style et de l'émotion demandés.
